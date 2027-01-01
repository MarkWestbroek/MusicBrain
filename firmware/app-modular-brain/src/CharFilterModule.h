#pragma once
/**
 * @file CharFilterModule.h
 * @brief Karakterfilters: Steiner, Wasp en Polivoks in één module (typeId `tp_mmb_charvcf`).
 *
 * mmb_dsp::CharFilter: drie tweepolige filters die om hun vervorming bekend
 * zijn, gekozen met Model. Modellen naar het principe van de schakeling, niet
 * geijkt naast een origineel. Dezelfde header als de browser
 * (`tools/mmb-wasm/charvcf_wasm.cc`).
 *
 * Poorten: in (audio), cutoff_cv (CV, ±1 = ±`cv_amt` octaven), res_cv (CV,
 * telt op bij `res`) → out.
 * Controls: model (0 Steiner, 1 Wasp, 2 Polivoks), cutoff (Hz), res (0..1),
 * mode (0 LP, 1 BP, 2 HP), drive, cv_amt (octaven), level.
 */

#include "AudioModule.h"
#include "KernelStream.h"
#include "mb/runtime/Registry.h"
#include "mmb_dsp/char_filter.h"
#include <memory>
#include <string_view>

namespace mmb_link {

class CharFilterModule final : public AudioModule {
public:
    static constexpr const char* kTypeId = "tp_mmb_charvcf";
    using Kernel = mmb_dsp::CharFilter;
    explicit CharFilterModule(std::string_view id) : AudioModule(kTypeId, id) {}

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
        if (portId == "cutoff_cv" || portId == "res_cv") return PortKind::Cv;
        return PortKind::None;
    }
    void writeCvPort(std::string_view portId, float value) override {
        if (portId == "cutoff_cv") stream_.cv(Kernel::CutoffCv, value);
        else if (portId == "res_cv") stream_.cv(Kernel::ResCv, value);
    }
    void setControl(std::string_view controlId, mb::runtime::ControlValue value) override {
        float number;
        if (const auto* f = std::get_if<float>(&value)) number = *f;
        else if (const auto* i = std::get_if<std::int32_t>(&value)) number = static_cast<float>(*i);
        else if (const auto* b = std::get_if<bool>(&value)) number = *b ? 1.0f : 0.0f;
        else return;
        if (controlId == "model") stream_.control(Kernel::Model, number);
        else if (controlId == "cutoff") stream_.control(Kernel::Cutoff, number);
        else if (controlId == "res") stream_.control(Kernel::Resonance, number);
        else if (controlId == "mode") stream_.control(Kernel::Mode, number);
        else if (controlId == "drive") stream_.control(Kernel::Drive, number);
        else if (controlId == "cv_amt") stream_.control(Kernel::CvAmount, number);
        else if (controlId == "level") stream_.control(Kernel::Level, number);
    }
    void onRetire() override { stream_.active(false); }
    void onReuse() override { stream_.active(true); }
    static void registerFactory() {
        auto& registry = mb::runtime::Registry::global();
        if (registry.has(kTypeId)) return;
        registry.register_(kTypeId, [](std::string_view id) -> std::unique_ptr<mb::runtime::Module> {
            return std::make_unique<CharFilterModule>(id);
        });
    }

private:
    mutable KernelStream<Kernel, 1, 1> stream_;
};

}  // namespace mmb_link
