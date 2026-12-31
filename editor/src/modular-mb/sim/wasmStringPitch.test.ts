// Snaar (tp_mmb_string): de toonhoogte wordt bij de gate-flank één keer
// gelezen. Een kabel wordt lineair geresampled, dus een sprong in V/Oct die
// met de gate meekomt is op het eerste sample van het blok nog onderweg. De
// snaar moet de nieuwe noot pakken, niet een tussenwaarde.

import { describe, expect, it } from 'vitest';
import { load } from './wasmTestHost';

/** Grondtoon via autocorrelatie, tussen 18 en 600 Hz. */
function pitch(a: Float32Array, rate: number): number {
  let best = 0, bestLag = 0;
  for (let lag = Math.floor(rate / 600); lag <= Math.ceil(rate / 18); lag++) {
    let s = 0;
    for (let i = 0; i + lag < a.length; i++) s += a[i]! * a[i + lag]!;
    if (s > best * 1.02) { best = s; bestLag = lag; }
  }
  return rate / bestLag;
}

describe('snaar: toonhoogte bij de aanslag', () => {
  it('een sprong in V/Oct die met de gate meekomt geeft de nieuwe noot', async () => {
    const m = await load('tp_mmb_string');
    const from = (43 - 60) / 12, to = (48 - 60) / 12;
    m.setIn('voct', from);
    m.setIn('gate', 0);
    m.render(0.05);
    let first = true;
    const out = m.render(0.5, (_t, mod) => {
      if (first) {
        // Het blok waarin de gate hoog wordt: V/Oct glijdt nog naar de nieuwe waarde.
        const b = mod.inBuf('voct');
        for (let k = 0; k < mod.block; k++) b[k] = from + (to - from) * Math.min(1, (k + 1) / 10);
        first = false;
      } else mod.setIn('voct', to);
      mod.setIn('gate', 1);
    }).out!;
    const hz = pitch(out.subarray(Math.round(m.rate * 0.05)), m.rate);
    expect(Math.abs(1200 * Math.log2(hz / 130.81))).toBeLessThan(15);
  });

  it('de snaar gaat lager dan de lage E van een gitaar (tot 20 Hz)', async () => {
    // Tot fw 0.5.134 was de lijn 536 samples: alles onder noot 40 klonk als 82 Hz.
    for (const note of [36, 31, 28, 24]) {
      const m = await load('tp_mmb_string');
      m.setIn('voct', (note - 60) / 12);
      m.setIn('gate', 0);
      m.render(0.02);
      const out = m.render(1.0, (_t, mod) => mod.setIn('gate', 1)).out!;
      const want = 440 * 2 ** ((note - 69) / 12);
      const hz = pitch(out.subarray(Math.round(m.rate * 0.2)), m.rate);
      expect(Math.abs(1200 * Math.log2(hz / want)), `noot ${note}: ${hz.toFixed(1)} Hz`).toBeLessThan(15);
    }
  });
});
