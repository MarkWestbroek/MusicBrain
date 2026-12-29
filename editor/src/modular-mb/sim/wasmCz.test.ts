// tp_mmb_cz: stem met phase distortion naar de Casio CZ-101. Dezelfde
// mmb_dsp-kern als op de Teensy, hier via de wasm-gastheer, op 44,1 kHz.
//
// Getest wordt wat het paneel belooft: de toonhoogte per golfvorm, dat DCW de
// klank feller maakt, dat de envelopes doen wat de knoppen zeggen en dat lijn
// 2 verstemt. Niet getest: of het klinkt als een echte CZ.

import { describe, expect, it } from 'vitest';

import { type Mod, expectMatchesCatalog, load, peak, rms, toneLevel } from './wasmTestHost';
import { CZ_WAVE_NAMES } from '../seedModules';

const C4 = 261.6256;
const finite = (a: Float32Array): boolean => a.every(Number.isFinite);
const note = (hold: number, voct = 0) => (t: number, m: Mod): void => { m.setIn('voct', voct); m.setIn('gate', t < hold ? 1 : 0); };
/** Alleen lijn 1, envelope op de golfvorm uit, vol aanhouden. */
function plain(m: Mod, wave: number, dcw: number): void {
  m.setCtl('wave1', wave); m.setCtl('mix', 0); m.setCtl('dcw', dcw); m.setCtl('envamt', 0);
  m.setCtl('keyfollow', 0); m.setCtl('sustain', 1); m.setCtl('level', 1);
}
/** Deel van de energie boven de grondtoon (ruwe maat voor felheid). */
function brightness(out: Float32Array, hz: number, rate: number, from: number): number {
  let high = 0;
  for (let k = 2; k <= 12; ++k) high += toneLevel(out, hz * k, rate, from) ** 2;
  return Math.sqrt(high) / (toneLevel(out, hz, rate, from) + 1e-9);
}

