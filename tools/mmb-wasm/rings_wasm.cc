// tp_mmb_rings — Mutable Instruments Rings (spiegel van RingsModule.h).
// Native 48 kHz, blokken van 24. Intern 1/2/4 stemmen (roterend per strum).
#include "mmb_abi.h"
#include "rings/dsp/part.h"
#include "rings/dsp/patch.h"
#include "rings/dsp/performance_state.h"
#include "rings/dsp/strummer.h"

// "+"-ingangen tellen bij de knop op (mmb_knob_cv, fw 0.5.110).
const char* const MMB_TYPE_ID     = "tp_mmb_rings";
const float       MMB_NATIVE_RATE = 48000.0f;
const int         MMB_BLOCK       = static_cast<int>(rings::kMaxBlockSize);

enum { IN_VOCT, IN_GATE, IN_STRUCTURE, IN_BRIGHTNESS, IN_DAMPING, IN_POSITION, IN_AUDIO, IN_FM };
MmbPort MMB_INPUTS[] = {
    { "voct", MMB_CV, 0, {} }, { "gate", MMB_GATE, 0, {} },
    { "structure_cv", MMB_CV, 0, {} }, { "brightness_cv", MMB_CV, 0, {} },
    { "damping_cv", MMB_CV, 0, {} }, { "position_cv", MMB_CV, 0, {} },
    { "in", MMB_AUDIO, 0, {} }, { "fm", MMB_CV, 0, {} },
};
const int MMB_NUM_INPUTS = 8;
// out = odd + even: wat ODD op de hardware geeft zonder kabel in EVEN (fw 0.5.120).
MmbPort MMB_OUTPUTS[] = { { "out_l", MMB_AUDIO, 0, {} }, { "out_r", MMB_AUDIO, 0, {} }, { "out", MMB_AUDIO, 0, {} } };
const int MMB_NUM_OUTPUTS = 3;

enum { C_STRUCTURE, C_BRIGHTNESS, C_DAMPING, C_POSITION, C_MODEL, C_POLYPHONY, C_COARSE, C_FINE, C_LEVEL, C_FM };
MmbControl MMB_CONTROLS[] = {
    { "structure", 0.4f }, { "brightness", 0.6f }, { "damping", 0.6f }, { "position", 0.3f },
    { "model", 0.0f }, { "polyphony", 0.0f }, { "coarse", 0.0f }, { "fine", 0.0f }, { "level", 0.8f },
    { "fm", 0.5f },
};
const int MMB_NUM_CONTROLS = 10;

namespace {
uint16_t                g_reverb[32768];
rings::Part             g_part;
rings::Strummer         g_strummer;
rings::PerformanceState g_ps;
rings::Patch            g_patch;
float g_knob[4] = { 0.4f, 0.6f, 0.6f, 0.3f };
float g_coarse = 0.f, g_fine = 0.f, g_level = 0.8f, g_fmKnob = 0.5f;
bool  g_gate = false, g_strumPending = false;
float g_silence[rings::kMaxBlockSize];

void applyPitch() { g_ps.note = 60.0f + 12.0f * mmb_in0(IN_VOCT) + g_coarse + g_fine / 100.0f; }
}

void mmb_setup() {
    g_ps.strum = false; g_ps.internal_exciter = true; g_ps.internal_strum = false;
    g_ps.internal_note = false; g_ps.tonic = 0.0f; g_ps.note = 60.0f; g_ps.fm = 0.0f; g_ps.chord = 0;
    g_strummer.Init(0.01f, MMB_NATIVE_RATE / rings::kMaxBlockSize);
    g_part.Init(g_reverb);
    g_part.set_polyphony(1);
    g_part.set_model(rings::RESONATOR_MODEL_MODAL);
}

void mmb_on_control(int idx, float v) {
    switch (idx) {
        case C_STRUCTURE: case C_BRIGHTNESS: case C_DAMPING: case C_POSITION:
            g_knob[idx] = mmb_clamp01(v); break;
        case C_MODEL: {
            int m = static_cast<int>(v);
            if (m < 0) m = 0;
            if (m >= rings::RESONATOR_MODEL_LAST) m = rings::RESONATOR_MODEL_LAST - 1;
            g_part.set_model(static_cast<rings::ResonatorModel>(m));
            break;
        }
        case C_POLYPHONY: {
            const int i = static_cast<int>(v);
            g_part.set_polyphony(i <= 0 ? 1 : i == 1 ? 2 : 4);
            break;
        }
        case C_COARSE: g_coarse = v; break;
        case C_FINE:   g_fine = v; break;
        case C_LEVEL:  g_level = mmb_clamp01(v); break;
        case C_FM:     g_fmKnob = mmb_clamp01(v); break;   // attenuverter van de FM-ingang
    }
}

void mmb_process(int frames) {
    const bool high = mmb_gate_in(IN_GATE);
    if (high && !g_gate) g_strumPending = true;
    g_gate = high;
    applyPitch();
    // FM: attenuverter (midden = uit) × CV; helemaal open is 1 eenheid CV één octaaf.
    {
        const float m = (g_fmKnob * 2.f - 1.f) * 12.f * (mmb_connected(IN_FM) ? mmb_in0(IN_FM) : 0.f);
        g_ps.fm = m < -60.f ? -60.f : (m > 60.f ? 60.f : m);
    }
    // Parameter-CV's vervangen de knop zolang de poort verbonden is (firmware).
    g_patch.structure  = mmb_knob_cv(g_knob[0], IN_STRUCTURE, 0.f, 1.f);
    g_patch.brightness = mmb_knob_cv(g_knob[1], IN_BRIGHTNESS, 0.f, 1.f);
    g_patch.damping    = mmb_knob_cv(g_knob[2], IN_DAMPING, 0.f, 1.f);
    g_patch.position   = mmb_knob_cv(g_knob[3], IN_POSITION, 0.f, 1.f);

    g_ps.strum = g_strumPending;
    g_strumPending = false;
    g_strummer.Process(nullptr, static_cast<size_t>(frames), &g_ps);
    // Externe excitatie: audio-ingang als hij verbonden is, anders de interne plukker.
    const float* in = mmb_connected(IN_AUDIO) ? MMB_INPUTS[IN_AUDIO].buf : g_silence;
    g_ps.internal_exciter = !mmb_connected(IN_AUDIO);
    float out[rings::kMaxBlockSize], aux[rings::kMaxBlockSize];
    g_part.Process(g_ps, g_patch, in, out, aux, static_cast<size_t>(frames));
    for (int k = 0; k < frames; ++k) {
        float l = out[k] * g_level, r = aux[k] * g_level, m = l + r;
        if (m > 1.f) m = 1.f; else if (m < -1.f) m = -1.f;
        if (l > 1.f) l = 1.f; else if (l < -1.f) l = -1.f;
        if (r > 1.f) r = 1.f; else if (r < -1.f) r = -1.f;
        MMB_OUTPUTS[0].buf[k] = l;
        MMB_OUTPUTS[1].buf[k] = r;
        MMB_OUTPUTS[2].buf[k] = m;
    }
}
