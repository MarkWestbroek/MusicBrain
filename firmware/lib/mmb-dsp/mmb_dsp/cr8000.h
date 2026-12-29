#pragma once
// CR-8000: ritmebox naar de Roland CompuRhythm CR-8000 (1981).
//
// Veertien stemmen: BD, SD, lage en hoge tom, lage, midden- en hoge conga,
// koebel, claves, handclap, rimshot, bekken, dichte en open hi-hat. Volgens
// de Service Notes (CR-5000/8000, eerste editie, 8 december 1981) zijn de
// stemmen gebouwd zoals in de TR-808:
//   - BD en SD: elk twee bridged-T-netwerken (de SD met ruis erbij);
//   - toms: bridged-T met diodes, zodat de toon met de sterkte meezakt, plus
//     wat ruis als "galm"; conga's ook bridged-T, de hoge geklemd op diodes;
//   - koebel: twee blokgolven, gehakt door de envelope;
//   - hi-hats en bekken: de som van zes Schmitt-trigger-blokgolven; de
//     rimshot gebruikt er twee van, die bij de aanslag opnieuw starten;
//   - handclap: witte ruis, gemoduleerd met zaagtanden.
// Frequenties, niveaus (aan de uitgang) en uitsterftijden komen uit de
// afregeltabel van die Service Notes (serienummers vanaf 101300). Accent op
// maximum is +12 dB, zoals de tabel aangeeft.
//
// Wat hier eigen invulling is: de filters rond de blokgolven en de ruis (uit
// het schema nog niet overgenomen), de mate van toonzakking bij toms en
// conga's, en de lezing van "decay time" als de tijd tot 10 % van de piek.
// De ritmes zijn eigen patronen in de gangbare stijlen: de patronen van de
// CR-8000 zitten in het ROM van de processor en staan niet in de Service
// Notes. Niet beluisterd naast een echt apparaat.
//
// Bediening zoals rhythm_box.h: ritmekeuze, variatie (A, B, A+B), tempo,
// start/stop, externe klok (een puls per tel), accent en groepsvolumes. Elke
// stem is ook los te spelen via een eigen gate-ingang; de ingang Acc bepaalt
// of zo'n losse slag een accent krijgt.
//
// Header-only; gedeeld door Teensy (Cr8000Module.h) en browser
// (cr8000_wasm.cc).
#include "oversample.h"
#include <cmath>
#include <cstdint>

