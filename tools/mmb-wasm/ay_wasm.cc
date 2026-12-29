// tp_mmb_ay — de geluidschip AY-3-8910 / YM2149 (spiegel van AyModule.h; de
// DSP is mmb_dsp::Ay, dezelfde header als de firmware). 44,1 kHz, blok 32.
#include "kernel_host.h"
#include "mmb_dsp/ay.h"

const char* const MMB_TYPE_ID     = "tp_mmb_ay";
const float       MMB_NATIVE_RATE = 44100.0f;
const int         MMB_BLOCK       = 32;

MmbPort MMB_INPUTS[] = {
    { "voct_1", MMB_CV, 0, {} }, { "gate_1", MMB_GATE, 0, {} }, { "voct_2", MMB_CV, 0, {} }, { "gate_2", MMB_GATE, 0, {} },
    { "voct_3", MMB_CV, 0, {} }, { "gate_3", MMB_GATE, 0, {} }, { "noise_cv", MMB_CV, 0, {} }, { "env_cv", MMB_CV, 0, {} },
};
const int MMB_NUM_INPUTS = 8;
MmbPort MMB_OUTPUTS[] = { { "out_l", MMB_AUDIO, 0, {} }, { "out_r", MMB_AUDIO, 0, {} } };
const int MMB_NUM_OUTPUTS = 2;
MmbControl MMB_CONTROLS[] = {
    { "clock", 0.0f }, { "level_1", 13.0f }, { "tone_1", 1.0f }, { "noise_1", 0.0f }, { "env_1", 0.0f }, { "level_2", 13.0f }, { "tone_2", 1.0f }, { "noise_2", 0.0f }, { "env_2", 0.0f }, { "level_3", 13.0f }, { "tone_3", 1.0f }, { "noise_3", 0.0f }, { "env_3", 0.0f }, { "noise", 8.0f }, { "env_shape", 0.0f }, { "env_rate", 0.5f }, { "env_mode", 0.0f }, { "env_oct", 0.0f }, { "decay", 0.35f }, { "spread", 0.6f }, { "level", 0.8f },
};
const int MMB_NUM_CONTROLS = 21;

static const int kAudioIn[] = {0}, kCvIn[] = {0, 1, 2, 3, 4, 5, 6, 7}, kAudioOut[] = {0, 1}, kCvOut[] = {0};
MMB_KERNEL_HOST(mmb_dsp::Ay, kAudioIn, 0, kCvIn, 8, kAudioOut, 2, kCvOut, 0)
