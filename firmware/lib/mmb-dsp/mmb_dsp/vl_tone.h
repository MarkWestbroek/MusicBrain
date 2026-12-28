#pragma once
// VL-TONE: de stem van de Casio VL-1 (1981), mono.
//
// De VL-1 maakt zijn klank in één chip: een pulsvorm op een raster van
// zestienden van de periode, een envelope in 15 niveaus die om de 12 ms een
// stap zet, en daarachter een kleine analoge schakeling (een condensator die
// via de puls oplaadt en langzaam leegloopt) die de trapjes van de envelope
// rondt. De klank kies je met een getal van acht cijfers uit het
// rekenmachinegeheugen: golfvorm, attack, decay, sustainniveau, sustaintijd,
// release, vibrato, tremolo. Hier is elk cijfer een knop van 0 tot 9.
// Daarnaast de octaafschakelaar (Low, Middle, High) en de stemschroef.
//
// Golfvormen 0..9: Piano (puls 11/16), Fantasy (blok, octaaf hoger), Violin
// (vijf pulsen van afnemende breedte), Flute (blok), Guitar 1 en 2 (smalle
// pulsen, octaaf lager), English Horn (smalle puls, octaaf lager) en
// Electro 1..3: Piano, Fantasy en Violin die om de ~10 ms een octaaf
// omlaag en weer terug springen.
//
// Bron van de tabellen (golfvormen, envelope-tijden, de RC-schakeling): de
// VL1-emulator van PolyValens (2006), vrijgegeven onder CC0-1.0 of MIT
// (github.com/linuxmao-org/VL1-emulator). Dat zijn metingen van een
// emulatie, niet van de chip; nog niet tegen een echt apparaat geijkt. De
// code hier is eigen: pulsen met polyBLEP in plaats van 16x oversampling.
//
// Header-only; gedeeld door Teensy (VlToneModule.h) en browser
// (vltone_wasm.cc).
#include "oversample.h"

namespace mmb_dsp {

class VlTone {
public:
    enum Control { Sound, Attack, Decay, SusLevel, SusTime, Release, Vibrato, Tremolo, Octave, Tune, Level, kControls };
    enum CvIn { Voct, Gate, kCvIns };
    enum CvOut { Env, kCvOuts };
    // Standaard de preset Fantasy: 1 0 0 9 9 6 3 0.
    static constexpr float kDefaults[kControls] = {1, 0, 0, 9, 9, 6, 3, 0, 1, 0, 0.8f};

    void Init(float sampleRate) {
        *this = VlTone();
        sampleRate_ = finiteClamp(sampleRate, 8000, 192000, 44100);
        unitSamples_ = kUnit * sampleRate_;
        tickSamples_ = 0.0104f * sampleRate_;               // tempostand 4 van de VL-1
        charge_ = 1 / (600.0f * 3.3e-6f * sampleRate_);
        discharge_ = 1 / (33000.0f * 3.3e-6f * sampleRate_);
        dcCoefficient_ = 1 - 2 * 3.14159265f * 12 / sampleRate_;
        prepare();
    }

    void setControl(int control, float value) {
        switch (control) {
            case Sound: sound_ = digit(value, 1); break;
            case Attack: attack_ = digit(value, 0); break;
            case Decay: decay_ = digit(value, 0); break;
            case SusLevel: susLevel_ = digit(value, 9); break;
            case SusTime: susTime_ = digit(value, 9); break;
            case Release: release_ = digit(value, 6); break;
            case Vibrato: vibrato_ = digit(value, 3); break;
            case Tremolo: tremolo_ = digit(value, 0); break;
            case Octave: octave_ = static_cast<int>(finiteClamp(value, 0, 2, 1) + 0.5f) - 1; break;   // 0 Low, 1 Middle, 2 High
            case Tune: tune_ = finiteClamp(value, -1, 1, 0); break;
            case Level: level_ = finiteClamp(value, 0, 1, 0.8f); break;
            default: return;
        }
        prepare();
    }

    void setCv(int input, float value) {
        if (input == Voct) { voct_ = finiteClamp(value, -5, 5, 0); return; }
        if (input != Gate) return;
        const bool high = value >= 0.5f;
        if (high && !gateHigh_) noteOn();
        else if (!high && gateHigh_) {
            if (phase_ == kAttack) releasePending_ = true;   // de attack maakt altijd af
            else if (phase_ != kIdle) startRelease();
        }
        gateHigh_ = high;
    }
    float cvOut(int output) const { return output == Env ? step_ * (1 / 15.0f) : 0; }

