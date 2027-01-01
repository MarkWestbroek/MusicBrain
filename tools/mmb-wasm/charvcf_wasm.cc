// tp_mmb_charvcf — karakterfilters: Steiner, Wasp en Polivoks (spiegel van CharFilterModule.h; de
// DSP is mmb_dsp::CharFilter, dezelfde header als de firmware). 44,1 kHz, blok 32.
#include "kernel_host.h"
#include "mmb_dsp/char_filter.h"

const char* const MMB_TYPE_ID     = "tp_mmb_charvcf";
const float       MMB_NATIVE_RATE = 44100.0f;
const int         MMB_BLOCK       = 32;

MmbPort MMB_INPUTS[] = {
    { "in", MMB_AUDIO, 0, {} },
    { "cutoff_cv", MMB_CV, 0, {} },
    { "res_cv", MMB_CV, 0, {} },
};
const int MMB_NUM_INPUTS = 3;
MmbPort MMB_OUTPUTS[] = {
    { "out", MMB_AUDIO, 0, {} },
};
const int MMB_NUM_OUTPUTS = 1;
MmbControl MMB_CONTROLS[] = {
    { "model", 0.0f },
    { "cutoff", 1000.0f },
    { "res", 0.4f },
    { "mode", 0.0f },
    { "drive", 0.2f },
    { "cv_amt", 4.0f },
    { "level", 0.8f },
};
const int MMB_NUM_CONTROLS = 7;

static const int kAudioIn[] = {0}, kCvIn[] = {1, 2};
static const int kAudioOut[] = {0}, kCvOut[] = {0};
MMB_KERNEL_HOST(mmb_dsp::CharFilter, kAudioIn, 1, kCvIn, 2, kAudioOut, 1, kCvOut, 0)
