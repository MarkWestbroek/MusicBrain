// CR-78 en VL-1 als samplerbank (banken 35 en 36), gemaakt met
// tools/mmb-wasm/drumbox-to-mmbs.mjs uit onze eigen modules. Getest wordt de
// indeling van de banken, niet hoe ze klinken.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';
import { parseBank, zoneChoke, zoneLoop } from './sampleBank';
import { CR78_KIT_BANK, VL1_KIT_BANK } from './seedDrumKit';

const file = (name: string): Buffer => readFileSync(fileURLToPath(new URL(`../../public/banks/${name}`, import.meta.url)));
const load = (name: string) => { const b = file(name); return parseBank(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer); };
const peak = (data: Int16Array): number => data.reduce((p, v) => Math.max(p, Math.abs(v)), 0);

describe('banken 35 en 36: CR-78 en VL-1 op de GM-noten', () => {
  it('staan op de bank-knoppen die de patches gebruiken', () => {
    const index = JSON.parse(file('index.json').toString('utf8')) as { defaults: Record<string, string> };
    expect(index.defaults[String(CR78_KIT_BANK)]).toBe('cr78-kit.mmbs');
    expect(index.defaults[String(VL1_KIT_BANK)]).toBe('vl1-kit.mmbs');
  });

  it('CR-78: elke noot heeft een zachte en een hardere accentlaag; de hihats delen een afkapgroep', () => {
    const bank = load('cr78-kit.mmbs');
    const keys = [35, 36, 37, 38, 40, 42, 44, 46, 49, 51, 54, 56, 57, 60, 61, 62, 63, 64, 70, 73, 74, 75];
    expect([...new Set(bank.zones.map((z) => z.lowKey))].sort((a, b) => a - b)).toEqual(keys);
    for (const key of keys) {
      const [soft, hard] = bank.zones.filter((z) => z.lowKey === key).sort((a, b) => a.lowVel - b.lowVel);
      expect([soft!.lowVel, soft!.highVel + 1, hard!.highVel], `noot ${key}`).toEqual([0, hard!.lowVel, 127]);
      expect(peak(bank.slots[soft!.slot]!.data), `noot ${key}`).toBeGreaterThan(1000);
      expect(peak(bank.slots[hard!.slot]!.data), `noot ${key}`).toBeGreaterThan(1.3 * peak(bank.slots[soft!.slot]!.data));
    }
    for (const z of bank.zones) {
      expect(zoneLoop(z.loopMode)).toBe(1);
      expect(zoneChoke(z.loopMode), `noot ${z.lowKey}`).toBe([42, 44, 46].includes(z.lowKey) ? 1 : 0);
    }
  });

  it('VL-1: Po, Sha en Pi, elk één laag over alle aanslagen', () => {
    const bank = load('vl1-kit.mmbs');
    expect(bank.slots.length).toBe(3);
    expect([...new Set(bank.zones.map((z) => z.lowKey))].sort((a, b) => a - b)).toEqual([35, 36, 37, 38, 40, 42, 44, 46]);
    for (const z of bank.zones) {
      expect([z.lowVel, z.highVel], `noot ${z.lowKey}`).toEqual([0, 127]);
      expect(peak(bank.slots[z.slot]!.data)).toBeGreaterThan(1000);
    }
    const slotOf = (key: number): number => bank.zones.find((z) => z.lowKey === key)!.slot;
    expect(new Set([slotOf(36), slotOf(38), slotOf(42)]).size).toBe(3);
    expect(slotOf(35)).toBe(slotOf(36));
  });
});
