#pragma once
// CZ: een stem met phase distortion, naar de Casio CZ-101 (1984), mono.
//
// De CZ heeft geen filter. Hij leest een sinustabel uit met een fase die niet
// gelijkmatig loopt: eerst snel, dan traag. Hoe schever de fase, hoe meer
// boventonen; de knop DCW ("wave") doet dus wat op een analoge synth de
// cutoff doet, en heeft net als daar een eigen envelope. Acht golfvormen:
// zaag, blok, puls, dubbele sinus, zaag-puls en drie resonanties (een snelle
// sinus die elke periode opnieuw begint, onder een venster in de vorm van een
// zaag, een driehoek of een trapezium).
//
// Twee lijnen zoals op de CZ: lijn 2 heeft een eigen golfvorm en is te
// verstemmen; Ring vermenigvuldigt de twee.
//
// Wat hier anders is dan het apparaat: de envelopes zijn ADSR's in plaats van
// de acht stappen van de CZ, en beide lijnen delen de envelopes. De
// fasevormen volgen het gepubliceerde principe (octrooi US 4,658,691); ze
// zijn niet tegen een CZ geijkt. De stem rekent op twee keer de
// samplefrequentie, en de fase mag nooit sneller dan in vier samples door een
// knik: dat houdt de spiegeltonen laag.
//
// Header-only; gedeeld door Teensy (CzModule.h) en browser (cz_wasm.cc).
#include "oversample.h"

namespace mmb_dsp {

class Cz {
public:
    enum Control {
        Wave1, Wave2, Dcw, EnvAmt, WAttack, WDecay, WSustain, WRelease,
        Attack, Decay, Sustain, Release, Interval, Fine, Mix, Ring, KeyFollow, Level, kControls
    };
    enum CvIn { Voct, Gate, DcwCv, kCvIns };
    enum CvOut { WEnv, kCvOuts };
    static constexpr float kDefaults[kControls] = {
        0, 0, 0.15f, 0.7f, 0.0f, 0.45f, 0.2f, 0.4f,
        0.0f, 0.5f, 0.8f, 0.4f, 0, 0.12f, 0.5f, 0, 0.3f, 0.8f,
    };

    void Init(float sampleRate) {
        *this = Cz();
        sampleRate_ = finiteClamp(sampleRate, 8000, 192000, 44100);
        if (!tableReady_) {
            for (int i = 0; i <= kTable; ++i) cosTable_[i] = static_cast<float>(std::cos(2 * 3.14159265358979 * i / kTable));
            // Halfbandfilter voor het terugbrengen naar de samplefrequentie.
            const double beta = 7.0, centre = (kTaps - 1) / 2.0;
            double sum = 0, taps[kTaps];
            for (int n = 0; n < kTaps; ++n) {
                const double t = n - centre;
                const double sinc = t == 0 ? 0.5 : std::sin(3.14159265358979 * 0.5 * t) / (3.14159265358979 * t);
                const double r = t / (centre + 1);
                taps[n] = sinc * bessel0(beta * std::sqrt(1 - r * r));
                sum += taps[n];
            }
            for (int n = 0; n < kTaps; ++n) taps_[n] = static_cast<float>(taps[n] / sum);
            tableReady_ = true;
        }
        dcCoefficient_ = 1 - 2 * 3.14159265f * 10 / sampleRate_;
        for (int c = 0; c < kControls; ++c) setControl(c, kDefaults[c]);
    }

    void setControl(int control, float value) {
        switch (control) {
            case Wave1: wave_[0] = static_cast<int>(finiteClamp(value, 0, 7, 0) + 0.5f); break;
            case Wave2: wave_[1] = static_cast<int>(finiteClamp(value, 0, 7, 0) + 0.5f); break;
            case Dcw: dcw_ = finiteClamp(value, 0, 1, 0.15f); break;
            case EnvAmt: envAmt_ = finiteClamp(value, -1, 1, 0.7f); break;
            case WAttack: wave_env_.attack = rate(value); break;
            case WDecay: wave_env_.decay = fall(value); break;
            case WSustain: wave_env_.sustain = finiteClamp(value, 0, 1, 0.2f); break;
            case WRelease: wave_env_.release = fall(value); break;
            case Attack: amp_env_.attack = rate(value); break;
            case Decay: amp_env_.decay = fall(value); break;
            case Sustain: amp_env_.sustain = finiteClamp(value, 0, 1, 0.8f); break;
            case Release: amp_env_.release = fall(value); break;
            case Interval: interval_ = static_cast<float>(static_cast<int>(std::floor(finiteClamp(value, -12, 12, 0) + 0.5f))); break;
            case Fine: fine_ = finiteClamp(value, 0, 1, 0.12f); break;
            case Mix: mix_ = finiteClamp(value, 0, 1, 0.5f); break;
            case Ring: ring_ = value >= 0.5f; break;
            case KeyFollow: keyFollow_ = finiteClamp(value, 0, 1, 0.3f); break;
            case Level: level_ = finiteClamp(value, 0, 1, 0.8f); break;
            default: break;
        }
    }

