#pragma once
// Ritmebox: voorgeprogrammeerde ritmes op de berekende CR-78-stemmen.
//
// Elf stemmen (de instrumenten van de CR-78) uit mmb_dsp::Cr78, een
// patroontabel met per ritme een A- en een B-maat, en de bediening van een
// ritmebox: ritmekeuze, variatie (A, B of A+B om en om), tempo, start/stop,
// accent en vier groepsvolumes. Start/stop met de Run-knop of met een puls op
// de Start-ingang (elke puls wisselt, zoals de voetschakelaar). Klok intern
// (Tempo) of extern: een puls per tel (bijvoorbeeld Clock Beat); de box meet
// de afstand tussen de tellen en verdeelt de stappen daarover, dus ook
// triolen lopen mee.
//
// De patronen komen uit de "Rhythm Patterns"-pagina van de Roland CR-78
// Service Notes (20 juni 1979), met de hand overgenomen uit het notenschrift.
// Per ritme staat erbij hoe zeker die overname is.
//
// Fill-ins: de zeven van dezelfde pagina. Een fill vervangt een hele maat: om
// de zoveel maten (FillEvery), of de eerstvolgende maat na de knop of een puls.
//
// Header-only; gedeeld door Teensy en browser.
#include "cr78.h"
#include "oversample.h"
#include <cstdint>

