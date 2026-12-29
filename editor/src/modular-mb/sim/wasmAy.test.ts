// tp_mmb_ay: de geluidschip AY-3-8910 / YM2149. Dezelfde mmb_dsp-kern als op
// de Teensy, hier via de wasm-gastheer op 44,1 kHz.
//
// Getest wordt wat het paneel belooft en wat in het gegevensblad staat: de
// deler van de toon, de acht envelope-vormen, ruis, het volume per stap.
// Niet getest: of het klinkt als een echte chip.

import { describe, expect, it } from 'vitest';

import { type Mod, expectMatchesCatalog, load, peak, rms, toneLevel } from './wasmTestHost';
import { AY_ENV_SHAPES } from '../seedModules';

const C4 = 261.6256;
const finite = (a: Float32Array): boolean => a.every(Number.isFinite);
/** Alleen kanaal A open; B en C krijgen geen gate. */
const noteA = (hold = 10, voct = 0) => (t: number, m: Mod): void => { m.setIn('voct_1', voct); m.setIn('gate_1', t < hold ? 1 : 0); };
/** De toon die de chip maakt (deler van 12 bits op de klok). */
const chipHz = (hz: number, clock: number): number => clock / (16 * Math.max(1, Math.min(4095, Math.round(clock / (16 * hz)))));

