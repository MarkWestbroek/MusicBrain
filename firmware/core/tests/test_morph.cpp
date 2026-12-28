// CTest — MORPH (doc/plans/morph-a-b.md, FW-MORPH-2):
//  - de module: t = clamp(t0 + depth * cv), glad, randen exact
//  - kabelgewichten per soort (crossfade, snap, exclusief)
//  - knoptabellen: interpoleren en stappen
#include "test_harness.h"
#include "mb/runtime/Morph.h"
#include "mb/runtime/Registry.h"

#include <cmath>

using namespace mb::runtime;

namespace {
constexpr float kEps = 1e-4f;
bool near(float a, float b, float eps = kEps) { return std::fabs(a - b) <= eps; }
float settle(Morph& m, int ticks = 400) { for (int i = 0; i < ticks; ++i) m.tick(); return m.readCvPort("t"); }
}  // namespace

MB_TEST(morph_registers_and_has_ports) {
    Morph::registerFactory();
    MB_REQUIRE(Registry::global().has(Morph::kTypeId));
    auto mod = Registry::global().create(Morph::kTypeId, "m1");
    MB_REQUIRE(mod != nullptr);
    MB_REQUIRE(mod->asCvModule() != nullptr);
    MB_REQUIRE(mod->inputPortKind("cv") == Module::PortKind::Cv);
    MB_REQUIRE(mod->outputPortKind("t") == Module::PortKind::Cv);
    MB_REQUIRE(mod->inputPortKind("t") == Module::PortKind::None);
}

MB_TEST(morph_t_is_t0_plus_depth_times_cv_clamped) {
    Morph m("m");
    MB_REQUIRE(near(settle(m), 0.0f));                       // standaard: A
    m.setControl("t0", 0.25f);
    MB_REQUIRE(near(settle(m), 0.25f));
    m.writeCvPort("cv", 0.5f);                               // mod wheel half, depth 1
    MB_REQUIRE(near(settle(m), 0.75f));
    m.writeCvPort("cv", 1.0f);
    MB_REQUIRE(settle(m) == 1.0f);                           // begrensd, en exact B
    m.setControl("depth", -1.0f);
    MB_REQUIRE(settle(m) == 0.0f);                           // exact A
    m.setControl("t0", 0.5f); m.setControl("depth", 0.5f);
    m.writeCvPort("cv", -1.0f);                              // LFO onderin
    MB_REQUIRE(settle(m) == 0.0f);
    m.writeCvPort("cv", 1.0f);                               // LFO bovenin
    MB_REQUIRE(settle(m) == 1.0f);
}

MB_TEST(morph_first_tick_jumps_then_slews) {
    Morph m("m");
    m.setControl("t0", 0.8f);
    m.tick();
    MB_REQUIRE(near(m.readCvPort("t"), 0.8f));               // geen inloop bij het laden
    m.setControl("t0", 0.0f);
    m.tick();
    const float after1 = m.readCvPort("t");
    MB_REQUIRE(after1 < 0.8f && after1 > 0.5f);              // 5 ms: niet in één tik
    for (int i = 0; i < 40; ++i) m.tick();
    MB_REQUIRE(m.readCvPort("t") < 0.01f);
    m.setControl("slew", 0.0f);
    m.setControl("t0", 1.0f);
    m.tick();
    MB_REQUIRE(m.readCvPort("t") == 1.0f);                   // slew 0: direct
}

MB_TEST(morph_ignores_nan_and_takes_ints) {
    Morph m("m");
    m.setControl("t0", static_cast<int32_t>(1));             // JSON kent geen 1.0
    MB_REQUIRE(settle(m) == 1.0f);
    m.setControl("t0", 0.5f);
    m.writeCvPort("cv", std::nanf(""));
    MB_REQUIRE(near(settle(m), 0.5f));
}

MB_TEST(morph_cable_weights) {
    using namespace morph;
    MB_REQUIRE(parseKind("a") == Kind::FadeA && parseKind("bx") == Kind::ExclB && parseKind("") == Kind::None);
    MB_REQUIRE(weight(Kind::None, 0.3f) == 1.0f);
    MB_REQUIRE(near(weight(Kind::FadeA, 0.25f), 0.75f) && near(weight(Kind::FadeB, 0.25f), 0.25f));
    MB_REQUIRE(weight(Kind::FadeA, 0.0f) == 1.0f && weight(Kind::FadeB, 1.0f) == 1.0f);
    MB_REQUIRE(weight(Kind::SnapA, 0.49f) == 1.0f && weight(Kind::SnapA, 0.5f) == 0.0f);
    MB_REQUIRE(weight(Kind::SnapB, 0.49f) == 0.0f && weight(Kind::SnapB, 0.5f) == 1.0f);
    // Exclusief: nooit beide tegelijk open, dus een lus heeft op elke stand versterking 0.
    for (int i = 0; i <= 20; ++i) {
        const float t = static_cast<float>(i) / 20.0f;
        MB_REQUIRE(weight(Kind::ExclA, t) * weight(Kind::ExclB, t) == 0.0f);
    }
    MB_REQUIRE(weight(Kind::ExclA, 0.0f) == 1.0f && weight(Kind::ExclB, 1.0f) == 1.0f);
    MB_REQUIRE(weight(Kind::FadeB, 7.0f) == 1.0f && weight(Kind::FadeB, -3.0f) == 0.0f);
}

MB_TEST(morph_tables) {
    using namespace morph;
    const float v[5] = {200.0f, 400.0f, 800.0f, 1600.0f, 3200.0f};
    MB_REQUIRE(tableLerp(v, 5, 0.0f) == 200.0f && tableLerp(v, 5, 1.0f) == 3200.0f);
    MB_REQUIRE(near(tableLerp(v, 5, 0.5f), 800.0f));
    MB_REQUIRE(near(tableLerp(v, 5, 0.125f), 300.0f));        // halverwege 200 en 400
    MB_REQUIRE(tableLerp(v, 1, 0.7f) == 200.0f && tableLerp(v, 0, 0.7f) == 0.0f);
    MB_REQUIRE(tableStep(2, 0.49f) == 0 && tableStep(2, 0.5f) == 1);   // toggle wisselt op de helft
    MB_REQUIRE(tableStep(4, 0.0f) == 0 && tableStep(4, 0.34f) == 1 && tableStep(4, 0.66f) == 2 && tableStep(4, 1.0f) == 3);
    MB_REQUIRE(tableStep(4, 2.0f) == 3 && tableStep(1, 0.9f) == 0);
}
