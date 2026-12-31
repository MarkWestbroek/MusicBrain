// Funkgitaar (bank 37) en basgitaar (bank 38), gemaakt met
// tools/mmb-wasm/guitar-to-mmbs.mjs. De banken zijn te groot voor git en komen
// uit de release (`npm run banks`); staan ze er niet, dan slaat de inhoudstest
// over. Getest wordt de indeling, niet hoe het klinkt.

import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';
import { parseBank, zoneLoop, zoneRoundRobin } from './sampleBank';
import { BASS_GUITAR_BANK, FUNK_GUITAR_BANK } from './seedDrumKit';

const path = (name: string): string => fileURLToPath(new URL(`../../public/banks/${name}`, import.meta.url));
/** [bank-knop, bestand, laagste noot, hoogste noot, laagste aanslag per laag, lagen die uitspelen] */
const BANKS: [number, string, number, number, number[], number][] = [
  [FUNK_GUITAR_BANK, 'funk-guitar.mmbs', 36, 91, [0, 40, 90, 110], 2],
  [BASS_GUITAR_BANK, 'bass-guitar.mmbs', 21, 67, [0, 36, 96], 1],
];

describe('gitaar en bas: banken 37 en 38', () => {
  it('staan op de bank-knoppen die de patches gebruiken', () => {
    const index = JSON.parse(readFileSync(path('index.json'), 'utf8')) as { defaults: Record<string, string> };
    for (const [knob, file] of BANKS) expect(index.defaults[String(knob)]).toBe(file);
  });

  for (const [, file, low, high, vels, oneShots] of BANKS) {
    it.skipIf(!existsSync(path(file)))(`${file}: elke toets heeft elke speelwijze, zonder gat of overlap`, () => {
      const buf = readFileSync(path(file));
      const bank = parseBank(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer);
      expect(bank.slots.length).toBeLessThanOrEqual(256);
      expect(new Set(bank.slots.map((s) => s.channels)).size).toBe(1);
      for (let key = low; key <= high; key++) {
        const zs = bank.zones.filter((z) => z.lowKey <= key && key <= z.highKey);
        // Eén opnamepunt per toets: geen twee noten die elkaar overlappen.
        expect(new Set(zs.map((z) => z.root)).size, `noot ${key}`).toBe(1);
        expect(Math.abs(zs[0]!.root - key), `noot ${key}`).toBeLessThanOrEqual(5);
        const layers = [...new Map(zs.map((z) => [z.lowVel, z.highVel])).entries()].sort((a, b) => a[0] - b[0]);
        expect(layers.map((l) => l[0]), `noot ${key}`).toEqual(vels);
        expect(layers[layers.length - 1]![1]).toBe(127);
        for (let i = 1; i < layers.length; i++) expect(layers[i]![0]).toBe(layers[i - 1]![1] + 1);
        layers.forEach(([lowVel], i) => {
          const same = zs.filter((z) => z.lowVel === lowVel);
          for (const z of same) {
            expect(zoneRoundRobin(z.loopMode), `noot ${key} laag ${i}`).toBe(same.length > 1);
            // De korte speelwijzen spelen uit; de doorklinkende dempen af bij loslaten.
            expect(zoneLoop(z.loopMode), `noot ${key} laag ${i}`).toBe(i < oneShots ? 1 : 0);
          }
        });
      }
      expect(bank.zones.some((z) => z.lowKey <= low - 1 && low - 1 <= z.highKey)).toBe(false);
    });
  }
});
