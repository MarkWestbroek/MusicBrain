// DIGITAL ECHO (fw 0.5.138) en STEREO TAPE ECHO (fw 0.5.140), tempo-sync (FW-FX-1): Sync zet de tijd op een
// nootwaarde van het tempo, Clk is tap tempo. Gemeten in de wasm: een tik in,
// en waar de eerste herhaling valt.

import { describe, expect, it } from 'vitest';

import { ECHO_SYNC_NAMES } from '../seedModules';
import { TEMPO_TYPES } from '../tempo';
import { type Mod, expectMatchesCatalog, load } from './wasmTestHost';

/** Seconden tot de eerste herhaling van een tik op t = 0. */
async function firstEcho(set: (m: Mod) => void, feed?: (t: number, m: Mod) => void, tickAt = 0): Promise<number> {
  const m = await load('tp_mmb_digital_echo');
  m.setCtl('feedback', 0); m.setCtl('mod_depth', 0); m.setCtl('bits', 16); m.setCtl('band', 16000); m.setCtl('mix', 1);
  set(m);
  let done = false;
  const o = m.render(tickAt + 1.3, (t, mm) => {
    const b = mm.inBuf('in_l');
    b.fill(0);
    if (!done && t >= tickAt) { b[0] = 0.9; done = true; }
    feed?.(t, mm);
  }).out_l!;
  const from = Math.round((tickAt + 0.05) * m.rate);
  let best = from;
  for (let i = from; i < o.length; i++) if (Math.abs(o[i]!) > Math.abs(o[best]!)) best = i;
  expect(Math.abs(o[best]!)).toBeGreaterThan(0.05);
  return best / m.rate - tickAt;
}

describe('tp_mmb_digital_echo: tempo-sync', () => {
  it('draagt de namen van de catalogus; de nootwaarden staan op het paneel', async () => {
    await expectMatchesCatalog('tp_mmb_digital_echo');
    expect(ECHO_SYNC_NAMES).toHaveLength(9);
    expect(TEMPO_TYPES.has('tp_mmb_digital_echo')).toBe(true);
  });

  it('Sync uit: de Time-knop bepaalt de tijd', async () => {
    expect(await firstEcho((m) => { m.setCtl('time', 0.3); })).toBeCloseTo(0.3, 2);
    // Tempo doet dan niets.
    expect(await firstEcho((m) => { m.setCtl('time', 0.3); m.setCtl('tempo', 60); })).toBeCloseTo(0.3, 2);
  });

  it('Sync aan: de tijd is een nootwaarde van het tempo, Time doet niets', async () => {
    const cases: [string, number, number][] = [['1/8', 120, 0.25], ['1/4', 100, 0.6], ['1/8.', 120, 0.375], ['1/8T', 90, 60 / 90 / 3], ['1/16', 60, 0.25], ['1/2', 150, 0.8]];
    for (const [name, bpm, seconds] of cases) {
      const got = await firstEcho((m) => { m.setCtl('time', 0.9); m.setCtl('sync', ECHO_SYNC_NAMES.indexOf(name)); m.setCtl('tempo', bpm); });
      expect(Math.abs(got - seconds), `${name} op ${bpm} bpm`).toBeLessThan(0.004);
    }
  });

  it('past de nootwaarde niet in het geheugen, dan de helft: in de maat', async () => {
    const half = await firstEcho((m) => { m.setCtl('sync', ECHO_SYNC_NAMES.indexOf('1/2')); m.setCtl('tempo', 80); });
    expect(Math.abs(half - 0.75)).toBeLessThan(0.004);
    // Rechts telt mee: 1/4 op 80 = 0,75 s, × 1,5 past niet, dus links 0,375 s.
    const ratio = await firstEcho((m) => { m.setCtl('sync', ECHO_SYNC_NAMES.indexOf('1/4')); m.setCtl('tempo', 80); m.setCtl('ratio', 1.5); });
    expect(Math.abs(ratio - 0.375)).toBeLessThan(0.004);
  });

  it('Clk: twee pulsen geven het tempo (tap tempo); de Tempo-knop wint daarna weer', async () => {
    const pulse = (period: number) => (t: number, m: Mod): void => m.setIn('clock', t % period < 0.02 ? 1 : 0);
    // 0,4 s tussen de tikken = 150 bpm; een kwartnoot is dan 0,4 s, niet de 0,5 s van de knop.
    const tapped = await firstEcho((m) => { m.setCtl('sync', ECHO_SYNC_NAMES.indexOf('1/4')); m.setCtl('tempo', 120); }, pulse(0.4), 1.0);
    expect(Math.abs(tapped - 0.4)).toBeLessThan(0.008);
    // Daarna aan de knop draaien: 100 bpm = 0,6 s.
    let turned = false;
    const knob = await firstEcho((m) => { m.setCtl('sync', ECHO_SYNC_NAMES.indexOf('1/4')); m.setCtl('tempo', 120); },
      (t, m) => { m.setIn('clock', t < 0.9 && t % 0.4 < 0.02 ? 1 : 0); if (t > 0.95 && !turned) { m.setCtl('tempo', 100); turned = true; } }, 1.1);
    expect(Math.abs(knob - 0.6)).toBeLessThan(0.008);
  });
});

