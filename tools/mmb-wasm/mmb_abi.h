// MusicBrain — mmb-wasm ABI: één C-interface waarmee de editor-simulator
// elke Teensy-module als WebAssembly kan draaien.
//
// Een module-wrapper (bv. rings_wasm.cc) definieert:
//   • MMB_INPUTS / MMB_OUTPUTS: poorten (id, soort) — ids gelijk aan de
//     firmware-portmap en de editor-moduledefinitie.
//   • MMB_CONTROLS: control-ids zoals in <X>Module::setControl().
//   • mmb_setup(), mmb_on_control(idx, v), mmb_process(frames).
// mmb_abi.h levert daar de exports omheen (zie onderaan). De host
// (editor/public/wasm/mmb-worklet.js) leest poorten en controls uit de
// wasm zelf, schrijft ingangen op de native samplerate in de poortbuffers
// en leest de uitgangen terug; hij resamplet van/naar de contextrate.
//
// Conventies (gelijk aan de firmware-CvGraph):
//   • cv in volts: voct = 1 V/oct rond C4 (MIDI 60 = 0 V); Marbles' X in
//     ±5 V; parameter-CV's 0..1.
//   • gate: >= 0.5 = hoog. De wrapper doet zelf flankdetectie.
//   • audio: float ±1.
//   • `connected` per ingang: waar zodra er een kabel of een handmatige
//     (klavier-)waarde op staat. Parameter-CV's overschrijven de knop
//     alleen als de poort connected is (zoals de firmware: de CV-graph
//     schrijft dan elke tick).
// Elk render-blok is precies mmb_block() frames op mmb_native_rate().
//
// Samplerate: standaard MMB_NATIVE_RATE (zoals de Teensy). Een wrapper die
// op elke rate kan rekenen, zet `#define MMB_RATE_FLEX 1` vóór de include en
// gebruikt in mmb_setup() `mmb_rate()` in plaats van MMB_NATIVE_RATE. Een
// gastheer mag dan vóór mmb_init `mmb_set_rate(r)` aanroepen; het antwoord is
// de rate waarop de module echt rekent (zonder de vlag: MMB_NATIVE_RATE), en
// mmb_native_rate() geeft daarna dezelfde waarde. De browser roept het niet
// aan: de simulator rekent op de rate van de Teensy. Plan:
// doc/plans/plugin-patches.md §9.
//
// Bus-frames (sinds 2026-12-12, besluit Mark): een module die kaarten op de
// SPI-bus of I2C aanstuurt, zet `#define MMB_BUS 1` vóór de include. De
// kaartdrivers (firmware/lib/mb-bus-cards) draaien dan ongewijzigd tegen de
// host-HAL in tools/mmb-wasm/hal/ (Arduino.h, SPI.h, Wire.h), en die schrijft
// elke transactie als frame in een lijst die per mmb_render begint. Zie
// "Bus-frames" onderaan voor het formaat; het chipmodel zelf leeft in Omnium.
#pragma once
#include <cerrno>
#include <cstddef>
#include <cstdint>
#include <cstring>

#define MMB_MAX_BLOCK 256

#ifdef __wasm__
// Eigen sbrk() in plaats van die van wasi-libc — voor de parkeerpool van de
// worklet-host. Die zet een geparkeerde instantie terug door het beginbeeld
// van het geheugen (data + lege BSS) over het bestaande geheugen te leggen;
// malloc begint dan opnieuw met de heap [__heap_base, __heap_end), maar het
// geheugen zelf is intussen groter (memory.grow krimpt nooit). wasi-libc's
// sbrk neemt als "huidige grens" altijd de geheugengrootte, waardoor elke
// nieuwe heap-aanvraag ná een reset weer bovenop het oude eind komt: het
// geheugen ratelde per reset ~0,4 MB verder (STK) tot de bovengrens, of bij
// de sampler een hele bank per keer. Deze sbrk houdt zijn eigen grens bij in
// BSS — na een reset dus weer 0 — en deelt eerst het al bijgegroeide stuk
// boven __heap_end opnieuw uit; pas daarna groeit hij het geheugen.
extern "C" char __heap_end;
extern "C" void* sbrk(intptr_t increment) {
    static uintptr_t brk = 0;
    if (brk == 0) brk = reinterpret_cast<uintptr_t>(&__heap_end);
    if (increment < 0) { errno = EINVAL; return reinterpret_cast<void*>(-1); }
    const uintptr_t old  = brk;
    const uintptr_t want = old + static_cast<uintptr_t>(increment);
    const uintptr_t size = static_cast<uintptr_t>(__builtin_wasm_memory_size(0)) * 65536u;
    if (want > size) {
        const uintptr_t pages = (want - size + 65535u) / 65536u;
        if (__builtin_wasm_memory_grow(0, pages) == static_cast<uintptr_t>(-1)) {
            errno = ENOMEM;
            return reinterpret_cast<void*>(-1);
        }
    }
    brk = want;
    return reinterpret_cast<void*>(old);
}
#endif

