#pragma once
/**
 * @file StrumModule.h
 * @brief Slagmotor voor gitaarakkoorden (typeId `tp_mmb_strum`).
 *
 * @details
 * Staat tussen de stemtoewijzer (MIDI-IN) en een polyfone klankbron (sampler).
 * Een akkoord dat in één keer wordt aangeslagen komt er als een slag uit: de
 * noten een paar milliseconden na elkaar, gesorteerd op toonhoogte. Een
 * neerslag gaat van laag naar hoog, een opslag van hoog naar laag en raakt
 * alleen de bovenste snaren. De toonhoogte zelf gaat buiten de module om van
 * MIDI-IN naar de klankbron; STRUM vertraagt alleen de gates en schaalt de
 * aanslag.
 *
 * Werking (1 kHz): de eerste nieuwe gate opent een verzamelvenster van
 * kCollectMs. Alle stemmen die in dat venster omhoog komen horen bij dezelfde
 * slag. Aan het eind van het venster worden ze op toonhoogte gesorteerd en
 * ingepland, `spread` ms per snaar. Eén losse noot gaat zonder spreiding door.
 *
 * Port map (acht cellen, k = 1..8):
 * | Richting | portId    | Domein | Betekenis                               |
 * |----------|-----------|--------|-----------------------------------------|
 * | in       | `voct_k`  | Cv     | toonhoogte van stem k (alleen sorteren)  |
 * | in       | `gate_k`  | Gate   | gate van stem k                          |
 * | in       | `vel_k`   | Cv     | aanslag van stem k                       |
 * | in       | `dir`     | Gate   | hoog = opslag (overstemt de knop Dir)    |
 * | uit      | `gout_k`  | Gate   | vertraagde gate                          |
 * | uit      | `vout_k`  | Cv     | aanslag, bij een opslag × `upvel`        |
 *
 * Controls: `spread` (ms per snaar, 0..40), `dir` (0 = neer, 1 = op,
 * 2 = wissel), `up` (aantal snaren bij een opslag, 1..8), `upvel` (aanslag van
 * een opslag, 0,3..1).
 */

#include "CvHelpers.h"
#include "mb/runtime/CvModule.h"
#include "mb/runtime/Registry.h"
#include <cmath>
#include <cstdint>
#include <memory>
#include <string_view>

namespace mmb_link {

class StrumModule final : public mb::runtime::CvModule {
public:
    static constexpr const char* kTypeId = "tp_mmb_strum";
    static constexpr int kVoices = 8;
    static constexpr int kCollectMs = 6;      ///< venster waarin noten bij één slag horen
    static constexpr int kMinPulseMs = 5;     ///< een gate die al weg is klinkt toch even
    static constexpr int kRestMs = 400;       ///< na zo'n pauze begint "wissel" weer met een neerslag

    explicit StrumModule(std::string_view id) : CvModule(kTypeId, id) {}

    void tick() override {
        bool anyNew = false;
        for (int v = 0; v < kVoices; ++v) {
            const bool high = gateIn_[v] >= 0.5f;
            if (edge_[v].rise(high)) { fresh_[v] = true; anyNew = true; }
            if (!high) {
                // Losgelaten: de uitgang volgt, behalve als de slag nog moet komen
                // (dan klinkt de noot kort) of de minimale puls nog loopt.
                if (fireIn_[v] < 0 && hold_[v] == 0) gateOut_[v] = false;
            }
        }
        if (anyNew && collect_ < 0) collect_ = kCollectMs;
        if (collect_ == 0) plan();
        if (collect_ >= 0) --collect_;

        for (int v = 0; v < kVoices; ++v) {
            if (relow_[v]) { gateOut_[v] = false; relow_[v] = false; continue; }   // één tick laag voor een nieuwe flank
            if (fireIn_[v] == 0) {
                gateOut_[v] = true;
                velOut_[v] = pendingVel_[v];
                hold_[v] = kMinPulseMs;
                fireIn_[v] = -1;
            } else if (fireIn_[v] > 0) {
                --fireIn_[v];
            } else if (hold_[v] > 0) {
                if (--hold_[v] == 0 && gateIn_[v] < 0.5f) gateOut_[v] = false;
            }
        }
        if (sinceStrum_ < kRestMs) ++sinceStrum_;
    }