namespace mmb_dsp {

/** Eén maat: per stem een regel van `steps` tekens ('x' = slag); nullptr = zwijgt.
 *  Volgorde: BD SD LT HT LC MC HC CB CL HCP RS CY HH OHH, dan het accent. */
struct Cr8000Pattern {
    const char* name;
    int steps;      ///< 16 (zestienden) of 12 (triolen in 4/4, of zestienden in 3/4)
    int beats;      ///< tellen per maat
    const char* a[15];
    const char* b[15];
};

#define C8N nullptr
inline const Cr8000Pattern kCr8000Patterns[] = {
    {"Rock 1", 16, 4,
     {"x.......x.x.....", "....x.......x...", C8N, C8N, C8N, C8N, C8N, C8N, C8N, C8N, C8N, C8N, "x.x.x.x.x.x.x.x.", C8N, "x...x...x...x..."},
     {"x..x....x.x.....", "....x.......x...", C8N, C8N, C8N, C8N, C8N, C8N, C8N, C8N, C8N, C8N, "x.x.x.x.x.x.x...", "..............x.", "x...x...x...x..."}},
    {"Rock 2", 16, 4,
     {"x.....x.x.......", "....x.......x...", C8N, C8N, C8N, C8N, C8N, C8N, C8N, "....x.......x...", C8N, C8N, "xxxxxxxxxxxxxxxx", C8N, "x...x...x...x..."},
     {"x.....x.x.x.....", "....x..x....x...", C8N, C8N, C8N, C8N, C8N, C8N, C8N, "....x.......x...", C8N, C8N, "xxxxxxxxxxxxxxxx", C8N, "x...x...x...x..."}},
    {"Rock 3", 16, 4,
     {"x..x..x...x.....", "....x.......x...", C8N, C8N, C8N, C8N, C8N, "x...x...x...x...", C8N, C8N, C8N, "x...............", "..x.x.x.x.x.x.x.", C8N, "x...x...x...x..."},
     {"x..x..x...x.....", "....x.......x...", ".............x.x", "..........xx....", C8N, C8N, C8N, "x...x...x...x...", C8N, C8N, C8N, C8N, "x.x.x.x.x.x.x.x.", C8N, "x...x...x...x..."}},
    {"Disco 1", 16, 4,
     {"x...x...x...x...", "....x.......x...", C8N, C8N, C8N, C8N, C8N, C8N, C8N, "....x.......x...", C8N, C8N, "x...x...x...x...", "..x...x...x...x.", "x...x...x...x..."},
     {"x...x...x...x.x.", "....x.......x...", C8N, C8N, C8N, C8N, C8N, C8N, C8N, "....x.......x...", C8N, C8N, "x...x...x...x...", "..x...x...x...x.", "x...x...x...x..."}},
    {"Disco 2", 16, 4,
     {"x...x...x...x...", "....x.......x...", C8N, C8N, C8N, C8N, C8N, "..x..x....x..x..", C8N, C8N, C8N, C8N, "xx.xxx.xxx.xxx.x", "..x...x...x...x.", "x...x...x...x..."},
     {"x...x...x...x...", "....x.......x...", C8N, C8N, C8N, "......x.......x.", "...x.......x....", "..x..x....x..x..", C8N, C8N, C8N, C8N, "xx.xxx.xxx.xxx.x", "..x...x...x...x.", "x...x...x...x..."}},
    {"Funk", 16, 4,
     {"x..x......x..x..", "....x..x.x..x...", C8N, C8N, C8N, C8N, C8N, C8N, C8N, C8N, C8N, C8N, "x.x.x.x.x.x.x.x.", C8N, "....x.......x..."},
     {"x..x..x...x..x..", "....x..x.x..x..x", C8N, C8N, C8N, C8N, C8N, C8N, C8N, C8N, C8N, C8N, "x.x.x.x.x.x.x...", "..............x.", "....x.......x..."}},
    {"Shuffle", 12, 4,
     {"x.....x.....", "...x.....x..", C8N, C8N, C8N, C8N, C8N, C8N, C8N, C8N, C8N, C8N, "x.xx.xx.xx.x", C8N, "x..x..x..x.."},
     {"x.....x....x", "...x.....x..", C8N, C8N, C8N, C8N, C8N, C8N, C8N, C8N, C8N, C8N, "x.xx.xx.xx.x", C8N, "x..x..x..x.."}},
    {"Slow rock", 12, 4,
     {"x....xx.....", "...x.....x..", C8N, C8N, C8N, C8N, C8N, C8N, C8N, C8N, C8N, "x...........", "xxxxxxxxxxxx", C8N, "x..x..x..x.."},
     {"x....xx...x.", "...x.....x.x", C8N, C8N, C8N, C8N, C8N, C8N, C8N, C8N, C8N, C8N, "xxxxxxxxxxxx", C8N, "x..x..x..x.."}},
    {"Swing", 12, 4,
     {"x.....x.....", C8N, C8N, C8N, C8N, C8N, C8N, C8N, C8N, C8N, C8N, "x..x.xx..x.x", "...x.....x..", C8N, "...x.....x.."},
     {"x.....x.....", C8N, C8N, C8N, C8N, C8N, C8N, C8N, C8N, C8N, "........x...", "x..x.xx..x.x", "...x.....x..", C8N, "...x.....x.."}},
    {"Waltz", 12, 3,
     {"x...........", "....x...x...", C8N, C8N, C8N, C8N, C8N, C8N, C8N, C8N, C8N, "x...........", "....x...x...", C8N, "x..........."},
     {"x.........x.", "....x...x...", C8N, C8N, C8N, C8N, C8N, C8N, C8N, C8N, C8N, C8N, "x...x...x...", C8N, "x..........."}},
    {"Bossa nova", 16, 4,
     {"x..xx..xx..xx..x", C8N, C8N, C8N, C8N, C8N, C8N, C8N, C8N, C8N, "x..x..x...x..x..", C8N, "xxxxxxxxxxxxxxxx", C8N, "x.....x......x.."},
     {"x..xx..xx..xx..x", C8N, C8N, C8N, C8N, C8N, C8N, C8N, C8N, C8N, "x.x..x..x.x..x..", C8N, "xxxxxxxxxxxxxxxx", C8N, "x.....x......x.."}},
    {"Samba", 16, 4,
     {"x..xx..xx..xx..x", C8N, C8N, C8N, "..x...x...x..x..", C8N, "x..x.....x..x...", "x.x..x.x.x..x.x.", C8N, C8N, C8N, C8N, "x.xxx.xxx.xxx.xx", C8N, "x...x...x...x..."},
     {"x..xx..xx..xx..x", C8N, C8N, C8N, "..x...x...x..x..", ".....x.......x..", "x..x.....x..x...", "x.x..x.x.x..x.x.", C8N, C8N, C8N, C8N, "x.xxx.xxx.xxx.xx", C8N, "x...x...x...x..."}},
    {"Mambo", 16, 4,
     {"x.......x.......", C8N, C8N, C8N, "......x.......xx", C8N, "..x.......x.....", "x.x.x.xxx.x.x.xx", "..x.x...x..x..x.", C8N, C8N, C8N, C8N, C8N, "x...x...x...x..."},
     {"x.......x.....x.", C8N, C8N, C8N, "......x.......xx", "....x.......x...", "..x.......x.....", "x.x.x.xxx.x.x.xx", "..x.x...x..x..x.", C8N, C8N, C8N, C8N, C8N, "x...x...x...x..."}},
    {"Cha-cha", 16, 4,
     {"x.......x.......", C8N, C8N, C8N, "............x.x.", "....x...........", C8N, "x...x...x...x...", C8N, C8N, "....x.......x...", C8N, "x.x.x.x.x.x.x.x.", C8N, "x...x...x...x..."},
     {"x.......x.......", C8N, C8N, C8N, "............x.x.", "....x...........", "......xx........", "x...x...x...x...", C8N, C8N, "....x.......x...", C8N, "x.x.x.x.x.x.x.x.", C8N, "x...x...x...x..."}},
    {"Rhumba", 16, 4,
     {"x......xx.......", C8N, C8N, C8N, "......x.......x.", C8N, "..x.......x.....", C8N, "x..x...x..x.x...", C8N, C8N, C8N, "x.x.x.x.x.x.x.x.", C8N, "x..x...x..x.x..."},
     {"x......xx.....x.", C8N, C8N, C8N, "......x.......x.", "............x...", "..x.......x.....", C8N, "x..x...x..x.x...", C8N, C8N, C8N, "x.x.x.x.x.x.x.x.", C8N, "x..x...x..x.x..."}},
    {"Reggae", 16, 4,
     {"........x.......", C8N, C8N, C8N, C8N, C8N, C8N, C8N, C8N, C8N, "........x.......", C8N, "..x...x...x...x.", C8N, "..x...x...x...x."},
     {"........x.......", C8N, "..............x.", "............x...", C8N, C8N, C8N, C8N, C8N, C8N, "........x.......", C8N, "..x...x...x...x.", C8N, "..x...x...x...x."}},
};
#undef C8N
constexpr int kCr8000PatternCount = static_cast<int>(sizeof(kCr8000Patterns) / sizeof(kCr8000Patterns[0]));

class Cr8000 {
public:
    static constexpr int kVoices = 14;
    enum Voice { BD, SD, LT, HT, LC, MC, HC, CB, CL, HCP, RS, CY, HH, OHH };
    enum Control { Rhythm, Variation, Tempo, Run, ExtClock, Accent, Bass, Snare, Drums, Metal, Perc, Level, kControls };
    enum CvIn { StartIn, ClockIn, ResetIn, TrigIn, AccIn = TrigIn + kVoices, kCvIns };
    enum CvOut { StepOut, BarOut, AccentOut, kCvOuts };
    static constexpr float kDefaults[kControls] = {0, 2, 120, 1, 0, 0.5f, 0.8f, 0.8f, 0.8f, 0.7f, 0.7f, 0.8f};

