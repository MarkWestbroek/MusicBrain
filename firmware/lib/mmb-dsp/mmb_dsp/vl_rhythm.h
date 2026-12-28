#pragma once
// VL-RHYTHM: de ritmebox van de Casio VL-1 (1981), mono.
//
// Drie klanken uit dezelfde chip als de stem, bij Casio "Po", "Pi" en "Sha":
//   Po  - een blokgolf van ongeveer 780 Hz, 30 perioden lang, die in 15
//         stappen (om de twee perioden) uitsterft: ~38 ms.
//   Pi  - dezelfde stoot op dubbele snelheid: ~1560 Hz, ~19 ms.
//   Sha - ruis uit een schuifregister van 16 bits op 50 kHz, eerst 8 stappen
//         van 5 ms en dan 6 stappen van 20 ms omlaag: 160 ms.
// Tien ritmes (March, Waltz, 4-Beat, Swing, Rock 1, Rock 2, Bossa Nova,
// Samba, Rhumba, Beguine) op een raster van een kwart tel.
//
// Start/stop met de Run-knop of een puls op Start; klok intern (Tempo) of
// extern, een puls per tel, zoals de ritmebox (rhythm_box.h). De drie
// klanken zijn ook los te spelen via de ingangen Po, Pi en Sha, bijvoorbeeld
// vanuit een sequencer of RATCHET.
//
// Bron van de patronen en de klankparameters: de VL1-emulator van PolyValens
// (2006), vrijgegeven onder CC0-1.0 of MIT
// (github.com/linuxmao-org/VL1-emulator). Dat is een emulatie, niet de chip;
// nog niet tegen een echt apparaat geijkt. De code hier is eigen.
//
// Header-only; gedeeld door Teensy (VlRhythmModule.h) en browser
// (vlrhythm_wasm.cc).
#include "oversample.h"
#include <cstdint>

namespace mmb_dsp {

/** Eén ritme: per kwart tel 'P' (po), 'I' (pi), 'S' (sha) of '.' (niets). */
struct VlPattern { const char* name; int steps; const char* row; };
inline constexpr int kVlPatternCount = 10;
inline constexpr VlPattern kVlPatterns[kVlPatternCount] = {
    {"March",      8, "P...S..."},
    {"Waltz",     12, "P...S...S..."},
    {"4-Beat",    16, "P...S...S...S..."},
    {"Swing",      8, "I...S..I"},
    {"Rock 1",    16, "P.I.S.S.P.I.S.I."},
    {"Rock 2",    16, "P.I.S.IPP.P.S.I."},
    {"Bossa Nova", 32, "I.S.S.I.P.S.I.S.P.S.I.P.P.I.S.P."},
    {"Samba",     32, "I.S.I.S.P.P.S.I.S.I.S.I.P.P.P.S."},
    {"Rhumba",    32, "I.SSS.I.S.S.I.S.S.SSI.S.I.S.P.P."},
    {"Beguine",   16, "P.SSS.S.I.S.P.S."},
};

class VlRhythm {
public:
    enum Control { Rhythm, Tempo, Run, ExtClock, Level, kControls };
    enum CvIn { StartIn, ClockIn, ResetIn, PoIn, PiIn, ShaIn, kCvIns };
    enum CvOut { StepOut, BarOut, kCvOuts };
    static constexpr float kDefaults[kControls] = {4, 120, 1, 0, 0.8f};
    static constexpr int kPerBeat = 4;

    void Init(float sampleRate) {
        *this = VlRhythm();
        sampleRate_ = finiteClamp(sampleRate, 8000, 192000, 44100);
        dcCoefficient_ = 1 - 2 * 3.14159265f * 12 / sampleRate_;
        noiseStep_ = 50000.0f / sampleRate_;
    }

    void setControl(int control, float value) {
        switch (control) {
            case Rhythm: {
                const int r = static_cast<int>(finiteClamp(value, 0, kVlPatternCount - 1, 4) + 0.5f);
                if (r != rhythm_) { rhythm_ = r; if (step_ >= kVlPatterns[r].steps) step_ = -1; }
                break;
            }
            case Tempo: bpm_ = finiteClamp(value, 20, 360, 120); break;
            case Run: running_ = value >= 0.5f; restart(); break;
            case ExtClock: { const bool on = value >= 0.5f; if (on != extClock_) haveBeat_ = false; extClock_ = on; break; }
            case Level: level_ = finiteClamp(value, 0, 1, 0.8f); break;
            default: break;
        }
    }

    void setCv(int input, float value) {
        const bool high = value >= 0.5f;
        switch (input) {
            case StartIn: if (high && !high_[StartIn]) { running_ = !running_; restart(); } break;
            case ClockIn: if (high && !high_[ClockIn]) clockEdge_ = true; break;
            case ResetIn: if (high && !high_[ResetIn]) resetEdge_ = true; break;
            case PoIn: if (high && !high_[PoIn]) trigger('P'); break;
            case PiIn: if (high && !high_[PiIn]) trigger('I'); break;
            case ShaIn: if (high && !high_[ShaIn]) trigger('S'); break;
            default: return;
        }
        high_[input] = high;
    }

    float cvOut(int output) const {
        if (output == StepOut) return stepGate_ > 0 ? 1.0f : 0.0f;
        if (output == BarOut) return barGate_ > 0 ? 1.0f : 0.0f;
        return 0;
    }

    int step() const { return step_; }
    bool running() const { return running_; }