    PortKind outputPortKind(std::string_view portId) const override {
        int k = 0;
        if (cell(portId, "gout_", k)) return PortKind::Gate;
        if (cell(portId, "vout_", k)) return PortKind::Cv;
        return PortKind::None;
    }
    PortKind inputPortKind(std::string_view portId) const override {
        int k = 0;
        if (portId == "dir" || cell(portId, "gate_", k)) return PortKind::Gate;
        if (cell(portId, "voct_", k) || cell(portId, "vel_", k)) return PortKind::Cv;
        return PortKind::None;
    }
    float readCvPort(std::string_view portId) const override {
        int k = 0;
        if (cell(portId, "gout_", k)) return gateOut_[k] ? 1.0f : 0.0f;
        if (cell(portId, "vout_", k)) return velOut_[k];
        return 0.0f;
    }
    void writeCvPort(std::string_view portId, float value) override {
        int k = 0;
        if (portId == "dir") { dirIn_ = value; dirPatched_ = true; }
        else if (cell(portId, "gate_", k)) gateIn_[k] = value;
        else if (cell(portId, "voct_", k)) voct_[k] = cvutil::clampFinite(value, -10.0f, 10.0f, 0.0f);
        else if (cell(portId, "vel_", k))  { velIn_[k] = cvutil::clampFinite(value, 0.0f, 1.0f, 0.8f); velPatched_ = true; }
    }

    void setControl(std::string_view controlId, mb::runtime::ControlValue value) override {
        const float v = cvutil::asFloat(value, 0.0f);
        const int number = static_cast<int>(std::floor(v + 0.5f));
        if      (controlId == "spread") spread_ = cvutil::clampFinite(v, 0.0f, 40.0f, 6.0f);
        else if (controlId == "dir")    dir_ = number < 0 ? 0 : number > 2 ? 2 : number;
        else if (controlId == "up")     up_ = number < 1 ? 1 : number > kVoices ? kVoices : number;
        else if (controlId == "upvel")  upVel_ = cvutil::clampFinite(v, 0.3f, 1.0f, 0.8f);
    }

    static void registerFactory() {
        auto& registry = mb::runtime::Registry::global();
        if (registry.has(kTypeId)) return;
        registry.register_(kTypeId, [](std::string_view id) -> std::unique_ptr<mb::runtime::Module> {
            return std::make_unique<StrumModule>(id);
        });
    }

private:
    /** `prefix` + cijfer 1..8 → k (0-based). */
    static bool cell(std::string_view portId, std::string_view prefix, int& k) {
        if (portId.size() != prefix.size() + 1 || portId.substr(0, prefix.size()) != prefix) return false;
        const char c = portId.back();
        if (c < '1' || c > '0' + kVoices) return false;
        k = c - '1';
        return true;
    }

    /** Einde van het verzamelvenster: sorteer de nieuwe stemmen en plan de slag. */
    void plan() {
        int order[kVoices];
        int n = 0;
        for (int v = 0; v < kVoices; ++v)
            if (fresh_[v]) { order[n++] = v; fresh_[v] = false; }
        if (n == 0) return;
        // Insertion sort op toonhoogte, laag → hoog.
        for (int i = 1; i < n; ++i) {
            const int x = order[i];
            int j = i - 1;
            while (j >= 0 && voct_[order[j]] > voct_[x]) { order[j + 1] = order[j]; --j; }
            order[j + 1] = x;
        }
        // Een losse noot is geen slag: hij gaat direct door en telt niet mee
        // voor het wisselen (ook niet als hij net te laat was voor het venster).
        bool upstroke = false;
        if (n > 1) {
            if (dirPatched_ && dirIn_ >= 0.5f) upstroke = true;
            else if (dir_ == 2) {
                if (sinceStrum_ >= kRestMs) nextUp_ = false;   // na een pauze eerst neer
                upstroke = nextUp_;
                nextUp_ = !nextUp_;
            } else upstroke = dir_ == 1;
            sinceStrum_ = 0;
        }

        // Bij een opslag doen alleen de bovenste `up` snaren mee.
        const int first = upstroke && n > up_ ? n - up_ : 0;
        for (int i = 0; i < n; ++i) {
            const int v = order[i];
            if (i < first) { fireIn_[v] = -1; continue; }   // overgeslagen snaar blijft stil
            const int pos = upstroke ? (n - 1 - i) : (i - first);
            fireIn_[v] = static_cast<int>(std::floor(static_cast<float>(pos) * spread_ + 0.5f));
            const float vel = velPatched_ ? velIn_[v] : 0.8f;
            pendingVel_[v] = upstroke ? vel * upVel_ : vel;
            if (gateOut_[v]) relow_[v] = true;
            hold_[v] = 0;
        }
    }

    cvutil::Edge edge_[kVoices];
    float gateIn_[kVoices] = {}, voct_[kVoices] = {}, velIn_[kVoices] = {};
    float dirIn_ = 0.0f;
    bool  dirPatched_ = false, velPatched_ = false;

    bool  fresh_[kVoices] = {}, gateOut_[kVoices] = {}, relow_[kVoices] = {};
    int   fireIn_[kVoices] = { -1, -1, -1, -1, -1, -1, -1, -1 };
    int   hold_[kVoices] = {};
    float pendingVel_[kVoices] = {}, velOut_[kVoices] = {};

    int   collect_ = -1, sinceStrum_ = kRestMs;
    bool  nextUp_ = false;

    float spread_ = 6.0f, upVel_ = 0.8f;
    int   dir_ = 2, up_ = 4;
};

}  // namespace mmb_link
