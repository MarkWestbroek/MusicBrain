#pragma once
// CRUSH: bitcrusher en sample-rate-reducer, mono.
//
// Twee bewerkingen na elkaar, zoals een vroege sampler ze ongewild deed:
// Rate houdt elk sample een tijdje vast (een lagere samplefrequentie, zonder
// filter ervoor of erna, dus met spiegeltonen), Bits rondt de waarde af op
// een grover raster. De spiegeltonen zijn hier het effect. Smooth trekt een
// lijn tussen de vastgehouden samples in plaats van een trap.
//
// Header-only; gedeeld door Teensy (CrushModule.h) en browser (crush_wasm.cc).
#include "oversample.h"

namespace mmb_dsp {

class Crush {
public:
    enum Control { Rate, Bits, Smooth, Mix, Level, kControls };
    enum CvIn { RateCv, BitsCv, kCvIns };
    enum CvOut { kCvOuts };
    static constexpr float kDefaults[kControls] = {0.55f, 8, 0, 1, 0.8f};

    void Init(float sampleRate) {
        *this = Crush();
        sampleRate_ = finiteClamp(sampleRate, 8000, 192000, 44100);
    }
    void setControl(int control, float value) {
        switch (control) {
            case Rate: rate_ = finiteClamp(value, 0, 1, 0.55f); break;
            case Bits: bits_ = finiteClamp(value, 1, 16, 8); break;
            case Smooth: smooth_ = value >= 0.5f; break;
            case Mix: mix_ = finiteClamp(value, 0, 1, 1); break;
            case Level: level_ = finiteClamp(value, 0, 1, 0.8f); break;
            default: break;
        }
    }
    void setCv(int input, float value) {
        if (input == RateCv) rateCv_ = finiteClamp(value, -1, 1, 0);
        else if (input == BitsCv) bitsCv_ = finiteClamp(value, -1, 1, 0);
    }
    float cvOut(int) const { return 0; }

    /** De samplefrequentie bij een stand van Rate: 0 = 250 Hz, 1 = de volle frequentie. */
    static float rateHz(float knob, float sampleRate) {
        const float hz = 250.0f * std::pow(sampleRate / 250.0f, knob < 0 ? 0 : knob > 1 ? 1 : knob);
        return hz > sampleRate ? sampleRate : hz;
    }

    void Process(const float* const* in, float* const* out, int frames) {
        const float step = rateHz(rate_ + rateCv_, sampleRate_) / sampleRate_;     // 0..1 nieuwe samples per sample
        float bits = bits_ + bitsCv_ * 8;
        bits = bits < 1 ? 1 : bits > 16 ? 16 : bits;
        const float levels = std::exp2(bits - 1);                                  // stappen per helft
        const bool full = step >= 0.9999f;
        for (int frame = 0; frame < frames; ++frame) {
            const float x = in[0] ? in[0][frame] : 0.0f;
            phase_ += step;
            if (full || phase_ >= 1) {
                if (!full) phase_ -= 1; else phase_ = 0;
                previous_ = held_;
                float q = x < -1 ? -1 : x > 1 ? 1 : x;
                if (bits < 15.99f) q = std::floor(q * levels + 0.5f) / levels;
                held_ = q;
            }
            const float y = smooth_ && !full ? previous_ + (held_ - previous_) * phase_ : held_;
            out[0][frame] = (x + (y - x) * mix_) * level_;
        }
    }

private:
    float sampleRate_ = 44100;
    float rate_ = 0.55f, bits_ = 8, mix_ = 1, level_ = 0.8f, rateCv_ = 0, bitsCv_ = 0;
    bool smooth_ = false;
    float phase_ = 0, held_ = 0, previous_ = 0;
};

}  // namespace mmb_dsp
