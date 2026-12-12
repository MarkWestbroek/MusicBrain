// Host-HAL: virtuele I2C (zie hal/Arduino.h). beginTransmission() opent een
// I2C-frame met het adres als `sel`, write() voegt bytes toe,
// endTransmission() sluit het; `mode` = 1 als er geen stop volgt (repeated
// start, een read komt eraan). requestFrom()/read() geven nullen: de lijst
// is uitgaand.
#pragma once
#include "Arduino.h"

class TwoWire {
public:
    void begin() {}
    void setClock(uint32_t) {}
    void beginTransmission(int addr) { mmb_bus_begin(MMB_BUS_I2C, 0, addr & 0x7F, 0); }
    size_t write(uint8_t b) { mmb_bus_byte(b); return 1; }
    size_t write(const uint8_t* p, size_t n) { for (size_t i = 0; i < n; ++i) mmb_bus_byte(p[i]); return n; }
    uint8_t endTransmission(bool stop = true) {
        if (g_mmb_bus_open >= 0) g_mmb_bus[g_mmb_bus_open + 3] = stop ? 0 : 1;
        mmb_bus_end();
        return 0;
    }
    uint8_t requestFrom(int, int n) { pending_ = n > 0 ? n : 0; return static_cast<uint8_t>(pending_); }
    int available() { return pending_; }
    int read() { if (pending_ > 0) --pending_; return 0; }
private:
    int pending_ = 0;
};

inline TwoWire Wire;
