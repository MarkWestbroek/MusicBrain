// tp_mmb_crush (bitcrusher) en tp_mmb_pitch (toonhoogtevolger): dezelfde
// mmb_dsp-kernen als op de Teensy, hier via de wasm-gastheer op 44,1 kHz.

import { describe, expect, it } from 'vitest';

import { type Mod, expectMatchesCatalog, load, peak, toneLevel } from './wasmTestHost';

const TAU = 2 * Math.PI;
/** Vult de ingang `in` met een golf van `hz`; houdt de fase over de blokken vast. */
function feeder(hz: number, shape: 'sine' | 'saw' = 'sine', gain = 0.5, until = Infinity) {
  let phase = 0;
  return (t: number, m: Mod): void => {
    const buf = m.inBuf('in');
    for (let i = 0; i < m.block; ++i) {
      phase += hz / m.rate; phase -= Math.floor(phase);
      buf[i] = t < until ? gain * (shape === 'sine' ? Math.sin(TAU * phase) : 2 * phase - 1) : 0;
    }
  };
}

describe('tp_mmb_crush', () => {
  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_crush'); });

  it('helemaal open (Rate 1, 16 bits) laat het signaal ongemoeid', async () => {
    const m = await load('tp_mmb_crush');
    m.setCtl('rate', 1); m.setCtl('bits', 16); m.setCtl('level', 1);
    const out = m.render(0.3, feeder(440)).out!;
    expect(toneLevel(out, 440, m.rate, 2000)).toBeGreaterThan(0.45);
    expect(toneLevel(out, 1320, m.rate, 2000)).toBeLessThan(0.002);
  });

  it('Bits maakt een raster: bij 2 bits zijn er hooguit vijf waarden', async () => {
    const m = await load('tp_mmb_crush');
    m.setCtl('rate', 1); m.setCtl('bits', 2); m.setCtl('level', 1);
    const out = m.render(0.2, feeder(220, 'sine', 0.9)).out!;
    const values = new Set(Array.from(out.subarray(1000)).map((v) => Math.round(v * 1000)));
    expect(values.size).toBeLessThanOrEqual(5);
    expect(values.size).toBeGreaterThanOrEqual(3);
  });

  it('Rate houdt samples vast: spiegeltoon op de nieuwe samplefrequentie min de toon', async () => {
    const m = await load('tp_mmb_crush');
    // Rate 0,5 → 250 × (44100/250)^0,5 ≈ 3320 Hz.
    m.setCtl('rate', 0.5); m.setCtl('bits', 16); m.setCtl('level', 1);
    const out = m.render(0.5, feeder(1000)).out!;
    const fs = 250 * Math.sqrt(m.rate / 250);
    expect(toneLevel(out, fs - 1000, m.rate, 2000)).toBeGreaterThan(0.05);
    // Zonder crush is daar niets.
    const clean = await load('tp_mmb_crush');
    clean.setCtl('rate', 1); clean.setCtl('bits', 16); clean.setCtl('level', 1);
    expect(toneLevel(clean.render(0.5, feeder(1000)).out!, fs - 1000, clean.rate, 2000)).toBeLessThan(0.002);
  });

  it('Smooth dempt de spiegeltoon, Mix 0 is droog', async () => {
    const run = async (smooth: number, mix: number): Promise<Float32Array> => {
      const m = await load('tp_mmb_crush');
      m.setCtl('rate', 0.5); m.setCtl('bits', 16); m.setCtl('smooth', smooth); m.setCtl('mix', mix); m.setCtl('level', 1);
      return m.render(0.5, feeder(400)).out!;
    };
    const fs = 250 * Math.sqrt(44100 / 250);
    const hard = toneLevel(await run(0, 1), fs - 400, 44100, 2000);
    expect(toneLevel(await run(1, 1), fs - 400, 44100, 2000)).toBeLessThan(0.7 * hard);
    expect(toneLevel(await run(0, 0), fs - 400, 44100, 2000)).toBeLessThan(0.002);
  });

  it('Rate+ telt op bij de knop', async () => {
    const m = await load('tp_mmb_crush');
    m.setCtl('rate', 1); m.setCtl('bits', 16); m.setCtl('level', 1);
    const fs = 250 * Math.sqrt(m.rate / 250);
    const feed = feeder(1000);
    const out = m.render(0.5, (t, mod) => { feed(t, mod); mod.setIn('rate_cv', -0.5); }).out!;
    expect(toneLevel(out, fs - 1000, m.rate, 2000)).toBeGreaterThan(0.05);
  });
});