describe('tp_mmb_cz', () => {
  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_cz'); });

  it('heeft acht golfvormen op de gespeelde toonhoogte, zonder over te sturen', async () => {
    expect(CZ_WAVE_NAMES).toHaveLength(8);
    for (let wave = 0; wave < 8; ++wave) {
      for (const dcw of [0, 0.5, 1]) {
        const m = await load('tp_mmb_cz');
        plain(m, wave, dcw);
        const out = m.render(0.5, note(1)).out!;
        const label = `${CZ_WAVE_NAMES[wave]} dcw ${dcw}`;
        expect(finite(out), label).toBe(true);
        expect(peak(out), label).toBeLessThanOrEqual(1);
        const from = Math.round(0.2 * m.rate);
        // De dubbele sinus is helemaal open twee gelijke periodes: een octaaf hoger.
        const hz = wave === 3 && dcw === 1 ? 2 * C4 : C4;
        expect(toneLevel(out, hz, m.rate, from), `${label} grondtoon`).toBeGreaterThan(0.02);
        expect(toneLevel(out, hz * 1.0595, m.rate, from), `${label} ernaast`).toBeLessThan(0.3 * toneLevel(out, hz, m.rate, from));
      }
    }
  });

  it('DCW 0 is een sinus; DCW open geeft boventonen', async () => {
    for (const wave of [0, 1, 2, 4]) {
      const closed = await load('tp_mmb_cz'); plain(closed, wave, 0);
      const open = await load('tp_mmb_cz'); plain(open, wave, 0.9);
      const from = Math.round(0.2 * closed.rate);
      const a = brightness(closed.render(0.5, note(1)).out!, C4, closed.rate, from);
      const b = brightness(open.render(0.5, note(1)).out!, C4, open.rate, from);
      expect(a, `${CZ_WAVE_NAMES[wave]} dicht`).toBeLessThan(0.02);
      expect(b, `${CZ_WAVE_NAMES[wave]} open`).toBeGreaterThan(0.3);
    }
  });

  it('de resonantie schuift omhoog met DCW', async () => {
    // Reso 1 met DCW 0,6: de snelle sinus draait 1 + 0,6 × 15 = 10 keer per periode.
    const m = await load('tp_mmb_cz'); plain(m, 5, 0.6);
    const out = m.render(0.5, note(1)).out!;
    const from = Math.round(0.2 * m.rate);
    expect(toneLevel(out, C4 * 10, m.rate, from)).toBeGreaterThan(3 * toneLevel(out, C4 * 5, m.rate, from));
  });

  it('de DCW-envelope opent de klank en komt naar buiten op W env', async () => {
    const m = await load('tp_mmb_cz');
    m.setCtl('wave1', 0); m.setCtl('mix', 0); m.setCtl('dcw', 0); m.setCtl('envamt', 1); m.setCtl('keyfollow', 0);
    m.setCtl('wattack', 0); m.setCtl('wdecay', 0.5); m.setCtl('wsustain', 0); m.setCtl('sustain', 1); m.setCtl('level', 1);
    const r = m.render(1.5, note(2));
    const env = r.wenv!, out = r.out!;
    expect(peak(env, 0, Math.round(0.05 * m.rate))).toBeGreaterThan(0.9);
    expect(env[env.length - 1]!).toBeLessThan(0.05);
    const early = brightness(out, C4, m.rate, Math.round(0.01 * m.rate)) ;
    const late = brightness(out.subarray(Math.round(1.2 * m.rate)), C4, m.rate, 0);
    expect(late).toBeLessThan(0.05);
    expect(early).toBeGreaterThan(late);
  });

  it('het volume volgt attack, sustain en release', async () => {
    const m = await load('tp_mmb_cz');
    plain(m, 0, 0.3); m.setCtl('attack', 0.7); m.setCtl('sustain', 0.5); m.setCtl('decay', 0.3); m.setCtl('release', 0.2);
    const out = m.render(2, note(1.2)).out!;
    const at = (s: number): number => rms(out, Math.round(s * m.rate), Math.round((s + 0.05) * m.rate));
    expect(at(0.02)).toBeLessThan(0.3 * at(0.5));         // attack 0,7 → ~0,54 s
    expect(at(1.0)).toBeLessThan(0.7 * at(0.5));          // gezakt naar sustain 0,5
    expect(at(1.9)).toBeLessThan(0.02);                   // uitgeklonken
  });

  it('lijn 2 klinkt op Interval, en Ring vermenigvuldigt', async () => {
    const m = await load('tp_mmb_cz');
    plain(m, 0, 0); m.setCtl('wave2', 0); m.setCtl('mix', 1); m.setCtl('interval', 7); m.setCtl('fine', 0);
    const out = m.render(0.5, note(1)).out!;
    const from = Math.round(0.2 * m.rate);
    const fifth = C4 * 2 ** (7 / 12);
    expect(toneLevel(out, fifth, m.rate, from)).toBeGreaterThan(10 * toneLevel(out, C4, m.rate, from));
    // Ring van twee sinussen: som- en verschiltoon, de grondtonen zelf verdwijnen.
    const r = await load('tp_mmb_cz');
    plain(r, 0, 0); r.setCtl('wave2', 0); r.setCtl('mix', 1); r.setCtl('interval', 7); r.setCtl('fine', 0); r.setCtl('ring', 1);
    const ring = r.render(0.5, note(1)).out!;
    expect(toneLevel(ring, C4 + fifth, r.rate, from)).toBeGreaterThan(5 * toneLevel(ring, fifth, r.rate, from));
  });

  it('de DCW-ingang telt op bij de knop', async () => {
    const m = await load('tp_mmb_cz'); plain(m, 0, 0);
    const out = m.render(0.5, (t, mod) => { note(1)(t, mod); mod.setIn('dcw', 0.8); }).out!;
    expect(brightness(out, C4, m.rate, Math.round(0.2 * m.rate))).toBeGreaterThan(0.3);
  });

  it('is stil zonder noot', async () => {
    const m = await load('tp_mmb_cz');
    expect(peak(m.render(0.3, () => {}).out!)).toBe(0);
  });
});