    void Init(float sampleRate) {
        *this = Cr8000();
        sr_ = finiteClamp(sampleRate, 8000, 192000, 44100);
        // Afregeltabel: frequentie (Hz), uitsterftijd (ms, tot 10 %), niveau per netwerk.
        bdH_.set(88, 40, sr_); bdL_.set(57, 100, sr_);
        sdH_.set(333, 10, sr_); sdL_.set(227, 34, sr_);
        lt_.set(106, 200, sr_); ht_.set(152, 150, sr_);
        lc_.set(200, 170, sr_); mc_.set(294, 100, sr_); hc_.set(690, 15, sr_);
        cl_.set(2330, 14, sr_);
        // De zes Schmitt-triggers (CP1..CP6) en de twee van de koebel (TP1, TP2).
        static constexpr float kMetal[6] = {794, 647, 524, 444, 368, 283};
        for (int i = 0; i < 6; ++i) { metalInc_[i] = kMetal[i] / sr_; metalPhase_[i] = 0.137f * static_cast<float>(i); }
        cbInc_[0] = 800 / sr_; cbInc_[1] = 555 / sr_;
        rsInc_[0] = 794 / sr_; rsInc_[1] = 647 / sr_;
        cSd_ = decay(72); cCb_ = decay(36); cHcp_ = decay(90); cRs_ = decay(30);
        cCy_ = decay(380); cHh_ = decay(74); cOhh_ = decay(300); cChoke_ = decay(8);
        cLt_ = decay(200); cHt_ = decay(150); cBurst_ = decay(9);
        hatHp_.set(7000, 0.9f, sr_); cyBp_.set(3600, 0.7f, sr_); cyHp_.set(8500, 0.9f, sr_);
        cbBp_.set(1100, 1.6f, sr_); hcpBp_.set(1100, 2.2f, sr_); rsHp_.set(450, 0.8f, sr_);
        sdHp_.set(1800, 0.7f, sr_); tomLp_.set(600, 0.7f, sr_);
        static constexpr float kPan[kVoices] = {0, 0.05f, -0.35f, 0.3f, -0.45f, 0.1f, 0.45f, -0.3f, 0.35f, -0.1f, 0.15f, 0.3f, -0.25f, -0.25f};
        for (int v = 0; v < kVoices; ++v) {
            panL_[v] = std::sqrt(0.5f * (1 - kPan[v]));
            panR_[v] = std::sqrt(0.5f * (1 + kPan[v]));
        }
        loadPattern();
    }

