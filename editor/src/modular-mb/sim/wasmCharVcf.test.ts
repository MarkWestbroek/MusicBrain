// CHARACTER (tp_mmb_charvcf, fw 0.5.139): drie karakterfilters, doorgemeten in
// de wasm. Getest wordt wat het paneel belooft: 12 dB per octaaf, de drie
// standen, welke modellen zelf zingen, en dat de uitgang binnen ±1 blijft.
// Geen klankoordeel.

import { describe, expect, it } from 'vitest';

import { CHARVCF_MODELS } from '../seedModules';
import { type Mod, expectMatchesCatalog, load, peak, rms, toneLevel } from './wasmTestHost';

const db = (x: number): number => 20 * Math.log10(Math.max(x, 1e-12));
const sine = (hz: number, amplitude = 0.1) => {
  let phase = 0;
  return (_t: number, m: Mod): void => {
    const b = m.inBuf('in');
    for (let k = 0; k < m.block; k++) { b[k] = amplitude * Math.sin(phase); phase += 2 * Math.PI * hz / m.rate; }
  };
};
const make = async (model: number, set: Record<string, number> = {}): Promise<Mod> => {
  const m = await load('tp_mmb_charvcf');
  m.setCtl('model', model); m.setCtl('drive', 0); m.setCtl('level', 1); m.setCtl('res', 0);
  for (const [k, v] of Object.entries(set)) m.setCtl(k, v);
  return m;
};
const gain = async (model: number, mode: number, hz: number): Promise<number> => {
  const m = await make(model, { mode });
  return db(toneLevel(m.render(0.5, sine(hz)).out!, hz, m.rate, 8000) / 0.1);
};
/** Eén tik erin; wat er na een seconde nog klinkt: [rms in dB, frequentie]. */
const ring = async (model: number, res: number, cutoff: number): Promise<[number, number]> => {
  const m = await make(model, { res, cutoff });
  let done = false;
  const o = m.render(1.5, (_t, mm) => { const b = mm.inBuf('in'); b.fill(0); if (!done) { b[0] = 0.5; done = true; } }).out!;
  const from = Math.round(m.rate);
  let crossings = 0;
  for (let i = from + 1; i < o.length; i++) if (o[i - 1]! < 0 && o[i]! >= 0) crossings++;
  return [db(rms(o, from)), crossings / ((o.length - from) / m.rate)];
};

describe('tp_mmb_charvcf', () => {
  it('draagt de namen van de catalogus; drie modellen op het paneel', async () => {
    await expectMatchesCatalog('tp_mmb_charvcf');
    expect(CHARVCF_MODELS).toEqual(['Steiner', 'Wasp', 'Polivoks']);
  });

  for (const model of [0, 1, 2]) {
    it(`${CHARVCF_MODELS[model]}: laag-, band- en hoogdoorlaat, 12 dB per octaaf (cutoff 1 kHz)`, async () => {
      expect(Math.abs(await gain(model, 0, 100))).toBeLessThan(0.5);
      const slope = (await gain(model, 0, 4000)) - (await gain(model, 0, 8000));
      expect(slope).toBeGreaterThan(10); expect(slope).toBeLessThan(14);
      expect(Math.abs(await gain(model, 1, 1000))).toBeLessThan(1);                 // band: piek op de cutoff
      expect(await gain(model, 1, 100)).toBeLessThan(-10);
      expect(await gain(model, 1, 8000)).toBeLessThan(-10);
      expect(await gain(model, 2, 100)).toBeLessThan(-35);                          // hoog: 12 dB per octaaf omlaag
      expect(Math.abs(await gain(model, 2, 8000))).toBeLessThan(2);
    });
  }

  it('Steiner en Polivoks zingen zelf rond de cutoff; de Wasp niet', async () => {
    for (const fc of [200, 1000, 4000]) {
      const [steiner, fs] = await ring(0, 1, fc);
      expect(steiner, `Steiner ${fc}`).toBeGreaterThan(-12);
      expect(Math.abs(fs / fc - 1), `Steiner ${fc}`).toBeLessThan(0.03);
      const [polivoks, fp] = await ring(2, 1, fc);
      expect(polivoks, `Polivoks ${fc}`).toBeGreaterThan(-12);
      expect(Math.abs(fp / fc - 1), `Polivoks ${fc}`).toBeLessThan(0.10);
      expect((await ring(1, 1, fc))[0], `Wasp ${fc}`).toBeLessThan(-80);
    }
    // Onder de drempel sterft de resonantie uit.
    expect((await ring(0, 0.6, 1000))[0]).toBeLessThan(-80);
    expect((await ring(2, 0.7, 1000))[0]).toBeLessThan(-80);
  });

  it('Drive vervormt, elk model anders: de Wasp heeft even harmonischen, de andere twee niet', async () => {
    const harmonics = async (model: number, drive: number): Promise<[number, number]> => {
      const m = await make(model, { drive, res: 0.3, cutoff: 3000 });
      const o = m.render(0.5, sine(220, 0.5)).out!;
      const f = toneLevel(o, 220, m.rate, 8000);
      return [db(toneLevel(o, 440, m.rate, 8000) / f), db(toneLevel(o, 660, m.rate, 8000) / f)];
    };
    for (const model of [0, 1, 2]) {
      const [, clean] = await harmonics(model, 0), [, driven] = await harmonics(model, 1);
      expect(driven, CHARVCF_MODELS[model]).toBeGreaterThan(clean + 10);
      expect(driven, CHARVCF_MODELS[model]).toBeGreaterThan(-30);
    }
    expect((await harmonics(1, 0))[0]).toBeGreaterThan(-40);
    expect((await harmonics(0, 0))[0]).toBeLessThan(-80);
    expect((await harmonics(2, 0))[0]).toBeLessThan(-80);
  });

  it('blijft binnen ±1 en eindig, ook met alles open; F CV verschuift de cutoff, Res+ telt op', async () => {
    for (const model of [0, 1, 2]) for (const mode of [0, 1, 2]) {
      const m = await make(model, { mode, res: 1, drive: 1, cutoff: 2500 });
      const o = m.render(0.6, sine(110, 1)).out!;
      expect(o.every(Number.isFinite), `${model}/${mode}`).toBe(true);
      expect(peak(o), `${model}/${mode}`).toBeLessThanOrEqual(1);
    }
    // +0,25 op F CV met CV amt 4 = een octaaf omhoog: de zingende Steiner gaat van 500 naar 1000 Hz.
    const m = await make(0, { res: 1, cutoff: 500, cv_amt: 4 });
    let done = false;
    const o = m.render(1.5, (_t, mm) => { mm.setIn('cutoff_cv', 0.25); const b = mm.inBuf('in'); b.fill(0); if (!done) { b[0] = 0.5; done = true; } }).out!;
    const from = Math.round(m.rate); let crossings = 0;
    for (let i = from + 1; i < o.length; i++) if (o[i - 1]! < 0 && o[i]! >= 0) crossings++;
    expect(Math.abs(crossings / ((o.length - from) / m.rate) / 1000 - 1)).toBeLessThan(0.03);
    // Res 0,5 met +0,5 op Res+ zingt; zonder niet.
    const r = await make(0, { res: 0.5, cutoff: 1000 });
    let tick = false;
    const sung = r.render(1.5, (_t, mm) => { mm.setIn('res_cv', 0.5); const b = mm.inBuf('in'); b.fill(0); if (!tick) { b[0] = 0.5; tick = true; } }).out!;
    expect(db(rms(sung, Math.round(r.rate)))).toBeGreaterThan(-12);
  });
});
