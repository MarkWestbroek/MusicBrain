#pragma once
/**
 * @file VlToneModule.h
 * @brief De stem van de Casio VL-1 (typeId `tp_mmb_vltone`), mono.
 *
 * mmb_dsp::VlTone: pulsvormen op een raster van zestienden, een envelope in
 * 15 niveaus met stappen van 12 ms en de RC-schakeling die de trapjes rondt.
 * De acht cijfers van het ADSR-getal van de VL-1 zijn hier acht knoppen van
 * 0 tot 9. Dezelfde header als de browser (`tools/mmb-wasm/vltone_wasm.cc`).
 *
 * Port map:
 * | Dir | portId | Kind  | Betekenis                          |
 * |-----|--------|-------|------------------------------------|
 * | in  | `voct` | Cv    | 1 V/oct rond C4                    |
 * | in  | `gate` | Gate  | Noot aan/uit                       |
 * | out | `out`  | Audio | De stem                            |
 * | out | `env`  | Cv    | De envelope in 15 stappen (0..1)   |
 *
 * Controls: sound (0..9: Piano, Fantasy, Violin, Flute, Guitar 1, Guitar 2,
 * English Horn, Electro 1..3), attack, decay, suslevel, sustime, release,
 * vibrato, tremolo (elk 0..9), octave (0 Low, 1 Middle, 2 High), tune (±1 semitoon), level.
 */

#include "AudioModule.h"
#include "KernelStream.h"
#include "mb/runtime/Registry.h"
#include "mmb_dsp/vl_tone.h"
#include <memory>
#include <string_view>

namespace mmb_link {

class VlToneModule final : public AudioModule {
public:
    static constexpr const char* kTypeId = "tp_mmb_vltone";
    using Kernel = mmb_dsp::VlTone;
    explicit VlToneModule(std::string_view id) : AudioModule(kTypeId, id) {}

    AudioPort outputPort(std::string_view portId) const override {
        if (portId == "out") return {&stream_, 0, true};
        return {};
    }
    AudioPort inputPort(std::string_view) const override { return {}; }
    PortKind outputPortKind(std::string_view portId) const override {
        if (portId == "out") return PortKind::Audio;
        if (portId == "env") return PortKind::Cv;
        return PortKind::None;
    }
    PortKind inputPortKind(std::string_view portId) const override {
        if (portId == "voct") return PortKind::Cv;
        if (portId == "gate") return PortKind::Gate;
        return PortKind::None;
    }
    float readCvPort(std::string_view portId) const override {
        return portId == "env" ? stream_.cvOut(Kernel::Env) : 0.0f;
    }
    void writeCvPort(std::string_view portId, float value) override {
        if (portId == "voct") stream_.cv(Kernel::Voct, value);
        else if (portId == "gate") stream_.cv(Kernel::Gate, value);
    }
    void setControl(std::string_view controlId, mb::runtime::ControlValue value) override {
        float number;
        if (const auto* f = std::get_if<float>(&value)) number = *f;
        else if (const auto* i = std::get_if<std::int32_t>(&value)) number = static_cast<float>(*i);
        else return;
        if (controlId == "sound") stream_.control(Kernel::Sound, number);
        else if (controlId == "attack") stream_.control(Kernel::Attack, number);
        else if (controlId == "decay") stream_.control(Kernel::Decay, number);
        else if (controlId == "suslevel") stream_.control(Kernel::SusLevel, number);
        else if (controlId == "sustime") stream_.control(Kernel::SusTime, number);
        else if (controlId == "release") stream_.control(Kernel::Release, number);
        else if (controlId == "vibrato") stream_.control(Kernel::Vibrato, number);
        else if (controlId == "tremolo") stream_.control(Kernel::Tremolo, number);
        else if (controlId == "octave") stream_.control(Kernel::Octave, number);
        else if (controlId == "tune") stream_.control(Kernel::Tune, number);
        else if (controlId == "level") stream_.control(Kernel::Level, number);
    }
    void onRetire() override { stream_.active(false); }
    void onReuse() override { stream_.active(true); }
    static void registerFactory() {
        auto& registry = mb::runtime::Registry::global();
        if (registry.has(kTypeId)) return;
        registry.register_(kTypeId, [](std::string_view id) -> std::unique_ptr<mb::runtime::Module> {
            return std::make_unique<VlToneModule>(id);
        });
    }

private:
    mutable KernelStream<Kernel, 0, 1> stream_;
};

}  // namespace mmb_link