    void setControl(int control, float value) {
        switch (control) {
            case Rhythm: {
                const int r = static_cast<int>(finiteClamp(value, 0, kCr8000PatternCount - 1, 0) + 0.5f);
                if (r != rhythm_) { rhythm_ = r; loadPattern(); }
                break;
            }
            case Variation: variation_ = static_cast<int>(finiteClamp(value, 0, 2, 2) + 0.5f); break;
            case Tempo: bpm_ = finiteClamp(value, 20, 300, 120); break;
            case Run: running_ = value >= 0.5f; restart(); break;
            case ExtClock: { const bool on = value >= 0.5f; if (on != extClock_) haveBeat_ = false; extClock_ = on; break; }
            case Accent: accent_ = finiteClamp(value, 0, 1, 0.5f); break;
            case Bass: group_[0] = finiteClamp(value, 0, 1, 0.8f); break;
            case Snare: group_[1] = finiteClamp(value, 0, 1, 0.8f); break;
            case Drums: group_[2] = finiteClamp(value, 0, 1, 0.8f); break;
            case Metal: group_[3] = finiteClamp(value, 0, 1, 0.7f); break;
            case Perc: group_[4] = finiteClamp(value, 0, 1, 0.7f); break;
            case Level: level_ = finiteClamp(value, 0, 1, 0.8f); break;
            default: break;
        }
    }