#ifdef __wasm__
#define MMB_EXPORT(name) extern "C" __attribute__((export_name(#name)))
#else
#define MMB_EXPORT(name) extern "C"
#endif

enum MmbKind { MMB_AUDIO = 0, MMB_CV = 1, MMB_GATE = 2 };

struct MmbPort {
    const char* id;
    int         kind;
    int         connected;
    float       buf[MMB_MAX_BLOCK];
};

struct MmbControl {
    const char* id;
    float       value;
};

// ── door de module te leveren ─────────────────────────────────────────
extern const char* const MMB_TYPE_ID;
extern const float       MMB_NATIVE_RATE;
extern const int         MMB_BLOCK;
extern MmbPort           MMB_INPUTS[];
extern const int         MMB_NUM_INPUTS;
extern MmbPort           MMB_OUTPUTS[];
extern const int         MMB_NUM_OUTPUTS;
extern MmbControl        MMB_CONTROLS[];
extern const int         MMB_NUM_CONTROLS;

void mmb_setup();                          // tabellen, DSP-init (één keer)
void mmb_on_control(int idx, float v);     // control gewijzigd
void mmb_process(int frames);              // frames == MMB_BLOCK

// ── hulpjes voor wrappers ─────────────────────────────────────────────
// Gevraagde rate; 0 = MMB_NATIVE_RATE. In BSS, dus na een reset van het
// geheugen weer 0: de gastheer vraagt de rate dan opnieuw, vóór mmb_init.
static float g_mmb_rate = 0.f;
static inline float mmb_rate() { return g_mmb_rate > 0.f ? g_mmb_rate : MMB_NATIVE_RATE; }
static inline float mmb_clamp01(float v) { return v < 0.f ? 0.f : (v > 1.f ? 1.f : v); }
static inline float mmb_in0(int i)       { return MMB_INPUTS[i].buf[0]; }
static inline bool  mmb_gate_in(int i)   { return MMB_INPUTS[i].buf[0] >= 0.5f; }
/** Laatste sample van het blok. Voor wat bij een gate-flank één keer wordt
 *  gelezen (noot, velocity): de worklet resamplet een kabel lineair, dus een
 *  sprong in V/Oct die samenvalt met de gate is op het eerste sample nog
 *  onderweg. Aan het eind van het blok staat hij vast. */
static inline float mmb_in_last(int i, int frames) { return MMB_INPUTS[i].buf[frames > 0 ? frames - 1 : 0]; }
static inline bool  mmb_connected(int i) { return MMB_INPUTS[i].connected != 0; }
/** Knop + CV op een "+"-ingang (zoals `KnobCv` in AudioModule.h): CV ±1 is het
 *  hele knopbereik, begrensd. Zonder kabel alleen de knop. */
static inline float mmb_knob_cv(float knob, int input, float lo, float hi) {
    const float cv = mmb_connected(input) ? MMB_INPUTS[input].buf[0] : 0.f;
    const float v = knob + cv * (hi - lo);
    return v < lo ? lo : (v > hi ? hi : v);
}
static inline void  mmb_fill_out(int o, float v, int frames) {
    for (int k = 0; k < frames; ++k) MMB_OUTPUTS[o].buf[k] = v;
}
static inline int mmb_control_index(const char* id) {
    for (int i = 0; i < MMB_NUM_CONTROLS; ++i)
        if (std::strcmp(MMB_CONTROLS[i].id, id) == 0) return i;
    return -1;
}

