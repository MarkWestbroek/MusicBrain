#pragma once
// AY: de geluidschip AY-3-8910 (General Instrument, 1978), ook als YM2149 in
// de Atari ST; de klank van de ZX Spectrum 128, de Amstrad CPC en de MSX.
//
// Drie kanalen (A, B, C), elk een blokgolf. Eén ruisgenerator en één
// envelope-generator, die elk kanaal apart kan gebruiken. Per kanaal kies je
// toon aan/uit, ruis aan/uit en het volume: een vast niveau van 0 tot 15, of
// de envelope. Het volume loopt logaritmisch, ongeveer 3 dB per stap.
//
// Wat de chip zijn karakter geeft, zit er hier ook in:
//  - de toonhoogte komt van een deler van 12 bits op de klok van de chip, en
//    is dus niet elke frequentie: hoge noten klinken iets vals, en welke
//    noten dat zijn hangt af van de klok (Spectrum 1,7734 MHz, CPC 1 MHz,
//    ST 2 MHz);
//  - de envelope heeft acht vaste vormen en geen eigen volume. Snel genoeg
//    gezet wordt hij zelf een golfvorm: de "buzzer"-bas van de ST. In de
//    stand Buzz volgt de envelope de toonhoogte van kanaal A;
//  - de ruis is een schuifregister van 17 bits.
//
// Een tracker op zo'n computer maakte het verloop van een noot in software,
// door het volume in stappen te laten zakken. Decay doet dat hier.
//
// De code is eigen, naar het gegevensblad van de AY-3-8910. De blokgolven
// zijn met polyBLEP gemaakt in plaats van op de klok van de chip; de
// envelope en de ruis lopen op de samplefrequentie mee. Niet tegen een
// echte chip gemeten.
//
// Header-only; gedeeld door Teensy (AyModule.h) en browser (ay_wasm.cc).
#include "oversample.h"

namespace mmb_dsp {

class Ay {
public:
    static constexpr int kChannels = 3;
    enum Control {
        Clock,
        LevelA, ToneA, NoiseA, EnvA,
        LevelB, ToneB, NoiseB, EnvB,
        LevelC, ToneC, NoiseC, EnvC,
        Noise, EnvShape, EnvRate, EnvMode, EnvOct, Decay, Spread, Level, kControls
    };
    enum CvIn { VoctA, GateA, VoctB, GateB, VoctC, GateC, NoiseCv, EnvCv, kCvIns };
    enum CvOut { kCvOuts };
    static constexpr float kDefaults[kControls] = {
        0,
        13, 1, 0, 0,
        13, 1, 0, 0,
        13, 1, 0, 0,
        8, 0, 0.5f, 0, 0, 0.35f, 0.6f, 0.8f,
    };

    void Init(float sampleRate) {
        *this = Ay();
        sampleRate_ = finiteClamp(sampleRate, 8000, 192000, 44100);
        dcCoefficient_ = 1 - 2 * 3.14159265f * 12 / sampleRate_;
        for (int c = 0; c < kControls; ++c) setControl(c, kDefaults[c]);
    }

    void setControl(int control, float value) {
        if (control >= LevelA && control <= EnvC) {
            Channel& ch = channel_[(control - LevelA) / 4];
            switch ((control - LevelA) % 4) {
                case 0: ch.level = whole(value, 0, 15, 13); break;
                case 1: ch.tone = value >= 0.5f; break;
                case 2: ch.noise = value >= 0.5f; break;
                default: ch.env = value >= 0.5f; break;
            }
            return;
        }
        switch (control) {
            case Clock: clock_ = whole(value, 0, 2, 0); break;
            case Noise: noise_ = finiteClamp(value, 1, 31, 8); break;
            case EnvShape: shape_ = whole(value, 0, 7, 0); break;
            case EnvRate: envRate_ = finiteClamp(value, 0, 1, 0.5f); break;
            case EnvMode: buzz_ = value >= 0.5f; break;
            case EnvOct: envOct_ = whole(value, 0, 4, 0); break;
            case Decay: decay_ = finiteClamp(value, 0, 1, 0.35f); break;
            case Spread: spread_ = finiteClamp(value, 0, 1, 0.6f); break;
            case Level: level_ = finiteClamp(value, 0, 1, 0.8f); break;
            default: break;
        }
    }

