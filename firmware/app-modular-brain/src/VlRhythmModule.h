#pragma once
/**
 * @file VlRhythmModule.h
 * @brief De ritmebox van de Casio VL-1 (typeId `tp_mmb_vlrhythm`), mono.
 *
 * mmb_dsp::VlRhythm: de drie klanken Po, Pi en Sha en de tien ritmes van de
 * VL-1. Start/stop met de Run-knop of een puls op Start; klok intern (Tempo)
 * of extern, een puls per tel. De klanken zijn ook los te spelen via de
 * ingangen Po, Pi en Sha. Dezelfde header als de browser
 * (`tools/mmb-wasm/vlrhythm_wasm.cc`).
 *
 * Port map:
 * | Dir | portId  | Kind  | Betekenis                                |
 * |-----|---------|-------|------------------------------------------|
 * | in  | `start` | Gate  | Elke puls: start of stop                 |
 * | in  | `clock` | Gate  | Externe tel (met `extclock`)             |
 * | in  | `reset` | Gate  | Terug naar het begin van het patroon     |
 * | in  | `po`, `pi`, `sha` | Gate | Speelt die klank los            |
 * | out | `out`   | Audio | De ritmebox                              |
 * | out | `step`  | Gate  | 10 ms bij elke stap (kwart tel)          |
 * | out | `bar`   | Gate  | 10 ms aan het begin van het patroon      |
 *
 * Controls: rhythm (0..9), tempo (bpm), run, extclock (toggles), level.
 */

#include "AudioModule.h"
#include "KernelStream.h"
#include "mb/runtime/Registry.h"
#include "mmb_dsp/vl_rhythm.h"
#include <memory>
#include <string_view>

namespace mmb_link {

class VlRhythmModule final : public AudioModule {
public:
    static constexpr const char* kTypeId = "tp_mmb_vlrhythm";
    using Kernel = mmb_dsp::VlRhythm;
    explicit VlRhythmModule(std::string_view id) : AudioModule(kTypeId, id) {}

    AudioPort outputPort(std::string_view portId) const override {
        if (portId == "out") return {&stream_, 0, true};
        return {};
    }
    AudioPort inputPort(std::string_view) const override { return {}; }
    PortKind outputPortKind(std::string_view portId) const override {
        if (portId == "out") return PortKind::Audio;
        if (portId == "step" || portId == "bar") return PortKind::Gate;
        return PortKind::None;
    }
    PortKind inputPortKind(std::string_view portId) const override {
        if (portId == "start" || portId == "clock" || portId == "reset" ||
            portId == "po" || portId == "pi" || portId == "sha") return PortKind::Gate;
        return PortKind::None;
    }
    float readCvPort(std::string_view portId) const override {
        if (portId == "step") return stream_.cvOut(Kernel::StepOut);
        if (portId == "bar") return stream_.cvOut(Kernel::BarOut);
        return 0.0f;
    }
    void writeCvPort(std::string_view portId, float value) override {
        if (portId == "start") stream_.cv(Kernel::StartIn, value);
        else if (portId == "clock") stream_.cv(Kernel::ClockIn, value);
        else if (portId == "reset") stream_.cv(Kernel::ResetIn, value);
        else if (portId == "po") stream_.cv(Kernel::PoIn, value);
        else if (portId == "pi") stream_.cv(Kernel::PiIn, value);
        else if (portId == "sha") stream_.cv(Kernel::ShaIn, value);
    }
    void setControl(std::string_view controlId, mb::runtime::ControlValue value) override {
        float number;
        if (const auto* f = std::get_if<float>(&value)) number = *f;
        else if (const auto* i = std::get_if<std::int32_t>(&value)) number = static_cast<float>(*i);
        else if (const auto* b = std::get_if<bool>(&value)) number = *b ? 1.0f : 0.0f;
        else return;
        if (controlId == "rhythm") stream_.control(Kernel::Rhythm, number);
        else if (controlId == "tempo") stream_.control(Kernel::Tempo, number);
        else if (controlId == "run") stream_.control(Kernel::Run, number);
        else if (controlId == "extclock") stream_.control(Kernel::ExtClock, number);
        else if (controlId == "level") stream_.control(Kernel::Level, number);
    }
    void onRetire() override { stream_.active(false); }
    void onReuse() override { stream_.active(true); }
    static void registerFactory() {
        auto& registry = mb::runtime::Registry::global();
        if (registry.has(kTypeId)) return;
        registry.register_(kTypeId, [](std::string_view id) -> std::unique_ptr<mb::runtime::Module> {
            return std::make_unique<VlRhythmModule>(id);
        });
    }

private:
    mutable KernelStream<Kernel, 0, 1> stream_;
};

}  // namespace mmb_link