    void setCv(int input, float value) {
        const bool high = value >= 0.5f;
        if (input == StartIn) {
            if (high && !startHigh_) { running_ = !running_; restart(); }
            startHigh_ = high;
        } else if (input == ClockIn) {
            if (high && !clockHigh_) clockEdge_ = true;
            clockHigh_ = high;
        } else if (input == ResetIn) {
            if (high && !resetHigh_) resetEdge_ = true;
            resetHigh_ = high;
        } else if (input == AccIn) {
            accHigh_ = high;
        } else if (input >= TrigIn && input < TrigIn + kVoices) {
            const int v = input - TrigIn;
            if (high && !trigHigh_[v]) pending_ |= 1u << v;
            trigHigh_[v] = high;
        }
    }

    float cvOut(int output) const {
        if (output == StepOut) return stepGate_ > 0 ? 1.0f : 0.0f;
        if (output == BarOut) return barGate_ > 0 ? 1.0f : 0.0f;
        if (output == AccentOut) return accentGate_ > 0 ? 1.0f : 0.0f;
        return 0;
    }

    int step() const { return step_; }
    bool running() const { return running_; }

    void Process(const float* const*, float* const* out, int frames) {
        if (resetEdge_) { resetEdge_ = false; restart(); }
        if (pending_) {
            for (int v = 0; v < kVoices; ++v) if (pending_ & (1u << v)) strike(v, accHigh_);
            pending_ = 0;
        }
        const int perBeat = steps_ / beats_;
        const int pulse = static_cast<int>(0.010f * sr_);
        for (int frame = 0; frame < frames; ++frame) {
            if (running_) {
                bool fire = false;
                if (extClock_) {
                    ++sinceBeat_;
                    if (clockEdge_ && frame == 0) {
                        clockEdge_ = false;
                        if (haveBeat_ && sinceBeat_ < static_cast<double>(sr_) * 4) beatSamples_ = sinceBeat_;
                        else if (!haveBeat_) beatSamples_ = 60.0 * sr_ / bpm_;
                        haveBeat_ = true;
                        sinceBeat_ = 0;
                        if (step_ >= 0) step_ = ((step_ / perBeat) + 1) * perBeat - 1;
                        stepInBeat_ = 0;
                        fire = true;
                    } else if (beatSamples_ > 0 && stepInBeat_ + 1 < perBeat &&
                               sinceBeat_ >= beatSamples_ * (stepInBeat_ + 1) / perBeat) {
                        ++stepInBeat_;
                        fire = true;
                    }
                } else {
                    const double stepLength = 60.0 * sr_ / (bpm_ * perBeat);
                    if (++sinceStep_ >= stepLength) { sinceStep_ -= stepLength; if (sinceStep_ > stepLength) sinceStep_ = 0; fire = true; }
                }
                if (fire) advance(pulse);
            }
            float left = 0, right = 0;
            render(left, right);
            if (stepGate_ > 0) --stepGate_;
            if (barGate_ > 0) --barGate_;
            if (accentGate_ > 0) --accentGate_;
            out[0][frame] = std::tanh(left) * level_;
            out[1][frame] = std::tanh(right) * level_;
        }
        clockEdge_ = false;
    }

private:
    // ── bouwstenen ──────────────────────────────────────────────────────
    static float fastSin(float phase) {            // phase 0..1
        const float x = phase < 0.5f ? phase : phase - 1.0f;      // -0.5..0.5
        const float y = x * (8.0f - 16.0f * (x < 0 ? -x : x));
        return 0.225f * (y * (y < 0 ? -y : y) - y) + y;
    }
    float decay(float ms) const { return std::exp(-2.3026f / (ms * 0.001f * sr_)); }   // tot 10 %