    void setCv(int input, float value) {
        if (input == NoiseCv) { noiseCv_ = finiteClamp(value, -1, 1, 0); return; }
        if (input == EnvCv) { envCv_ = finiteClamp(value, -1, 1, 0); return; }
        if (input < 0 || input > GateC) return;
        Channel& ch = channel_[input / 2];
        if ((input & 1) == 0) { ch.voct = finiteClamp(value, -5, 5, 0); return; }
        const bool high = value >= 0.5f;
        if (high && !ch.gate) {
            ch.age = 0;
            if (ch.env) envPosition_ = 0;          // de envelope begint opnieuw, zoals bij een schrijf naar R13
        }
        ch.gate = high;
    }
    float cvOut(int) const { return 0; }

    /** De klok van de chip in Hz bij een stand van Clock. */
    static float clockHz(int clock) { return clock == 1 ? 1000000.0f : clock == 2 ? 2000000.0f : 1773400.0f; }
    /** De toon die de chip echt maakt voor een gevraagde frequentie (deler van 12 bits). */
    static float toneHz(float hz, float clock) {
        float period = std::floor(clock / (16 * hz) + 0.5f);
        period = period < 1 ? 1 : period > 4095 ? 4095 : period;
        return clock / (16 * period);
    }
    /** Het niveau van de envelope (0..15) op `position` (in hellingen van 16 stappen). */
    static int envelopeLevel(int shape, float position) {
        const int ramp = static_cast<int>(position);
        const int step = static_cast<int>((position - ramp) * 16) & 15;
        const bool rising = shape >= 4;                       // vormen 12..15 van de chip
        const bool alternate = (shape & 2) != 0, hold = (shape & 1) != 0;
        if (ramp == 0) return rising ? step : 15 - step;
        if (hold) return (rising != alternate) ? 15 : 0;
        const bool up = alternate && (ramp & 1) ? !rising : rising;
        return up ? step : 15 - step;
    }
    /** Niveau 0..15 naar amplitude: ongeveer 3 dB per stap, 0 is stil. */
    static float dac(int level) { return level <= 0 ? 0 : std::exp2((level - 15) * 0.5f); }

