// tp_mmb_cz — stem met phase distortion naar de Casio CZ-101 (spiegel van
// CzModule.h; de DSP is mmb_dsp::Cz, dezelfde header als de firmware).
// 44,1 kHz, blok 32.
#include "kernel_host.h"
#include "mmb_dsp/cz.h"

const char* const MMB_TYPE_ID     = "tp_mmb_cz";
const float       MMB_NATIVE_RATE = 44100.0f;
const int         MMB_BLOCK       = 32;

MmbPort MMB_INPUTS[] = { { "voct", MMB_CV, 0, {} }, { "gate", MMB_GATE, 0, {} }, { "dcw", MMB_CV, 0, {} } };
const int MMB_NUM_INPUTS = 3;
MmbPort MMB_OUTPUTS[] = { { "out", MMB_AUDIO, 0, {} }, { "wenv", MMB_CV, 0, {} } };
const int MMB_NUM_OUTPUTS = 2;
MmbControl MMB_CONTROLS[] = {
    { "wave1", 0.0f }, { "wave2", 0.0f }, { "dcw", 0.15f }, { "envamt", 0.7f },
    { "wattack", 0.0f }, { "wdecay", 0.45f }, { "wsustain", 0.2f }, { "wrelease", 0.4f },
    { "attack", 0.0f }, { "decay", 0.5f }, { "sustain", 0.8f }, { "release", 0.4f },
    { "interval", 0.0f }, { "fine", 0.12f }, { "mix", 0.5f }, { "ring", 0.0f }, { "keyfollow", 0.3f }, { "level", 0.8f },
};
const int MMB_NUM_CONTROLS = 18;

static const int kAudioIn[] = {0}, kCvIn[] = {0, 1, 2}, kAudioOut[] = {0}, kCvOut[] = {1};
MMB_KERNEL_HOST(mmb_dsp::Cz, kAudioIn, 0, kCvIn, 3, kAudioOut, 1, kCvOut, 1)
