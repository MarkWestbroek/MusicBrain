// tp_mmb_cr8000 — ritmebox naar de Roland CR-8000 (spiegel van
// Cr8000Module.h; de DSP is mmb_dsp::Cr8000, dezelfde header als de
// firmware). 44,1 kHz, blok 32.
#include "kernel_host.h"
#include "mmb_dsp/cr8000.h"

const char* const MMB_TYPE_ID     = "tp_mmb_cr8000";
const float       MMB_NATIVE_RATE = 44100.0f;
const int         MMB_BLOCK       = 32;

// Volgorde als Cr8000::CvIn: start, clock, reset, de veertien stemmen, acc_in.
MmbPort MMB_INPUTS[] = {
    { "start", MMB_GATE, 0, {} }, { "clock", MMB_GATE, 0, {} }, { "reset", MMB_GATE, 0, {} },
    { "bd", MMB_GATE, 0, {} }, { "sd", MMB_GATE, 0, {} }, { "lt", MMB_GATE, 0, {} }, { "ht", MMB_GATE, 0, {} },
    { "lc", MMB_GATE, 0, {} }, { "mc", MMB_GATE, 0, {} }, { "hc", MMB_GATE, 0, {} }, { "cb", MMB_GATE, 0, {} },
    { "cl", MMB_GATE, 0, {} }, { "hcp", MMB_GATE, 0, {} }, { "rs", MMB_GATE, 0, {} }, { "cy", MMB_GATE, 0, {} },
    { "hh", MMB_GATE, 0, {} }, { "ohh", MMB_GATE, 0, {} }, { "acc_in", MMB_GATE, 0, {} },
};
const int MMB_NUM_INPUTS = 18;
MmbPort MMB_OUTPUTS[] = {
    { "out_l", MMB_AUDIO, 0, {} }, { "out_r", MMB_AUDIO, 0, {} },
    { "step", MMB_GATE, 0, {} }, { "bar", MMB_GATE, 0, {} }, { "acc", MMB_GATE, 0, {} },
};
const int MMB_NUM_OUTPUTS = 5;
MmbControl MMB_CONTROLS[] = {
    { "rhythm", 0.0f }, { "variation", 2.0f }, { "tempo", 120.0f }, { "run", 1.0f }, { "extclock", 0.0f },
    { "accent", 0.5f }, { "bass", 0.8f }, { "snare", 0.8f }, { "drums", 0.8f }, { "metal", 0.7f }, { "perc", 0.7f }, { "level", 0.8f },
};
const int MMB_NUM_CONTROLS = 12;

static const int kAudioIn[] = {0}, kCvIn[] = {0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17};
static const int kAudioOut[] = {0, 1}, kCvOut[] = {2, 3, 4};
MMB_KERNEL_HOST(mmb_dsp::Cr8000, kAudioIn, 0, kCvIn, 18, kAudioOut, 2, kCvOut, 3)
