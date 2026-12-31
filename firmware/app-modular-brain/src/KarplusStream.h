#pragma once
/**
 * @file KarplusStream.h
 * @brief Karplus-Strong-snaar met een lange vertragingslijn.
 *
 * @details
 * Dit is `AudioSynthKarplusStrong` uit de Teensy Audio Library, met één
 * verschil: de vertragingslijn is 2205 samples in plaats van 536. De
 * bibliotheekversie kan daardoor niet lager dan ~82 Hz (de lage E van een
 * gitaar); alles daaronder klonk als 82 Hz. Met 2205 samples gaat de snaar tot
 * 20 Hz, genoeg voor een basgitaar (lage E = 41 Hz) en lager.
 *
 * De rekenkunde is ongewijzigd, dus boven 82 Hz klinkt de snaar zoals voorheen.
 * tools/mmb-wasm/string_wasm.cc is de spiegel voor de simulator.
 *
 * De rekenkunde is die van PJRC:
 *   Audio Library for Teensy 3.X — Copyright (c) 2016, Paul Stoffregen,
 *   paul@pjrc.com. MIT-licentie; zie synth_karplusstrong.cpp in de Teensy
 *   Audio Library voor de volledige tekst.
 */

#include <Arduino.h>
#include <AudioStream.h>
#include "utility/dspinst.h"

namespace mmb_link {

class KarplusStream : public AudioStream {
public:
    /** 44100 / 2205 = 20 Hz. */
    static constexpr int kMaxLen = 2205;

    KarplusStream() : AudioStream(0, nullptr) {}

    void noteOn(float frequency, float velocity) {
        if (velocity > 1.0f) {
            velocity = 0.0f;
        } else if (velocity <= 0.0f) {
            noteOff();
            return;
        }
        magnitude_ = static_cast<int32_t>(velocity * 65535.0f);
        int len = static_cast<int>((AUDIO_SAMPLE_RATE_EXACT / frequency) + 0.5f);
        if (len > kMaxLen) len = kMaxLen;
        if (len < 2) len = 2;
        __disable_irq();
        len_ = static_cast<uint16_t>(len);
        idx_ = 0;
        state_ = 1;
        __enable_irq();
    }
    void noteOff() { state_ = 0; }

    void update() override {
        if (state_ == 0) return;
        if (state_ == 1) {
            uint32_t lo = seed();
            for (int i = 0; i < len_; i++) {
                lo = pseudorand(lo);
                buf_[i] = static_cast<int16_t>(signed_multiply_32x16b(magnitude_, lo));
            }
            seed() = lo;
            state_ = 2;
        }
        audio_block_t* block = allocate();
        if (!block) { state_ = 0; return; }
        int16_t prior = idx_ > 0 ? buf_[idx_ - 1] : buf_[len_ - 1];
        int16_t* data = block->data;
        for (int i = 0; i < AUDIO_BLOCK_SAMPLES; i++) {
            const int16_t in = buf_[idx_];
            const int16_t out = static_cast<int16_t>((in * 32686 + prior * 32686) >> 16);
            *data++ = out;
            buf_[idx_] = out;
            prior = in;
            if (++idx_ >= len_) idx_ = 0;
        }
        transmit(block);
        release(block);
    }

private:
    static uint32_t pseudorand(uint32_t lo) {
        const uint32_t hi = multiply_16bx16t(16807, lo);   // 16807 * (lo >> 16)
        lo = 16807 * (lo & 0xFFFF);
        lo += (hi & 0x7FFF) << 16;
        lo += hi >> 15;
        lo = (lo & 0x7FFFFFFF) + (lo >> 31);
        return lo;
    }
    /** Eén ruisbron voor alle snaren, zoals in de bibliotheek ("must start at 1"). */
    static uint32_t& seed() { static uint32_t s = 1; return s; }

    volatile uint8_t state_ = 0;   ///< 0 = stil, 1 = aanslaan bij het volgende blok, 2 = speelt
    uint16_t len_ = 0, idx_ = 0;
    int32_t  magnitude_ = 0;
    int16_t  buf_[kMaxLen];
};

}  // namespace mmb_link