// ── exports (identiek voor elke module) ──────────────────────────────
MMB_EXPORT(mmb_type_id)        const char* mmb_type_id()        { return MMB_TYPE_ID; }
MMB_EXPORT(mmb_native_rate)    float mmb_native_rate()          { return mmb_rate(); }
MMB_EXPORT(mmb_block)          int mmb_block()                  { return MMB_BLOCK; }
MMB_EXPORT(mmb_num_inputs)     int mmb_num_inputs()             { return MMB_NUM_INPUTS; }
MMB_EXPORT(mmb_input_id)       const char* mmb_input_id(int i)  { return (i >= 0 && i < MMB_NUM_INPUTS) ? MMB_INPUTS[i].id : ""; }
MMB_EXPORT(mmb_input_kind)     int mmb_input_kind(int i)        { return (i >= 0 && i < MMB_NUM_INPUTS) ? MMB_INPUTS[i].kind : 0; }
MMB_EXPORT(mmb_input_ptr)      float* mmb_input_ptr(int i)      { return (i >= 0 && i < MMB_NUM_INPUTS) ? MMB_INPUTS[i].buf : nullptr; }
MMB_EXPORT(mmb_input_connected) void mmb_input_connected(int i, int c) { if (i >= 0 && i < MMB_NUM_INPUTS) MMB_INPUTS[i].connected = c; }
MMB_EXPORT(mmb_num_outputs)    int mmb_num_outputs()            { return MMB_NUM_OUTPUTS; }
MMB_EXPORT(mmb_output_id)      const char* mmb_output_id(int i) { return (i >= 0 && i < MMB_NUM_OUTPUTS) ? MMB_OUTPUTS[i].id : ""; }
MMB_EXPORT(mmb_output_kind)    int mmb_output_kind(int i)       { return (i >= 0 && i < MMB_NUM_OUTPUTS) ? MMB_OUTPUTS[i].kind : 0; }
MMB_EXPORT(mmb_output_ptr)     float* mmb_output_ptr(int i)     { return (i >= 0 && i < MMB_NUM_OUTPUTS) ? MMB_OUTPUTS[i].buf : nullptr; }
MMB_EXPORT(mmb_num_controls)   int mmb_num_controls()           { return MMB_NUM_CONTROLS; }
MMB_EXPORT(mmb_control_id)     const char* mmb_control_id(int i){ return (i >= 0 && i < MMB_NUM_CONTROLS) ? MMB_CONTROLS[i].id : ""; }
MMB_EXPORT(mmb_control_value)  float mmb_control_value(int i)   { return (i >= 0 && i < MMB_NUM_CONTROLS) ? MMB_CONTROLS[i].value : 0.f; }
MMB_EXPORT(mmb_set_control)    void mmb_set_control(int i, float v) {
    if (i < 0 || i >= MMB_NUM_CONTROLS) return;
    MMB_CONTROLS[i].value = v;
    mmb_on_control(i, v);
}
static bool g_mmb_inited = false;
#ifdef __wasm__
// Gelinkt als reactor (build.sh: -mexec-model=reactor): de linker zet dan geen
// wrapper om elke export die vóór elke aanroep alle statische constructors
// draait en erna de destructors (het "command"-model). Bij STK maakte dat bij
// élke aanroep opnieuw geheugen aan: ~30 bytes per mmb_render, en het geheugen
// kon groeien midden in mmb_input_connected (de worklet kreeg dan een
// "detached ArrayBuffer"). Nu draaien de constructors één keer, hier.
extern "C" void __wasm_call_ctors(void);
#endif
MMB_EXPORT(mmb_init)           void mmb_init() {
    if (g_mmb_inited) return;
    g_mmb_inited = true;
#ifdef __wasm__
    __wasm_call_ctors();
#endif
    mmb_setup();
    // Beginstand van alle controls doorzetten naar de DSP.
    for (int i = 0; i < MMB_NUM_CONTROLS; ++i) mmb_on_control(i, MMB_CONTROLS[i].value);
}
MMB_EXPORT(mmb_set_rate)       float mmb_set_rate(float rate) {
#ifdef MMB_RATE_FLEX
    if (!g_mmb_inited && rate >= 8000.f && rate <= 384000.f) g_mmb_rate = rate;
#else
    (void)rate;
#endif
    return mmb_rate();
}
#ifdef MMB_BUS
// ── Bus-frames ────────────────────────────────────────────────────────
// Uitgaande SPI- en I2C-transacties van één render-blok, in volgorde, als
// één bytestroom. Per frame een kop van 6 bytes, dan `len` databytes:
//
//   0  kind   MMB_BUS_SPI (0), MMB_BUS_I2C (1) of MMB_BUS_STROBE (2)
//   1  bus    SPI: 0 = SPI0 (de busboard-bus); I2C: 0 = Wire
//   2  sel    SPI: CS-lijn 1..8 (slot 1..6, hub 1..2 = 7..8), of 0x80|pin
//             voor een pin die geen bus-CS is; I2C: 7-bits adres;
//             STROBE: MMB_STROBE_LDAC/_CONVST/_ADC_RESET
//   3  mode   SPI: modus 0..3; I2C: 0 = stop, 1 = repeated start (de
//             transactie loopt door in een read); STROBE: 0
//   4  len    uint16 little-endian, aantal databytes
//   6  data   SPI: de MOSI-bytes; I2C: de geschreven bytes; STROBE: geen
//
// Een strobe is de buslijn die naar zijn actieve niveau gaat (LDAC en
// CONVST laag, ADC_RESET hoog): zonder die gebeurtenis weet een chipmodel
// niet wanneer een AD5754 zijn input-registers naar de uitgang zet.
// Ingaande data (MISO, Wire.read) is in deze versie altijd 0: de lijst is
// uitgaand. Past een blok niet in de buffer, dan vallen de laatste frames
// weg en telt mmb_bus_dropped() ze.
//
// Welk blok: de lijst na een mmb_render bevat alles wat sinds de vorige
// mmb_render geschreven is — ook wat mmb_setup() (de begin()-frames van een
// kaart) of een control-wijziging tussen twee blokken schreef. Wat de host na
// de vorige render al kon lezen, schuift bij de volgende render weg.
//
// Exports: mmb_bus_version() (formaat, nu 1), mmb_bus_ptr() (begin van de
// stroom), mmb_bus_bytes() (lengte), mmb_bus_frames() (aantal frames),
// mmb_bus_dropped() (sinds de start weggevallen). De stroom geldt tot de
// volgende mmb_render.
enum MmbBusKind { MMB_BUS_SPI = 0, MMB_BUS_I2C = 1, MMB_BUS_STROBE = 2 };
enum MmbStrobe  { MMB_STROBE_LDAC = 0, MMB_STROBE_CONVST = 1, MMB_STROBE_ADC_RESET = 2 };
#ifndef MMB_BUS_CAPACITY
#define MMB_BUS_CAPACITY 4096
#endif
static uint8_t  g_mmb_bus[MMB_BUS_CAPACITY];
static uint32_t g_mmb_bus_len = 0, g_mmb_bus_frames = 0, g_mmb_bus_dropped = 0;
static uint32_t g_mmb_bus_seen = 0, g_mmb_bus_seen_frames = 0;  ///< stand na de vorige render
static int32_t  g_mmb_bus_open = -1;   ///< kop van het frame dat nog loopt, of -1