namespace mmb_dsp {

/** Eén maat van een ritme: per instrument een regel van `steps` tekens
 *  ('x' = slag, '.' = niets); een lege regel (nullptr) = zwijgt. */
struct RhythmBar {
    const char* bd; const char* lc; const char* lb; const char* hb; const char* sd;
    const char* rs; const char* cl; const char* cb; const char* ma; const char* hh;
    const char* cy; const char* acc;
};
struct RhythmPattern {
    const char* name;
    int steps;          ///< stappen per maat: 16 (zestienden), 12 (triolen in 4/4 of zestienden in 3/4)
    int beats;          ///< tellen per maat: 4, of 3 bij de wals
    bool sure;          ///< overname uit de notatie zeker (false = nog bevestigen)
    RhythmBar a, b;
};

// Instrumentvolgorde in RhythmBar: BD LC LB HB SD RS CL CB MA HH CY.
#define RB_NONE nullptr
inline const RhythmPattern kCr78Patterns[] = {
    {"Rock 1", 16, 4, true,
     {"x.....x.x.......", RB_NONE, RB_NONE, RB_NONE, "....x.......x...", RB_NONE, RB_NONE, RB_NONE, RB_NONE, "x.x.x.x.x.x.x.x.", RB_NONE, "x...x...x...x..."},
     {"x.......x.......", RB_NONE, RB_NONE, RB_NONE, "....x.x.....x...", RB_NONE, RB_NONE, RB_NONE, RB_NONE, "x.x.x.x.x.x.x.x.", RB_NONE, "x...x...x...x..."}},
    {"Rock 2", 16, 4, true,
     {"x.......x.x.....", RB_NONE, RB_NONE, RB_NONE, "....x.......x...", RB_NONE, RB_NONE, RB_NONE, RB_NONE, "x.x.x.x.x.x.x.x.", RB_NONE, "x...x...x...x..."},
     {"x.x...x...x.....", RB_NONE, RB_NONE, RB_NONE, "....x.......x...", RB_NONE, RB_NONE, RB_NONE, RB_NONE, "x.x.x.x.x.x.x.x.", RB_NONE, "....x.......x..."}},
    {"Rock 3", 16, 4, true,
     {"x.......x.x.....", RB_NONE, RB_NONE, RB_NONE, "....x..x....x...", RB_NONE, RB_NONE, RB_NONE, RB_NONE, "x.x.x.x.x.x.x.x.", RB_NONE, "x...x.......x..."},
     {"x..x..x.x.x....x", RB_NONE, RB_NONE, RB_NONE, "....x..x....x...", RB_NONE, RB_NONE, RB_NONE, RB_NONE, "x.x.x.x.x.x.x.x.", RB_NONE, "....x.......x..."}},
    {"Rock 4", 16, 4, false,
     {"x......xx.x.....", RB_NONE, RB_NONE, RB_NONE, "....x.......x...", RB_NONE, RB_NONE, RB_NONE, "xxxxxxxxxxxxxxxx", RB_NONE, "..x.......x.....", "x.......x.x.x..."},
     {"x.x....xx......x", RB_NONE, RB_NONE, RB_NONE, "....x..x....x...", RB_NONE, RB_NONE, RB_NONE, "xxxxxxxxxxxxxxxx", RB_NONE, "..x.......x.....", "....x.......x..."}},
    {"Disco 1", 16, 4, false,
     {"x......xx.......", RB_NONE, RB_NONE, RB_NONE, "....x.......x...", RB_NONE, RB_NONE, RB_NONE, "x.x.x.x.x.x.x.x.", RB_NONE, "..x..........x..", "....x.......x..."},
     {"x......xx....x..", RB_NONE, RB_NONE, RB_NONE, "....x.......x...", RB_NONE, RB_NONE, RB_NONE, "x.x.x.x.x.x.x.x.", RB_NONE, "..x..........x..", "....x.......x..."}},
    {"Disco 2", 16, 4, false,
     {"....x.......x...", "..x...x.........", RB_NONE, RB_NONE, "....x.......x...", RB_NONE, RB_NONE, RB_NONE, "..x...x...x...x.", RB_NONE, "x...........x...", "....x.......x..."},
     {"....x.......x.x.", "..x...x.........", RB_NONE, RB_NONE, "....x.......x...", RB_NONE, RB_NONE, RB_NONE, "..x...x...x...x.", RB_NONE, "x...........x...", "....x.......x..."}},
    {"Waltz", 12, 3, true,
     {"x...........", RB_NONE, RB_NONE, RB_NONE, "....x...x...", RB_NONE, RB_NONE, RB_NONE, RB_NONE, RB_NONE, "x.......x...", "........x..."},
     {"x...........", RB_NONE, RB_NONE, RB_NONE, "....x...x...", RB_NONE, RB_NONE, RB_NONE, RB_NONE, RB_NONE, "x......xx...", "........x..."}},
    {"Shuffle", 12, 4, true,
     {"x....xx.....", RB_NONE, RB_NONE, RB_NONE, "...x.....x..", RB_NONE, RB_NONE, RB_NONE, RB_NONE, RB_NONE, "x.xx.xx.xx.x", "x..x..x..x.."},
     {"x.....x.....", RB_NONE, RB_NONE, RB_NONE, "..x..x..x..x", RB_NONE, RB_NONE, RB_NONE, RB_NONE, RB_NONE, "x.xx.xx.xx.x", "x..x..x..x.."}},
    {"Slow rock", 12, 4, true,
     {"x....xx....x", RB_NONE, RB_NONE, RB_NONE, "...x.....x..", RB_NONE, RB_NONE, RB_NONE, RB_NONE, "xxxxxxxxxxxx", RB_NONE, "x..x..x..x.."},
     {"x....xx...xx", RB_NONE, RB_NONE, RB_NONE, "...x.....x..", RB_NONE, RB_NONE, RB_NONE, RB_NONE, "xxxxxxxxxxxx", RB_NONE, "x..x..x..x.."}},
    {"Swing", 12, 4, true,
     {"x.....x.....", RB_NONE, RB_NONE, RB_NONE, RB_NONE, RB_NONE, RB_NONE, RB_NONE, "...x.....x..", RB_NONE, "x....xx....x", "x..x..x..x.."},
     {"x.....x.....", RB_NONE, RB_NONE, RB_NONE, ".....x..x...", RB_NONE, RB_NONE, RB_NONE, "...x.....x..", RB_NONE, "x....xx....x", "x.....x.x..."}},
    {"Foxtrot", 16, 4, true,
     {"x.......x.......", RB_NONE, RB_NONE, RB_NONE, "....x.......x...", RB_NONE, RB_NONE, RB_NONE, "x.......x.......", RB_NONE, "....x.......x...", "............x..."},
     {"x.......x.......", RB_NONE, RB_NONE, RB_NONE, "....x.......x...", RB_NONE, RB_NONE, RB_NONE, "x.......x.......", RB_NONE, "....x.......x...", "............x..."}},
    {"Tango", 16, 4, true,
     {"x...x...x...x.x.", RB_NONE, RB_NONE, RB_NONE, "x...x...x...x.x.", RB_NONE, RB_NONE, RB_NONE, RB_NONE, RB_NONE, "..............x.", "..............x."},
     {"x...x...x...x.x.", RB_NONE, RB_NONE, RB_NONE, "x...x...x...x.x.", RB_NONE, RB_NONE, RB_NONE, RB_NONE, RB_NONE, "..............x.", "..............x."}},
    {"Boogie", 12, 4, true,
     {"x.....x.x...", RB_NONE, RB_NONE, RB_NONE, "...x.....x..", RB_NONE, RB_NONE, RB_NONE, "........x...", RB_NONE, "x..x..x..x..", "x..x..x..x.."},
     {"x.x...x.x...", RB_NONE, RB_NONE, RB_NONE, "...x.....x..", RB_NONE, RB_NONE, RB_NONE, "..x..x..x..x", RB_NONE, "x..x..x..x..", "x..x..x..x.."}},
    {"Enka", 16, 4, true,
     {"x...x...x...x...", RB_NONE, RB_NONE, RB_NONE, "..xx..x...xx..x.", RB_NONE, RB_NONE, RB_NONE, RB_NONE, "x.x.x.x.x.x.x.x.", RB_NONE, "x.......x......."},
     {"x.....x.x...x...", RB_NONE, RB_NONE, RB_NONE, "..xxx.....x...x.", RB_NONE, RB_NONE, RB_NONE, RB_NONE, "x.x.x.x.x.x.x.x.", RB_NONE, "......x.x......."}},
    {"Bossa nova", 16, 4, true,
     {"x..xx..xx..xx..x", RB_NONE, RB_NONE, RB_NONE, RB_NONE, "x..x..x...x..x..", RB_NONE, RB_NONE, "xxxxxxxxxxxxxxxx", RB_NONE, "x.....x......x..", "....x.......x..."},
     {"x..xx..xx..xx..x", RB_NONE, RB_NONE, RB_NONE, RB_NONE, "x.x..x..x.x..x..", RB_NONE, RB_NONE, "xxxxxxxxxxxxxxxx", RB_NONE, "x.....x......x..", "....x.......x..."}},
    // Samba: gelezen uit de scan van december 2026. A zonder basdrum; in B staan de bongo op stap 10 en 14 op de grens van laag en hoog.
    {"Samba", 16, 4, true,
     {RB_NONE, RB_NONE, "....xx......xxx.", "x.x....x.x.x....", RB_NONE, RB_NONE, RB_NONE, "x.x....x.x.x....", "xxxxxxxxxxxxxxxx", RB_NONE, "..x...x...x...x.", "x....x...x.x..x."},
     {"x..xx..xx..xx..x", RB_NONE, "x......xxx...x..", "...xx......xx...", "xxxxxxxxxxxxxxxx", RB_NONE, RB_NONE, "x.x.xx.x.xxxx...", "..x...x...x...x.", RB_NONE, RB_NONE, "x..xx..x.x.xx..."}},
    // Mambo en Cha-cha delen op het origineel een knop (A = Mambo, B = Cha-cha): hier elk een eigen ritme met A = B.
    {"Mambo", 16, 4, true,
     {"x..x..x.x..x..x.", ".......x.......x", RB_NONE, "...xx......xx...", RB_NONE, RB_NONE, RB_NONE, "x.x.x.x.x.x.x.x.", "xxxxxxxxxxxxxxxx", RB_NONE, RB_NONE, "...xx..x..xxx..x"},
     {"x..x..x.x..x..x.", ".......x.......x", RB_NONE, "...xx......xx...", RB_NONE, RB_NONE, RB_NONE, "x.x.x.x.x.x.x.x.", "xxxxxxxxxxxxxxxx", RB_NONE, RB_NONE, "...xx..x..xxx..x"}},
    {"Cha-cha", 16, 4, true,
     {"x..xx...x..xx...", "......xx......xx", RB_NONE, RB_NONE, RB_NONE, RB_NONE, RB_NONE, "x.x.x.x.x.x.x.x.", "xxxxxxxxxxxxxxxx", RB_NONE, "..x...x...x...x.", "..x.x..x..x.x..x"},
     {"x..xx...x..xx...", "......xx......xx", RB_NONE, RB_NONE, RB_NONE, RB_NONE, RB_NONE, "x.x.x.x.x.x.x.x.", "xxxxxxxxxxxxxxxx", RB_NONE, "..x...x...x...x.", "..x.x..x..x.x..x"}},
    // Beguine en Rhumba delen een knop (A = Beguine, B = Rhumba). Claves op stap 11 van de Beguine: waarschijnlijk (valt samen met een accentteken).
    {"Beguine", 16, 4, true,
     {"x...x.x.x...x.x.", RB_NONE, "x...x.x.x...x.x.", ".x.x.x.x.x.x.x.x", RB_NONE, RB_NONE, "x..x..x...x.x...", RB_NONE, "xxxxxxxxxxxxxxxx", RB_NONE, ".x.......x......", ".x.......x......"},
     {"x...x.x.x...x.x.", RB_NONE, "x...x.x.x...x.x.", ".x.x.x.x.x.x.x.x", RB_NONE, RB_NONE, "x..x..x...x.x...", RB_NONE, "xxxxxxxxxxxxxxxx", RB_NONE, ".x.......x......", ".x.......x......"}},
    // Rhumba: basdrum, bongo en maracas gelezen; claves en accenten lopen in de druk in elkaar en zijn een aanname (claves als in de Beguine).
    {"Rhumba", 16, 4, true,
     {"x...x.x.x...x.x.", RB_NONE, "...x..x....x..x.", ".xx.xx.x.xx.xx.x", RB_NONE, RB_NONE, "x..x..x...x.x...", RB_NONE, "xxxxxxxxxxxxxxxx", RB_NONE, RB_NONE, "..x..x....x.xx.."},
     {"x...x.x.x...x.x.", RB_NONE, "...x..x....x..x.", ".xx.xx.x.xx.xx.x", RB_NONE, RB_NONE, "x..x..x...x.x...", RB_NONE, "xxxxxxxxxxxxxxxx", RB_NONE, RB_NONE, "..x..x....x.xx.."}},
};

/**
 * De zeven fill-ins, op volgorde van de Service Notes. De legenda zegt dat de
 * plek van de lage bongo in een fill de lage conga is. Fill 1 is voor de
 * driekwartsmaat; 2 en 3 zijn in triolen. De laatste tel van 3 is een sextool,
 * vandaar 24 stappen.
 */
struct RhythmFill { int steps, beats; RhythmBar bar; };
inline const RhythmFill kCr78Fills[] = {
    {12, 3, {"x...........", RB_NONE, RB_NONE, RB_NONE, "....x...x...", RB_NONE, RB_NONE, RB_NONE, RB_NONE, RB_NONE, "x...x..xx..x", "........x..."}},
    {12, 4, {"x.....x.xxxx", ".........xx.", RB_NONE, RB_NONE, "..x..x...x..", RB_NONE, RB_NONE, RB_NONE, RB_NONE, RB_NONE, "x.x..x......", "x.....x..x.."}},
    {24, 4, {"x.x.x.....x.x...........", "......x.x.x...........x.", RB_NONE, RB_NONE, "x.x.x.............xx.xx.", RB_NONE, RB_NONE, RB_NONE, RB_NONE, RB_NONE, "......x.x.x.x...........", "x.....x.....x.....x....."}},
    {16, 4, {"x...x...x...x...", RB_NONE, RB_NONE, RB_NONE, "x.x.x.xx.x.xxxx.", RB_NONE, RB_NONE, RB_NONE, RB_NONE, RB_NONE, RB_NONE, "x...x...x...x..."}},
    {16, 4, {"x.......x.x...x.", "..............x.", RB_NONE, RB_NONE, "....x.......xx..", RB_NONE, RB_NONE, RB_NONE, RB_NONE, "x.x.x.x.x.x.x.x.", RB_NONE, "x...x.....x..xx."}},
    {16, 4, {"x...............", "............xxxx", RB_NONE, RB_NONE, "....x...xxxx....", RB_NONE, RB_NONE, RB_NONE, RB_NONE, "x.x.x.x.........", RB_NONE, "x...x...x...x..."}},
    {16, 4, {"..x...x...x.x.x.", "..x.........x...", RB_NONE, RB_NONE, "x.........x.....", RB_NONE, RB_NONE, RB_NONE, RB_NONE, RB_NONE, "..x...x...x.x.x.", "x.x...x...x.x.x."}},
};
#undef RB_NONE
constexpr int kCr78FillCount = static_cast<int>(sizeof(kCr78Fills) / sizeof(kCr78Fills[0]));
constexpr int kCr78PatternCount = static_cast<int>(sizeof(kCr78Patterns) / sizeof(kCr78Patterns[0]));

class RhythmBox {
public:
    static constexpr int kVoices = 11;
    static constexpr int kMaxSteps = 24;
    enum Voice { BD, LC, LB, HB, SD, RS, CL, CB, MA, HH, CY };
    enum Control { Rhythm, Variation, Tempo, Run, ExtClock, Accent, Bass, Snare, Metal, Perc, Level, Fill, FillEvery, FillNow, kControls };
    enum CvIn { StartIn, ClockIn, ResetIn, FillIn, kCvIns };
    /** Stand van FillEvery → om de hoeveel maten een fill (0 = nooit vanzelf). */
    static constexpr int kFillEvery[] = {0, 2, 4, 8, 12, 16};
    enum CvOut { StepOut, BarOut, AccentOut, kCvOuts };
    static constexpr float kDefaults[kControls] = {0, 2, 120, 1, 0, 0.6f, 0.8f, 0.8f, 0.7f, 0.7f, 0.8f, 0, 0, 0};