    void Process(const float* const*, float* const* out, int frames) {
        if (resetEdge_) { resetEdge_ = false; restart(); }
        const int pulse = static_cast<int>(0.010f * sampleRate_);      // 10 ms gates
        for (int frame = 0; frame < frames; ++frame) {
            if (running_) {
                bool fire = false;
                if (extClock_) {
                    // Externe tel: meet de afstand, verdeel de stappen erover.
                    ++sinceBeat_;
                    if (clockEdge_ && frame == 0) {
                        clockEdge_ = false;
                        if (haveBeat_ && sinceBeat_ < static_cast<double>(sampleRate_) * 4) beatSamples_ = sinceBeat_;
                        else if (!haveBeat_) beatSamples_ = 60.0 * sampleRate_ / bpm_;
                        haveBeat_ = true;
                        sinceBeat_ = 0;
                        if (step_ >= 0) step_ = ((step_ / kPerBeat) + 1) * kPerBeat - 1;
                        stepInBeat_ = 0;
                        fire = true;
                    } else if (beatSamples_ > 0 && stepInBeat_ + 1 < kPerBeat &&
                               sinceBeat_ >= beatSamples_ * (stepInBeat_ + 1) / kPerBeat) {
                        ++stepInBeat_;
                        fire = true;
                    }
                } else {
                    const double stepLength = 60.0 * sampleRate_ / (bpm_ * kPerBeat);
                    if (++sinceStep_ >= stepLength) { sinceStep_ -= stepLength; if (sinceStep_ > stepLength) sinceStep_ = 0; fire = true; }
                }
                if (fire) advance(pulse);
            }
            if (stepGate_ > 0) --stepGate_;
            if (barGate_ > 0) --barGate_;
            const float x = voice() * 0.9f;
            const float y = x - dcIn_ + dcCoefficient_ * dcOut_;
            dcIn_ = x; dcOut_ = y;
            out[0][frame] = y * level_;
        }
        clockEdge_ = false;
    }

private:
    static float blep(float t, float dt) {
        if (t < dt) { t /= dt; return t + t - t * t - 1; }
        if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
        return 0;
    }
    void restart() { step_ = -1; sinceStep_ = 1e9; stepInBeat_ = 0; haveBeat_ = false; }

    void advance(int pulse) {
        const VlPattern& p = kVlPatterns[rhythm_];
        if (++step_ >= p.steps) step_ = 0;
        if (step_ == 0) barGate_ = pulse;
        stepGate_ = pulse;
        const char hit = p.row[step_];
        if (hit != '.') trigger(hit);
    }

    /** Eén klank tegelijk, zoals de chip: een nieuwe slag kapt de vorige af. */
    void trigger(char sound) {
        sound_ = sound;
        time_ = 0;
        phase_ = 0;
        noiseAcc_ = 0;
    }

    int noiseBit() {
        int bit = (shift_ & 0x8000) ? 1 : 0;
        bit ^= (shift_ & 0x4000) ? 1 : 0;
        bit ^= (shift_ & 0x1000) ? 1 : 0;
        bit ^= (shift_ & 0x0008) ? 1 : 0;
        shift_ = ((shift_ << 1) | (bit ? 0u : 1u)) & 0xffffu;
        return (shift_ & 0x8000) ? 1 : 0;
    }

    float voice() {
        if (sound_ == 0) return 0;
        const float seconds = time_ / sampleRate_;
        ++time_;
        if (sound_ == 'S') {
            // 8 niveaus van 5 ms (15..8), dan 6 van 20 ms (7..2), elk 1/15 lager.
            int level;
            if (seconds < 0.040f) level = 15 - static_cast<int>(seconds * 200);
            else if (seconds < 0.160f) level = 7 - static_cast<int>((seconds - 0.040f) * 50);
            else { sound_ = 0; return 0; }
            // Het schuifregister tikt op 50 kHz; per sample het gemiddelde van de bits.
            float sum = 0, weight = 0;
            float span = noiseStep_;
            while (span > 0) {
                if (noiseAcc_ <= 0) { noiseOut_ = noiseBit(); noiseAcc_ += 1; }
                const float part = span < noiseAcc_ ? span : noiseAcc_;
                sum += part * noiseOut_; weight += part;
                noiseAcc_ -= part; span -= part;
            }
            return level * (1 / 15.0f) * (weight > 0 ? sum / weight : 0);
        }
        // Po en Pi: blokgolf (0 of het niveau), twee perioden per niveau.
        const float hz = sound_ == 'I' ? 1560.0f : 780.0f;
        const float increment = hz / sampleRate_;
        const float periods = seconds * hz;
        if (periods >= 30) { sound_ = 0; return 0; }
        const int level = 15 - static_cast<int>(periods * 0.5f);
        float shifted = phase_ + 0.5f;
        if (shifted >= 1) shifted -= 1;
        const float square = (phase_ < 0.5f ? 1.0f : 0.0f) + 0.5f * blep(phase_, increment) - 0.5f * blep(shifted, increment);
        phase_ += increment;
        if (phase_ >= 1) phase_ -= 1;
        return level * (1 / 15.0f) * square;
    }

    float sampleRate_ = 44100, dcCoefficient_ = 0.998f, noiseStep_ = 1.13f;
    float bpm_ = 120, level_ = 0.8f;
    float phase_ = 0, noiseAcc_ = 0, dcIn_ = 0, dcOut_ = 0;
    double sinceStep_ = 1e9, sinceBeat_ = 0, beatSamples_ = 0;
    int rhythm_ = 4, step_ = -1, stepInBeat_ = 0, stepGate_ = 0, barGate_ = 0, noiseOut_ = 0;
    long time_ = 0;
    uint32_t shift_ = 0;
    char sound_ = 0;
    bool running_ = true, extClock_ = false, haveBeat_ = false, clockEdge_ = false, resetEdge_ = false;
    bool high_[kCvIns] = {};
};

}  // namespace mmb_dsp
