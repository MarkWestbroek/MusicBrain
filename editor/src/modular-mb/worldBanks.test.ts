// Wereldpercussie (banken 33 en 34), gemaakt met tools/mmb-wasm/world-to-mmbs.mjs.
// De banken zijn te groot voor git en komen uit de release (`npm run banks`);
// staan ze er niet, dan slaat de inhoudstest over. Getest wordt de indeling,
// niet hoe het klinkt.

import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';
import { parseBank, zoneLoop, zoneRoundRobin } from './sampleBank';
import { WORLD_HAND_BANK, WORLD_PERC_BANK } from './seedDrumKit';

const path = (name: string): string => fileURLToPath(new URL(`../../public/banks/${name}`, import.meta.url));
const BANKS: [number, string, number[]][] = [
  [WORLD_PERC_BANK, 'world-percussion.mmbs', [39, 54, 56, 58, 60, 61, 62, 63, 64, 67, 68, 69, 70, 73, 74, 75, 76, 77, 82, 85, ...Array.from({ length: 19 }, (_, i) => 86 + i)]],
  [WORLD_HAND_BANK, 'world-handdrums.mmbs', Array.from({ length: 48 }, (_, i) => 36 + i)],
];

describe('wereldpercussie: banken 33 en 34', () => {
  it('staan op de bank-knoppen die de patches gebruiken', () => {
    const index = JSON.parse(readFileSync(path('index.json'), 'utf8')) as { defaults: Record<string, string> };
    for (const [knob, file] of BANKS) expect(index.defaults[String(knob)]).toBe(file);
  });

  for (const [, file, keys] of BANKS) {
    it.skipIf(!existsSync(path(file)))(`${file}: elke noot dekt alle aanslagen, zonder gat of overlap tussen de lagen`, () => {
      const buf = readFileSync(path(file));
      const bank = parseBank(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer);
      expect(bank.slots.length).toBeLessThanOrEqual(256);
      expect(bank.zones.length).toBeLessThanOrEqual(512);
      expect([...new Set(bank.zones.map((z) => z.lowKey))].sort((a, b) => a - b)).toEqual(keys);
      for (const key of keys) {
        const zs = bank.zones.filter((z) => z.lowKey === key);
        const layers = [...new Map(zs.map((z) => [z.lowVel, z.highVel])).entries()].sort((a, b) => a[0] - b[0]);
        expect(layers[0]![0], `noot ${key}`).toBe(0);
        expect(layers[layers.length - 1]![1], `noot ${key}`).toBe(127);
        for (let i = 1; i < layers.length; i++) expect(layers[i]![0], `noot ${key}`).toBe(layers[i - 1]![1] + 1);
        for (const [low] of layers) {
          const same = zs.filter((z) => z.lowVel === low);
          // Meer dan één opname in een laag: ze wisselen af.
          for (const z of same) { expect(zoneRoundRobin(z.loopMode), `noot ${key}`).toBe(same.length > 1); expect(zoneLoop(z.loopMode)).toBe(1); }
        }
      }
    });
  }
});
