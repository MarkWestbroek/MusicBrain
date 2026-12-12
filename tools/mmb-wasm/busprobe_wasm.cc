// tp_mmb_busprobe — testmodule voor de bus-frames van het ABI (mmb_abi.h,
// "Bus-frames"). Geen module van de catalogus: hij staat in test-bin/, niet in
// editor/public/wasm. Hij stuurt drie echte kaartdrivers uit
// firmware/lib/mb-bus-cards aan via de host-HAL (tools/mmb-wasm/hal/):
//   • DAC8 (2× AD5754, SPI-modus 1) op slot 1: ingang `cv` (±10 V) → CV1,
//     daarna een LDAC-strobe, zoals de firmware het zou doen;
//   • GATE8 (74HCT595, SPI-modus 0) op slot 2: ingang `gate` → GATE1;
//   • ENC4 (MCP23017, I2C) op adres 0x20: alleen begin(), dus de
//     configuratieschrijfacties en één read met repeated start;
//   • control `gates`: schrijft meteen alle acht gates (0..255) naar de
//     GATE8, buiten mmb_render om — die frames horen in de lijst van het
//     volgende blok.
// Native 1 kHz, blok 1: één CV-tick per render, zoals de CvGraph.
#define MMB_BUS 1
#include "mmb_abi.h"

#include "MbBus.h"
#include "MbDac8.h"
#include "MbEnc4.h"
#include "MbGate8.h"

const char* const MMB_TYPE_ID     = "tp_mmb_busprobe";
const float       MMB_NATIVE_RATE = 1000.0f;
const int         MMB_BLOCK       = 1;

enum { IN_CV, IN_GATE };
MmbPort MMB_INPUTS[] = { { "cv", MMB_CV, 0, {} }, { "gate", MMB_GATE, 0, {} } };
const int MMB_NUM_INPUTS = 2;
MmbPort MMB_OUTPUTS[] = { { "thru", MMB_CV, 0, {} } };
const int MMB_NUM_OUTPUTS = 1;

MmbControl MMB_CONTROLS[] = { { "gates", -1.0f } };
const int MMB_NUM_CONTROLS = 1;

namespace {
mb::Bus   g_bus;
mb::Dac8  g_dac;
mb::Gate8 g_gate;
mb::Enc4  g_enc;
float g_lastCv = -1e9f;
int   g_lastGate = -1;

/// ±10 V → offset binary (0x8000 = 0 V), zoals de kaart-README.
uint16_t code(float v) {
    float c = 32768.0f + v * (32767.0f / 10.0f);
    if (c < 0.0f) c = 0.0f; else if (c > 65535.0f) c = 65535.0f;
    return static_cast<uint16_t>(c);
}
}  // namespace

void mmb_setup() {
    g_bus.begin();
    g_dac.begin(mb::slotCs(1));
    g_gate.begin(mb::slotCs(2));
    g_enc.begin(0x20);
}

void mmb_on_control(int idx, float v) {
    if (idx == 0 && v >= 0.0f) g_gate.write(static_cast<uint8_t>(v));
}

void mmb_process(int frames) {
    const float v = mmb_connected(IN_CV) ? mmb_in0(IN_CV) : 0.0f;
    if (v != g_lastCv) {
        g_lastCv = v;
        g_dac.set(1, code(v));
        g_bus.ldacStrobe();
    }
    const int g = mmb_gate_in(IN_GATE) ? 1 : 0;
    if (g != g_lastGate) {
        g_lastGate = g;
        g_gate.write(static_cast<uint8_t>(g));
    }
    mmb_fill_out(0, v, frames);
}