    void Init(float sampleRate) {
        *this = RhythmBox();
        sampleRate_ = finiteClamp(sampleRate, 8000, 192000, 44100);
        // Instrument op elke stem: drumnummer in Cr78, toon, verval.
        static constexpr int kDrum[kVoices] = {0, 10, 9, 9, 1, 2, 3, 4, 7, 5, 6};
        static constexpr float kTone[kVoices] = {0.5f, 0.35f, 0.25f, 0.75f, 0.5f, 0.5f, 0.5f, 0.5f, 0.5f, 0.5f, 0.5f};
        static constexpr float kPan[kVoices] = {0, -0.3f, 0.35f, 0.5f, 0.05f, -0.2f, 0.4f, -0.45f, 0.3f, -0.25f, 0.25f};
        for (int v = 0; v < kVoices; ++v) {
            drums_[v].Init(sampleRate_);
            drums_[v].setDrum(kDrum[v]);
            drums_[v].setTone(kTone[v]);
            drums_[v].setLevel(1.0f);
            panL_[v] = std::sqrt(0.5f * (1 - kPan[v]));
            panR_[v] = std::sqrt(0.5f * (1 + kPan[v]));
        }
        loadPattern();
    }

    void setControl(int control, float value) {
        switch (control) {
            case Rhythm: {
                const int r = static_cast<int>(finiteClamp(value, 0, kCr78PatternCount - 1, 0) + 0.5f);
                if (r != rhythm_) { rhythm_ = r; loadPattern(); }
                break;
            }
            case Variation: variation_ = static_cast<int>(finiteClamp(value, 0, 2, 2) + 0.5f); break;
            case Tempo: bpm_ = finiteClamp(value, 20, 300, 120); break;
            case Run: running_ = value >= 0.5f; restart(); break;
            case ExtClock: { const bool on = value >= 0.5f; if (on != extClock_) haveBeat_ = false; extClock_ = on; break; }
            case Accent: accent_ = finiteClamp(value, 0, 1, 0.6f); break;
            case Bass: group_[0] = finiteClamp(value, 0, 1, 0.8f); break;
            case Snare: group_[1] = finiteClamp(value, 0, 1, 0.8f); break;
            case Metal: group_[2] = finiteClamp(value, 0, 1, 0.7f); break;
            case Perc: group_[3] = finiteClamp(value, 0, 1, 0.7f); break;
            case Level: level_ = finiteClamp(value, 0, 1, 0.8f); break;
            case Fill: fill_ = static_cast<int>(finiteClamp(value, 0, kCr78FillCount, 0) + 0.5f); break;
            case FillEvery: fillEvery_ = kFillEvery[static_cast<int>(finiteClamp(value, 0, 5, 0) + 0.5f)]; break;
            case FillNow: { const bool on = value >= 0.5f; if (on && !fillButton_) fillArmed_ = true; fillButton_ = on; break; }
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
        } else if (input == FillIn) {
            if (high && !fillHigh_) fillArmed_ = true;
            fillHigh_ = high;
        }
    }