describe('tp_mmb_ay', () => {
  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_ay'); });

  it('kanaal A speelt een blokgolf op de toon van de deler', async () => {
    const m = await load('tp_mmb_ay');
    m.setCtl('decay', 0); m.setCtl('spread', 0); m.setCtl('level', 1);
    const out = m.render(0.5, noteA()).out_l!;
    expect(finite(out)).toBe(true);
    const from = Math.round(0.1 * m.rate);
    const hz = chipHz(C4, 1773400);
    expect(toneLevel(out, hz, m.rate, from)).toBeGreaterThan(0.05);
    // Blokgolf: de derde harmonische op een derde, de tweede afwezig.
    expect(toneLevel(out, 3 * hz, m.rate, from) / toneLevel(out, hz, m.rate, from)).toBeCloseTo(1 / 3, 1);
    expect(toneLevel(out, 2 * hz, m.rate, from)).toBeLessThan(0.02 * toneLevel(out, hz, m.rate, from));
  });

  it('hoge noten zijn vals, en hoe hangt af van Clock', async () => {
    // A7 = 3520 Hz: op de Spectrum 3575 Hz (+27 cent), op de CPC 3472 Hz (-24 cent).
    for (const [clock, hz] of [[0, 1773400], [1, 1000000], [2, 2000000]] as const) {
      const m = await load('tp_mmb_ay');
      m.setCtl('clock', clock); m.setCtl('decay', 0); m.setCtl('spread', 0);
      const voct = Math.log2(3520 / C4);
      const out = m.render(0.5, noteA(10, voct)).out_l!;
      const from = Math.round(0.1 * m.rate);
      const made = chipHz(3520, hz);
      expect(Math.abs(made - 3520), `clock ${clock}`).toBeGreaterThan(10);
      expect(toneLevel(out, made, m.rate, from), `clock ${clock}`).toBeGreaterThan(3 * toneLevel(out, 3520, m.rate, from));
    }
  });

  it('Level is logaritmisch: twee stappen lager is half zo hard, 0 is stil', async () => {
    const level = async (value: number): Promise<number> => {
      const m = await load('tp_mmb_ay');
      m.setCtl('level_1', value); m.setCtl('decay', 0); m.setCtl('spread', 0);
      return rms(m.render(0.4, noteA()).out_l!, 8000);
    };
    const full = await level(15);
    expect(await level(13) / full).toBeCloseTo(0.5, 1);
    expect(await level(0)).toBe(0);
  });

  it('Decay laat het volume in stappen zakken; zonder gate is het stil', async () => {
    const m = await load('tp_mmb_ay');
    m.setCtl('decay', 0.3); m.setCtl('spread', 0);
    const out = m.render(1.2, noteA(1.0)).out_l!;
    const at = (s: number): number => rms(out, Math.round(s * m.rate), Math.round((s + 0.03) * m.rate));
    expect(at(0.15)).toBeLessThan(0.8 * at(0.01));
    expect(at(0.9)).toBeLessThan(0.01);
    expect(peak(out, Math.round(1.15 * m.rate))).toBeLessThan(0.01);
    const silent = await load('tp_mmb_ay');
    expect(peak(silent.render(0.3, () => {}).out_l!)).toBe(0);
  });

  it('ruis in plaats van toon: breedbandig, en Noise maakt hem donkerder', async () => {
    const bright = async (period: number): Promise<number> => {
      const m = await load('tp_mmb_ay');
      m.setCtl('tone_1', 0); m.setCtl('noise_1', 1); m.setCtl('noise', period); m.setCtl('decay', 0); m.setCtl('spread', 0);
      const out = m.render(0.5, noteA()).out_l!;
      expect(rms(out, 4000)).toBeGreaterThan(0.05);
      // Aandeel van de verschillen tussen buren: maat voor het hoog.
      let diff = 0, sum = 0;
      for (let i = 4001; i < out.length; ++i) { diff += (out[i]! - out[i - 1]!) ** 2; sum += out[i]! ** 2; }
      return diff / sum;
    };
    expect(await bright(31)).toBeLessThan(0.5 * await bright(2));
  });

  it('heeft acht envelope-vormen; een gate start de envelope opnieuw', async () => {
    expect(AY_ENV_SHAPES).toHaveLength(8);
    // Env rate 0,25 → 0,1 × 20000^0,25 ≈ 1,19 hellingen per seconde.
    const shape = async (s: number): Promise<{ early: number; mid: number; late: number }> => {
      const m = await load('tp_mmb_ay');
      m.setCtl('env_1', 1); m.setCtl('env_shape', s); m.setCtl('env_rate', 0.25); m.setCtl('spread', 0);
      const out = m.render(1.6, noteA()).out_l!;
      const at = (t: number): number => rms(out, Math.round(t * m.rate), Math.round((t + 0.04) * m.rate));
      return { early: at(0.02), mid: at(0.9), late: at(1.4) };
    };
    const decay = await shape(1), attack = await shape(5), sawDown = await shape(0), attLow = await shape(7);
    expect(decay.early).toBeGreaterThan(0.1);            // \___ : begint hard, eindigt stil
    expect(decay.late).toBeLessThan(0.001);
    expect(attack.early).toBeLessThan(0.02);             // /‾‾‾ : begint stil, blijft hard
    expect(attack.late).toBeGreaterThan(0.1);
    expect(sawDown.mid).toBeGreaterThan(0.05);           // \\\\ : begint na 0,84 s opnieuw hard
    expect(decay.mid).toBeLessThan(0.001);
    expect(attLow.late).toBeLessThan(0.001);             // /___ : daarna stil
  });

  it('Buzz: de envelope wordt een toon op de hoogte van kanaal A', async () => {
    const m = await load('tp_mmb_ay');
    m.setCtl('tone_1', 0); m.setCtl('env_1', 1); m.setCtl('env_mode', 1); m.setCtl('env_shape', 0); m.setCtl('env_oct', 1); m.setCtl('spread', 0);
    const out = m.render(0.6, noteA(10, -1)).out_l!;
    const from = Math.round(0.1 * m.rate);
    // Kanaal A op C3 (130,8 Hz), de envelope een octaaf lager: rond 65,4 Hz.
    const around = [60, 62, 64, 65.4, 67, 69, 72].map((hz) => toneLevel(out, hz, m.rate, from));
    expect(Math.max(...around)).toBeGreaterThan(0.05);
    expect(toneLevel(out, 130.8, m.rate, from)).toBeGreaterThan(0.02);   // zaag: ook de tweede harmonische
  });

  it('Spread zet A links en C rechts', async () => {
    const m = await load('tp_mmb_ay');
    m.setCtl('decay', 0); m.setCtl('spread', 1);
    const a = m.render(0.3, noteA());
    expect(rms(a.out_l!, 4000)).toBeGreaterThan(0.05);
    expect(rms(a.out_r!, 4000)).toBeLessThan(0.001);
    const c = await load('tp_mmb_ay');
    c.setCtl('decay', 0); c.setCtl('spread', 1);
    const r = c.render(0.3, (_t, mod) => { mod.setIn('voct_3', 0); mod.setIn('gate_3', 1); });
    expect(rms(r.out_r!, 4000)).toBeGreaterThan(0.05);
    expect(rms(r.out_l!, 4000)).toBeLessThan(0.001);
  });

  it('drie kanalen samen sturen niet over', async () => {
    const m = await load('tp_mmb_ay');
    for (const n of [1, 2, 3]) m.setCtl(`level_${n}`, 15);
    m.setCtl('decay', 0); m.setCtl('spread', 1); m.setCtl('level', 1);
    const r = m.render(0.5, (_t, mod) => { [0, 4 / 12, 7 / 12].forEach((v, i) => { mod.setIn(`voct_${i + 1}`, v); mod.setIn(`gate_${i + 1}`, 1); }); });
    expect(peak(r.out_l!)).toBeLessThanOrEqual(1);
    expect(peak(r.out_r!)).toBeLessThanOrEqual(1);
  });
});
