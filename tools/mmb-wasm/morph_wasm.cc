// tp_mmb_morph — de stand van een morph-patch (0 = A, 1 = B). Draait
// mb::runtime::Morph zelf via cvhost.h (1 kHz, blok 1), net als op de Teensy.
// `mmb_telemetry()` geeft de werkelijke stand terug; de worklet meldt die bij
// verandering aan de editor, die er de kabelgewichten en de knoppen mee zet
// (op de Teensy doet MorphRuntime dat).
#include "cvhost.h"
#include "mb/runtime/Morph.h"

const char* const MMB_TYPE_ID     = "tp_mmb_morph";
const float       MMB_NATIVE_RATE = 1000.0f;
const int         MMB_BLOCK       = 1;

MmbPort MMB_INPUTS[] = { { "cv", MMB_CV, 0, {} } };
const int MMB_NUM_INPUTS = 1;
MmbPort MMB_OUTPUTS[] = { { "t", MMB_CV, 0, {} } };
const int MMB_NUM_OUTPUTS = 1;
MmbControl MMB_CONTROLS[] = { { "t0", 0.0f }, { "depth", 1.0f }, { "slew", 5.0f } };
const int MMB_NUM_CONTROLS = 3;

mb::runtime::Module* cvhost_make() { return new mb::runtime::Morph("morph"); }

MMB_EXPORT(mmb_telemetry) float mmb_telemetry() {
    return g_cvmod ? static_cast<mb::runtime::Morph*>(g_cvmod)->t() : 0.0f;
}
