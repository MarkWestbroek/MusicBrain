#pragma once
/**
 * @file DigitalEchoModule.h
 * @brief Vintage digitale echo, stereo met modulatie (`tp_mmb_digital_echo`).
 *
 * mmb_dsp::DigitalEcho: 12-bit companderende converters, beperkte
 * bandbreedte met de aliasing van toen, sinus-modulatie op de leeskop,
 * twee sporen (`ratio` = R/L) en cross-feedback. Zonder rechterkabel krijgt
 * R hetzelfde als L.
 *
 * Poorten: in_l/in_r (in = L), out_l/out_r (out = L); CV time, fbk, mix,
 * mod (= modulatiediepte; ook `*_cv`); gate clock (één puls per tel: tap
 * tempo). Controls: time (s), ratio, feedback, cross, mix, mod_rate (Hz),
 * mod_depth, bits (6..16), band (Hz), sync (0 uit, 1..8 nootwaarde: de
 * tijd volgt dan het tempo en Time en de time-CV doen niets), tempo (bpm).
 */

#include "AudioModule.h"
#include "mb/runtime/Registry.h"
#include <Audio.h>
#include <cstdint>
#include <memory>
#include <new>
#include <string_view>
#include "mmb_dsp/digital_echo.h"
#include "mmb_dsp/tempo_sync.h"
#include "FxMem.h"

namespace mmb_link {

class DigitalEchoStream : public AudioStream {
public:
    DigitalEchoStream() : AudioStream(2, inputQueue_) {
        const int len = mmb_dsp::DigitalEcho::bufferLength(AUDIO_SAMPLE_RATE_EXACT);
        memL_ = fxAlloc<int16_t>(len);
        memR_ = fxAlloc<int16_t>(len);
        if (memL_ && memR_) echo_.Init(AUDIO_SAMPLE_RATE_EXACT, memL_.get(), memR_.get(), len);
        else Serial.println("[digital_echo] geheugen alloc FAILED — module blijft stil");
    }
    mmb_dsp::DigitalEcho& echo() { return echo_; }
    // FW-13: band loslaten zolang de module geparkeerd is, en vers terug bij
    // hergebruik. De wissel gebeurt met de audio-interrupt uit, zodat
    // update() nooit een half vrijgegeven buffer ziet; vrijgeven daarna.
    void park() {
        AudioNoInterrupts();
        echo_.Init(AUDIO_SAMPLE_RATE_EXACT, nullptr, nullptr, 0);
        FxBuf<int16_t> oldL = std::move(memL_), oldR = std::move(memR_);
        AudioInterrupts();
    }
    void unpark() {
        if (memL_ && memR_) return;
        const int len = mmb_dsp::DigitalEcho::bufferLength(AUDIO_SAMPLE_RATE_EXACT);
        FxBuf<int16_t> l = fxAlloc<int16_t>(len), r = fxAlloc<int16_t>(len);
        if (!l || !r) { Serial.println("[digital_echo] geheugen alloc FAILED bij hergebruik"); return; }
        AudioNoInterrupts();
        memL_ = std::move(l); memR_ = std::move(r);
        echo_.Init(AUDIO_SAMPLE_RATE_EXACT, memL_.get(), memR_.get(), len);
        AudioInterrupts();
    }

    void update() override {
        audio_block_t* inL = receiveReadOnly(0);
        audio_block_t* inR = receiveReadOnly(1);
        audio_block_t* outL = allocate();
        audio_block_t* outR = allocate();
        if (!outL || !outR) {
            if (outL) release(outL); if (outR) release(outR);
            if (inL) release(inL);   if (inR) release(inR);
            return;
        }
        const audio_block_t* srcR = inR ? inR : inL;
        float x[2];
        for (int i = 0; i < AUDIO_BLOCK_SAMPLES; ++i) {
            x[0] = inL  ? inL->data[i]  * (1.0f / 32768.0f) : 0.0f;
            x[1] = srcR ? srcR->data[i] * (1.0f / 32768.0f) : 0.0f;
            echo_.Process(x);
            outL->data[i] = static_cast<int16_t>(clamp1(x[0]) * 32767.0f);
            outR->data[i] = static_cast<int16_t>(clamp1(x[1]) * 32767.0f);
        }
        transmit(outL, 0); transmit(outR, 1);
        release(outL); release(outR);
        if (inL) release(inL); if (inR) release(inR);
    }

private:
    static float clamp1(float v) { return v != v ? 0.0f : (v > 1.0f ? 1.0f : (v < -1.0f ? -1.0f : v)); }
    audio_block_t* inputQueue_[2] = { nullptr, nullptr };
    FxBuf<int16_t> memL_, memR_;      ///< PSRAM als die er is (FxMem.h)
    mmb_dsp::DigitalEcho echo_;
};

class DigitalEchoModule final : public AudioModule {
public:
    static constexpr const char* kTypeId = "tp_mmb_digital_echo";
    explicit DigitalEchoModule(std::string_view id) : AudioModule(kTypeId, id) {}

