#pragma once
// Karakterfilters: drie tweepolige filters die om hun vervorming bekend zijn,
// als één module met een Model-knop.
//
//   0  Steiner   naar het Steiner-Parker-filter (Synthacon, 1975): de
//                resonantie loopt over een versterker met diodes terug. Boven
//                een zekere stand zingt hij zelf, en de diodes begrenzen dat:
//                de piek krijst in plaats van te fluiten.
//   1  Wasp      naar het filter van de EDP Wasp (1978): de integratoren zijn
//                CMOS-inverters die als versterker misbruikt worden. Ze
//                verzadigen vroeg en scheef; het filter wordt vuil en nasaal
//                zodra je het aanstuurt, en zingt net niet zelf.
//   2  Polivoks  naar het filter van de Polivoks (1982): de integratoren zijn
//                opamps waarvan de stroom de snelheid bepaalt, zonder
//                condensatoren. Ze lopen tegen hun stijgsnelheid aan: hard,
//                schurend, en de resonantie slaat om in een vervormde toon.
//
// Dit zijn modellen naar het principe van de schakeling (waar de
// niet-lineariteit zit en hoe de resonantie begrensd wordt), niet doorgemeten
// op componentniveau en niet geijkt naast een origineel. De Polivoks heeft in
// het echt alleen laag- en banddoorlaat; de hoogdoorlaat is hier de derde
// uitgang van hetzelfde netwerk.
//
// Kern: een state-variable filter in vier deelstappen per sample (de ingang
// lineair geïnterpoleerd, de uitgang gemiddeld), met per model een andere
// niet-lineariteit. Header-only; gedeeld door Teensy en browser.
#include "oversample.h"

namespace mmb_dsp {

class CharFilter {
public:
    enum Control { Model, Cutoff, Resonance, Mode, Drive, CvAmount, Level, kControls };
    enum CvIn { CutoffCv, ResCv, kCvIns };
    enum { Steiner, Wasp, Polivoks, kModels };
    static constexpr int kCvOuts = 0;
    static constexpr float kDefaults[kControls] = {0.0f, 1000.0f, 0.4f, 0.0f, 0.2f, 4.0f, 0.8f};

    void Init(float sampleRate) {
        *this = CharFilter();
        sampleRate_ = finiteClamp(sampleRate, 8000, 192000, 44100);
        smooth_ = 1 - std::exp(-1 / (0.002f * sampleRate_));
        dcCoef_ = 1 - std::exp(-6.2831853f * 8.0f / sampleRate_);
    }

    void setControl(int control, float value) {
        switch (control) {
            case Model: model_ = static_cast<int>(finiteClamp(value, 0, kModels - 1, 0) + 0.5f); break;
            case Cutoff: cutoff_ = finiteClamp(value, 20, 18000, 1000); break;
            case Resonance: resonance_ = finiteClamp(value, 0, 1, 0.4f); break;
            case Mode: mode_ = static_cast<int>(finiteClamp(value, 0, 2, 0) + 0.5f); break;
            case Drive: drive_ = finiteClamp(value, 0, 1, 0.2f); break;
            case CvAmount: cvAmount_ = finiteClamp(value, 0, 7, 4); break;
            case Level: level_ = finiteClamp(value, 0, 1, 0.8f); break;
            default: break;
        }
    }
    void setCv(int input, float value) {
        if (input == CutoffCv) cutoffCv_ = finiteClamp(value, -2, 2, 0);
        else if (input == ResCv) resCv_ = finiteClamp(value, -1, 1, 0);
    }
    float cvOut(int) const { return 0; }

