// tp_mmb_vlrhythm — de ritmebox van de Casio VL-1 (spiegel van
// VlRhythmModule.h; de DSP is mmb_dsp::VlRhythm, dezelfde header als de
// firmware). 44,1 kHz, blok 32.
#include "kernel_host.h"
#include "mmb_dsp/vl_rhythm.h"

const char* const MMB_TYPE_ID     = "tp_mmb_vlrhythm";
const float       MMB_NATIVE_RATE = 44100.0f;
const int         MMB_BLOCK       = 32;

MmbPort MMB_INPUTS[] = {
    { "start", MMB_GATE, 0, {} }, { "clock", MMB_GATE, 0, {} }, { "reset", MMB_GATE, 0, {} },
    { "po", MMB_GATE, 0, {} }, { "pi", MMB_GATE, 0, {} }, { "sha", MMB_GATE, 0, {} },
};
const int MMB_NUM_INPUTS = 6;
MmbPort MMB_OUTPUTS[] = { { "out", MMB_AUDIO, 0, {} }, { "step", MMB_GATE, 0, {} }, { "bar", MMB_GATE, 0, {} } };
const int MMB_NUM_OUTPUTS = 3;
MmbControl MMB_CONTROLS[] = {
    { "rhythm", 4.0f }, { "tempo", 120.0f }, { "run", 1.0f }, { "extclock", 0.0f }, { "level", 0.8f },
};
const int MMB_NUM_CONTROLS = 5;

static const int kAudioIn[] = {0}, kCvIn[] = {0, 1, 2, 3, 4, 5}, kAudioOut[] = {0}, kCvOut[] = {1, 2};
MMB_KERNEL_HOST(mmb_dsp::VlRhythm, kAudioIn, 0, kCvIn, 6, kAudioOut, 1, kCvOut, 2)
