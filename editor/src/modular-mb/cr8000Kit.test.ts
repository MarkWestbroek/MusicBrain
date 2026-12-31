// Elektronisch drumstel (bank 32, public/banks/cr8000-kit.mmbs): de stemmen
// van de CR-8000 op de General MIDI-noten, gemaakt met
// tools/mmb-wasm/cr8000-to-mmbs.mjs. Getest wordt de indeling van de bank,
// niet hoe hij klinkt.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';
import { parseBank, zoneChoke, zoneLoop } from './sampleBank';
import { EKIT_BANK } from './seedDrumKit';

const file = (name: string): Buffer => readFileSync(fileURLToPath(new URL(`../../public/banks/${name}`, import.meta.url)));
const buf = file('cr8000-kit.mmbs');
const bank = parseBank(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer);

const KEYS = [35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 56, 57, 62, 63, 64, 75];

describe('bank 32: elektronisch drumstel', () => {
  it('staat op de bank-knop die de patch gebruikt', () => {
    const index = JSON.parse(file('index.json').toString('utf8')) as { defaults: Record<string, string> };
    expect(index.defaults[String(EKIT_BANK)]).toBe('cr8000-kit.mmbs');
  });

  it('elke GM-noot heeft een zachte en een accentlaag die samen alle aanslagen dekken', () => {
    for (const key of KEYS) {
      const zs = bank.zones.filter((z) => z.lowKey <= key && key <= z.highKey).sort((a, b) => a.lowVel - b.lowVel);
      expect(zs.length, `noot ${key}`).toBe(2);
      expect([zs[0]!.lowVel, zs[1]!.highVel], `noot ${key}`).toEqual([0, 127]);
      expect(zs[1]!.lowVel, `noot ${key}`).toBe(zs[0]!.highVel + 1);
      expect(zs[0]!.slot).not.toBe(zs[1]!.slot);
      for (const z of zs) expect(zoneLoop(z.loopMode), `noot ${key}`).toBe(1);      // one-shot
    }
    expect(bank.zones.length).toBe(2 * KEYS.length);
  });

  it('de accentlaag is harder dan de zachte, en geen sample is stil', () => {
    const peak = (slot: number): number => bank.slots[slot]!.data.reduce((p, v) => Math.max(p, Math.abs(v)), 0);
    for (const key of KEYS) {
      const [soft, hard] = bank.zones.filter((z) => z.lowKey === key).sort((a, b) => a.lowVel - b.lowVel);
      expect(peak(soft!.slot), `noot ${key}`).toBeGreaterThan(1000);
      expect(peak(hard!.slot), `noot ${key}`).toBeGreaterThan(1.8 * peak(soft!.slot));
    }
  });

  it('de hihats (42, 44, 46) delen een afkapgroep, de rest heeft er geen', () => {
    for (const z of bank.zones) expect(zoneChoke(z.loopMode), `noot ${z.lowKey}`).toBe([42, 44, 46].includes(z.lowKey) ? 1 : 0);
  });
});