    void Process(const float* const*, float* const* out, int frames) {
        const float clock = clockHz(clock_);
        float increment[kChannels];
        for (int c = 0; c < kChannels; ++c) {
            const float hz = toneHz(261.6256f * std::exp2(channel_[c].voct), clock);
            increment[c] = hz / sampleRate_;
            if (increment[c] > 0.45f) increment[c] = 0.45f;
        }
        // Ruis: periode 1..31, de CV telt er tot 15 bij op of af.
        float noisePeriod = std::floor(noise_ + noiseCv_ * 15 + 0.5f);
        noisePeriod = noisePeriod < 1 ? 1 : noisePeriod > 31 ? 31 : noisePeriod;
        const float noiseStep = clock / (16 * noisePeriod) / sampleRate_;
        // Envelope: hellingen per seconde, afgerond op de deler van 16 bits.
        float envHz;
        if (buzz_) envHz = increment[0] * sampleRate_ * std::exp2(-static_cast<float>(envOct_) + envCv_);
        else envHz = 0.1f * std::pow(20000.0f, finiteClamp(envRate_ + envCv_, 0, 1, 0.5f));      // 0,1 Hz .. 2 kHz
        float envPeriod = std::floor(clock / (256 * envHz) + 0.5f);
        envPeriod = envPeriod < 1 ? 1 : envPeriod > 65535 ? 65535 : envPeriod;
        const float envStep = clock / (256 * envPeriod) / sampleRate_;
        // Decay: 15 stappen omlaag in 0,05 .. 4 s; 0 = geen verloop.
        const float stepSamples = decay_ <= 0.001f ? 0 : 0.05f * std::pow(80.0f, decay_) * sampleRate_ / 15;
        const float pan[kChannels] = {-spread_, 0, spread_};

        for (int frame = 0; frame < frames; ++frame) {
            // Ruis: het schuifregister zet zoveel stappen als er in dit sample vallen.
            noisePhase_ += noiseStep;
            if (noisePhase_ >= 1) {
                int steps = static_cast<int>(noisePhase_);
                noisePhase_ -= steps;
                float sum = 0;
                const int count = steps;
                while (steps-- > 0) {
                    lfsr_ = (lfsr_ >> 1) | (((lfsr_ ^ (lfsr_ >> 3)) & 1u) << 16);
                    sum += static_cast<float>(lfsr_ & 1u);
                }
                noiseValue_ = sum / count;
            }
            envPosition_ += envStep;
            if (envPosition_ >= 64) envPosition_ -= 32;          // blijft in dezelfde fase van een wisselende vorm
            const float envAmp = dac(envelopeLevel(shape_, envPosition_));

            float left = 0, right = 0;
            for (int c = 0; c < kChannels; ++c) {
                Channel& ch = channel_[c];
                ch.phase += increment[c];
                if (ch.phase >= 1) ch.phase -= 1;
                if (!ch.gate) continue;
                float amp;
                if (ch.env) amp = envAmp;
                else {
                    int level = ch.level;
                    if (stepSamples > 0) { level -= static_cast<int>(ch.age / stepSamples); ch.age += 1; }
                    amp = dac(level);
                }
                if (amp <= 0) continue;
                float tone = 1;
                if (ch.tone) {
                    tone = ch.phase < 0.5f ? 1.0f : 0.0f;
                    tone += 0.5f * blep(ch.phase, increment[c]);
                    float t = ch.phase - 0.5f; if (t < 0) t += 1;
                    tone -= 0.5f * blep(t, increment[c]);
                }
                const float value = tone * (ch.noise ? noiseValue_ : 1.0f) * amp;
                left += value * 0.5f * (1 - pan[c]);
                right += value * 0.5f * (1 + pan[c]);
            }
            const float yl = left - dcIn_[0] + dcCoefficient_ * dcOut_[0];
            const float yr = right - dcIn_[1] + dcCoefficient_ * dcOut_[1];
            dcIn_[0] = left; dcOut_[0] = yl; dcIn_[1] = right; dcOut_[1] = yr;
            out[0][frame] = yl * level_ * 0.6f;
            out[1][frame] = yr * level_ * 0.6f;
        }
    }

private:
    struct Channel {
        int level = 13;
        bool tone = true, noise = false, env = false, gate = false;
        float voct = 0, phase = 0, age = 0;
    };
    static int whole(float value, float low, float high, float fallback) {
        return static_cast<int>(std::floor(finiteClamp(value, low, high, fallback) + 0.5f));
    }
    static float blep(float t, float dt) {
        if (dt <= 0) return 0;
        if (t < dt) { t /= dt; return t + t - t * t - 1; }
        if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
        return 0;
    }

    float sampleRate_ = 44100;
    Channel channel_[kChannels];
    int clock_ = 0, shape_ = 0, envOct_ = 0;
    float noise_ = 8, envRate_ = 0.5f, decay_ = 0.35f, spread_ = 0.6f, level_ = 0.8f;
    bool buzz_ = false;
    float noiseCv_ = 0, envCv_ = 0;
    float noisePhase_ = 0, noiseValue_ = 0, envPosition_ = 0;
    unsigned lfsr_ = 1;
    float dcIn_[2] = {0, 0}, dcOut_[2] = {0, 0}, dcCoefficient_ = 0.998f;
};

}  // namespace mmb_dsp
