// CR-8000 (tp_mmb_cr8000): ritmebox naar de Roland CompuRhythm CR-8000.
// Dezelfde mmb_dsp-kernel als op de Teensy, hier via de wasm-gastheer
// (kernel_host.h), op 44,1 kHz in blokken van 32.
//
// Getest wordt wat het paneel belooft: elke stem klinkt op zijn eigen
// gate-ingang, de vellen op de frequentie uit de afregeltabel van de Service
// Notes, het accent telt tot vier keer op, dicht dempt open, en de ritmes
// lopen in het goede aantal stappen. Of het klinkt als een echt apparaat is
// hier niet getest.

import { describe, expect, it } from 'vitest';

import { type Mod, expectMatchesCatalog, load, peak, risingEdges, rms, toneLevel } from './wasmTestHost';
import { CR8000_RHYTHM_NAMES } from '../seedModules';

const VOICES = ['bd', 'sd', 'lt', 'ht', 'lc', 'mc', 'hc', 'cb', 'cl', 'hcp', 'rs', 'cy', 'hh', 'ohh'];
const finite = (a: Float32Array): boolean => a.every(Number.isFinite);

/** Stilstaande box met alle volumes open; slagen komen alleen van de ingangen. */
async function stopped(): Promise<Mod> {
  const m = await load('tp_mmb_cr8000');
  m.setCtl('run', 0); m.setCtl('level', 1);
  for (const g of ['bass', 'snare', 'drums', 'metal', 'perc']) m.setCtl(g, 1);
  return m;
}
/** Een korte puls op `port` vanaf `at` seconden. */
const hit = (port: string, at = 0.01) => (t: number, m: Mod): void => { m.setIn(port, t >= at && t < at + 0.01 ? 1 : 0); };

describe('tp_mmb_cr8000', () => {
  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_cr8000'); });

  it('zwijgt als hij stilstaat en niets binnenkrijgt', async () => {
    const m = await stopped();
    const o = m.render(0.5, () => undefined);
    expect(peak(o.out_l!)).toBeLessThan(1e-6);
  });

  it('elke stem klinkt op zijn eigen ingang, eindig en zonder te clippen', async () => {
    for (const v of VOICES) {
      const m = await stopped();
      const o = m.render(0.6, hit(v));
      expect(finite(o.out_l!) && finite(o.out_r!), v).toBe(true);
      const p = Math.max(peak(o.out_l!), peak(o.out_r!));
      expect(p, v).toBeGreaterThan(0.03);
      expect(p, v).toBeLessThanOrEqual(1);
    }
  });

  it('de vellen staan op de frequentie uit de afregeltabel', async () => {
    // Laagste netwerk van de BD, de toms en conga's (na het uitsterven van de toonzakking), de claves.
    const table: [string, number][] = [['bd', 57], ['lt', 106], ['ht', 152], ['lc', 200], ['mc', 294], ['cl', 2330]];
    for (const [v, hz] of table) {
      const m = await stopped();
      const out = m.render(0.4, hit(v)).out_l!;
      const from = Math.round(0.03 * m.rate), to = Math.round((v === 'cl' ? 0.04 : 0.2) * m.rate);
      const on = toneLevel(out, hz, m.rate, from, to);
      expect(on, `${v} op ${hz} Hz`).toBeGreaterThan(3 * toneLevel(out, hz * 1.5, m.rate, from, to));
      expect(on, `${v} op ${hz} Hz`).toBeGreaterThan(3 * toneLevel(out, hz / 1.5, m.rate, from, to));
    }
  });

  it('Acc hoog maakt een losse slag harder, tot vier keer bij Accent op maximum', async () => {
    const level = async (accent: number, acc: boolean): Promise<number> => {
      const m = await stopped();
      m.setCtl('accent', accent);
      const o = m.render(0.3, (t, mod) => { mod.setIn('acc_in', acc ? 1 : 0); hit('mc', 0.02)(t, mod); });   // de zachtste stem: blijft onder de begrenzer
      return peak(o.out_l!);
    };
    const base = await level(1, false);
    expect(await level(0, true)).toBeCloseTo(base, 3);
    const ratio = (await level(1, true)) / base;
    expect(ratio).toBeGreaterThan(3);
    expect(ratio).toBeLessThanOrEqual(4.05);
  });

  it('de dichte hi-hat dempt de open hi-hat', async () => {
    const tail = async (choke: boolean): Promise<number> => {
      const m = await stopped();
      const o = m.render(0.4, (t, mod) => { hit('ohh', 0.01)(t, mod); if (choke) hit('hh', 0.05)(t, mod); });
      return rms(o.out_l!, Math.round(0.2 * m.rate), Math.round(0.3 * m.rate));
    };
    const open = await tail(false);
    expect(open).toBeGreaterThan(1e-3);
    expect(await tail(true)).toBeLessThan(open * 0.2);
  });

  it('heeft zestien ritmes die elk geluid maken, vier stappen per tel (drie bij de triolen)', async () => {
    expect(CR8000_RHYTHM_NAMES).toHaveLength(16);
    for (let r = 0; r < CR8000_RHYTHM_NAMES.length; ++r) {
      const m = await load('tp_mmb_cr8000');
      m.setCtl('rhythm', r); m.setCtl('tempo', 120); m.setCtl('run', 1);
      const o = m.render(4, () => undefined);
      const name = CR8000_RHYTHM_NAMES[r]!;
      expect(finite(o.out_l!), name).toBe(true);
      expect(rms(o.out_l!), name).toBeGreaterThan(0.005);
      expect(peak(o.out_l!), name).toBeLessThanOrEqual(1);
      // 4 s op 120 bpm = 8 tellen. Wals: zestienden in 3/4 (4 per tel); de andere twaalfstappers zijn triolen.
      const perBeat = ['Shuffle', 'Slow rock', 'Swing'].includes(name) ? 3 : 4;
      // De eerste stap valt op t = 0, dus de stap precies op 4 s kan er nog net bij zitten.
      const n = risingEdges(o.step!).length;
      expect(n, name).toBeGreaterThanOrEqual(8 * perBeat);
      expect(n, name).toBeLessThanOrEqual(8 * perBeat + 1);
    }
  });

  it('Run uit stopt het ritme; een puls op Start zet het weer aan', async () => {
    const m = await load('tp_mmb_cr8000');
    m.setCtl('run', 0);
    const o = m.render(2, (t, mod) => { mod.setIn('start', t >= 1 && t < 1.01 ? 1 : 0); });
    const edges = risingEdges(o.step!).map((i) => i / m.rate);
    expect(edges.length).toBeGreaterThan(4);
    expect(Math.min(...edges)).toBeGreaterThanOrEqual(1);
  });

  it('volgt een externe klok: een puls per tel geeft vier stappen per tel', async () => {
    const m = await load('tp_mmb_cr8000');
    m.setCtl('extclock', 1); m.setCtl('run', 1);
    const beat = 0.4;   // 150 bpm
    const o = m.render(4, (t, mod) => { mod.setIn('clock', (t % beat) < 0.01 ? 1 : 0); });
    const n = risingEdges(o.step!).length;
    expect(n).toBeGreaterThanOrEqual(36);
    expect(n).toBeLessThanOrEqual(40);
  });
});
