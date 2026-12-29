// tp_mmb_pitch — toonhoogtevolger: audio erin, V/Oct en gate eruit (spiegel van de firmwaremodule; de DSP is
// mmb_dsp::PitchFollow, dezelfde header als de firmware). 44,1 kHz, blok 32.
#include "kernel_host.h"
#include "mmb_dsp/pitch_follow.h"

const char* const MMB_TYPE_ID     = "tp_mmb_pitch";
const float       MMB_NATIVE_RATE = 44100.0f;
const int         MMB_BLOCK       = 32;

MmbPort MMB_INPUTS[] = { { "in", MMB_AUDIO, 0, {} } };
const int MMB_NUM_INPUTS = 1;
MmbPort MMB_OUTPUTS[] = { { "voct", MMB_CV, 0, {} }, { "gate", MMB_GATE, 0, {} }, { "env", MMB_CV, 0, {} }, { "out", MMB_AUDIO, 0, {} } };
const int MMB_NUM_OUTPUTS = 4;
MmbControl MMB_CONTROLS[] = { { "range", 1.0f }, { "sens", 0.5f }, { "glide", 0.2f }, { "octave", 0.0f } };
const int MMB_NUM_CONTROLS = 4;

static const int kAudioIn[] = {0}, kCvIn[] = {0}, kAudioOut[] = {3}, kCvOut[] = {0, 1, 2};
MMB_KERNEL_HOST(mmb_dsp::PitchFollow, kAudioIn, 1, kCvIn, 0, kAudioOut, 1, kCvOut, 3)
