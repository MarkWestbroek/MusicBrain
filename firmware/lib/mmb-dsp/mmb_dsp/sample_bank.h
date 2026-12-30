#pragma once
/**
 * @file sample_bank.h
 * @brief `.mmbs` — MMB-samplebank: samples + keymap in één bestand, zodat de
 *        Teensy hem zonder parser in PSRAM kan zetten.
 * @details
 * **Naamgeving.** `mmb` is de prefix van dit deelproject (Modular Music
 * Brain, net als `mmb_link` / `mmb_dsp` / `tp_mmb_*`); de vierde letter zegt
 * welke soort bank het is, en is *gelijk aan de vierde magic-byte*. Zo kan de
 * extensie nooit met de inhoud in tegenspraak zijn:
 *
 *     .mmbs / "MMBS"   samplebank   (dit bestand)
 *     .mmbw / "MMBW"   wavetables   (gereserveerd)
 *     .mmbd / "MMBD"   DX7-banken   (gereserveerd)
 *
 * Layout (little-endian, alles 4-byte uitgelijnd):
 *
 *     char     magic[4]   "MMBS"  (samplebank; laatste letter = extensie)
 *     uint32   version    2  (1 leest nog: zones van 40 i.p.v. 44 bytes)
 *     uint32   numSlots
 *     uint32   numZones
 *     char     name[28]   bank-naam (nul-getermineerd; 27 tekens + nul)
 *     SlotHdr  slots[numSlots]     (16 bytes elk)
 *     ZoneRec  zones[numZones]     (44 bytes elk; v1 = 40, zonder `attack`)
 *     int16    data[...]           alle samples achter elkaar, interleaved
 *
 * Het veld `loopMode` van een zone draagt drie dingen (fw 0.5.134): bits 0–3
 * de lusstand (`LoopMode`), bits 4–6 de afkapgroep (0 = geen; een aanslag
 * dempt de andere stemmen in dezelfde groep, voor de hihat) en bit 7
 * afwisseling (round-robin: zones met dezelfde noot en aanslag klinken om de
 * beurt). Oude banken hebben die bits op 0 en klinken als voorheen;
 * `Zone::setMode` in sample_player.h pakt het veld uit.
 *
 * De offsets in `SlotHdr` zijn in **frames vanaf het begin van het datablok**;
 * `frames * channels` int16's per slot. De editor schrijft dit bestand
 * (`tools`/`SampleImport`), de firmware leest het rechtstreeks: één `read()`
 * naar PSRAM, dan wijzen `SampleSlot::data` in dat blok.
 */

#include <cstddef>
#include <cstdint>

namespace mmb_dsp {

constexpr uint32_t kSampleBankMagic = 0x53424D4Du;   ///< 'MMBS' little-endian
constexpr uint8_t  kZoneRoundRobin = 0x80u;  ///< bit 7 van `loopMode`
constexpr uint8_t  kZoneChokeShift = 4;      ///< bits 4–6 van `loopMode`: afkapgroep 0..7
constexpr uint32_t kBankVersion = 2;      ///< 2 = `ZoneRecord` met attack
constexpr uint32_t kBankVersionMin = 1;   ///< 1 leest nog (40-byte zones)

#pragma pack(push, 1)

struct BankHeader {
    char     magic[4];      ///< "MMBS"
    uint32_t version;
    uint32_t numSlots;
    uint32_t numZones;
    char     name[28];      // 16 + 28 = 44: de slot-tabel begint op offset 44
};                          // 44 bytes

struct SlotHeader {
    uint32_t frameOffset;   ///< frames vanaf het begin van het datablok
    uint32_t frames;
    uint16_t channels;
    uint16_t reserved;
    float    rate;
};                          // 16 bytes

/** Zone zoals versie 1 hem schreef; de eerste 40 bytes van `ZoneRecord`. */
struct ZoneRecordV1 {
    uint16_t slot;
    uint8_t  lowKey, highKey;
    uint8_t  lowVel, highVel;
    uint8_t  loopMode;
    uint8_t  velTrack;   ///< dB velocity-tracking binnen de zone; 0 = uit
                         ///  (was padding, dus oudere banken lezen als 0)
    float    root;
    float    tuneCents;
    float    gain;
    float    pan;
    uint32_t loopStart;
    uint32_t loopEnd;
    float    decay;
    float    release;
};                          // 40 bytes

struct ZoneRecord {
    uint16_t slot;
    uint8_t  lowKey, highKey;
    uint8_t  lowVel, highVel;
    uint8_t  loopMode;
    uint8_t  velTrack;
    float    root;
    float    tuneCents;
    float    gain;
    float    pan;
    uint32_t loopStart;
    uint32_t loopEnd;
    float    decay;
    float    release;
    float    attack;     ///< s opkomst (v2); 0 = de inzet zit in het sample
};                          // 44 bytes

#pragma pack(pop)

static_assert(sizeof(BankHeader) == 44, "BankHeader layout");
static_assert(sizeof(SlotHeader) == 16, "SlotHeader layout");
static_assert(sizeof(ZoneRecordV1) == 40, "ZoneRecordV1 layout");
static_assert(sizeof(ZoneRecord) == 44, "ZoneRecord layout");
static_assert(offsetof(ZoneRecord, release) == offsetof(ZoneRecordV1, release),
              "v2 moet v1 als voorvoegsel houden");

}  // namespace mmb_dsp