    /** Bridged-T-netwerk: een uitstervende sinus; `bend` laat de toon met de sterkte meezakken. */
    struct Res {
        float inc = 0, c = 0.999f, env = 0, phase = 0, bend = 0;
        void set(float hz, float ms, float sr) { inc = hz / sr; c = std::exp(-2.3026f / (ms * 0.001f * sr)); }
        void hit() { env = 1; phase = 0; }
        bool idle() const { return env < 1e-4f; }
        float tick() {
            if (env < 1e-4f) { env = 0; return 0; }
            phase += inc * (1.0f + bend * env);
            if (phase >= 1.0f) phase -= 1.0f;
            const float y = fastSin(phase) * env;
            env *= c;
            return y;
        }
    };
    /** Toestandsvariabel filter (TPT); uitgangen lp, bp, hp. */
    struct Svf {
        float g = 0.1f, k = 1, a1 = 0, a2 = 0, a3 = 0, s1 = 0, s2 = 0, lp = 0, bp = 0, hp = 0;
        void set(float hz, float q, float sr) {
            const float f = hz < sr * 0.45f ? hz : sr * 0.45f;
            g = std::tan(3.14159265f * f / sr); k = 1.0f / q;
            a1 = 1.0f / (1.0f + g * (g + k)); a2 = g * a1; a3 = g * a2;
        }
        void tick(float x) {
            const float v3 = x - s2;
            const float v1 = a1 * s1 + a2 * v3;
            const float v2 = s2 + a2 * s1 + a3 * v3;
            s1 = 2 * v1 - s1; s2 = 2 * v2 - s2;
            lp = v2; bp = v1; hp = x - k * v1 - v2;
        }
    };
    static float blep(float t, float dt) {
        if (t < dt) { const float x = t / dt; return x + x - x * x - 1.0f; }
        if (t > 1.0f - dt) { const float x = (t - 1.0f) / dt; return x * x + x + x + 1.0f; }
        return 0.0f;
    }
    /** Blokgolf ±1 met polyBLEP op beide flanken. */
    static float square(float& phase, float inc) {
        phase += inc;
        if (phase >= 1.0f) phase -= 1.0f;
        float y = phase < 0.5f ? 1.0f : -1.0f;
        y += blep(phase, inc);
        float t = phase + 0.5f; if (t >= 1.0f) t -= 1.0f;
        y -= blep(t, inc);
        return y;
    }
    float noise() {
        seed_ = seed_ * 1664525u + 1013904223u;
        return static_cast<float>(static_cast<int32_t>(seed_)) * (1.0f / 2147483648.0f);
    }

    // ── aanslaan ────────────────────────────────────────────────────────
    void strike(int v, bool accented) {
        static constexpr int kGroup[kVoices] = {0, 1, 2, 2, 2, 2, 2, 4, 4, 4, 1, 3, 3, 3};
        // Accent MIN = basisniveau; MAX = vier keer zo hard (+12 dB).
        gain_[v] = group_[kGroup[v]] * (accented ? 1.0f + 3.0f * accent_ : 1.0f);
        switch (v) {
            case BD: bdH_.hit(); bdL_.hit(); break;
            case SD: sdH_.hit(); sdL_.hit(); eSd_ = 1; break;
            case LT: lt_.bend = 0.25f; lt_.hit(); eLt_ = 1; break;
            case HT: ht_.bend = 0.25f; ht_.hit(); eHt_ = 1; break;
            case LC: lc_.bend = 0.12f; lc_.hit(); break;
            case MC: mc_.bend = 0.12f; mc_.hit(); break;
            case HC: hc_.bend = 0.10f; hc_.hit(); break;
            case CB: eCb_ = 1; break;
            case CL: cl_.hit(); break;
            case HCP: eHcp_ = 0; hcpBurst_ = 0; hcpTimer_ = 0; eBurst_ = 1; hcpOn_ = true; break;
            case RS: eRs_ = 1; rsPhase_[0] = 0; rsPhase_[1] = 0; break;   // de twee oscillatoren starten opnieuw
            case CY: eCy_ = 1; break;
            case HH: eHh_ = 1; ohhChoke_ = true; break;                   // dicht dempt open
            case OHH: eOhh_ = 1; ohhChoke_ = false; break;
            default: break;
        }
    }

