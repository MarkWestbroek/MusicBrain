// Blazers (banken 39 tot 48) en strijkers (49 tot 54), gemaakt met tools/mmb-wasm/
// winds-, woodwinds- en strings-to-mmbs.mjs, en het klavecimbel (55).
// De banken zijn te groot voor git en komen uit de release (`npm run banks`);
// staan ze er niet, dan slaat de inhoudstest over. Getest wordt de indeling,
// niet hoe het klinkt.

import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';
import { parseBank, zoneLoop, zoneRoundRobin } from './sampleBank';
import {
  ALTO_SAX_BANK, BASSOON_BANK, CLARINET_BANK, FLUTE_BANK, FRENCH_HORN_BANK, HORN_SECTION_BANK, OBOE_BANK,
  CELLI_BANK, DOUBLE_BASS_BANK, HARPSICHORD_BANK, SOLO_VIOLIN_BANK, STRING_SECTION_BANK, TROMBONE_BANK, TRUMPET_BANK, TUBA_BANK, VIOLAS_BANK, VIOLINS_BANK,
} from './seedDrumKit';

const path = (name: string): string => fileURLToPath(new URL(`../../public/banks/${name}`, import.meta.url));
/** [bank-knop, bestand, laagste noot, hoogste noot, laagste aanslag per laag, eerste laag die een stoot is, kanalen, verste opname in halve tonen (5)] */
const BANKS: [number, string, number, number, number[], number, number, number?][] = [
  [TRUMPET_BANK, 'trumpet.mmbs', 52, 88, [0, 70, 104, 116], 2, 1],
  [ALTO_SAX_BANK, 'alto-sax.mmbs', 48, 82, [0, 70, 104], 2, 1],
  [TROMBONE_BANK, 'trombone.mmbs', 33, 70, [0, 50, 85, 104, 116], 3, 1],
  [HORN_SECTION_BANK, 'horn-section.mmbs', 52, 82, [0, 70, 104], 2, 2],
  [FLUTE_BANK, 'flute.mmbs', 59, 98, [0, 70, 104, 116], 2, 1],
  [CLARINET_BANK, 'clarinet.mmbs', 48, 91, [0, 50, 85, 104, 116], 3, 1],
  [OBOE_BANK, 'oboe.mmbs', 57, 91, [0, 70, 104, 116], 2, 1],
  [BASSOON_BANK, 'bassoon.mmbs', 33, 76, [0, 70, 104, 116], 2, 1],
  // De bron heeft geen open hoorn tussen C3 (60) en D4 (74).
  [FRENCH_HORN_BANK, 'french-horn.mmbs', 31, 79, [0, 50, 85, 104, 116], 3, 1, 7],
  [TUBA_BANK, 'tuba.mmbs', 28, 64, [0, 70, 104, 116], 2, 1, 6],
  [VIOLINS_BANK, 'violins.mmbs', 54, 91, [0, 70, 104, 116], 2, 1],
  [VIOLAS_BANK, 'violas.mmbs', 47, 89, [0, 70, 104, 116], 2, 1],
  [CELLI_BANK, 'celli.mmbs', 35, 81, [0, 70, 104, 116], 2, 1],
  [DOUBLE_BASS_BANK, 'double-bass.mmbs', 27, 63, [0, 70, 104, 116], 2, 1, 7],
  [STRING_SECTION_BANK, 'string-section.mmbs', 27, 91, [0, 70, 104], 2, 2],
  [SOLO_VIOLIN_BANK, 'solo-violin.mmbs', 54, 99, [0, 70, 104, 116], 2, 1],
  // Geen stoot: beide registers dempen bij loslaten.
  [HARPSICHORD_BANK, 'harpsichord.mmbs', 28, 88, [0, 104], 2, 1],
];

