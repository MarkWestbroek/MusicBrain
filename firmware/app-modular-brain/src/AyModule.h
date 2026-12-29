#pragma once
/**
 * @file AyModule.h
 * @brief De geluidschip AY-3-8910 / YM2149 (typeId `tp_mmb_ay`): drie
 *        blokgolven, ruis en de envelope-generator, stereo.
 *
 * mmb_dsp::Ay, dezelfde header als de browser (`tools/mmb-wasm/ay_wasm.cc`).
 *
 * Port map (N = 1..3 voor kanaal A, B, C):
 * | Dir | portId     | Kind  | Betekenis                                   |
 * |-----|------------|-------|---------------------------------------------|
 * | in  | `voct_N`   | Cv    | 1 V/oct rond C4                             |
 * | in  | `gate_N`   | Gate  | Kanaal aan; start het verloop en de envelope|
 * | in  | `noise_cv` | Cv    | Telt op bij de ruisperiode (-1..1 = 15)     |
 * | in  | `env_cv`   | Cv    | Telt op bij Env rate (Free) of octaven (Buzz)|
 * | out | `out_l`    | Audio | Links                                       |
 * | out | `out_r`    | Audio | Rechts                                      |
 *
 * Controls: clock (0 Spectrum 1,7734 MHz, 1 CPC 1 MHz, 2 ST 2 MHz); per
 * kanaal level_N (0..15), tone_N, noise_N, env_N (aan/uit); noise (periode
 * 1..31), env_shape (0..7), env_rate (0..1: 0,1 Hz..2 kHz), env_mode (0 Free,
 * 1 Buzz: volgt kanaal A), env_oct (0..4 octaven onder A), decay (0..1),
 * spread, level.
 */

#include "AudioModule.h"
#include "KernelStream.h"
#include "mb/runtime/Registry.h"
#include "mmb_dsp/ay.h"
#include <memory>
#include <string_view>

namespace mmb_link {

class AyModule final : public AudioModule {
public:
    static constexpr const char* kTypeId = "tp_mmb_ay";
    using Kernel = mmb_dsp::Ay;
    explicit AyModule(std::string_view id) : AudioModule(kTypeId, id) {}

    AudioPort outputPort(std::string_view portId) const override {
        if (portId == "out_l") return {&stream_, 0, true};
        if (portId == "out_r") return {&stream_, 1, true};
        return {};
    }
    AudioPort inputPort(std::string_view) const override { return {}; }
    PortKind outputPortKind(std::string_view portId) const override {
        if (portId == "out_l" || portId == "out_r") return PortKind::Audio;
        return PortKind::None;
    }
    PortKind inputPortKind(std::string_view portId) const override {
        if (portId == "voct_1" || portId == "voct_2" || portId == "voct_3") return PortKind::Cv;
        if (portId == "gate_1" || portId == "gate_2" || portId == "gate_3") return PortKind::Gate;
        if (portId == "noise_cv" || portId == "env_cv") return PortKind::Cv;
        return PortKind::None;
    }
    void writeCvPort(std::string_view portId, float value) override {
        if (portId == "voct_1") stream_.cv(Kernel::VoctA, value);
        else if (portId == "gate_1") stream_.cv(Kernel::GateA, value);
        else if (portId == "voct_2") stream_.cv(Kernel::VoctB, value);
        else if (portId == "gate_2") stream_.cv(Kernel::GateB, value);
        else if (portId == "voct_3") stream_.cv(Kernel::VoctC, value);
        else if (portId == "gate_3") stream_.cv(Kernel::GateC, value);
        else if (portId == "noise_cv") stream_.cv(Kernel::NoiseCv, value);
        else if (portId == "env_cv") stream_.cv(Kernel::EnvCv, value);
    }
    void setControl(std::string_view controlId, mb::runtime::ControlValue value) override {
        float number;
        if (const auto* f = std::get_if<float>(&value)) number = *f;
        else if (const auto* i = std::get_if<std::int32_t>(&value)) number = static_cast<float>(*i);
        else if (const auto* b = std::get_if<bool>(&value)) number = *b ? 1.0f : 0.0f;
        else return;
        if (controlId == "clock") stream_.control(Kernel::Clock, number);
        else if (controlId == "level_1") stream_.control(Kernel::LevelA, number);
        else if (controlId == "tone_1") stream_.control(Kernel::ToneA, number);
        else if (controlId == "noise_1") stream_.control(Kernel::NoiseA, number);
        else if (controlId == "env_1") stream_.control(Kernel::EnvA, number);
        else if (controlId == "level_2") stream_.control(Kernel::LevelB, number);
        else if (controlId == "tone_2") stream_.control(Kernel::ToneB, number);
        else if (controlId == "noise_2") stream_.control(Kernel::NoiseB, number);
        else if (controlId == "env_2") stream_.control(Kernel::EnvB, number);
        else if (controlId == "level_3") stream_.control(Kernel::LevelC, number);
        else if (controlId == "tone_3") stream_.control(Kernel::ToneC, number);
        else if (controlId == "noise_3") stream_.control(Kernel::NoiseC, number);
        else if (controlId == "env_3") stream_.control(Kernel::EnvC, number);
        else if (controlId == "noise") stream_.control(Kernel::Noise, number);
        else if (controlId == "env_shape") stream_.control(Kernel::EnvShape, number);
        else if (controlId == "env_rate") stream_.control(Kernel::EnvRate, number);
        else if (controlId == "env_mode") stream_.control(Kernel::EnvMode, number);
        else if (controlId == "env_oct") stream_.control(Kernel::EnvOct, number);
        else if (controlId == "decay") stream_.control(Kernel::Decay, number);
        else if (controlId == "spread") stream_.control(Kernel::Spread, number);
        else if (controlId == "level") stream_.control(Kernel::Level, number);
    }
    void onRetire() override { stream_.active(false); }
    void onReuse() override { stream_.active(true); }
    static void registerFactory() {
        auto& registry = mb::runtime::Registry::global();
        if (registry.has(kTypeId)) return;
        registry.register_(kTypeId, [](std::string_view id) -> std::unique_ptr<mb::runtime::Module> {
            return std::make_unique<AyModule>(id);
        });
    }

private:
    mutable KernelStream<Kernel, 0, 2> stream_;
};

}  // namespace mmb_link