    float cvOut(int output) const {
        if (output == StepOut) return stepGate_ > 0 ? 1.0f : 0.0f;
        if (output == BarOut) return barGate_ > 0 ? 1.0f : 0.0f;
        if (output == AccentOut) return accentGate_ > 0 ? 1.0f : 0.0f;
        return 0;
    }

    int step() const { return step_; }
    bool barIsB() const { return barB_; }
    bool filling() const { return filling_; }
    bool running() const { return running_; }

    void Process(const float* const*, float* const* out, int frames) {
        if (resetEdge_) { resetEdge_ = false; restart(); }
        const int pulse = static_cast<int>(0.010f * sampleRate_);      // 10 ms gates
        for (int frame = 0; frame < frames; ++frame) {
            if (running_) {
                const int perBeat = filling_ ? fillSteps_ / fillBeats_ : pattern_.steps / pattern_.beats;
                bool fire = false;
                if (extClock_) {
                    // Externe tel: meet de afstand, verdeel de stappen erover.
                    ++sinceBeat_;
                    if (clockEdge_ && frame == 0) {
                        clockEdge_ = false;
                        // Eerste tel na een start: nog geen afstand gemeten, neem Tempo
                        // (anders klonken stap 2..4 van die tel meteen achter de één).
                        if (haveBeat_ && sinceBeat_ < static_cast<double>(sampleRate_) * 4) beatSamples_ = sinceBeat_;
                        else if (!haveBeat_) beatSamples_ = 60.0 * sampleRate_ / bpm_;
                        haveBeat_ = true;
                        sinceBeat_ = 0;
                        // Op de tel: de volgende stap is het begin van een tel.
                        if (step_ >= 0) step_ = ((step_ / perBeat) + 1) * perBeat - 1;
                        stepInBeat_ = 0;
                        fire = true;
                    } else if (beatSamples_ > 0 && stepInBeat_ + 1 < perBeat &&
                               sinceBeat_ >= beatSamples_ * (stepInBeat_ + 1) / perBeat) {
                        ++stepInBeat_;
                        fire = true;
                    }
                } else {
                    const double stepLength = 60.0 * sampleRate_ / (bpm_ * perBeat);
                    if (++sinceStep_ >= stepLength) { sinceStep_ -= stepLength; if (sinceStep_ > stepLength) sinceStep_ = 0; fire = true; }
                }
                if (fire) advance(pulse);
            }
            float left = 0, right = 0;
            for (int v = 0; v < kVoices; ++v) {
                const float y = drums_[v].Tick() * gain_[v];
                left += y * panL_[v]; right += y * panR_[v];
            }
            if (stepGate_ > 0) --stepGate_;
            if (barGate_ > 0) --barGate_;
            if (accentGate_ > 0) --accentGate_;
            out[0][frame] = std::tanh(left * 0.9f) * level_;
            out[1][frame] = std::tanh(right * 0.9f) * level_;
        }
        clockEdge_ = false;
    }

private:
    struct Pattern {
        int steps = 16, beats = 4;
        uint32_t a[kVoices + 1] = {}, b[kVoices + 1] = {};   // laatste = accent
    };

