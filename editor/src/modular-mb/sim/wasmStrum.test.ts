// STRUM (tp_mmb_strum): een akkoord wordt een slag. De wasm draait de
// firmwareklasse StrumModule.h zelf (1 kHz, één tick per ms).

import { describe, expect, it } from 'vitest';
import { expectMatchesCatalog, load, type Mod } from './wasmTestHost';

/** Zet een akkoord (noten op de cellen 1..n) en geef per cel de ms waarop
 *  `gout` omhoog gaat (−1 = nooit) en de aanslag op dat moment. */
function strike(m: Mod, notes: number[], opts: { vel?: number; hold?: number; total?: number } = {}): { at: number[]; vel: number[] } {
  const total = opts.total ?? 120, hold = opts.hold ?? 80;
  const at = notes.map(() => -1), vel = notes.map(() => 0);
  const was = notes.map(() => false);
  for (let t = 0; t < total; t++) {
    notes.forEach((n, i) => {
      m.setIn(`voct_${i + 1}`, (n - 60) / 12);
      m.setIn(`vel_${i + 1}`, opts.vel ?? 0.8);
      m.setIn(`gate_${i + 1}`, t < hold ? 1 : 0);
    });
    const out = m.render(1 / m.rate);
    notes.forEach((_, i) => {
      const high = out[`gout_${i + 1}`]![0]! >= 0.5;
      if (high && !was[i] && at[i] < 0) { at[i] = t; vel[i] = out[`vout_${i + 1}`]![0]!; }
      was[i] = high;
    });
  }
  return { at, vel };
}
const rest = (m: Mod, ms: number): void => { for (let i = 1; i <= 8; i++) m.setIn(`gate_${i}`, 0); m.render(ms / m.rate); };

describe('tp_mmb_strum', () => {
  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_strum'); });

  it('neerslag: laag naar hoog, Spread ms per snaar, ook als de stemmen door elkaar staan', async () => {
    const m = await load('tp_mmb_strum');
    m.setCtl('dir', 0); m.setCtl('spread', 8);
    const { at } = strike(m, [69, 62, 74, 66]);          // cellen in willekeurige volgorde
    const byPitch = [at[1]!, at[3]!, at[0]!, at[2]!];    // 62, 66, 69, 74
    expect(byPitch.map((t) => t - byPitch[0]!)).toEqual([0, 8, 16, 24]);
    expect(byPitch[0]).toBeLessThanOrEqual(8);            // het verzamelvenster van 6 ms
  });

  it('opslag: hoog naar laag, alleen de bovenste snaren, zachter', async () => {
    const m = await load('tp_mmb_strum');
    m.setCtl('dir', 1); m.setCtl('spread', 5); m.setCtl('up', 3); m.setCtl('upvel', 0.5);
    const { at, vel } = strike(m, [62, 66, 69, 74], { vel: 0.8 });
    expect(at[0]).toBe(-1);                               // de laagste snaar doet niet mee
    expect([at[3]! - at[3]!, at[2]! - at[3]!, at[1]! - at[3]!]).toEqual([0, 5, 10]);
    expect(vel[3]).toBeCloseTo(0.4, 5);
  });

  it('wissel: om en om neer en op, en na een pauze weer neer', async () => {
    const m = await load('tp_mmb_strum');
    m.setCtl('dir', 2); m.setCtl('spread', 5); m.setCtl('up', 4);
    const chord = [62, 66, 69, 74];
    const down = (r: { at: number[] }): boolean => r.at[0]! < r.at[3]!;
    expect(down(strike(m, chord))).toBe(true);
    expect(down(strike(m, chord))).toBe(false);
    expect(down(strike(m, chord))).toBe(true);
    expect(down(strike(m, chord))).toBe(false);
    rest(m, 500);
    expect(down(strike(m, chord))).toBe(true);
  });

  it('wissel: een losse noot tussendoor telt niet mee', async () => {
    const m = await load('tp_mmb_strum');
    m.setCtl('dir', 2); m.setCtl('spread', 5);
    const chord = [62, 66, 69, 74];
    const down = (r: { at: number[] }): boolean => r.at[0]! < r.at[3]!;
    expect(down(strike(m, chord))).toBe(true);
    strike(m, [71]);
    expect(down(strike(m, chord))).toBe(false);
  });

  it('een losse noot gaat door zonder spreiding, en een korte tik klinkt toch', async () => {
    const m = await load('tp_mmb_strum');
    m.setCtl('dir', 1); m.setCtl('spread', 20);
    expect(strike(m, [64]).at[0]).toBeLessThanOrEqual(8);
    rest(m, 50);
    // Akkoord van 3 ms: korter dan het venster en de spreiding; alle snaren slaan toch aan.
    m.setCtl('dir', 0);
    const { at } = strike(m, [62, 66, 69], { hold: 3 });
    expect(at.every((t) => t >= 0)).toBe(true);
  });

  it('de gate-uitgang valt als de toets los is', async () => {
    const m = await load('tp_mmb_strum');
    m.setCtl('dir', 0); m.setCtl('spread', 4);
    strike(m, [62, 66, 69], { hold: 60, total: 60 });
    rest(m, 20);
    const out = m.render(1 / m.rate);
    for (let i = 1; i <= 3; i++) expect(out[`gout_${i}`]![0]).toBe(0);
  });
});