    /** out[0] = laag-, band- of hoogdoorlaat volgens Mode. */
    void Process(const float* const* in, float* const* out, int frames) {
        const float* input = in[0];
        const float target = finiteClamp(cutoff_ * std::exp2(cutoffCv_ * cvAmount_), 16, 18000, 1000);
        const float res = finiteClamp(resonance_ + resCv_, 0, 1, 0);
        const float gain = 1 + 5 * drive_;
        // De Wasp verzadigt zelf al op ±1: daar hoeft de uitgang minder terug.
        const float makeup = level_ / (1 + (model_ == Wasp ? 0.4f : 1.5f) * drive_);
        // Band genormeerd: zonder resonantie is de piek van de band 1/k = 0,5.
        const float bandGain = 2 - res;
        if (fc_ <= 0) fc_ = target;
        for (int frame = 0; frame < frames; ++frame) {
            const float x = (input ? finiteClamp(input[frame], -4, 4, 0) : 0) * gain;
            fc_ += smooth_ * (target - fc_);
            float f = 2 * std::sin(3.14159265f * fc_ / (kSteps * sampleRate_));
            if (f > 0.9f) f = 0.9f;
            float lowSum = 0, bandSum = 0, highSum = 0;
            for (int step = 0; step < kSteps; ++step) {
                const float xi = last_ + (x - last_) * ((step + 1) * (1.0f / kSteps));
                float high;
                if (model_ == Steiner) {
                    // Demping 2 (Q = 0,5), met een positieve terugkoppeling over diodes: bij
                    // res > 0,77 is de netto demping negatief en zingt hij tot de diodes klemmen.
                    const float feedback = 2.6f * res * diode(band_);
                    high = 2 * std::tanh(0.5f * xi) - low_ - (2 * band_ - feedback);      // ingangstrap: zachte knie
                    band_ += f * high;
                    low_ += f * band_;
                } else if (model_ == Wasp) {
                    // CMOS-inverters als integrator: vroege, scheve verzadiging. Net geen zelfoscillatie.
                    const float k = 2 - 1.92f * res;
                    high = cmos(xi) - low_ - k * band_;
                    band_ += f * inverter(high);
                    low_ += f * inverter(band_);
                } else {
                    // Opamps op hun stijgsnelheid: de integrator volgt niet harder dan kSlew. De
                    // resonantie loopt over een harde klem, zodat hij rond de cutoff blijft zingen
                    // (zonder klem zakt de toon weg in een driehoek op de stijgsnelheid).
                    const float feedback = 2.3f * res * clip(band_);
                    high = xi - low_ - (2 * band_ - feedback);
                    band_ += f * slew(high);
                    low_ += f * slew(band_);
                }
                band_ = finiteClamp(band_, -8, 8, 0);
                low_ = finiteClamp(low_, -8, 8, 0);
                lowSum += low_; bandSum += band_; highSum += high;
            }
            last_ = x;
            float y = (mode_ == 0 ? lowSum : mode_ == 1 ? bandSum * bandGain : highSum) * (1.0f / kSteps);
            // De scheve trap van de Wasp geeft gelijkspanning: die hoort niet op de uitgang.
            dc_ += dcCoef_ * (y - dc_);
            y = (y - dc_) * makeup;
            // Zachte knie vanaf 0,8: geen harde digitale klem op de uitgang.
            const float mag = y < 0 ? -y : y;
            if (mag > 0.8f) { const float over = 0.8f + 0.2f * std::tanh((mag - 0.8f) * 5.0f); y = y < 0 ? -over : over; }
            out[0][frame] = y;
        }
    }

private:
    static constexpr int kSteps = 4;
    /** Antiparallelle diodes: lineair tot een paar tienden, daarna klem op ±0,7. */
    static float diode(float v) { return 0.7f * std::tanh(v * (1 / 0.7f)); }
    /** Ingangstrap van de Wasp: scheef (even harmonischen). */
    static float cmos(float v) { return std::tanh(v + 0.18f * v * v) ; }
    /** CMOS-inverter als versterker: verzadigt vanaf ongeveer ±1. */
    static float inverter(float v) { return 1.1f * std::tanh(v * (1 / 1.1f)); }
    /** Stijgsnelheid: hard begrensd, met een klein rond stukje bij de knik. */
    static float slew(float v) {
        const float hard = v < -kSlew ? -kSlew : v > kSlew ? kSlew : v;
        return 0.7f * hard + 0.3f * kSlew * std::tanh(v * (1 / kSlew));
    }
    static constexpr float kSlew = 1.5f;
    /** Harde klem op ±1 met een klein rond stukje. */
    static float clip(float v) {
        const float hard = v < -1 ? -1 : v > 1 ? 1 : v;
        return 0.85f * hard + 0.15f * std::tanh(v);
    }

    float sampleRate_ = 44100, smooth_ = 0.01f, dcCoef_ = 0.001f;
    int model_ = 0, mode_ = 0;
    float cutoff_ = 1000, resonance_ = 0.4f, drive_ = 0.2f, cvAmount_ = 4, level_ = 0.8f;
    float cutoffCv_ = 0, resCv_ = 0;
    float fc_ = 0, low_ = 0, band_ = 0, last_ = 0, dc_ = 0;
};

}  // namespace mmb_dsp
