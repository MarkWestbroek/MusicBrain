#pragma once
/**
 * @file MorphRuntime.h
 * @brief Voert een morph-patch uit op de Teensy (FW-MORPH-2).
 *
 * @details
 * Een morph-patch is de fusie van patch A en B op hetzelfde rack (zie
 * doc/plans/morph-a-b.md). De editor rekent uit wát er morpht en stuurt dat
 * in de config mee; de brain doet het mengen zelf, zodat de stand met een
 * LFO of het mod wheel kan bewegen zonder dat er een pc aan hangt.
 *
 * In de config:
 * ```
 * patch.connections[i].morph       "a" | "b" | "as" | "bs" | "ax" | "bx"
 * patch.connections[i].attenuation begingewicht van die kabel
 * patch.morph = {
 *   "module":   "<id van de MORPH-module>",
 *   "controls": [ { "m": ["<moduleId>", …],   // alle stemmen van een poly-module
 *                   "c": "<controlId>",
 *                   "v": [ … ],                // waarden, gelijk verdeeld over t = 0..1
 *                   "s": 1 } ]                 // 1 = stappen (schakelaar), weg = interpoleren
 * }
 * ```
 *
 * De stand komt van de MORPH-module (`mb::runtime::Morph`, uitgang `t`).
 * Per CV-tik: de kabelgewichten in AudioGraph en CvGraph; om de vier tikken
 * de knoppen, en alleen de knoppen waarvan de waarde verandert. De
 * rekenregels staan in `mb::runtime::morph` en zijn in de kern getest.
 *
 * `setControl` gaat rechtstreeks naar de modules en niet via
 * `ProjectRuntime::setControlAndPersist`: de patch in het geheugen houdt
 * de stand van de schuif, zodat een patchwissel en terug weer daar begint.
 */

#include "AudioGraph.h"
#include "CvGraph.h"
#include "TeensyLink.h"
#include "mb/runtime/Module.h"
#include "mb/runtime/Morph.h"
#include <ArduinoJson.h>
#include <cmath>
#include <memory>
#include <string>
#include <unordered_map>
#include <vector>

namespace mmb_link {

class MorphRuntime {
public:
    /** Vergeet de vorige morph (de modulepointers kunnen daarna verlopen). */
    void tearDown() {
        morph_ = nullptr;
        controls_.clear();
        lastT_ = -1.0f;
        divider_ = 0;
        controlsDue_ = false;
    }

    /** Lees `patch.morph`. Zonder dat veld (een gewone patch) doet `tick()` niets. */
    void build(
        JsonObjectConst patch,
        const std::unordered_map<std::string, std::unique_ptr<mb::runtime::Module>>& instances)
    {
        tearDown();
        JsonObjectConst m = patch["morph"].as<JsonObjectConst>();
        if (m.isNull()) return;
        const char* moduleId = m["module"] | "";
        const auto it = instances.find(std::string{moduleId});
        if (it == instances.end() || !it->second
            || it->second->outputPortKind("t") != mb::runtime::Module::PortKind::Cv) {
            TeensyLink::logf("Morph: module '%s' niet gevonden; de patch staat stil op de schuif", moduleId);
            return;
        }
        morph_ = it->second.get();

        int targets = 0;
        for (JsonObjectConst e : m["controls"].as<JsonArrayConst>()) {
            Control c;
            c.id = e["c"] | "";
            c.step = (e["s"] | 0) != 0;
            bool first = true;
            for (JsonVariantConst x : e["v"].as<JsonArrayConst>()) {
                if (first) {
                    // Zelfde volgorde als ProjectRuntime::applyControlState: een
                    // toggle is bool, een geheel getal int32, de rest float.
                    c.type = x.is<bool>() ? Type::Bool : (c.step && x.is<long>()) ? Type::Int : Type::Float;
                    first = false;
                }
                c.values.push_back(x.is<bool>() ? (x.as<bool>() ? 1.0f : 0.0f) : x.as<float>());
            }
            for (JsonVariantConst id : e["m"].as<JsonArrayConst>()) {
                const auto mi = instances.find(std::string{id | ""});
                if (mi != instances.end() && mi->second) c.modules.push_back(mi->second.get());
            }
            if (c.id.empty() || c.values.empty() || c.modules.empty()) continue;
            targets += static_cast<int>(c.modules.size());
            controls_.push_back(std::move(c));
        }
        TeensyLink::logf("Morph: module=%s knoppen=%d (%d doelen)",
                         moduleId, static_cast<int>(controls_.size()), targets);
    }

    /** Eén CV-tik: na `tickCvModules()` en `CvGraph::tickBridge()`. */
    void tick(AudioGraph& audio, CvGraph& cv) {
        if (!morph_) return;
        const float t = morph_->readCvPort("t");
        // Kleine rimpels overslaan, maar de randen altijd halen (exact A of B).
        const bool edge = (t <= 0.0f || t >= 1.0f);
        if (t != lastT_ && (lastT_ < 0.0f || edge || std::fabs(t - lastT_) >= 0.0005f)) {
            lastT_ = t;
            audio.setMorph(t);
            cv.setMorph(t);
            controlsDue_ = true;
        }
        // Knoppen om de vier tikken (250 Hz): een setControl is duurder dan
        // een gain, en voor een knop hoor je het verschil niet.
        if (++divider_ < kControlDivider) return;
        divider_ = 0;
        if (!controlsDue_) return;
        controlsDue_ = false;
        for (auto& c : controls_) applyControl(c, lastT_);
    }

    bool active() const { return morph_ != nullptr; }
    float t() const { return lastT_ < 0.0f ? 0.0f : lastT_; }
    int controlCount() const { return static_cast<int>(controls_.size()); }

private:
    enum class Type : std::uint8_t { Float, Int, Bool };
    struct Control {
        std::vector<mb::runtime::Module*> modules;
        std::string id;
        std::vector<float> values;
        bool step = false;
        Type type = Type::Float;
        float last = 0.0f;
        bool primed = false;
    };
    static constexpr int kControlDivider = 4;

    static void applyControl(Control& c, float t) {
        const int n = static_cast<int>(c.values.size());
        const float value = c.step
            ? c.values[mb::runtime::morph::tableStep(n, t)]
            : mb::runtime::morph::tableLerp(c.values.data(), n, t);
        if (c.primed && value == c.last) return;
        c.last = value;
        c.primed = true;
        mb::runtime::ControlValue cv{value};
        if (c.type == Type::Bool)     cv = mb::runtime::ControlValue{value >= 0.5f};
        else if (c.type == Type::Int) cv = mb::runtime::ControlValue{static_cast<int32_t>(std::lround(value))};
        for (auto* m : c.modules) m->setControl(c.id, cv);
    }

    mb::runtime::Module* morph_ = nullptr;
    std::vector<Control> controls_;
    float lastT_ = -1.0f;
    int divider_ = 0;
    bool controlsDue_ = false;
};

}  // namespace mmb_link