/** Met een lus tot loslaten; de blazers hebben die niet. */
const LOOPED = new Set([VIOLINS_BANK, VIOLAS_BANK, CELLI_BANK, DOUBLE_BASS_BANK, STRING_SECTION_BANK, SOLO_VIOLIN_BANK]);

describe('blazers, strijkers en klavecimbel: banken 39 tot 55', () => {
  it('staan op de bank-knoppen die de patches gebruiken', () => {
    const index = JSON.parse(readFileSync(path('index.json'), 'utf8')) as { defaults: Record<string, string> };
    for (const [knob, file] of BANKS) expect(index.defaults[String(knob)]).toBe(file);
  });

  for (const [knob, file, low, high, vels, firstStab, channels, reach = 5] of BANKS) {
    it.skipIf(!existsSync(path(file)))(`${file}: elke toets heeft elke speelwijze, zonder gat of overlap`, () => {
      const buf = readFileSync(path(file));
      const bank = parseBank(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer);
      expect(bank.slots.length).toBeLessThanOrEqual(256);
      expect(bank.slots.every((s) => s.channels === channels)).toBe(true);
      for (let key = low; key <= high; key++) {
        const zs = bank.zones.filter((z) => z.lowKey <= key && key <= z.highKey);
        const layers = [...new Map(zs.map((z) => [z.lowVel, z.highVel])).entries()].sort((a, b) => a[0] - b[0]);
        expect(layers.map((l) => l[0]), `noot ${key}`).toEqual(vels);
        expect(layers[layers.length - 1]![1]).toBe(127);
        for (let i = 1; i < layers.length; i++) expect(layers[i]![0]).toBe(layers[i - 1]![1] + 1);
        layers.forEach(([lowVel], i) => {
          const same = zs.filter((z) => z.lowVel === lowVel);
          // Eén opnamepunt per toets en per laag, niet verder dan `reach` halve tonen weg.
          expect(new Set(same.map((z) => z.root)).size, `noot ${key} laag ${i}`).toBe(1);
          expect(Math.abs(same[0]!.root - key), `noot ${key} laag ${i}`).toBeLessThanOrEqual(reach);
          for (const z of same) {
            expect(zoneRoundRobin(z.loopMode), `noot ${key} laag ${i}`).toBe(same.length > 1);
            // De aangehouden noot dempt af bij loslaten; de stoot speelt uit.
            expect(zoneLoop(z.loopMode), `noot ${key} laag ${i}`).toBe(i >= firstStab ? 1 : LOOPED.has(knob) ? 2 : 0);
            if (zoneLoop(z.loopMode) === 2) {
              const s = bank.slots[z.slot]!;
              expect(z.loopEnd - z.loopStart).toBeGreaterThan(s.rate * 1.5);
              expect(z.loopEnd * s.channels).toBeLessThan(s.data.length);
            }
            expect(Math.abs(z.tuneCents), `noot ${key} laag ${i}`).toBeLessThan(50);
          }
        });
      }
      expect(bank.zones.some((z) => z.lowKey <= low - 1 && low - 1 <= z.highKey)).toBe(false);
    });
  }

  it.skipIf(!existsSync(path('trombone.mmbs')))('trombone: falls op de toetsen 79 tot 101, drie octaven boven de beginnoot', () => {
    const buf = readFileSync(path('trombone.mmbs'));
    const bank = parseBank(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer);
    for (let key = 71; key <= 78; key++) expect(bank.zones.some((z) => z.lowKey <= key && key <= z.highKey), `noot ${key}`).toBe(false);
    for (let key = 79; key <= 101; key++) {
      const zs = bank.zones.filter((z) => z.lowKey <= key && key <= z.highKey);
      expect(zs.length, `noot ${key}`).toBeGreaterThan(0);
      for (const z of zs) {
        expect([z.lowVel, z.highVel]).toEqual([0, 127]);
        expect(zoneLoop(z.loopMode)).toBe(1);
        expect(Math.abs(z.root - key)).toBeLessThanOrEqual(2);
      }
    }
  });
});
