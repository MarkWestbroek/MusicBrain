// De ingangen die de originelen van Rings en Plaits hebben en wij tot
// fw 0.5.133 niet: FM (met attenuverter) op allebei, MODEL op Plaits.
//
// Getest wordt wat het paneel belooft: midden = uit, helemaal open is één
// eenheid CV één octaaf, en de MODEL-ingang telt op bij de engine-knop.
// Niet getest: de Teensy zelf.

import { describe, expect, it } from 'vitest';

import { type Mod, load, toneLevel } from './wasmTestHost';

const C4 = 261.6256;
const strike = (extra?: (t: number, m: Mod) => void) => (t: number, m: Mod): void => {
  m.setIn('voct', 0); m.setIn('gate', t > 0.02 && t < 0.3 ? 1 : 0); extra?.(t, m);
};
const same = (a: Float32Array, b: Float32Array): boolean => a.length === b.length && a.every((v, i) => v === b[i]);
const diff = (a: Float32Array, b: Float32Array): number => { let d = 0; for (let i = 0; i < a.length; i++) d = Math.max(d, Math.abs(a[i]! - b[i]!)); return d; };

describe('tp_mmb_rings: FM-ingang', () => {
  const run = async (set: (m: Mod) => void, cv: number | null): Promise<Float32Array> => {
    const m = await load('tp_mmb_rings');
    m.setCtl('model', 0); m.setCtl('polyphony', 0); m.setCtl('damping', 0.8);
    set(m);
    return m.render(0.8, strike(cv === null ? undefined : (_t, mm) => mm.setIn('fm', cv))).out!;
  };

  it('de wasm kent de poort en de knop', async () => {
    const m = await load('tp_mmb_rings');
    expect(m.inputs).toContain('fm');
    expect(m.controls).toContain('fm');
  });

  it('attenuverter in het midden: de kabel doet niets', async () => {
    expect(same(await run(() => {}, null), await run((m) => m.setCtl('fm', 0.5), 1))).toBe(true);
  });

  it('zonder kabel doet de knop niets', async () => {
    expect(same(await run(() => {}, null), await run((m) => m.setCtl('fm', 1), null))).toBe(true);
  });

  it('helemaal open: 1 eenheid CV is een octaaf omhoog, helemaal dicht een octaaf omlaag', async () => {
    // Een octaaf via FM klinkt als een octaaf via Coarse.
    const base = await run(() => {}, null);
    const up = await run((m) => m.setCtl('fm', 1), 1), coarseUp = await run((m) => m.setCtl('coarse', 12), null);
    const down = await run((m) => m.setCtl('fm', 0), 1), coarseDown = await run((m) => m.setCtl('coarse', -12), null);
    expect(diff(up, coarseUp)).toBeLessThan(1e-4);
    expect(diff(down, coarseDown)).toBeLessThan(1e-4);
    expect(diff(up, base)).toBeGreaterThan(0.05);
    expect(diff(down, base)).toBeGreaterThan(0.05);
    // Een halve eenheid CV is een half octaaf.
    expect(diff(await run((m) => m.setCtl('fm', 1), 0.5), await run((m) => m.setCtl('coarse', 6), null))).toBeLessThan(1e-4);
  });
});

describe('tp_mmb_plaits: FM- en MODEL-ingang', () => {
  it('de wasm kent de poorten en de knop', async () => {
    const m = await load('tp_mmb_plaits');
    expect(m.inputs).toEqual(expect.arrayContaining(['fm', 'engine_cv']));
    expect(m.controls).toContain('fm');
  });

  const run = async (set: (m: Mod) => void, extra?: (t: number, m: Mod) => void): Promise<{ out: Float32Array; rate: number }> => {
    const m = await load('tp_mmb_plaits');
    m.setCtl('engine', 8); m.setCtl('decay', 0.9); m.setCtl('harmonics', 0.5); m.setCtl('timbre', 0.2); m.setCtl('morph', 0.5);
    set(m);
    return { out: m.render(0.6, strike(extra)).out_l!, rate: m.rate };
  };

  it('attenuverter in het midden: geen verschil, met of zonder kabel', async () => {
    const plain = await run(() => {}), mid = await run((m) => m.setCtl('fm', 0.5), (_t, m) => m.setIn('fm', 1));
    expect(same(plain.out, mid.out)).toBe(true);
  });

  it('met een kabel en de knop open: 1 eenheid CV is een octaaf omhoog', async () => {
    const base = await run(() => {}), up = await run((m) => m.setCtl('fm', 1), (_t, m) => m.setIn('fm', 1));
    const from = Math.round(0.1 * base.rate), to = Math.round(0.3 * base.rate);
    const lv = (r: { out: Float32Array; rate: number }, hz: number): number => toneLevel(r.out.subarray(0, to), hz, r.rate, from);
    // De grondtoon verhuist van C4 naar C5: op C4 blijft niets over.
    expect(lv(base, C4)).toBeGreaterThan(0.05);
    expect(lv(up, C4)).toBeLessThan(0.001 * lv(base, C4));
    expect(lv(up, C4 * 2)).toBeCloseTo(lv(base, C4), 1);
  });

  it('zonder kabel stuurt de knop de ingebouwde envelope naar de toonhoogte', async () => {
    const base = await run(() => {}), env = await run((m) => m.setCtl('fm', 1));
    expect(diff(base.out, env.out)).toBeGreaterThan(0.01);
    expect(env.out.every(Number.isFinite)).toBe(true);
  });

  it('MODEL telt op bij de engine-knop', async () => {
    // Engine 0 met CV 8/23 = engine 8 zonder CV.
    const knob = await run((m) => m.setCtl('engine', 8));
    const cv = await run((m) => m.setCtl('engine', 0), (_t, m) => m.setIn('engine_cv', 8 / 23));
    const other = await run((m) => m.setCtl('engine', 0));
    const from = Math.round(0.1 * knob.rate), to = Math.round(0.3 * knob.rate);
    const lv = (r: { out: Float32Array; rate: number }, hz: number): number => toneLevel(r.out.subarray(0, to), hz, r.rate, from);
    for (const h of [1, 2, 4]) expect(lv(cv, C4 * h)).toBeCloseTo(lv(knob, C4 * h), 2);
    // Zonder CV is engine 0 een andere klank: daar ontbreekt de tweede harmonische.
    expect(lv(other, C4 * 2)).toBeLessThan(0.01 * lv(knob, C4 * 2));
  });
});