    AudioPort outputPort(std::string_view portId) const override {
        auto* s = const_cast<DigitalEchoStream*>(&stream_);
        if (portId == "out_l" || portId == "out") return { s, 0, true };
        if (portId == "out_r") return { s, 1, true };
        return {};
    }
    AudioPort inputPort(std::string_view portId) const override {
        auto* s = const_cast<DigitalEchoStream*>(&stream_);
        if (portId == "in_l" || portId == "in") return { s, 0, true };
        if (portId == "in_r") return { s, 1, true };
        return {};
    }
    PortKind inputPortKind(std::string_view portId) const override {
        if (portId == "in_l" || portId == "in_r" || portId == "in") return PortKind::Audio;
        if (portId == "clock") return PortKind::Gate;
        if (cvPortIs(portId, "time") || cvPortIs(portId, "fbk") || cvPortIs(portId, "mix") || cvPortIs(portId, "mod"))
            return PortKind::Cv;
        return PortKind::None;
    }
    PortKind outputPortKind(std::string_view portId) const override {
        if (portId == "out_l" || portId == "out_r" || portId == "out") return PortKind::Audio;
        return PortKind::None;
    }
    void writeCvPort(std::string_view portId, float value) override {
        auto& e = stream_.echo();
        if (portId == "clock") {
            // Tijd tussen twee flanken uit micros(); het verschil van twee uint32 klopt ook over de omloop heen.
            const uint32_t us = micros();
            now_ += static_cast<double>(static_cast<uint32_t>(us - lastMicros_)) * 1e-6;
            lastMicros_ = us;
            if (sync_.gate(value > 0.5f, now_)) applyTime();
        }
        else if (cvPortIs(portId, "time")) { timeKc_.cv = value; applyTime(); }
        else if (cvPortIs(portId, "fbk"))  { fbkKc_.cv = value; e.set_feedback(fbkKc_.value(0.0f, 1.1f)); }
        else if (cvPortIs(portId, "mix"))  { mixKc_.cv = value; e.set_mix(mixKc_.value(0.0f, 1.0f)); }
        else if (cvPortIs(portId, "mod"))  { modKc_.cv = value; e.set_mod_depth(modKc_.value(0.0f, 1.0f)); }
    }

    void setControl(std::string_view controlId, mb::runtime::ControlValue value) override {
        auto asFloat = [&](float fb) -> float {
            if (auto* f = std::get_if<float>       (&value)) return *f;
            if (auto* i = std::get_if<std::int32_t>(&value)) return static_cast<float>(*i);
            if (auto* b = std::get_if<bool>        (&value)) return *b ? 1.0f : 0.0f;
            return fb;
        };
        auto& e = stream_.echo();
        if      (controlId == "time")      { timeKc_.knob = asFloat(0.3f); applyTime(); }
        else if (controlId == "sync")      { sync_.setDivision(static_cast<int>(asFloat(0.0f) + 0.5f)); applyTime(); }
        else if (controlId == "tempo")     { sync_.setTempo(asFloat(120.0f)); applyTime(); }
        else if (controlId == "ratio")     { e.set_ratio(asFloat(1.0f)); applyTime(); }
        else if (controlId == "feedback")  { fbkKc_.knob = asFloat(0.4f); e.set_feedback(fbkKc_.value(0.0f, 1.1f)); }
        else if (controlId == "cross")     e.set_cross(asFloat(0.0f));
        else if (controlId == "mix")       { mixKc_.knob = asFloat(0.4f); e.set_mix(mixKc_.value(0.0f, 1.0f)); }
        else if (controlId == "mod_rate")  e.set_mod_rate(asFloat(0.8f));
        else if (controlId == "mod_depth") { modKc_.knob = asFloat(0.2f); e.set_mod_depth(modKc_.value(0.0f, 1.0f)); }
        else if (controlId == "bits")      e.set_bits(static_cast<int>(asFloat(12.0f) + 0.5f));
        else if (controlId == "band")      e.set_band(asFloat(8000.0f));
    }

    void onRetire() override { stream_.park(); }
    void onReuse()  override { stream_.unpark(); }

    static void registerFactory() {
        auto& reg = mb::runtime::Registry::global();
        if (reg.has(kTypeId)) return;
        reg.register_(kTypeId, [](std::string_view id) -> std::unique_ptr<mb::runtime::Module> {
            return std::make_unique<DigitalEchoModule>(id); });
    }

private:
    /** Sync aan: de tijd is een nootwaarde van het tempo; anders knop + CV. */
    void applyTime() {
        stream_.echo().set_time(sync_.active() ? sync_.secondsWithin(stream_.echo().longestTime()) : timeKc_.value(0.005f, 1.0f));
    }
    mmb_dsp::TempoSync sync_;
    double now_ = 0.0;
    uint32_t lastMicros_ = 0;
    KnobCv timeKc_{0.3f, 0.0f};   ///< time: knop + CV (FW-MOD-1)
    KnobCv fbkKc_{0.4f, 0.0f};   ///< feedback: knop + CV (FW-MOD-1)
    KnobCv mixKc_{0.4f, 0.0f};   ///< mix: knop + CV (FW-MOD-1)
    KnobCv modKc_{0.2f, 0.0f};   ///< mod_depth: knop + CV (FW-MOD-1)
    mutable DigitalEchoStream stream_;
};

}  // namespace mmb_link
