#pragma once
// PITCH: toonhoogtevolger. Audio erin, V/Oct en gate eruit.
//
// Voor één stem tegelijk: zang, fluit, een gitaar- of bassnaar. De volger
// zoekt de periode van het signaal met de YIN-methode (De Cheveigné en
// Kawahara, 2002): voor elke mogelijke periode het verschil tussen het
// signaal en hetzelfde signaal een periode later, genormeerd op het
// gemiddelde tot dan toe; de eerste diepe kuil is de periode. Het rekenwerk
// is over de blokken verdeeld. Het signaal wordt eerst gefilterd en
// uitgedund: stand Low volgt 28 tot 780 Hz (bas), stand High 58 tot 1570 Hz.
// Een toon boven het bereik komt een octaaf te laag uit, eronder geeft geen
// gate.
//
// De volger heeft een venster nodig en loopt dus achter: 35 tot 55 ms in
// High en 70 tot 100 ms in Low (gemeten op de kern, tot de gate opengaat).
// Een akkoord of ruis geeft geen toon; dan blijft de laatste toonhoogte
// staan en gaat de gate uit.
//
// De uitgang Thru geeft de ingang ongewijzigd door, om de bron ook te
// kunnen horen of verder te bewerken.
//
// Header-only; gedeeld door Teensy (PitchFollowModule.h) en browser
// (pitch_wasm.cc).
#include "oversample.h"

namespace mmb_dsp {

class PitchFollow {
public:
    enum Control { Range, Sens, Glide, Octave, kControls };
    enum CvIn { kCvIns };
    enum CvOut { VoctOut, GateOut, EnvOut, kCvOuts };
    static constexpr float kDefaults[kControls] = {1, 0.5f, 0.2f, 0};

    void Init(float sampleRate) {
        *this = PitchFollow();
        sampleRate_ = finiteClamp(sampleRate, 8000, 192000, 44100);
        prepare();
    }
    void setControl(int control, float value) {
        switch (control) {
            case Range: { const int r = value >= 0.5f ? 1 : 0; if (r != range_) { range_ = r; prepare(); } break; }
            case Sens: sens_ = finiteClamp(value, 0, 1, 0.5f); break;
            case Glide: glide_ = finiteClamp(value, 0, 1, 0.2f); break;
            case Octave: octave_ = static_cast<float>(static_cast<int>(std::floor(finiteClamp(value, -2, 2, 0) + 0.5f))); break;
            default: break;
        }
    }
    void setCv(int, float) {}
    float cvOut(int output) const {
        if (output == VoctOut) return smoothed_ + octave_;
        if (output == GateOut) return gate_ ? 1.0f : 0.0f;
        if (output == EnvOut) return envelope_ > 1 ? 1 : envelope_;
        return 0;
    }

    void Process(const float* const* in, float* const* out, int frames) {
        // Drempel: Sens 0 = -20 dB, Sens 1 = -60 dB.
        const float threshold = std::pow(10.0f, -(20 + 40 * sens_) / 20.0f);
        for (int frame = 0; frame < frames; ++frame) {
            const float x = in[0] ? finiteClamp(in[0][frame], -4, 4, 0) : 0.0f;
            out[0][frame] = x;                              // Thru: de ingang ongewijzigd door
            const float magnitude = x < 0 ? -x : x;
            envelope_ += (magnitude - envelope_) * (magnitude > envelope_ ? attack_ : release_);
            // Twee keer een eenpolig laagdoorlaatfilter, dan uitdunnen.
            low1_ += (x - low1_) * lowpass_;
            low2_ += (low1_ - low2_) * lowpass_;
            if (++skip_ >= factor_) {
                skip_ = 0;
                ring_[write_] = low2_;
                write_ = (write_ + 1) % kRing;
                ++fresh_;
            }
        }
        // Signaal weg: gate uit, toon blijft staan.
        const float loud = envelope_ * 1.5f;                // gemiddelde van |x| naar ongeveer de top
        if (loud < threshold * 0.7f) { gate_ = false; stable_ = 0; }
        analyse(loud >= threshold);
        // Glide: 0 = meteen, 1 = ongeveer 300 ms.
        const float coefficient = glide_ <= 0.001f ? 1 : 1 - std::exp(-frames / (0.3f * glide_ * glide_ * sampleRate_ + 1));
        smoothed_ += (target_ - smoothed_) * coefficient;
    }

private:
    static constexpr int kWindow = 400;                     // samples (uitgedund) waarover vergeleken wordt
    static constexpr int kMaxLag = 400;
    static constexpr int kMinLag = 14;
    static constexpr int kRing = 1024;                      // >= kWindow + kMaxLag
    static constexpr int kLagsPerBlock = 20;