    void Process(const float* const*, float* const* out, int frames) {
        const Shape& shape = kShapes[wave_];
        const float base = 261.6256f * std::exp2(voct_ + octave_ + tune_ * (1 / 12.0f)) * shape.pitch;
        for (int frame = 0; frame < frames; ++frame) {
            if (phase_ == kIdle && cap_ < 1e-4f) {
                // Stil: alleen de gelijkstroomblokker laten uitlopen.
                const float y = -dcIn_ + dcCoefficient_ * dcOut_;
                dcIn_ = 0; dcOut_ = y;
                out[0][frame] = y * level_;
                continue;
            }
            envelope();
            // Vibrato en tremolo: sinus, opnieuw gestart bij de aanslag.
            float bend = 1, tremolo = 1;
            if (vibrato_) { vibPhase_ += vibIncrement_; if (vibPhase_ >= 1) vibPhase_ -= 1; bend = 1 + vibDepth_ * sine(vibPhase_); }
            if (tremolo_) { tremPhase_ += tremIncrement_; if (tremPhase_ >= 1) tremPhase_ -= 1; tremolo = 0.5f + 0.5f * sine(tremPhase_ + 0.25f); }
            // Electro: om de tik een octaaf omlaag en terug.
            if (electro_ && ++tickCount_ >= tickSamples_) { tickCount_ -= tickSamples_; low_ = !low_; }
            float increment = base * bend * (electro_ && low_ ? 0.5f : 1.0f) / sampleRate_;
            if (increment > 0.45f) increment = 0.45f;
            osc_ += increment;
            if (osc_ >= 1) osc_ -= 1;
            // Pulsvorm: begint hoog, wisselt op elke rand; polyBLEP per rand.
            float pulse = 0;
            for (int edge = 0; edge + 1 < shape.edges; edge += 2)
                if (osc_ >= shape.edge[edge] && osc_ < shape.edge[edge + 1]) { pulse = 1; break; }
            for (int edge = 0; edge < shape.edges; ++edge) {
                float t = osc_ - shape.edge[edge];
                if (t < 0) t += 1;
                pulse += ((edge & 1) ? -0.5f : 0.5f) * blep(t, increment);
            }
            const float high = pulse < 0 ? 0 : pulse > 1 ? 1 : pulse;   // deel van dit sample dat de puls hoog is
            // De condensator: laadt via 600 ohm als de puls hoog is, loopt leeg via 33k.
            const float drive = step_ * (1 / 15.0f) * tremolo * 5.0f - 0.6f;
            if (drive > cap_) cap_ += high * (drive - cap_) * charge_;
            cap_ -= (drive > cap_ ? 1 - high : 1.0f) * cap_ * discharge_;
            float amp = 0.131033183f * cap_ * cap_ + 0.246632173f * cap_ - 0.219399434f;
            if (amp < 0 || step_ == 0) amp = 0;
            const float x = pulse * amp * (1 / 3.4f);
            const float y = x - dcIn_ + dcCoefficient_ * dcOut_;
            dcIn_ = x; dcOut_ = y;
            out[0][frame] = y * level_;
        }
    }

private:
    enum Phase { kIdle, kAttack, kDecay, kSustain, kRelease };
    struct Shape { int edges; float edge[10]; float pitch; };
    static constexpr float kUnit = 2400.0f / 200000.0f;   // 12 ms: de klok van de chip gedeeld door 2400
    // Randen in delen van de periode; de eerste (0) is omhoog, dan om en om.
    static constexpr Shape kShapes[7] = {
        {2, {0, 11 / 16.0f}, 1.0f},                                                              // Piano
        {2, {0, 0.5f}, 2.0f},                                                                    // Fantasy
        {10, {0, 4 / 16.0f, 5 / 16.0f, 8 / 16.0f, 9 / 16.0f, 11 / 16.0f, 12 / 16.0f, 13 / 16.0f, 14 / 16.0f, 15 / 16.0f}, 1.0f},   // Violin
        {2, {0, 0.5f}, 1.0f},                                                                    // Flute
        {4, {0, 1 / 16.0f, 7 / 16.0f, 8 / 16.0f}, 0.5f},                                         // Guitar 1
        {6, {0, 1 / 16.0f, 2 / 16.0f, 6 / 16.0f, 8 / 16.0f, 10 / 16.0f}, 0.5f},                  // Guitar 2
        {2, {0, 1 / 7.0f}, 0.5f},                                                                // English Horn
    };
    // Envelope-tabellen: beginniveau en duur in eenheden van 12 ms, per cijfer 0..9.
    static constexpr float kAttackFrom[10] = {15, 11, 7, 5, 4, 4, 3, 3, 3, 3};
    static constexpr float kAttackUnits[10] = {0, 1, 4, 7, 10, 13, 16, 19, 22, 25};
    static constexpr float kDecayUnits[10] = {0, 9, 18, 27, 39, 48, 58, 67, 78, 87};
    static constexpr float kSustainLevel[10] = {1, 2, 4, 6, 8, 10, 12, 13, 14, 15};
    static constexpr float kSustainUnits[10] = {0, 79, 154, 231, 312, 389, 467, 543, 615, -1};   // -1: blijft staan
    static constexpr float kReleaseUnits[10] = {0, 26, 48, 73, 96, 116, 142, 167, 193, 217};

