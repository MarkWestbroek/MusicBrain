// Host-HAL voor mmb-wasm: genoeg "Arduino" om de kaartdrivers uit
// firmware/lib/mb-bus-cards ongewijzigd in een wasm-module te draaien.
//
// Pinnen schrijven gaat naar een virtuele SPI-bus: een CS-lijn van de
// busboard (doc/spi-bus-spec.md, mb::Pins::CS) die laag gaat opent een
// SPI-frame, hoog sluit het; LDAC/CONVST naar laag en ADC_RESET naar hoog
// zijn strobes. De frames komen in de lijst van mmb_abi.h ("Bus-frames").
// Lezen (digitalReadFast, MISO) geeft altijd 0: de lijst is uitgaand.
//
// Alleen op het include-pad van modules die `#define MMB_BUS 1` zetten
// (build.sh: "$HERE/hal" in de include-lijst); andere modules zien hem niet.
#pragma once
#ifndef MMB_BUS
#error "hal/Arduino.h hoort bij een module met #define MMB_BUS 1 vóór mmb_abi.h"
#endif
#include <cstdint>
#include <cstring>

#include "mmb_abi.h"

#define INPUT    0
#define OUTPUT   1
#define INPUT_PULLUP 2
#define LOW      0
#define HIGH     1
#define LSBFIRST 0
#define MSBFIRST 1

namespace mmb_hal {

/// Pinnummers van de busboard (zelfde als mb::Pins in MbBus.h).
inline constexpr uint8_t kCsPins[8] = {10, 9, 8, 7, 6, 5, 4, 3};
inline constexpr uint8_t kLdac = 2, kConvst = 40, kAdcReset = 41;

/// Laatst geschreven niveau per pin; 0xFF = nog niet geschreven.
inline uint8_t g_level[64] = {
    0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF,
    0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF,
    0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF,
    0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF,
};
/// SPI-modus van de lopende transactie (SPI.beginTransaction).
inline uint8_t g_spiMode = 0;
/// Tijd voor micros()/millis(): loopt mee met elke aanroep, zodat een
/// wachtlus met time-out (MbAdc8) altijd eindigt.
inline uint32_t g_micros = 0;

/// CS-pin → `sel` van het frame: lijn 1..8, of 0x80|pin voor een andere pin.
inline int csSel(uint8_t pin) {
    for (int i = 0; i < 8; ++i) if (kCsPins[i] == pin) return i + 1;
    return 0x80 | (pin & 0x7F);
}

inline void write(uint8_t pin, uint8_t level) {
    level = level ? 1 : 0;
    const uint8_t prev = pin < 64 ? g_level[pin] : 0xFF;
    if (pin < 64) g_level[pin] = level;
    if (prev == level) return;
    if (pin == kLdac)     { if (level == 0) mmb_bus_strobe(MMB_STROBE_LDAC);      return; }
    if (pin == kConvst)   { if (level == 0) mmb_bus_strobe(MMB_STROBE_CONVST);    return; }
    if (pin == kAdcReset) { if (level == 1) mmb_bus_strobe(MMB_STROBE_ADC_RESET); return; }
    // Een chip-select: laag opent een SPI-frame, hoog sluit het. Een pin die
    // nog nooit hoog was (begin() zet ze eerst hoog) opent niets.
    const int sel = csSel(pin);
    const bool isBusCs = sel <= 8;
    if (level == 0 && (isBusCs || prev == 1)) mmb_bus_begin(MMB_BUS_SPI, 0, sel, g_spiMode);
    else if (level == 1 && prev == 0)         mmb_bus_end();
}

}  // namespace mmb_hal

inline void pinMode(uint8_t, uint8_t) {}
inline void digitalWriteFast(uint8_t pin, uint8_t level) { mmb_hal::write(pin, level); }
inline void digitalWrite(uint8_t pin, uint8_t level)     { mmb_hal::write(pin, level); }
inline int  digitalReadFast(uint8_t)                     { return 0; }
inline int  digitalRead(uint8_t)                         { return 0; }
inline void delayMicroseconds(uint32_t us)               { mmb_hal::g_micros += us; }
inline void delay(uint32_t ms)                           { mmb_hal::g_micros += ms * 1000u; }
inline uint32_t micros()                                 { return mmb_hal::g_micros += 1; }
inline uint32_t millis()                                 { return (mmb_hal::g_micros += 1) / 1000u; }
