// tp_mmb_comp: T+ en D+ tellen bij de knop op (fw 0.5.123, FW-MOD-1).
// Tot 0.5.122 verving de kabel de knop en werd de CV als dB gelezen: een
// CV van 0..1 gaf een drempel van 0..1 dB, dus geen compressie.

import { describe, expect, it } from 'vitest';

import { type Mod, load, rms } from './wasmTestHost';

const sine = (hz: number, amplitude: number) => {
  let phase = 0;
  return (_t: number, m: Mod): void => {
    const buffer = m.inBuf('in');
    for (let k = 0; k < m.block; k++) { buffer[k] = amplitude * Math.sin(phase); phase += 2 * Math.PI * hz / m.rate; }
  };
};
const db = (x: number): number => 20 * Math.log10(Math.max(x, 1e-12));

/** Uitgangsniveau (dB) van een sinus van −6 dB, na het inzwingen. */
async function level(setup: (m: Mod) => void): Promise<number> {
  const m = await load('tp_mmb_comp');
  m.setCtl('ratio', 8); m.setCtl('makeup', 0); m.setCtl('drive', 0);
  setup(m);
  const out = m.render(1.0, sine(440, 0.5)).out!;
  return db(rms(out, Math.round(0.6 * m.rate), out.length));
}

describe('tp_mmb_comp: CV-ingangen', () => {
  it('een kabel met 0 V op T+ verandert niets aan de knop', async () => {
    const knob = await level((m) => m.setCtl('threshold', -30));
    const cable = await level((m) => { m.setCtl('threshold', -30); m.setIn('thr_cv', 0); });
    expect(Math.abs(cable - knob)).toBeLessThan(0.05);
  });

  it('T+ telt op: negatieve CV comprimeert meer, positieve minder', async () => {
    const knob = await level((m) => m.setCtl('threshold', -24));
    const lower = await level((m) => { m.setCtl('threshold', -24); m.setIn('thr_cv', -0.25); });   // −36 dB
    const higher = await level((m) => { m.setCtl('threshold', -24); m.setIn('thr_cv', 0.25); });   // −12 dB
    expect(lower).toBeLessThan(knob - 3);
    expect(higher).toBeGreaterThan(knob + 3);
    // en gelijk aan de knop op die stand
    expect(Math.abs(lower - await level((m) => m.setCtl('threshold', -36)))).toBeLessThan(0.05);
  });

  it('D+ telt op bij Drive', async () => {
    const clean = await level((m) => m.setCtl('threshold', 0));
    const same = await level((m) => { m.setCtl('threshold', 0); m.setCtl('drive', 0.5); });
    const viaCv = await level((m) => { m.setCtl('threshold', 0); m.setCtl('drive', 0.2); m.setIn('drive_cv', 0.3); });
    expect(Math.abs(viaCv - same)).toBeLessThan(0.05);
    expect(Math.abs(same - clean)).toBeGreaterThan(0.2);
  });
});