    void prepare() {
        factor_ = range_ ? 2 : 4;
        const float decimated = sampleRate_ / factor_;
        lowpass_ = 1 - std::exp(-2 * 3.14159265f * (0.2f * decimated) / sampleRate_);
        attack_ = 1 - std::exp(-1 / (0.002f * sampleRate_));
        release_ = 1 - std::exp(-1 / (0.03f * sampleRate_));
        lag_ = 0; fresh_ = 0; running_ = false;
    }

    /** Een stukje van de analyse per blok; bij de laatste periode de uitkomst. */
    void analyse(bool loudEnough) {
        if (!running_) {
            if (fresh_ < kWindow / 2) return;               // om de halve vensterlengte een nieuwe meting
            fresh_ = 0;
            // Momentopname: de laatste kWindow + kMaxLag samples, oudste eerst.
            int read = (write_ + kRing - (kWindow + kMaxLag)) % kRing;
            for (int i = 0; i < kWindow + kMaxLag; ++i) { snapshot_[i] = ring_[read]; read = (read + 1) % kRing; }
            running_ = true; lag_ = 1; sum_ = 0; best_ = -1; bestValue_ = 1e9f; found_ = false;
            difference_[0] = 1;
        }
        for (int n = 0; n < kLagsPerBlock && lag_ <= kMaxLag; ++n, ++lag_) {
            float d = 0;
            const float* a = snapshot_;
            const float* b = snapshot_ + lag_;
            for (int j = 0; j < kWindow; ++j) { const float e = a[j] - b[j]; d += e * e; }
            sum_ += d;
            const float normalised = sum_ > 1e-12f ? d * lag_ / sum_ : 1;
            difference_[lag_] = normalised;
            if (lag_ < kMinLag || found_) continue;
            // De eerste kuil onder de drempel: doorlopen tot hij weer stijgt.
            if (best_ >= 0 && normalised > bestValue_) { found_ = true; continue; }
            if (normalised < 0.15f && normalised < bestValue_) { best_ = lag_; bestValue_ = normalised; }
        }
        if (lag_ <= kMaxLag && !found_) return;
        running_ = false;
        if (best_ < 0 || !loudEnough || best_ >= kMaxLag) { stable_ = 0; if (!loudEnough) gate_ = false; return; }
        // Parabool door de kuil voor een fractie van een sample.
        const float left = difference_[best_ - 1], mid = difference_[best_], right = difference_[best_ + 1];
        const float curve = left - 2 * mid + right;
        const float shift = curve > 1e-9f ? 0.5f * (left - right) / curve : 0;
        const float period = (best_ + (shift < -1 ? -1 : shift > 1 ? 1 : shift)) * factor_;
        const float voct = std::log2(sampleRate_ / period / 261.6256f);
        // Twee metingen na elkaar binnen een halve toon: dan is het een toon.
        const float jump = voct - last_;
        last_ = voct;
        if (jump > -0.045f && jump < 0.045f) ++stable_; else stable_ = 1;
        if (stable_ >= 2 || gate_) target_ = voct;
        if (stable_ >= 2) {
            if (!gate_) smoothed_ = voct;                   // een nieuwe noot begint op de toon, niet met een glijder
            gate_ = true;
        }
    }

    float sampleRate_ = 44100;
    int range_ = 1, factor_ = 2;
    float sens_ = 0.5f, glide_ = 0.2f, octave_ = 0;
    float lowpass_ = 0.3f, attack_ = 0.01f, release_ = 0.001f;
    float envelope_ = 0, low1_ = 0, low2_ = 0;
    int skip_ = 0, write_ = 0, fresh_ = 0;
    float ring_[kRing] = {};
    float snapshot_[kWindow + kMaxLag + 1] = {};
    float difference_[kMaxLag + 2] = {};
    bool running_ = false, found_ = false, gate_ = false;
    int lag_ = 0, best_ = -1, stable_ = 0;
    float sum_ = 0, bestValue_ = 1e9f;
    float target_ = 0, smoothed_ = 0, last_ = 0;
};

}  // namespace mmb_dsp