    // ── één sample ──────────────────────────────────────────────────────
    void render(float& left, float& right) {
        const float n = noise();
        float y[kVoices] = {};
        // Niveaus aan de uitgang volgens de tabel (Vpp); de factoren zijn op de gemeten piek geijkt.
        if (!bdH_.idle() || !bdL_.idle()) y[BD] = (7.6f * bdH_.tick() + 13.2f * bdL_.tick()) * (1.38f / 20.8f);
        if (eSd_ > 1e-4f || !sdL_.idle()) {
            sdHp_.tick(n);
            y[SD] = ((5.6f * sdH_.tick() + 20.0f * sdL_.tick()) * (0.6f / 25.6f) + sdHp_.hp * eSd_ * 0.45f) * 1.7f;
            eSd_ *= cSd_;
        }
        if (!lt_.idle() || !ht_.idle()) {
            tomLp_.tick(n);                                   // gefilterde ruis als "galm"
            y[LT] = (lt_.tick() + tomLp_.lp * eLt_ * 0.25f) * 1.3f; eLt_ *= cLt_;
            y[HT] = (ht_.tick() + tomLp_.lp * eHt_ * 0.25f) * 1.0f; eHt_ *= cHt_;
        }
        if (!lc_.idle()) y[LC] = lc_.tick() * 1.3f;
        if (!mc_.idle()) y[MC] = mc_.tick() * 0.4f;
        if (!hc_.idle()) y[HC] = std::tanh(hc_.tick() * 3.0f) * 0.6f;      // geklemd op de diodes
        if (eCb_ > 1e-4f) {
            cbBp_.tick(0.5f * (square(cbPhase_[0], cbInc_[0]) + square(cbPhase_[1], cbInc_[1])) * eCb_);
            y[CB] = (cbBp_.bp * 0.7f + cbBp_.hp * 0.3f) * 1.6f;
            eCb_ *= cCb_;
        }
        if (!cl_.idle()) y[CL] = cl_.tick() * 1.5f;
        if (hcpOn_) {
            // Drie korte zaagtandstoten 10 ms na elkaar, daarna de lange staart.
            if (hcpBurst_ < 3 && ++hcpTimer_ >= static_cast<int>(0.010f * sr_)) {
                hcpTimer_ = 0; eBurst_ = 1;
                if (++hcpBurst_ == 3) eHcp_ = 1;
            }
            hcpBp_.tick(n * (hcpBurst_ < 3 ? eBurst_ : eHcp_));
            y[HCP] = hcpBp_.bp * 2.9f;
            eBurst_ *= cBurst_; eHcp_ *= cHcp_;
            if (hcpBurst_ >= 3 && eHcp_ < 1e-4f) hcpOn_ = false;
        }
        if (eRs_ > 1e-4f) {
            rsHp_.tick(0.5f * (square(rsPhase_[0], rsInc_[0]) + square(rsPhase_[1], rsInc_[1])) * eRs_);
            y[RS] = std::tanh(rsHp_.hp * 1.5f) * 2.6f;
            eRs_ *= cRs_;
        }
        if (eCy_ > 1e-4f || eHh_ > 1e-4f || eOhh_ > 1e-4f) {
            float m = 0;
            for (int i = 0; i < 6; ++i) m += square(metalPhase_[i], metalInc_[i]);
            m *= (1.0f / 6.0f);
            hatHp_.tick(m); cyBp_.tick(m); cyHp_.tick(m);
            y[HH] = hatHp_.hp * eHh_ * 5.5f;
            y[OHH] = hatHp_.hp * eOhh_ * 5.5f;
            y[CY] = (cyBp_.bp * 1.2f + cyHp_.hp * 2.0f) * eCy_ * 1.56f;
            eHh_ *= cHh_; eCy_ *= cCy_;
            eOhh_ *= ohhChoke_ ? cChoke_ : cOhh_;
        }
        for (int v = 0; v < kVoices; ++v) {
            if (y[v] == 0.0f) continue;
            const float s = y[v] * gain_[v] * kOut;
            left += s * panL_[v]; right += s * panR_[v];
        }
    }