/** Nieuw frame beginnen; daarna mmb_bus_byte() en mmb_bus_end(). */
static inline void mmb_bus_begin(int kind, int bus, int sel, int mode) {
    if (g_mmb_bus_open >= 0) return;                       // al open: doorgaan
    if (g_mmb_bus_len + 6 > MMB_BUS_CAPACITY) { g_mmb_bus_open = -2; return; }
    uint8_t* h = g_mmb_bus + g_mmb_bus_len;
    h[0] = static_cast<uint8_t>(kind); h[1] = static_cast<uint8_t>(bus);
    h[2] = static_cast<uint8_t>(sel);  h[3] = static_cast<uint8_t>(mode);
    h[4] = h[5] = 0;
    g_mmb_bus_open = static_cast<int32_t>(g_mmb_bus_len);
    g_mmb_bus_len += 6;
}
static inline void mmb_bus_byte(uint8_t b) {
    if (g_mmb_bus_open == -2) return;                      // frame paste niet
    if (g_mmb_bus_open < 0) return;
    if (g_mmb_bus_len + 1 > MMB_BUS_CAPACITY) {            // halverwege vol: frame terugdraaien
        g_mmb_bus_len = static_cast<uint32_t>(g_mmb_bus_open);
        g_mmb_bus_open = -2;
        return;
    }
    g_mmb_bus[g_mmb_bus_len++] = b;
}
static inline void mmb_bus_end() {
    if (g_mmb_bus_open == -2) { ++g_mmb_bus_dropped; g_mmb_bus_open = -1; return; }
    if (g_mmb_bus_open < 0) return;
    uint8_t* h = g_mmb_bus + g_mmb_bus_open;
    const uint32_t n = g_mmb_bus_len - static_cast<uint32_t>(g_mmb_bus_open) - 6;
    h[4] = static_cast<uint8_t>(n & 0xFF); h[5] = static_cast<uint8_t>(n >> 8);
    ++g_mmb_bus_frames;
    g_mmb_bus_open = -1;
}
/** Een strobe is een frame zonder data. */
static inline void mmb_bus_strobe(int line) {
    mmb_bus_begin(MMB_BUS_STROBE, 0, line, 0);
    mmb_bus_end();
}
/** Begin van een render: wat de host al zag weg, de rest naar voren. */
static inline void mmb_bus_advance() {
    if (g_mmb_bus_open != -1) {                            // half frame over de blokgrens: weg
        ++g_mmb_bus_dropped;
        if (g_mmb_bus_open >= 0) g_mmb_bus_len = static_cast<uint32_t>(g_mmb_bus_open);
        g_mmb_bus_open = -1;
    }
    const uint32_t keep = g_mmb_bus_len - g_mmb_bus_seen;
    if (keep) std::memmove(g_mmb_bus, g_mmb_bus + g_mmb_bus_seen, keep);
    g_mmb_bus_len = keep;
    g_mmb_bus_frames -= g_mmb_bus_seen_frames;
    g_mmb_bus_seen = g_mmb_bus_seen_frames = 0;
}
/** Einde van een render: dit is wat de host nu te zien krijgt. */
static inline void mmb_bus_publish() {
    g_mmb_bus_seen = g_mmb_bus_len;
    g_mmb_bus_seen_frames = g_mmb_bus_frames;
}
MMB_EXPORT(mmb_bus_version)    int mmb_bus_version()            { return 1; }
MMB_EXPORT(mmb_bus_ptr)        const uint8_t* mmb_bus_ptr()     { return g_mmb_bus; }
// Alleen wat de laatste render publiceerde; wat daarna geschreven is (een
// control tussen twee blokken) komt in de lijst van de volgende render.
MMB_EXPORT(mmb_bus_bytes)      int mmb_bus_bytes()              { return static_cast<int>(g_mmb_bus_seen); }
MMB_EXPORT(mmb_bus_frames)     int mmb_bus_frames()             { return static_cast<int>(g_mmb_bus_seen_frames); }
MMB_EXPORT(mmb_bus_dropped)    int mmb_bus_dropped()            { return static_cast<int>(g_mmb_bus_dropped); }
#endif

MMB_EXPORT(mmb_render)         void mmb_render(int frames) {
    if (frames > MMB_MAX_BLOCK) frames = MMB_MAX_BLOCK;
    if (frames < 1) return;
#ifdef MMB_BUS
    mmb_bus_advance();
#endif
    mmb_process(frames);
#ifdef MMB_BUS
    mmb_bus_publish();
#endif
    // NaN-vangnet zoals in de firmware-wrappers.
    for (int o = 0; o < MMB_NUM_OUTPUTS; ++o) {
        float* b = MMB_OUTPUTS[o].buf;
        for (int k = 0; k < frames; ++k) if (!(b[k] == b[k])) b[k] = 0.f;
    }
}