    void setCv(int input, float value) {
        if (input == Voct) { voct_ = finiteClamp(value, -5, 5, 0); return; }
        if (input == DcwCv) { dcwCv_ = finiteClamp(value, -1, 1, 0); return; }
        if (input != Gate) return;
        const bool high = value >= 0.5f;
        if (high && !gate_) {
            if (amp_env_.stage == Envelope::Idle) { phase_[0] = phase_[1] = 0; }
            amp_env_.stage = wave_env_.stage = Envelope::Rise;
        } else if (!high && gate_) {
            if (amp_env_.stage != Envelope::Idle) amp_env_.stage = Envelope::Fall;
            if (wave_env_.stage != Envelope::Idle) wave_env_.stage = Envelope::Fall;
        }
        gate_ = high;
    }
    float cvOut(int output) const { return output == WEnv ? wave_env_.level : 0; }

    void Process(const float* const*, float* const* out, int frames) {
        const float over = 2 * sampleRate_;
        const float hz = 261.6256f * std::exp2(voct_);
        float inc[2] = {hz / over, hz * std::exp2((interval_ + fine_ * 0.5f) * (1 / 12.0f)) / over};
        for (float& i : inc) if (i > 0.2f) i = 0.2f;
        // Key follow: hoge noten krijgen minder boventonen, zoals op de CZ.
        float follow = voct_ * 0.25f;
        follow = 1 - keyFollow_ * (follow < 0 ? 0 : follow > 1 ? 1 : follow);
        for (int frame = 0; frame < frames; ++frame) {
            const float amp = amp_env_.step();
            const float wenv = wave_env_.step();
            if (amp_env_.stage == Envelope::Idle) {
                wave_env_.stage = Envelope::Idle; wave_env_.level = 0;
                const float y = -dcIn_ + dcCoefficient_ * dcOut_;
                dcIn_ = 0; dcOut_ = y;
                push(0); push(0);
                out[0][frame] = y * level_;
                continue;
            }
            float target = (dcw_ + envAmt_ * wenv + dcwCv_) * follow;
            target = target < 0 ? 0 : target > 1 ? 1 : target;
            float sample = 0;
            for (int half = 0; half < 2; ++half) {
                depth_ += (target - depth_) * 0.02f;
                float line[2];
                for (int l = 0; l < 2; ++l) {
                    phase_[l] += inc[l];
                    if (phase_[l] >= 1) phase_[l] -= 1;
                    line[l] = shape(wave_[l], phase_[l], depth_, inc[l]);
                }
                const float second = ring_ ? line[0] * line[1] : line[1];
                push(line[0] * (1 - mix_) + second * mix_);
                if (half == 1) sample = decimate();
            }
            const float x = sample * amp * 0.5f;
            const float y = x - dcIn_ + dcCoefficient_ * dcOut_;
            dcIn_ = x; dcOut_ = y;
            out[0][frame] = y * level_;
        }
    }

