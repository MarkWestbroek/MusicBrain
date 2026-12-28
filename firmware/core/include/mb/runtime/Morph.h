#pragma once
/**
 * @file Morph.h
 * @brief MORPH: de stand van een morph tussen patch A en B, als module.
 *
 * @details
 * Een morph-patch is de fusie van twee patches op hetzelfde rack (zie
 * doc/plans/morph-a-b.md). Hoe ver hij tussen A en B staat is één getal,
 * `t` (0 = A, 1 = B). Deze module rekent dat getal uit, zodat het met een
 * kabel te sturen is: mod wheel, aftertouch, een LFO, een envelope.
 *
 * ```
 * t = clamp(t0 + depth * cv, 0, 1)
 * ```
 *
 * De module weet niets van kabels of knoppen. Wat er met `t` gebeurt, doet
 * de gastheer: op de Teensy `MorphRuntime` (kabelgewichten in AudioGraph en
 * CvGraph, knopstanden via `setControl`), in de simulator de editor. De
 * rekenregels daarvoor staan hieronder in `mb::runtime::morph`, zodat beide
 * dezelfde gebruiken en ze zonder hardware te toetsen zijn.
 *
 * Port map:
 * | Dir | portId | Kind | Betekenis                                  |
 * |-----|--------|------|--------------------------------------------|
 * | in  | `cv`   | Cv   | Modulatie (0..1 of −1..1)                  |
 * | out | `t`    | Cv   | De werkelijke stand, 0..1                  |
 *
 * Controls: `t0` (0..1, de stand zonder modulatie), `depth` (−1..1, hoe ver
 * de cv de stand beweegt), `slew` (0..200 ms, strijkt sprongen glad; een
 * mod wheel komt in 127 stapjes binnen).
 */

#include "CvModule.h"
#include "Registry.h"
#include <cmath>
#include <cstdint>
#include <memory>
#include <string_view>

namespace mb::runtime {

namespace morph {

/** Hoe een gewogen kabel op `t` reageert. De letters gaan zo de config in. */
enum class Kind : std::uint8_t {
    None = 0,   ///< geen morph-kabel: gewicht 1
    FadeA,      ///< "a":  1 − t
    FadeB,      ///< "b":  t
    SnapA,      ///< "as": 1 onder de helft, anders 0 (gate, trigger)
    SnapB,      ///< "bs": 0 onder de helft, anders 1
    ExclA,      ///< "ax": max(0, 1 − 2t)  (lus die alleen in de fusie bestaat)
    ExclB,      ///< "bx": max(0, 2t − 1)
};

inline Kind parseKind(std::string_view code) {
    if (code == "a")  return Kind::FadeA;
    if (code == "b")  return Kind::FadeB;
    if (code == "as") return Kind::SnapA;
    if (code == "bs") return Kind::SnapB;
    if (code == "ax") return Kind::ExclA;
    if (code == "bx") return Kind::ExclB;
    return Kind::None;
}

inline float clamp01(float x) {
    if (!(x == x)) return 0.0f;                 // NaN
    return x < 0.0f ? 0.0f : x > 1.0f ? 1.0f : x;
}

/** Gewicht van een kabel op stand @p t (gelijk aan `cableWeight` in de editor). */
inline float weight(Kind kind, float t) {
    const float u = clamp01(t);
    switch (kind) {
        case Kind::FadeA: return 1.0f - u;
        case Kind::FadeB: return u;
        case Kind::SnapA: return u < 0.5f ? 1.0f : 0.0f;
        case Kind::SnapB: return u < 0.5f ? 0.0f : 1.0f;
        case Kind::ExclA: { const float w = 1.0f - 2.0f * u; return w > 0.0f ? w : 0.0f; }
        case Kind::ExclB: { const float w = 2.0f * u - 1.0f; return w > 0.0f ? w : 0.0f; }
        default:          return 1.0f;
    }
}

/**
 * Een knop op stand @p t uit een tabel van @p n waarden, gelijk verdeeld
 * over 0..1. De editor rekent de tabel uit (met de taper van de knop), dus
 * de firmware hoeft geen tapers te kennen.
 */
inline float tableLerp(const float* v, int n, float t) {
    if (n <= 0) return 0.0f;
    if (n == 1) return v[0];
    const float x = clamp01(t) * static_cast<float>(n - 1);
    int i = static_cast<int>(x);
    if (i >= n - 1) return v[n - 1];
    const float f = x - static_cast<float>(i);
    return v[i] + (v[i + 1] - v[i]) * f;
}

/**
 * Index in een stappentabel (schakelaars, toggles, knoppen met vaste
 * stappen): de dichtstbijzijnde waarde, geen tussenstand. Een tabel van
 * twee waarden wisselt dus precies op de helft.
 */
inline int tableStep(int n, float t) {
    if (n <= 1) return 0;
    const int i = static_cast<int>(std::floor(clamp01(t) * static_cast<float>(n - 1) + 0.5f));
    return i < 0 ? 0 : i > n - 1 ? n - 1 : i;
}

}  // namespace morph

/** @brief De stand van de morph, te sturen met een kabel. */
class Morph final : public CvModule {
public:
    static constexpr const char* kTypeId = "tp_mmb_morph";

    explicit Morph(std::string_view id) : CvModule(kTypeId, id) {}

    void tick() override {
        const float target = morph::clamp01(t0_ + depth_ * cv_);
        if (!primed_) { t_ = target; primed_ = true; return; }
        t_ += slew_ * (target - t_);
        // Een one-pole komt nooit helemaal aan; de randen moeten exact A en B zijn.
        if (std::fabs(target - t_) < 1e-4f) t_ = target;
    }

    PortKind outputPortKind(std::string_view portId) const override {
        return portId == "t" ? PortKind::Cv : PortKind::None;
    }
    PortKind inputPortKind(std::string_view portId) const override {
        return portId == "cv" ? PortKind::Cv : PortKind::None;
    }
    float readCvPort(std::string_view portId) const override {
        return portId == "t" ? t_ : 0.0f;
    }
    void writeCvPort(std::string_view portId, float value) override {
        if (portId == "cv") cv_ = (value == value) ? value : 0.0f;
    }

    void setControl(std::string_view controlId, ControlValue value) override {
        float number = 0.0f;
        if (auto* f = std::get_if<float>(&value))          number = *f;
        else if (auto* i = std::get_if<int32_t>(&value))   number = static_cast<float>(*i);
        else if (auto* b = std::get_if<bool>(&value))      number = *b ? 1.0f : 0.0f;
        if (!(number == number)) number = 0.0f;
        if (controlId == "t0") {
            t0_ = morph::clamp01(number);
        } else if (controlId == "depth") {
            depth_ = number < -1.0f ? -1.0f : number > 1.0f ? 1.0f : number;
        } else if (controlId == "slew") {
            const float ms = number < 0.0f ? 0.0f : number > 200.0f ? 200.0f : number;
            slew_ = ms < 0.5f ? 1.0f : 1.0f - std::exp(-1.0f / ms);
        }
    }

    /** De werkelijke stand (voor de gastheer). */
    float t() const { return t_; }

    static void registerFactory() {
        auto& registry = Registry::global();
        if (registry.has(kTypeId)) return;
        registry.register_(kTypeId, [](std::string_view id) -> std::unique_ptr<Module> {
            return std::make_unique<Morph>(id);
        });
    }

private:
    float t0_ = 0.0f, depth_ = 1.0f, cv_ = 0.0f, t_ = 0.0f;
    float slew_ = 1.0f - 0.818731f;   // 5 ms
    bool primed_ = false;
};

}  // namespace mb::runtime