    static uint32_t parse(const char* row, int steps) {
        uint32_t mask = 0;
        if (!row) return 0;
        for (int i = 0; i < steps && row[i]; ++i) if (row[i] == 'x') mask |= 1u << i;
        return mask;
    }
    void loadPattern() {
        const RhythmPattern& src = kCr78Patterns[rhythm_];
        pattern_.steps = src.steps; pattern_.beats = src.beats;
        const char* const* ra = &src.a.bd;
        const char* const* rb = &src.b.bd;
        for (int v = 0; v <= kVoices; ++v) { pattern_.a[v] = parse(ra[v], src.steps); pattern_.b[v] = parse(rb[v], src.steps); }
        if (!filling_ && step_ >= src.steps) step_ = -1;
    }

    /**
     * Zet de fill voor de maat die nu begint klaar. Past de gekozen fill niet
     * bij de maatsoort (of staat Fill op Auto), dan een die wel past: 1 bij de
     * wals, 2 bij triolen, 5 bij zestienden.
     */
    void loadFill() {
        int f = fill_ - 1;
        if (f < 0 || kCr78Fills[f].beats != pattern_.beats) f = pattern_.beats == 3 ? 0 : (pattern_.steps == 12 ? 1 : 4);
        const RhythmFill& src = kCr78Fills[f];
        fillSteps_ = src.steps; fillBeats_ = src.beats;
        const char* const* rows = &src.bar.bd;
        for (int v = 0; v <= kVoices; ++v) fillBar_[v] = parse(rows[v], src.steps);
    }

