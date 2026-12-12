// Host-HAL: virtuele SPI0 (zie hal/Arduino.h). De bytes komen in het frame
// dat de chip-select opende; transfer() geeft 0 terug (geen MISO).
#pragma once
#include "Arduino.h"

#define SPI_MODE0 0
#define SPI_MODE1 1
#define SPI_MODE2 2
#define SPI_MODE3 3

class SPISettings {
public:
    SPISettings() = default;
    SPISettings(uint32_t clock, uint8_t bitOrder, uint8_t mode)
        : clock(clock), bitOrder(bitOrder), mode(mode) {}
    uint32_t clock = 4000000;
    uint8_t  bitOrder = MSBFIRST;
    uint8_t  mode = SPI_MODE0;
};

class SPIClass {
public:
    void begin() {}
    void end() {}
    void beginTransaction(const SPISettings& s) { mmb_hal::g_spiMode = s.mode & 3; }
    void endTransaction() {}
    uint8_t transfer(uint8_t b) { mmb_bus_byte(b); return 0; }
    uint16_t transfer16(uint16_t w) {
        mmb_bus_byte(static_cast<uint8_t>(w >> 8));
        mmb_bus_byte(static_cast<uint8_t>(w & 0xFF));
        return 0;
    }
    void transfer(void* buf, size_t n) {
        auto* p = static_cast<uint8_t*>(buf);
        for (size_t i = 0; i < n; ++i) { mmb_bus_byte(p[i]); p[i] = 0; }
    }
};

inline SPIClass SPI;
