// tp_mmb_crush — bitcrusher en sample-rate-reducer (spiegel van de firmwaremodule; de DSP is
// mmb_dsp::Crush, dezelfde header als de firmware). 44,1 kHz, blok 32.
#include "kernel_host.h"
#include "mmb_dsp/crush.h"

const char* const MMB_TYPE_ID     = "tp_mmb_crush";
const float       MMB_NATIVE_RATE = 44100.0f;
const int         MMB_BLOCK       = 32;

MmbPort MMB_INPUTS[] = { { "in", MMB_AUDIO, 0, {} }, { "rate_cv", MMB_CV, 0, {} }, { "bits_cv", MMB_CV, 0, {} } };
const int MMB_NUM_INPUTS = 3;
MmbPort MMB_OUTPUTS[] = { { "out", MMB_AUDIO, 0, {} } };
const int MMB_NUM_OUTPUTS = 1;
MmbControl MMB_CONTROLS[] = { { "rate", 0.55f }, { "bits", 8.0f }, { "smooth", 0.0f }, { "mix", 1.0f }, { "level", 0.8f } };
const int MMB_NUM_CONTROLS = 5;

static const int kAudioIn[] = {0}, kCvIn[] = {1, 2}, kAudioOut[] = {0}, kCvOut[] = {0};
MMB_KERNEL_HOST(mmb_dsp::Crush, kAudioIn, 1, kCvIn, 2, kAudioOut, 1, kCvOut, 0)
