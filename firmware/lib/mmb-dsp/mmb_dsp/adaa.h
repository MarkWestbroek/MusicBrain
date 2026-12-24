#pragma once
// Anti-aliasing voor vervormers: de "antiderivative"-methode (ADAA, eerste
// orde).
//
// Bronnen:
//   J. D. Parker, V. Zavalishin, E. Le Bihan, "Reducing the Aliasing of
//   Nonlinear Waveshaping Using Continuous-Time Convolution", Proc. 19th Int.
//   Conf. on Digital Audio Effects (DAFx-16), Brno, 2016.
//   S. Bilbao, F. Esqueda, J. D. Parker, V. Välimäki, "Antiderivative
//   Antialiasing for Memoryless Nonlinearities", IEEE Signal Processing
//   Letters 24(7), 2017.
// Deze implementatie is eigen werk naar die artikelen.
//
// Een vervormer f(u) per sample maakt boventonen die boven Nyquist
// terugvouwen; een harde knik maakt er zoveel dat zelfs 4× overbemonsteren
// niet genoeg is (doc/dsp-check-2026-10.md: een brom op 108 Hz in Drive en
// Tube). ADAA rekent niet f(u[n]) maar het gemiddelde van f over het stukje
// tussen u[n−1] en u[n]:
//
//     y[n] = (A(u[n]) − A(u[n−1])) / (u[n] − u[n−1]),   A' = f  (A = anti)
//
// Dat is een kleine laagdoorlaat op precies de plekken waar f knikt, en het
// dempt de teruggevouwen boventonen sterk, voor een paar bewerkingen per
// sample. Bij een heel klein verschil (bijna stilstaand signaal) valt hij
// terug op f van het midden. Er komt een halve sample vertraging bij.
//
// Werkt zowel binnen Oversampler4 (dubbele bescherming) als op de gewone
// samplefrequentie. Header-only; gedeeld door Teensy en browser.
#include <cmath>
#include <cstdint>
#include <cstring>