    /** Eén golfvorm op fase 0..1 met diepte 0..1; `inc` is de fasestap per (oversampled) sample. */
    static float shape(int wave, float phase, float depth, float inc) {
        const float narrow = 4 * inc;                       // smalste stuk waarin de fase mag versnellen
        switch (wave) {
            default:
            case 0: {                                        // zaag: de knik schuift naar voren
                float knee = 0.5f - 0.49f * depth;
                if (knee < narrow) knee = narrow;
                const float p = phase < knee ? 0.5f * phase / knee : 0.5f + 0.5f * (phase - knee) / (1 - knee);
                return -cosine(p);
            }
            case 1: {                                        // blok: elke helft een halve sinus, steeds sneller klaar
                const int half = phase < 0.5f ? 0 : 1;
                const float x = (phase - 0.5f * half) * 2;
                float width = 1 - depth;
                if (width < 2 * narrow) width = 2 * narrow;
                const float q = x < width ? x / width : 1;
                return -cosine(0.5f * (half + q));
            }
            case 2: {                                        // puls: de hele sinus in het begin van de periode
                float width = 1 - 0.94f * depth;
                if (width < 2 * narrow) width = 2 * narrow;
                return phase < width ? -cosine(phase / width) : -1;
            }
            case 3: {                                        // dubbele sinus: een tweede periode in de staart
                if (depth < 0.002f) return -cosine(phase);
                float tail = 0.5f * depth;
                if (tail < narrow) tail = narrow;
                const float split = 1 - tail;
                return phase < split ? -cosine(phase / split) : -cosine((phase - split) / tail);
            }
            case 4: {                                        // zaag-puls: eerste helft gewoon, tweede helft versneld
                if (phase < 0.5f) return -cosine(phase);
                const float x = (phase - 0.5f) * 2;
                float width = 1 - depth;
                if (width < 2 * narrow) width = 2 * narrow;
                return -cosine(0.5f + 0.5f * (x < width ? x / width : 1));
            }
            case 5: case 6: case 7: {                        // resonantie: een snelle sinus onder een venster
                float ratio = 1 + depth * 15;
                const float top = 0.16f / (inc > 1e-6f ? inc : 1e-6f);   // de snelle sinus blijft onder ~14 kHz
                if (ratio > top) ratio = top;
                const float window = wave == 5 ? 1 - phase
                                   : wave == 6 ? (phase < 0.5f ? 2 * phase : 2 * (1 - phase))
                                   : (phase < 0.5f ? 1 : 2 * (1 - phase));
                return window * (1 - cosine(phase * ratio)) - 0.5f;
            }
        }
    }

private:
    static constexpr int kTable = 1024;
    static constexpr int kTaps = 31;

    struct Envelope {
        enum Stage { Idle, Rise, Hold, Fall };
        Stage stage = Idle;
        float level = 0, attack = 1, decay = 0.001f, sustain = 1, release = 0.001f;
        float step() {
            switch (stage) {
                case Rise: level += attack; if (level >= 1) { level = 1; stage = Hold; } break;
                case Hold: level += (sustain - level) * decay; break;
                case Fall: level -= level * release + 1e-6f; if (level <= 1e-4f) { level = 0; stage = Idle; } break;
                default: level = 0; break;
            }
            return level;
        }
    };

    /** Knop 0..1 naar 1 ms .. 8 s. */
    float seconds(float knob) const { return 0.001f * std::pow(8000.0f, finiteClamp(knob, 0, 1, 0.3f)); }
    float rate(float knob) const { return 1 / (seconds(knob) * sampleRate_); }                 // lineair omhoog
    float fall(float knob) const { return 1 - std::exp(-4 / (seconds(knob) * sampleRate_)); }  // exponentieel omlaag

    static float cosine(float phase) {
        phase -= static_cast<int>(phase);
        const float position = phase * kTable;
        const int index = static_cast<int>(position);
        const float a = cosTable_[index];
        return a + (cosTable_[index + 1] - a) * (position - index);
    }
    static double bessel0(double x) {
        double sum = 1, term = 1;
        for (int k = 1; k < 30; ++k) { term *= (x / (2 * k)) * (x / (2 * k)); sum += term; }
        return sum;
    }
    void push(float value) {
        index_ = index_ == 0 ? kTaps - 1 : index_ - 1;
        history_[index_] = value;
        history_[index_ + kTaps] = value;
    }
    float decimate() const {
        const float* h = history_ + index_;
        float sum = 0;
        for (int k = 0; k < kTaps; ++k) sum += taps_[k] * h[k];
        return sum;
    }

    static inline float cosTable_[kTable + 1];
    static inline float taps_[kTaps];
    static inline bool tableReady_ = false;

    float sampleRate_ = 44100;
    int wave_[2] = {0, 0};
    float dcw_ = 0.15f, envAmt_ = 0.7f, interval_ = 0, fine_ = 0.12f, mix_ = 0.5f, keyFollow_ = 0.3f, level_ = 0.8f;
    bool ring_ = false, gate_ = false;
    Envelope wave_env_, amp_env_;
    float voct_ = 0, dcwCv_ = 0, depth_ = 0;
    float phase_[2] = {0, 0};
    float history_[2 * kTaps] = {};
    int index_ = 0;
    float dcIn_ = 0, dcOut_ = 0, dcCoefficient_ = 0.9986f;
};

}  // namespace mmb_dsp