describe('tp_mmb_pitch', () => {
  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_pitch'); });

  const cents = (voct: number, hz: number): number => 1200 * (voct - Math.log2(hz / 261.6256));

  it('volgt een toon binnen 5 cent, in beide standen', async () => {
    for (const [range, tones] of [[1, [82.4, 196, 440, 880, 1320]], [0, [41.2, 110, 261.63, 659]]] as const) {
      for (const hz of tones) {
        for (const shape of ['sine', 'saw'] as const) {
          const m = await load('tp_mmb_pitch');
          m.setCtl('range', range); m.setCtl('glide', 0);
          const r = m.render(0.5, feeder(hz, shape, 0.4));
          const label = `range ${range} ${shape} ${hz} Hz`;
          expect(r.gate!.at(-1), label).toBe(1);
          expect(Math.abs(cents(r.voct!.at(-1)!, hz)), label).toBeLessThan(5);
        }
      }
    }
  });

  it('de gate komt binnen 120 ms en gaat uit als het stil wordt; de toon blijft staan', async () => {
    const m = await load('tp_mmb_pitch');
    m.setCtl('glide', 0);
    const r = m.render(1.0, feeder(330, 'saw', 0.4, 0.5));
    const first = r.gate!.findIndex((v) => v > 0.5) / m.rate;
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThan(0.12);
    expect(r.gate!.at(-1)).toBe(0);
    expect(Math.abs(cents(r.voct!.at(-1)!, 330))).toBeLessThan(5);
    expect(r.env!.at(-1)!).toBeLessThan(0.01);
  });

  it('ruis en stilte geven geen gate', async () => {
    const m = await load('tp_mmb_pitch');
    let seed = 1;
    const r = m.render(1.0, (_t, mod) => { const b = mod.inBuf('in'); for (let i = 0; i < mod.block; ++i) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; b[i] = 0.4 * (seed / 0x40000000 - 1); } });
    expect(peak(r.gate!)).toBe(0);
    const quiet = await load('tp_mmb_pitch');
    expect(peak(quiet.render(0.3, () => {}).gate!)).toBe(0);
  });

  it('Octave verschuift de uitgang, Thru geeft de ingang door', async () => {
    const m = await load('tp_mmb_pitch');
    m.setCtl('glide', 0); m.setCtl('octave', -1);
    const r = m.render(0.5, feeder(440, 'sine', 0.4));
    expect(Math.abs(cents(r.voct!.at(-1)!, 220))).toBeLessThan(5);
    expect(toneLevel(r.out!, 440, m.rate, 2000)).toBeGreaterThan(0.35);
  });

  it('Glide laat de toon glijden tussen twee noten', async () => {
    const m = await load('tp_mmb_pitch');
    m.setCtl('glide', 1);
    const a = feeder(220, 'saw', 0.4), b = feeder(440, 'saw', 0.4);
    const r = m.render(1.0, (t, mod) => (t < 0.5 ? a : b)(t, mod));
    const at = (s: number): number => r.voct![Math.round(s * m.rate)]!;
    // 150 ms na de sprong nog onderweg; aan het eind (bijna) aangekomen.
    expect(at(0.65)).toBeGreaterThan(at(0.45) + 0.05);
    expect(at(0.65)).toBeLessThan(at(0.45) + 0.9);
    expect(r.voct!.at(-1)!).toBeGreaterThan(at(0.65));
  });
});
