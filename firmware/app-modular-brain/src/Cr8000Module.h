#pragma once
// tp_mmb_cr8000 — ritmebox naar de Roland CompuRhythm CR-8000.
//
// Veertien stemmen (BD, SD, twee toms, drie conga's, koebel, claves,
// handclap, rimshot, bekken, dichte en open hi-hat) met de frequenties,
// niveaus en uitsterftijden uit de Service Notes, zestien eigen ritmes, en
// per stem een gate-ingang om hem los te spelen. De DSP is mmb_dsp::Cr8000
// (cr8000.h), dezelfde header als de browser (tools/mmb-wasm/cr8000_wasm.cc).
//
// Poorten:  in  start, clock, reset (gate), bd sd lt ht lc mc hc cb cl hcp rs
//               cy hh ohh (gate, één per stem), acc_in (gate: losse slagen
//               met accent)
//           uit out_l, out_r (audio), step, bar, acc (gate)
// Controls: rhythm, variation, tempo, run, extclock, accent, bass, snare,
//           drums, metal, perc, level

#include "AudioModule.h"
#include "KernelStream.h"
#include "mb/runtime/Registry.h"
#include "mmb_dsp/cr8000.h"
#include <memory>
#include <string_view>

namespace mmb_link {

class Cr8000Module final : public AudioModule {
public:
    static constexpr const char* kTypeId = "tp_mmb_cr8000";
    using Kernel = mmb_dsp::Cr8000;
    explicit Cr8000Module(std::string_view id) : AudioModule(kTypeId, id) {}

    AudioPort outputPort(std::string_view portId) const override {
        if (portId == "out_l") return {&stream_, 0, true};
        if (portId == "out_r") return {&stream_, 1, true};
        return {};
    }
    AudioPort inputPort(std::string_view) const override { return {}; }
    PortKind outputPortKind(std::string_view portId) const override {
        if (portId == "out_l" || portId == "out_r") return PortKind::Audio;
        if (portId == "step" || portId == "bar" || portId == "acc") return PortKind::Gate;
        return PortKind::None;
    }
    PortKind inputPortKind(std::string_view portId) const override {
        if (portId == "start" || portId == "clock" || portId == "reset" || portId == "acc_in") return PortKind::Gate;
        return voiceOf(portId) >= 0 ? PortKind::Gate : PortKind::None;
    }
    float readCvPort(std::string_view portId) const override {
        if (portId == "step") return stream_.cvOut(Kernel::StepOut);
        if (portId == "bar") return stream_.cvOut(Kernel::BarOut);
        if (portId == "acc") return stream_.cvOut(Kernel::AccentOut);
        return 0.0f;
    }
    void writeCvPort(std::string_view portId, float value) override {
        if (portId == "start") stream_.cv(Kernel::StartIn, value);
        else if (portId == "clock") stream_.cv(Kernel::ClockIn, value);
        else if (portId == "reset") stream_.cv(Kernel::ResetIn, value);
        else if (portId == "acc_in") stream_.cv(Kernel::AccIn, value);
        else if (const int v = voiceOf(portId); v >= 0) stream_.cv(Kernel::TrigIn + v, value);
    }
    void setControl(std::string_view controlId, mb::runtime::ControlValue value) override {
        float number;
        if (const auto* f = std::get_if<float>(&value)) number = *f;
        else if (const auto* i = std::get_if<std::int32_t>(&value)) number = static_cast<float>(*i);
        else if (const auto* b = std::get_if<bool>(&value)) number = *b ? 1.0f : 0.0f;
        else return;
        if (controlId == "rhythm") stream_.control(Kernel::Rhythm, number);
        else if (controlId == "variation") stream_.control(Kernel::Variation, number);
        else if (controlId == "tempo") stream_.control(Kernel::Tempo, number);
        else if (controlId == "run") stream_.control(Kernel::Run, number);
        else if (controlId == "extclock") stream_.control(Kernel::ExtClock, number);
        else if (controlId == "accent") stream_.control(Kernel::Accent, number);
        else if (controlId == "bass") stream_.control(Kernel::Bass, number);
        else if (controlId == "snare") stream_.control(Kernel::Snare, number);
        else if (controlId == "drums") stream_.control(Kernel::Drums, number);
        else if (controlId == "metal") stream_.control(Kernel::Metal, number);
        else if (controlId == "perc") stream_.control(Kernel::Perc, number);
        else if (controlId == "level") stream_.control(Kernel::Level, number);
    }
    void onRetire() override { stream_.active(false); }
    void onReuse() override { stream_.active(true); }
    static void registerFactory() {
        auto& registry = mb::runtime::Registry::global();
        if (registry.has(kTypeId)) return;
        registry.register_(kTypeId, [](std::string_view id) -> std::unique_ptr<mb::runtime::Module> {
            return std::make_unique<Cr8000Module>(id);
        });
    }

private:
    /** Stemnummer bij een gate-ingang, of -1. Volgorde als Kernel::Voice.
     *  Voluit geschreven: tools/contract_dump.py leest de poortnamen uit `portId == "..."`. */
    static int voiceOf(std::string_view portId) {
        if (portId == "bd") return Kernel::BD;
        if (portId == "sd") return Kernel::SD;
        if (portId == "lt") return Kernel::LT;
        if (portId == "ht") return Kernel::HT;
        if (portId == "lc") return Kernel::LC;
        if (portId == "mc") return Kernel::MC;
        if (portId == "hc") return Kernel::HC;
        if (portId == "cb") return Kernel::CB;
        if (portId == "cl") return Kernel::CL;
        if (portId == "hcp") return Kernel::HCP;
        if (portId == "rs") return Kernel::RS;
        if (portId == "cy") return Kernel::CY;
        if (portId == "hh") return Kernel::HH;
        if (portId == "ohh") return Kernel::OHH;
        return -1;
    }
    mutable KernelStream<Kernel, 0, 2> stream_;
};

}  // namespace mmb_link