namespace mmb_dsp {

/** log(cosh(u)), numeriek stabiel ook voor grote |u|: de primitieve van tanh. */
inline float logCosh(float u) {
    const float a = std::fabs(u);
    return a + std::log1p(std::exp(-2 * a)) - 0.69314718f;
}

/** Natuurlijke logaritme zonder bibliotheekaanroep, voor x > 0 (geen
 *  denormalen): exponent uit de bits, de mantisse naar [0,707, 1,414) en dan
 *  de reeks van atanh. Fout onder 1e-7 en doorlopend over de octaafgrenzen,
 *  wat ADAA nodig heeft (die deelt een verschil van twee primitieven door een
 *  kleine stap). Eén deling en een handvol vermenigvuldigingen: op de Teensy
 *  kostte `std::log` per overbemonsterd sample te veel (fw 0.5.107). */
inline float fastLog(float x) {
    uint32_t bits;
    std::memcpy(&bits, &x, sizeof bits);
    int exponent = static_cast<int>(bits >> 23) - 127;
    bits = (bits & 0x007FFFFFu) | 0x3F800000u;         // mantisse in [1, 2)
    float m;
    std::memcpy(&m, &bits, sizeof m);
    if (m > 1.41421356f) { m *= 0.5f; ++exponent; }
    const float s = (m - 1) / (m + 1), s2 = s * s;
    return exponent * 0.69314718f + 2 * s * (1 + s2 * (0.33333333f + s2 * (0.2f + s2 * 0.14285714f)));
}

/** e^x zonder bibliotheekaanroep, voor -80 < x < 80: 2^n uit de bits en
 *  2^f (f in [0, 1)) als veelterm die op beide randen precies klopt, dus
 *  doorlopend. Relatieve fout onder 3e-7. */
inline float fastExp(float x) {
    const float y = x * 1.44269504f;
    int n = static_cast<int>(y);
    if (y < static_cast<float>(n)) --n;
    const float f = y - static_cast<float>(n);
    const float p = 1 + f + f * (1 - f) * (-0.306849778f + f * (-0.0666863918f + f * (-0.0108579155f + f * -0.00189705996f)));
    const uint32_t bits = static_cast<uint32_t>(n + 127) << 23;
    float scale;
    std::memcpy(&scale, &bits, sizeof scale);
    return p * scale;
}

/** log(cosh(u)) met `fastExp` en `fastLog`; boven |u| = 9 is de staart
 *  kleiner dan de resolutie van een float. */
inline float logCoshFast(float u) {
    const float a = std::fabs(u);
    if (a > 9.0f) return a - 0.69314718f;
    return a + fastLog(1 + fastExp(-2 * a)) - 0.69314718f;
}

/** Eén ADAA-trap rond een vervormer `f` met primitieve `F`. Per kanaal of
 *  per trap een eigen exemplaar (hij onthoudt de vorige ingang). */
struct Adaa1 {
    float prevU = 0, prevF = 0;
    void reset() { prevU = 0; prevF = 0; }
    template <class Fn, class AntiFn>
    float process(float u, Fn f, AntiFn anti) {
        const float Fu = anti(u);
        const float du = u - prevU;
        // De drempel schaalt mee: bij |u| ≫ 1 (veel gain) is F groot en geeft
        // een klein verschil anders afrondingsruis in float.
        const float tol = 1e-3f * (1 + std::fabs(u));
        const float y = std::fabs(du) > tol ? (Fu - prevF) / du : f(0.5f * (u + prevU));
        prevU = u; prevF = Fu;
        return y;
    }
    /** Zoals process, maar F van de vorige ingang wordt opnieuw berekend:
     *  voor een vervormer waarvan een parameter per sample verschuift (de
     *  voeding van een eindtrap met sag). */
    template <class Fn, class AntiFn>
    float processVarying(float u, Fn f, AntiFn anti) {
        prevF = anti(prevU);
        return process(u, f, anti);
    }
};

// ── vaak gebruikte vormen met hun primitieve ──────────────────────────────

/** tanh(u). */
struct TanhShape {
    static float f(float u) { return std::tanh(u); }
    static float anti(float u) { return logCosh(u); }
};

/** tanh(u) met `fastExp`: (1 - e^-2|u|) / (1 + e^-2|u|). */
inline float tanhFast(float u) {
    const float a = std::fabs(u);
    if (a > 9.0f) return u < 0 ? -1.0f : 1.0f;
    const float e = fastExp(-2 * a), t = (1 - e) / (1 + e);
    return u < 0 ? -t : t;
}

/** tanh(u) en zijn primitieve zonder bibliotheekaanroep, voor binnen een
 *  oversampler (op een vlak stuk valt ADAA terug op de vorm zelf, dus ook
 *  die moet goedkoop zijn). */
struct TanhShapeFast {
    static float f(float u) { return tanhFast(u); }
    static float anti(float u) { return logCoshFast(u); }
};

/** Lineair tot de knie `k`, daarboven een tanh-bocht naar ±1 (zoals
 *  limiter.h). Klinkt schoon tot de knie: voor een uitgangsbegrenzer die
 *  alleen ingrijpt als het te heet wordt. */
struct KneeShape {
    float k = 0.8f;
    float f(float u) const {
        const float a = std::fabs(u);
        if (a <= k) return u;
        const float y = k + (1 - k) * std::tanh((a - k) / (1 - k));
        return u < 0 ? -y : y;
    }
    float anti(float u) const {
        const float a = std::fabs(u);
        if (a <= k) return 0.5f * a * a;
        const float w = 1 - k;
        return 0.5f * k * k + k * (a - k) + w * w * logCosh((a - k) / w);
    }
};

/** Uitgangsbegrenzer met ADAA: schoon tot de knie, daarboven zacht naar ±1.
 *  Vervangt de harde `y > 1 ? 1 : y` aan het eind van een kern.
 *
 *  Op de gewone samplefrequentie zou ADAA in het lineaire stuk twee samples
 *  middelen (een laagdoorlaat: −2,5 dB op 10 kHz). Daarom gaat het signaal
 *  onveranderd door zolang het en zijn voorganger onder de knie blijven; ADAA
 *  werkt alleen waar de begrenzer echt ingrijpt. */
struct SoftLimit {
    KneeShape shape;
    Adaa1 adaa;
    explicit SoftLimit(float knee = 0.8f) { shape.k = knee; }
    float process(float u) {
        const bool clean = std::fabs(u) <= shape.k && std::fabs(adaa.prevU) <= shape.k;
        if (clean) { adaa.prevU = u; adaa.prevF = shape.anti(u); return u; }
        // Bij een heel grote ingang (1e9) rondt het quotiënt net boven 1 af
        // (1,00003): de belofte is ±1, dus vastzetten.
        const float y = adaa.process(u, [this](float v) { return shape.f(v); }, [this](float v) { return shape.anti(v); });
        return y > 1.0f ? 1.0f : y < -1.0f ? -1.0f : y;
    }
    void reset() { adaa.reset(); }
};

}  // namespace mmb_dsp
