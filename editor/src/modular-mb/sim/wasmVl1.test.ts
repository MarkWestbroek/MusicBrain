// De Casio VL-1 als twee modules: VL-TONE (tp_mmb_vltone) en VL-RHYTHM
// (tp_mmb_vlrhythm). Dezelfde mmb_dsp-kernels als op de Teensy, hier via de
// wasm-gastheer (kernel_host.h), op 44,1 kHz in blokken van 32.
//
// Getest wordt wat het paneel belooft: de toonhoogte per golfvorm, de
// envelope-tijden bij de cijfers, en per ritme welke klank op welke kwart tel
// valt. De waarden komen uit de VL1-emulator van PolyValens (CC0/MIT); of ze
// kloppen met een echt apparaat is hier niet getest.

import { describe, expect, it } from 'vitest';

import { type Mod, expectMatchesCatalog, load, peak, rms, toneLevel } from './wasmTestHost';
import { VL_RHYTHM_NAMES, VL_SOUND_NAMES } from '../seedModules';

const C4 = 261.6256;
const finite = (a: Float32Array): boolean => a.every(Number.isFinite);

/** Zet het ADSR-getal van acht cijfers op de knoppen. */
function digits(m: Mod, code: string): void {
  ['sound', 'attack', 'decay', 'suslevel', 'sustime', 'release', 'vibrato', 'tremolo'].forEach((id, i) => m.setCtl(id, Number(code[i])));
}
/** Gate hoog tot `hold` seconden, V/Oct op `voct`. */
const note = (hold: number, voct = 0) => (t: number, m: Mod): void => { m.setIn('voct', voct); m.setIn('gate', t < hold ? 1 : 0); };

describe('tp_mmb_vltone', () => {
  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_vltone'); });

  it('heeft tien golfvormen, elk op de toonhoogte van het origineel', async () => {
    expect(VL_SOUND_NAMES).toHaveLength(10);
    // Fantasy een octaaf hoger; Guitar 1, 2 en English Horn een octaaf lager.
    const scale = [1, 2, 1, 1, 0.5, 0.5, 0.5];
    for (let sound = 0; sound < 7; ++sound) {
      const m = await load('tp_mmb_vltone');
      digits(m, `${sound}0099000`); m.setCtl('level', 1);
      const out = m.render(0.6, note(1)).out!;
      expect(finite(out), VL_SOUND_NAMES[sound]).toBe(true);
      expect(peak(out), VL_SOUND_NAMES[sound]).toBeLessThanOrEqual(1);
      const from = Math.round(0.2 * m.rate);
      const hz = C4 * scale[sound]!;
      // De grondtoon is er; een halve toon ernaast is er niet.
      expect(toneLevel(out, hz, m.rate, from), `${VL_SOUND_NAMES[sound]} grondtoon`).toBeGreaterThan(0.02);
      expect(toneLevel(out, hz * 1.0595, m.rate, from), `${VL_SOUND_NAMES[sound]} ernaast`).toBeLessThan(0.3 * toneLevel(out, hz, m.rate, from));
    }
  });

  it('Octave en Tune verschuiven de toon', async () => {
    for (const [octave, tune, hz] of [[0, 0, C4 / 2], [2, 0, C4 * 2], [1, 1, C4 * 1.0595]] as const) {
      const m = await load('tp_mmb_vltone');
      digits(m, '30099000'); m.setCtl('octave', octave); m.setCtl('tune', tune); m.setCtl('level', 1);
      const out = m.render(0.6, note(1)).out!;
      const from = Math.round(0.2 * m.rate);
      expect(toneLevel(out, hz, m.rate, from), `octave ${octave} tune ${tune}`).toBeGreaterThan(0.1);
    }
  });

  it('de envelope loopt in 15 stappen volgens de cijfers', async () => {
    // Attack 3 = 7 eenheden van 12 ms; Release 6 = 142 eenheden voor 14 niveaus.
    const m = await load('tp_mmb_vltone');
    digits(m, '33099600'); m.setCtl('level', 1);
    const env = m.render(3, note(1)).env!;
    const at = (seconds: number): number => Math.round(env[Math.round(seconds * m.rate)]! * 15);
    expect(at(0.02)).toBeLessThan(15);
    expect(at(0.10)).toBe(15);
    expect(at(0.95)).toBe(15);
    expect(at(1.9)).toBeGreaterThan(4);       // halverwege de release
    expect(at(1.9)).toBeLessThan(11);
    expect(at(2.95)).toBe(0);
    // Elke waarde is een veelvoud van 1/15.
    for (let i = 0; i < env.length; i += 997) expect(Math.abs(env[i]! * 15 - Math.round(env[i]! * 15))).toBeLessThan(1e-4);
  });

  it('Piano (00453200) zakt terwijl de toets vastzit; Sus time 9 blijft staan', async () => {
    const piano = await load('tp_mmb_vltone');
    digits(piano, '00453200'); piano.setCtl('level', 1);
    const a = piano.render(1.2, note(2)).out!;
    expect(rms(a, Math.round(0.9 * 44100), Math.round(1.1 * 44100))).toBeLessThan(0.5 * rms(a, Math.round(0.05 * 44100), Math.round(0.15 * 44100)));
    const flute = await load('tp_mmb_vltone');
    digits(flute, '30099000'); flute.setCtl('level', 1);
    const b = flute.render(1.2, note(2)).out!;
    expect(rms(b, Math.round(0.9 * 44100), Math.round(1.1 * 44100))).toBeGreaterThan(0.9 * rms(b, Math.round(0.2 * 44100), Math.round(0.4 * 44100)));
  });

  it('zwijgt zonder gate en na de release', async () => {
    const m = await load('tp_mmb_vltone');
    digits(m, '10099100'); m.setCtl('level', 1);
    const out = m.render(1.5, note(0.3)).out!;
    expect(peak(out, 0, Math.round(0.25 * m.rate))).toBeGreaterThan(0.2);
    expect(peak(out, Math.round(1.2 * m.rate))).toBeLessThan(0.002);
  });
});