    /** Volgende stap is de eerste van maat A (of B bij variatie B). */
    void restart() { step_ = -1; barB_ = variation_ == 1; sinceStep_ = 1e9; stepInBeat_ = 0; haveBeat_ = false; filling_ = false; bars_ = 0; }

    void advance(int pulse) {
        const Pattern& p = pattern_;
        if (++step_ >= (filling_ ? fillSteps_ : p.steps)) {
            step_ = 0;
            barB_ = variation_ == 2 ? !barB_ : variation_ == 1;
        }
        if (step_ == 0) {
            barGate_ = pulse;
            if (variation_ != 2) barB_ = variation_ == 1;   // vaste variatie: geldt vanaf de één
            ++bars_;
            filling_ = fillArmed_ || (fillEvery_ > 0 && bars_ % fillEvery_ == 0);
            fillArmed_ = false;
            if (filling_) loadFill();
        }
        stepGate_ = pulse;
        const uint32_t* bar = filling_ ? fillBar_ : (barB_ ? p.b : p.a);
        const bool accented = (bar[kVoices] >> step_) & 1u;
        if (accented) accentGate_ = pulse;
        static constexpr int kGroup[kVoices] = {0, 3, 3, 3, 1, 3, 3, 3, 2, 2, 2};
        for (int v = 0; v < kVoices; ++v) {
            if (!((bar[v] >> step_) & 1u)) continue;
            drums_[v].setAccent(accented ? 0.55f + 0.45f * accent_ : 0.55f - 0.25f * accent_);
            gain_[v] = group_[kGroup[v]];
            drums_[v].trigger();
        }
    }

    Cr78 drums_[kVoices];
    float panL_[kVoices] = {}, panR_[kVoices] = {}, gain_[kVoices] = {};
    Pattern pattern_;
    float sampleRate_ = 44100, bpm_ = 120, accent_ = 0.6f, level_ = 0.8f;
    float group_[4] = {0.8f, 0.8f, 0.7f, 0.7f};
    double sinceStep_ = 1e9, sinceBeat_ = 0, beatSamples_ = 0;
    int rhythm_ = 0, variation_ = 2, step_ = -1, stepInBeat_ = 0;
    int stepGate_ = 0, barGate_ = 0, accentGate_ = 0;
    bool barB_ = false, extClock_ = false, running_ = true, haveBeat_ = false;
    uint32_t fillBar_[kVoices + 1] = {};
    uint32_t bars_ = 0;                        ///< maten sinds de start, de lopende meegeteld
    int fill_ = 0, fillEvery_ = 0, fillSteps_ = 16, fillBeats_ = 4;
    bool filling_ = false, fillArmed_ = false, fillButton_ = false, fillHigh_ = false;
    bool startHigh_ = false, clockHigh_ = false, clockEdge_ = false, resetHigh_ = false, resetEdge_ = false;
};

}  // namespace mmb_dsp