describe('tp_mmb_stereo_tape_echo: tempo-sync', () => {
  /** Seconden tot de eerste herhaling, links en rechts. */
  const echo = async (set: (m: Mod) => void, feed?: (t: number, m: Mod) => void, tickAt = 0): Promise<[number, number]> => {
    const m = await load('tp_mmb_stereo_tape_echo');
    for (const c of ['feedback', 'cross', 'wow', 'flutter', 'drive']) m.setCtl(c, 0);
    m.setCtl('tone', 1); m.setCtl('mix', 1);
    set(m);
    // Eerst 1,5 s stil: de bandmotor loopt traag naar de nieuwe tijd.
    const start = Math.max(1.5, tickAt);
    let done = false;
    const o = m.render(start + 1.2, (t, mm) => {
      const b = mm.inBuf('in_l');
      b.fill(0);
      if (!done && t >= start) { b[0] = 0.9; done = true; }
      feed?.(t, mm);
    });
    const first = (x: Float32Array): number => {
      let best = Math.round((start + 0.05) * m.rate);
      for (let i = best; i < x.length; i++) if (Math.abs(x[i]!) > Math.abs(x[best]!)) best = i;
      expect(Math.abs(x[best]!)).toBeGreaterThan(0.05);
      return best / m.rate - start;
    };
    return [first(o.out_l!), first(o.out_r!)];
  };
  const sync = (name: string): number => ECHO_SYNC_NAMES.indexOf(name);
  const near = (got: number, want: number, what: string): void => expect(Math.abs(got - want), what).toBeLessThan(0.004);

  it('draagt de namen van de catalogus en volgt het patchtempo', async () => {
    await expectMatchesCatalog('tp_mmb_stereo_tape_echo');
    expect(TEMPO_TYPES.has('tp_mmb_stereo_tape_echo')).toBe(true);
  });

  it('Sync uit: Time bepaalt de tijd, Tempo doet niets; de CV vervangt Time zoals voorheen', async () => {
    near((await echo((m) => { m.setCtl('time', 0.3); m.setCtl('tempo', 60); }))[0], 0.3, 'Time');
    near((await echo((m) => m.setCtl('time', 0.3), (_t, m) => m.setIn('time_cv', 0.5)))[0], 0.5, 'T+');
  });

  it('Sync aan: nootwaarden van het tempo, rechts × Ratio', async () => {
    const cases: [string, number, number][] = [['1/8', 120, 0.25], ['1/4', 100, 0.6], ['1/8.', 120, 0.375], ['1/8T', 90, 60 / 90 / 3]];
    for (const [name, bpm, seconds] of cases) {
      const [l, r] = await echo((m) => { m.setCtl('time', 0.9); m.setCtl('sync', sync(name)); m.setCtl('tempo', bpm); m.setCtl('ratio', 1.5); });
      near(l, seconds, `${name} op ${bpm}`); near(r, seconds * 1.5, `${name} op ${bpm}, rechts`);
    }
  });

  it('past de nootwaarde niet op de band, dan de helft: in de maat', async () => {
    near((await echo((m) => { m.setCtl('sync', sync('1/2')); m.setCtl('tempo', 80); }))[0], 0.75, '1/2 op 80 (1,5 s)');
    const [l, r] = await echo((m) => { m.setCtl('sync', sync('1/4')); m.setCtl('tempo', 80); m.setCtl('ratio', 1.5); });
    near(l, 0.375, 'links'); near(r, 0.5625, 'rechts');
  });

  it('Clk: twee pulsen geven het tempo', async () => {
    const [l] = await echo((m) => { m.setCtl('sync', sync('1/4')); m.setCtl('tempo', 120); }, (t, m) => m.setIn('clock', t % 0.4 < 0.02 ? 1 : 0));
    near(l, 0.4, 'tap');
  });
});
