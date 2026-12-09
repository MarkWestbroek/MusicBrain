import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ACCENTS, accentIndex, renderKit } from './cr78Kit';

const wasm = readFileSync(resolve(__dirname, '../../public/wasm/tp_mmb_cr78.wasm'));
const peak = (x: Float32Array): number => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);

describe('CR-78-kit van de meespelende drummer', () => {
  it('rekent voor elke stem en elk accent een hoorbare slag uit, die direct begint', async () => {
    const kit = await renderKit(wasm);
    expect(kit.rate).toBe(44100);
    for (const name of ['kick', 'snare', 'hat'] as const) {
      expect(kit.hits[name].length).toBe(ACCENTS.length);
      for (const hit of kit.hits[name]) {
        expect(peak(hit)).toBeGreaterThan(0.02);
        expect(peak(hit)).toBeLessThanOrEqual(1);
        // De slag begint binnen 5 ms: anders valt de drum achter de tel.
        expect(peak(hit.subarray(0, 220))).toBeGreaterThan(0.1 * peak(hit));
        // En hij eindigt zonder tik.
        expect(Math.abs(hit[hit.length - 1]!)).toBeLessThan(0.001);
      }
    }
  });

  it('een hoger accent klinkt harder', async () => {
    const kit = await renderKit(wasm);
    expect(peak(kit.hits.kick[4]!)).toBeGreaterThan(peak(kit.hits.kick[0]!));
    expect(peak(kit.hits.snare[4]!)).toBeGreaterThan(peak(kit.hits.snare[0]!));
  });

  it('kiest het dichtstbijzijnde accent', () => {
    expect(accentIndex(0)).toBe(0);
    expect(accentIndex(0.5)).toBe(1);
    expect(accentIndex(0.95)).toBe(4);
  });
});
