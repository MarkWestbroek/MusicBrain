#pragma once
/**
 * @file CrushModule.h
 * @brief Bitcrusher en sample-rate-reducer (typeId `tp_mmb_crush`), mono.
 *
 * mmb_dsp::Crush, dezelfde header als de browser (`tools/mmb-wasm/crush_wasm.cc`).
 *
 * Port map:
 * | Dir | portId    | Kind  | Betekenis                         |
 * |-----|-----------|-------|-----------------------------------|
 * | in  | `in`      | Audio | Ingang                            |
 * | in  | `rate_cv` | Cv    | Telt op bij Rate (-1..1)          |
 * | in  | `bits_cv` | Cv    | Telt op bij Bits (-1..1 = 8 bits) |
 * | out | `out`     | Audio | Uitgang                           |
 *
 * Controls: rate (0..1: 250 Hz tot de volle samplefrequentie), bits (1..16),
 * smooth (lijn in plaats van trap), mix, level.
 */

#include "AudioModule.h"
#include "KernelStream.h"
#include "mb/runtime/Registry.h"
#include "mmb_dsp/crush.h"
#include <memory>
#include <string_view>

namespace mmb_link {

class CrushModule final : public AudioModule {
public:
    static constexpr const char* kTypeId = "tp_mmb_crush";
    using Kernel = mmb_dsp::Crush;
    explicit CrushModule(std::string_view id) : AudioModule(kTypeId, id) {}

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
        return PortKind::None;
    }
    PortKind inputPortKind(std::string_view portId) const override {
        if (portId == "in") return PortKind::Audio;
        if (portId == "rate_cv" || portId == "bits_cv") return PortKind::Cv;
        return PortKind::None;
    }
    void writeCvPort(std::string_view portId, float value) override {
        if (portId == "rate_cv") stream_.cv(Kernel::RateCv, value);
        else if (portId == "bits_cv") stream_.cv(Kernel::BitsCv, value);
    }
    void setControl(std::string_view controlId, mb::runtime::ControlValue value) override {
        float number;
        if (const auto* f = std::get_if<float>(&value)) number = *f;
        else if (const auto* i = std::get_if<std::int32_t>(&value)) number = static_cast<float>(*i);
        else if (const auto* b = std::get_if<bool>(&value)) number = *b ? 1.0f : 0.0f;
        else return;
        if (controlId == "rate") stream_.control(Kernel::Rate, number);
        else if (controlId == "bits") stream_.control(Kernel::Bits, number);
        else if (controlId == "smooth") stream_.control(Kernel::Smooth, number);
        else if (controlId == "mix") stream_.control(Kernel::Mix, number);
        else if (controlId == "level") stream_.control(Kernel::Level, number);
    }
    void onRetire() override { stream_.active(false); }
    void onReuse() override { stream_.active(true); }
    static void registerFactory() {
        auto& registry = mb::runtime::Registry::global();
        if (registry.has(kTypeId)) return;
        registry.register_(kTypeId, [](std::string_view id) -> std::unique_ptr<mb::runtime::Module> {
            return std::make_unique<CrushModule>(id);
        });
    }

private:
    mutable KernelStream<Kernel, 1, 1> stream_;
};

}  // namespace mmb_link
