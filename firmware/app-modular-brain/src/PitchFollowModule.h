#pragma once
/**
 * @file PitchFollowModule.h
 * @brief Toonhoogtevolger: audio erin, V/Oct en gate eruit (typeId `tp_mmb_pitch`).
 *
 * mmb_dsp::PitchFollow (YIN, over de blokken verdeeld), dezelfde header als
 * de browser (`tools/mmb-wasm/pitch_wasm.cc`).
 *
 * Port map:
 * | Dir | portId | Kind  | Betekenis                                   |
 * |-----|--------|-------|---------------------------------------------|
 * | in  | `in`   | Audio | Eén stem: zang, fluit, een snaar            |
 * | out | `voct` | Cv    | Gevolgde toonhoogte, 1 V/oct rond C4        |
 * | out | `gate` | Gate  | Hoog zolang er een toon gevonden is         |
 * | out | `env`  | Cv    | Het volume van de ingang (0..1)             |
 * | out | `out`  | Audio | Thru: de ingang ongewijzigd                 |
 *
 * Controls: range (0 Low 28..780 Hz, 1 High 58..1570 Hz), sens (drempel:
 * 0 = -20 dB, 1 = -60 dB), glide (0..1), octave (-2..2).
 */

#include "AudioModule.h"
#include "KernelStream.h"
#include "mb/runtime/Registry.h"
#include "mmb_dsp/pitch_follow.h"
#include <memory>
#include <string_view>

namespace mmb_link {

class PitchFollowModule final : public AudioModule {
public:
    static constexpr const char* kTypeId = "tp_mmb_pitch";
    using Kernel = mmb_dsp::PitchFollow;
    explicit PitchFollowModule(std::string_view id) : AudioModule(kTypeId, id) {}

    AudioPort outputPort(std::string_view portId) const override {
        if (portId == "out") return {&stream_, 0, true};
        return {};
    }
    AudioPort inputPort(std::string_view portId) const override {
        if (portId == "in") return {&stream_, 0, true};
        return {};
    }
    PortKind outputPortKind(std::string_view portId) const override {
        if (portId == "out") return PortKind::Audio;
        if (portId == "voct" || portId == "env") return PortKind::Cv;
        if (portId == "gate") return PortKind::Gate;
        return PortKind::None;
    }
    PortKind inputPortKind(std::string_view portId) const override {
        if (portId == "in") return PortKind::Audio;
        return PortKind::None;
    }
    float readCvPort(std::string_view portId) const override {
        if (portId == "voct") return stream_.cvOut(Kernel::VoctOut);
        if (portId == "gate") return stream_.cvOut(Kernel::GateOut);
        if (portId == "env") return stream_.cvOut(Kernel::EnvOut);
        return 0.0f;
    }
    void setControl(std::string_view controlId, mb::runtime::ControlValue value) override {
        float number;
        if (const auto* f = std::get_if<float>(&value)) number = *f;
        else if (const auto* i = std::get_if<std::int32_t>(&value)) number = static_cast<float>(*i);
        else if (const auto* b = std::get_if<bool>(&value)) number = *b ? 1.0f : 0.0f;
        else return;
        if (controlId == "range") stream_.control(Kernel::Range, number);
        else if (controlId == "sens") stream_.control(Kernel::Sens, number);
        else if (controlId == "glide") stream_.control(Kernel::Glide, number);
        else if (controlId == "octave") stream_.control(Kernel::Octave, number);
    }
    void onRetire() override { stream_.active(false); }
    void onReuse() override { stream_.active(true); }
    static void registerFactory() {
        auto& registry = mb::runtime::Registry::global();
        if (registry.has(kTypeId)) return;
        registry.register_(kTypeId, [](std::string_view id) -> std::unique_ptr<mb::runtime::Module> {
            return std::make_unique<PitchFollowModule>(id);
        });
    }

private:
    mutable KernelStream<Kernel, 1, 1> stream_;
};

}  // namespace mmb_link
