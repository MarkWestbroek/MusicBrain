// tp_mmb_strum — slagmotor voor gitaarakkoorden. Draait StrumModule.h zelf,
// de firmwareklasse, via de gedeelde CV-gastheer (cvhost.h). 1 kHz, blok 1.
#include "cvhost.h"
#include "StrumModule.h"

const char* const MMB_TYPE_ID     = "tp_mmb_strum";
const float       MMB_NATIVE_RATE = 1000.0f;
const int         MMB_BLOCK       = 1;

#define CELL(k) { "voct_" #k, MMB_CV, 0, {} }, { "gate_" #k, MMB_GATE, 0, {} }, { "vel_" #k, MMB_CV, 0, {} }
MmbPort MMB_INPUTS[] = {
    CELL(1), CELL(2), CELL(3), CELL(4), CELL(5), CELL(6), CELL(7), CELL(8),
    { "dir", MMB_GATE, 0, {} },
};
const int MMB_NUM_INPUTS = 25;
#define OUTCELL(k) { "gout_" #k, MMB_GATE, 0, {} }, { "vout_" #k, MMB_CV, 0, {} }
MmbPort MMB_OUTPUTS[] = {
    OUTCELL(1), OUTCELL(2), OUTCELL(3), OUTCELL(4), OUTCELL(5), OUTCELL(6), OUTCELL(7), OUTCELL(8),
};
const int MMB_NUM_OUTPUTS = 16;
MmbControl MMB_CONTROLS[] = { { "spread", 6.0f }, { "dir", 2.0f }, { "up", 4.0f }, { "upvel", 0.8f } };
const int MMB_NUM_CONTROLS = 4;

mb::runtime::Module* cvhost_make() { return new mmb_link::StrumModule("strum"); }