    static int digit(float value, int fallback) { return static_cast<int>(finiteClamp(value, 0, 9, fallback) + 0.5f); }
    static float blep(float t, float dt) {
        if (dt <= 0) return 0;
        if (t < dt) { t /= dt; return t + t - t * t - 1; }
        if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
        return 0;
    }
    /** Sinus van een fase 0..1 (parabool met correctie; fout < 0,1 %). */
    static float sine(float phase) {
        phase -= static_cast<int>(phase);
        const float x = phase < 0.5f ? phase : phase - 1;          // -0,5..0,5
        const float y = 16 * x * (0.5f - (x < 0 ? -x : x));         // parabool
        return 0.225f * (y * (y < 0 ? -y : y) - y) + y;
    }

    void prepare() {
        electro_ = sound_ >= 7;
        wave_ = electro_ ? sound_ - 7 : sound_;
        // De emulatie: vibrato 15/cijfer Hz, tremolo 35/cijfer Hz; de diepte
        // van het vibrato groeit met de periode (0,112/f).
        if (vibrato_) { const float hz = 15.0f / vibrato_; vibIncrement_ = hz / sampleRate_; vibDepth_ = 0.1123f / hz; }
        if (tremolo_) tremIncrement_ = (35.0f / tremolo_) / sampleRate_;
    }

    void noteOn() {
        releasePending_ = false;
        if (phase_ == kIdle) { osc_ = 0; tickCount_ = 0; low_ = false; }
        vibPhase_ = 0; tremPhase_ = 0;
        phase_ = kAttack;
        level15_ = kAttackFrom[attack_];
        // Attack 0: meteen vol, en 18 ms vasthouden.
        const float samples = attack_ ? kAttackUnits[attack_] * unitSamples_ : 0.018f * sampleRate_;
        slope_ = attack_ ? (15 - level15_) / samples : 0;
        remaining_ = samples;
        rising_ = true;
        step_ = static_cast<int>(level15_ + 0.999f);
        unitCount_ = 0;
    }
    void startDecay() {
        if (decay_ == 0) { level15_ = kSustainLevel[susLevel_]; step_ = static_cast<int>(level15_); startSustain(); return; }
        phase_ = kDecay; rising_ = false;
        slope_ = -15 / (kDecayUnits[decay_] * unitSamples_);
    }
    void startSustain() {
        phase_ = kSustain; rising_ = false;
        const float units = kSustainUnits[susTime_];
        slope_ = units < 0 ? 0 : units == 0 ? -1e9f : -15 / (units * unitSamples_);
    }
    void startRelease() {
        phase_ = kRelease; rising_ = false; releasePending_ = false;
        const float units = kReleaseUnits[release_];
        slope_ = units == 0 ? -1e9f : -14 / (units * unitSamples_);
    }
    /** Eén sample van de envelope: de lijn loopt door, het niveau stapt om de 12 ms. */
    void envelope() {
        if (phase_ == kIdle) { step_ = 0; return; }
        level15_ += slope_;
        if (phase_ == kAttack) {
            if (level15_ > 15) level15_ = 15;
            if (--remaining_ <= 0) {
                level15_ = 15; step_ = 15;
                if (releasePending_) startRelease(); else startDecay();
            }
        } else if (phase_ == kDecay) {
            if (level15_ <= kSustainLevel[susLevel_]) startSustain();
        }
        if (level15_ <= 0) { level15_ = 0; step_ = 0; phase_ = kIdle; return; }
        if (++unitCount_ >= unitSamples_) {
            unitCount_ -= unitSamples_;
            step_ = rising_ ? static_cast<int>(level15_ + 0.999f) : static_cast<int>(level15_);
            if (step_ > 15) step_ = 15;
            if (step_ <= 0) { step_ = 0; level15_ = 0; phase_ = kIdle; }
        }
    }

    float sampleRate_ = 44100, unitSamples_ = 529, tickSamples_ = 459;
    float charge_ = 0, discharge_ = 0, dcCoefficient_ = 0.998f;
    float voct_ = 0, tune_ = 0, level_ = 0.8f;
    float osc_ = 0, cap_ = 0, dcIn_ = 0, dcOut_ = 0;
    float level15_ = 0, slope_ = 0, remaining_ = 0, unitCount_ = 0, tickCount_ = 0;
    float vibPhase_ = 0, vibIncrement_ = 0, vibDepth_ = 0, tremPhase_ = 0, tremIncrement_ = 0;
    int sound_ = 1, wave_ = 1, attack_ = 0, decay_ = 0, susLevel_ = 9, susTime_ = 9, release_ = 6, vibrato_ = 3, tremolo_ = 0;
    int octave_ = 0, step_ = 0;
    Phase phase_ = kIdle;
    bool gateHigh_ = false, releasePending_ = false, rising_ = false, electro_ = false, low_ = false;
};

}  // namespace mmb_dsp