/** Welke klank begint in dit stuk: 'P', 'I', 'S' of '.'. */
function classify(seg: Float32Array, rate: number): string {
  if (peak(seg, 0, 400) < 0.1) return '.';
  // Sha is ruis: weinig energie op de twee blokgolf-tonen samen.
  const head = seg.subarray(0, 700);
  const po = toneLevel(head, 780, rate), pi = toneLevel(head, 1560, rate), all = rms(head);
  if (po < 0.25 * all && pi < 0.25 * all) return 'S';
  return pi > po ? 'I' : 'P';
}

describe('tp_mmb_vlrhythm', () => {
  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_vlrhythm'); });

  // Per ritme de kwart tellen van één doorloop (kVlPatterns in vl_rhythm.h).
  const rows = [
    'P...S...', 'P...S...S...', 'P...S...S...S...', 'I...S..I', 'P.I.S.S.P.I.S.I.', 'P.I.S.IPP.P.S.I.',
    'I.S.S.I.P.S.I.S.P.S.I.P.P.I.S.P.', 'I.S.I.S.P.P.S.I.S.I.S.I.P.P.P.S.', 'I.SSS.I.S.S.I.S.S.SSI.S.I.S.P.P.', 'P.SSS.S.I.S.P.S.',
  ];

  it('speelt de tien ritmes van de VL-1', async () => {
    expect(VL_RHYTHM_NAMES).toHaveLength(rows.length);
    for (let r = 0; r < rows.length; ++r) {
      const m = await load('tp_mmb_vlrhythm');
      m.setCtl('rhythm', r); m.setCtl('tempo', 60); m.setCtl('level', 1);
      const row = rows[r]!;
      const out = m.render(row.length * 0.25 + 0.3).out!;
      expect(finite(out), VL_RHYTHM_NAMES[r]).toBe(true);
      expect(peak(out), VL_RHYTHM_NAMES[r]).toBeLessThanOrEqual(1);
      const quarter = Math.round(0.25 * m.rate);
      let heard = '';
      for (let i = 0; i < row.length; ++i) heard += classify(out.subarray(i * quarter, (i + 1) * quarter), m.rate);
      expect(heard, VL_RHYTHM_NAMES[r]).toBe(row);
    }
  });

  it('Po duurt ~38 ms, Pi ~19 ms, Sha 160 ms', async () => {
    for (const [port, ms] of [['po', 38.5], ['pi', 19.2], ['sha', 160]] as const) {
      const m = await load('tp_mmb_vlrhythm');
      m.setCtl('run', 0); m.setCtl('level', 1);
      const out = m.render(0.5, (t, mod) => mod.setIn(port, t >= 0.1 && t < 0.12 ? 1 : 0)).out!;
      const start = Math.round(0.1 * m.rate);
      expect(peak(out, 0, start - 64), port).toBeLessThan(1e-4);
      // Het laatste sample boven de drempel; de gelijkstroomblokker laat een trage staart na.
      const high = toneLevel(out, port === 'pi' ? 1560 : 780, m.rate, start, start + Math.round(ms * 0.9 / 1000 * m.rate));
      if (port !== 'sha') expect(high, port).toBeGreaterThan(0.05);
      const after = start + Math.round((ms + 12) / 1000 * m.rate);
      const tail = out.subarray(after, after + 2000);
      // Na afloop geen toon of ruis meer: alleen nog de trage staart (bijna vlak).
      let wiggle = 0;
      for (let i = 1; i < tail.length; ++i) wiggle = Math.max(wiggle, Math.abs(tail[i]! - tail[i - 1]!));
      expect(wiggle, `${port} na ${ms} ms`).toBeLessThan(0.01);
      const before = out.subarray(start + Math.round((ms - 8) / 1000 * m.rate), start + Math.round((ms - 2) / 1000 * m.rate));
      let alive = 0;
      for (let i = 1; i < before.length; ++i) alive = Math.max(alive, Math.abs(before[i]! - before[i - 1]!));
      expect(alive, `${port} vlak voor ${ms} ms`).toBeGreaterThan(0.01);
    }
  });

  it('Run uit zwijgt; een puls op Start zet hem aan', async () => {
    const m = await load('tp_mmb_vlrhythm');
    m.setCtl('run', 0); m.setCtl('level', 1);
    const out = m.render(1.5, (t, mod) => mod.setIn('start', t >= 0.5 && t < 0.52 ? 1 : 0)).out!;
    expect(peak(out, 0, Math.round(0.49 * m.rate))).toBeLessThan(1e-4);
    expect(peak(out, Math.round(0.5 * m.rate))).toBeGreaterThan(0.2);
  });

  it('volgt een externe klok: een puls per tel, stappen ertussen verdeeld', async () => {
    const m = await load('tp_mmb_vlrhythm');
    m.setCtl('rhythm', 4); m.setCtl('extclock', 1); m.setCtl('level', 1);
    const beat = 0.4;   // 150 bpm
    const steps = m.render(4, (t, mod) => mod.setIn('clock', (t % beat) < 0.01 ? 1 : 0)).step!;
    // Vanaf de derde tel: vier stappen per tel.
    let count = 0;
    for (let i = Math.round(2 * beat * m.rate) + 1; i < Math.round(6 * beat * m.rate); ++i) if (steps[i]! >= 0.5 && steps[i - 1]! < 0.5) ++count;
    expect(count).toBe(16);
  });
});
