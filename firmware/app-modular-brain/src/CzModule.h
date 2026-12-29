#pragma once
/**
 * @file CzModule.h
 * @brief Stem met phase distortion naar de Casio CZ-101 (typeId `tp_mmb_cz`), mono.
 *
 * mmb_dsp::Cz: twee lijnen die een sinus met een scheve fase uitlezen (acht
 * golfvormen), een envelope op de scheefheid (DCW) en een op het volume.
 * Dezelfde header als de browser (`tools/mmb-wasm/cz_wasm.cc`).
 *
 * Port map:
 * | Dir | portId | Kind  | Betekenis                              |
 * |-----|--------|-------|----------------------------------------|
 * | in  | `voct` | Cv    | 1 V/oct rond C4                        |
 * | in  | `gate` | Gate  | Noot aan/uit                           |
 * | in  | `dcw`  | Cv    | Telt op bij de knop DCW (-1..1)        |
 * | out | `out`  | Audio | De stem                                |
 * | out | `wenv` | Cv    | De DCW-envelope (0..1)                 |
 *
 * Controls: wave1, wave2 (0..7: Saw, Square, Pulse, Double sine, Saw-pulse,
 * Reso 1..3), dcw, envamt (-1..1), wattack, wdecay, wsustain, wrelease,
 * attack, decay, sustain, release, interval (-12..12 halve tonen, lijn 2),
 * fine (0..1 = 0..50 cent), mix (lijn 1..lijn 2), ring, keyfollow, level.
 */

#include "AudioModule.h"
#include "KernelStream.h"
#include "mb/runtime/Registry.h"
#include "mmb_dsp/cz.h"
#include <memory>
#include <string_view>

namespace mmb_link {

class CzModule final : public AudioModule {
public:
    static constexpr const char* kTypeId = "tp_mmb_cz";
    using Kernel = mmb_dsp::Cz;
    explicit CzModule(std::string_view id) : AudioModule(kTypeId, id) {}

    AudioPort outputPort(std::string_view portId) const override {
        if (portId == "out") return {&stream_, 0, true};
        return {};
    }
    AudioPort inputPort(std::string_view) const override { return {}; }
    PortKind outputPortKind(std::string_view portId) const override {
        if (portId == "out") return PortKind::Audio;
        if (portId == "wenv") return PortKind::Cv;
        return PortKind::None;
    }
    PortKind inputPortKind(std::string_view portId) const override {
        if (portId == "voct") return PortKind::Cv;
        if (portId == "gate") return PortKind::Gate;
        if (portId == "dcw") return PortKind::Cv;
        return PortKind::None;
    }
    float readCvPort(std::string_view portId) const override {
        return portId == "wenv" ? stream_.cvOut(Kernel::WEnv) : 0.0f;
    }
    void writeCvPort(std::string_view portId, float value) override {
        if (portId == "voct") stream_.cv(Kernel::Voct, value);
        else if (portId == "gate") stream_.cv(Kernel::Gate, value);
        else if (portId == "dcw") stream_.cv(Kernel::DcwCv, value);
    }
    void setControl(std::string_view controlId, mb::runtime::ControlValue value) override {
        float number;
        if (const auto* f = std::get_if<float>(&value)) number = *f;
        else if (const auto* i = std::get_if<std::int32_t>(&value)) number = static_cast<float>(*i);
        else if (const auto* b = std::get_if<bool>(&value)) number = *b ? 1.0f : 0.0f;
        else return;
        if (controlId == "wave1") stream_.control(Kernel::Wave1, number);
        else if (controlId == "wave2") stream_.control(Kernel::Wave2, number);
        else if (controlId == "dcw") stream_.control(Kernel::Dcw, number);
        else if (controlId == "envamt") stream_.control(Kernel::EnvAmt, number);
        else if (controlId == "wattack") stream_.control(Kernel::WAttack, number);
        else if (controlId == "wdecay") stream_.control(Kernel::WDecay, number);
        else if (controlId == "wsustain") stream_.control(Kernel::WSustain, number);
        else if (controlId == "wrelease") stream_.control(Kernel::WRelease, number);
        else if (controlId == "attack") stream_.control(Kernel::Attack, number);
        else if (controlId == "decay") stream_.control(Kernel::Decay, number);
        else if (controlId == "sustain") stream_.control(Kernel::Sustain, number);
        else if (controlId == "release") stream_.control(Kernel::Release, number);
        else if (controlId == "interval") stream_.control(Kernel::Interval, number);
        else if (controlId == "fine") stream_.control(Kernel::Fine, number);
        else if (controlId == "mix") stream_.control(Kernel::Mix, number);
        else if (controlId == "ring") stream_.control(Kernel::Ring, number);
        else if (controlId == "keyfollow") stream_.control(Kernel::KeyFollow, number);
        else if (controlId == "level") stream_.control(Kernel::Level, number);
    }
    void onRetire() override { stream_.active(false); }
    void onReuse() override { stream_.active(true); }
    static void registerFactory() {
        auto& registry = mb::runtime::Registry::global();
        if (registry.has(kTypeId)) return;
        registry.register_(kTypeId, [](std::string_view id) -> std::unique_ptr<mb::runtime::Module> {
            return std::make_unique<CzModule>(id);
        });
    }

private:
    mutable KernelStream<Kernel, 0, 1> stream_;
};

}  // namespace mmb_link
