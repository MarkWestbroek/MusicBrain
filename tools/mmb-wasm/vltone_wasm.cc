// tp_mmb_vltone — de stem van de Casio VL-1 (spiegel van VlToneModule.h; de
// DSP is mmb_dsp::VlTone, dezelfde header als de firmware). 44,1 kHz, blok 32.
#include "kernel_host.h"
#include "mmb_dsp/vl_tone.h"

const char* const MMB_TYPE_ID     = "tp_mmb_vltone";
const float       MMB_NATIVE_RATE = 44100.0f;
const int         MMB_BLOCK       = 32;

MmbPort MMB_INPUTS[] = { { "voct", MMB_CV, 0, {} }, { "gate", MMB_GATE, 0, {} } };
const int MMB_NUM_INPUTS = 2;
MmbPort MMB_OUTPUTS[] = { { "out", MMB_AUDIO, 0, {} }, { "env", MMB_CV, 0, {} } };
const int MMB_NUM_OUTPUTS = 2;
MmbControl MMB_CONTROLS[] = {
    { "sound", 1.0f }, { "attack", 0.0f }, { "decay", 0.0f }, { "suslevel", 9.0f }, { "sustime", 9.0f },
    { "release", 6.0f }, { "vibrato", 3.0f }, { "tremolo", 0.0f }, { "octave", 1.0f }, { "tune", 0.0f },
    { "level", 0.8f },
};
const int MMB_NUM_CONTROLS = 11;

static const int kAudioIn[] = {0}, kCvIn[] = {0, 1}, kAudioOut[] = {0}, kCvOut[] = {1};
MMB_KERNEL_HOST(mmb_dsp::VlTone, kAudioIn, 0, kCvIn, 2, kAudioOut, 1, kCvOut, 1)