    // ── patronen en klok ────────────────────────────────────────────────
    static uint16_t parse(const char* row, int steps) {
        uint16_t mask = 0;
        if (!row) return 0;
        for (int i = 0; i < steps && row[i]; ++i) if (row[i] == 'x') mask |= static_cast<uint16_t>(1u << i);
        return mask;
    }
    void loadPattern() {
        const Cr8000Pattern& src = kCr8000Patterns[rhythm_];
        steps_ = src.steps; beats_ = src.beats;
        for (int v = 0; v <= kVoices; ++v) { a_[v] = parse(src.a[v], src.steps); b_[v] = parse(src.b[v], src.steps); }
        if (step_ >= src.steps) step_ = -1;
    }
    void restart() { step_ = -1; barB_ = variation_ == 1; sinceStep_ = 1e9; stepInBeat_ = 0; haveBeat_ = false; }
    void advance(int pulse) {
        if (++step_ >= steps_) {
            step_ = 0;
            barB_ = variation_ == 2 ? !barB_ : variation_ == 1;
        }
        if (step_ == 0) {
            barGate_ = pulse;
            if (variation_ != 2) barB_ = variation_ == 1;
        }
        stepGate_ = pulse;
        const uint16_t* bar = barB_ ? b_ : a_;
        const bool accented = (bar[kVoices] >> step_) & 1u;
        if (accented) accentGate_ = pulse;
        for (int v = 0; v < kVoices; ++v) if ((bar[v] >> step_) & 1u) strike(v, accented);
    }

    static constexpr float kOut = 0.28f;   // daarboven vangt de begrenzer (tanh) de pieken op

    Res bdH_, bdL_, sdH_, sdL_, lt_, ht_, lc_, mc_, hc_, cl_;
    Svf hatHp_, cyBp_, cyHp_, cbBp_, hcpBp_, rsHp_, sdHp_, tomLp_;
    float metalPhase_[6] = {}, metalInc_[6] = {}, cbPhase_[2] = {}, cbInc_[2] = {}, rsPhase_[2] = {}, rsInc_[2] = {};
    float eSd_ = 0, eCb_ = 0, eHcp_ = 0, eBurst_ = 0, eRs_ = 0, eCy_ = 0, eHh_ = 0, eOhh_ = 0, eLt_ = 0, eHt_ = 0;
    float cSd_ = 0.999f, cCb_ = 0.999f, cHcp_ = 0.999f, cBurst_ = 0.99f, cRs_ = 0.999f, cCy_ = 0.999f, cHh_ = 0.999f, cOhh_ = 0.999f, cChoke_ = 0.99f, cLt_ = 0.999f, cHt_ = 0.999f;
    float gain_[kVoices] = {}, panL_[kVoices] = {}, panR_[kVoices] = {};
    float group_[5] = {0.8f, 0.8f, 0.8f, 0.7f, 0.7f};
    float sr_ = 44100, bpm_ = 120, accent_ = 0.5f, level_ = 0.8f;
    double sinceStep_ = 1e9, sinceBeat_ = 0, beatSamples_ = 0;
    uint32_t seed_ = 0x8000CAFEu, pending_ = 0;
    uint16_t a_[kVoices + 1] = {}, b_[kVoices + 1] = {};
    int steps_ = 16, beats_ = 4, rhythm_ = 0, variation_ = 2, step_ = -1, stepInBeat_ = 0;
    int stepGate_ = 0, barGate_ = 0, accentGate_ = 0, hcpBurst_ = 3, hcpTimer_ = 0;
    bool barB_ = false, extClock_ = false, running_ = true, haveBeat_ = false, ohhChoke_ = false, hcpOn_ = false;
    bool startHigh_ = false, clockHigh_ = false, clockEdge_ = false, resetHigh_ = false, resetEdge_ = false, accHigh_ = false;
    bool trigHigh_[kVoices] = {};
};

}  // namespace mmb_dsp
