// ED-RV-9: unison met spreiding in de simulator. De MIDI-IN draait als wasm,
// dus de firmwareklasse doet het stemgedrag. Deze test legt vast dat dat ook
// in de browser zo uitkomt: één toets stuurt alle stemmen, de spreiding
// waaiert ze symmetrisch uit, en zonder unison verandert er niets.

import { describe, expect, it } from 'vitest';

import { load } from './wasmTestHost';

const last = (a: Float32Array | undefined): number => a!.at(-1)!;
const cents = (v: number, ref: number): number => (v - ref) * 1200;

describe('tp_mmb_midiin: unison met spreiding', () => {
  it('één toets stuurt alle vier de stemmen, symmetrisch ontstemd', async () => {
    const m = await load('tp_mmb_midiin');
    m.setCtl('voiceCount', 4); m.setCtl('unison', 1); m.setCtl('spread', 40);
    m.ex.mmb_midi(0x90, 60, 100);
    const o = m.render(0.02);
    expect([1, 2, 3, 4].map((k) => last(o[`gate${k}`]))).toEqual([1, 1, 1, 1]);
    const p = [1, 2, 3, 4].map((k) => last(o[`pitch${k}`]));
    const mid = (p[0]! + p[3]!) / 2;
    const ct = p.map((v) => cents(v, mid));
    expect(ct[0]!).toBeCloseTo(-20, 1);
    expect(ct[3]!).toBeCloseTo(+20, 1);
    expect(ct[1]! + ct[2]!).toBeCloseTo(0, 1);          // symmetrisch rond het midden
    expect(ct[1]!).toBeLessThan(0); expect(ct[2]!).toBeGreaterThan(0);
  });

  it('spreiding 0: alle stemmen precies dezelfde toon', async () => {
    const m = await load('tp_mmb_midiin');
    m.setCtl('voiceCount', 4); m.setCtl('unison', 1); m.setCtl('spread', 0);
    m.ex.mmb_midi(0x90, 60, 100);
    const o = m.render(0.02);
    const p = [1, 2, 3, 4].map((k) => last(o[`pitch${k}`]));
    for (const v of p) expect(v).toBeCloseTo(p[0]!, 6);
  });

  it('laatste toets wint; loslaten valt terug op de toets die nog ligt', async () => {
    const m = await load('tp_mmb_midiin');
    m.setCtl('voiceCount', 2); m.setCtl('unison', 1); m.setCtl('spread', 0);
    m.ex.mmb_midi(0x90, 60, 100); const a = last(m.render(0.02).pitch1);
    m.ex.mmb_midi(0x90, 67, 100); const b = last(m.render(0.02).pitch1);
    expect(cents(b, a)).toBeCloseTo(700, 0);
    m.ex.mmb_midi(0x80, 67, 0);
    const back = m.render(0.02);
    expect(cents(last(back.pitch1), a)).toBeCloseTo(0, 0);
    expect([last(back.gate1), last(back.gate2)]).toEqual([1, 1]);
    m.ex.mmb_midi(0x80, 60, 0);
    const off = m.render(0.02);
    expect([last(off.gate1), last(off.gate2)]).toEqual([0, 0]);
  });

  it('zonder unison blijft de spreiding zonder gevolg en krijgt elke toets een eigen stem', async () => {
    const m = await load('tp_mmb_midiin');
    m.setCtl('voiceCount', 4); m.setCtl('unison', 0); m.setCtl('spread', 40);
    m.ex.mmb_midi(0x90, 60, 100);
    const o = m.render(0.02);
    expect([1, 2, 3, 4].map((k) => last(o[`gate${k}`])).reduce((s, v) => s + v, 0)).toBe(1);
    m.ex.mmb_midi(0x90, 72, 100);
    const o2 = m.render(0.02);
    const on = [1, 2, 3, 4].filter((k) => last(o2[`gate${k}`]) > 0.5);
    expect(on.length).toBe(2);
    expect(cents(last(o2[`pitch${on[1]}`]), last(o2[`pitch${on[0]}`]))).toBeCloseTo(1200, 1);
  });
});
