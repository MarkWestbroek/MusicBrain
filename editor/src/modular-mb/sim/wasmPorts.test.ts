// De modules die in september 2026 naar wasm gingen, doorgemeten in node.
//
// Per module twee vragen. Eén: dragen de poorten en controls exact dezelfde
// namen als de moduledefinitie? Zo niet, dan koppelt de worklet ze niet en
// blijft de module stil zonder foutmelding — de meest voorkomende fout bij
// een nieuwe wrapper. Twee: doet hij zijn werk? Daarvoor krijgt elke module
// een eigen proef, geen klankoordeel maar een gedrag dat er aantoonbaar moet
// zijn (een galmstaart, een vermenigvuldiging, een toonhoogte die klopt).

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { emptyModularProject } from '../types';
import { seedInternals } from '../seedModules';

const project = seedInternals(emptyModularProject());

interface Mod {
  ex: any; rate: number; block: number;
  inputs: string[]; outputs: string[]; controls: string[];
  setCtl(id: string, v: number): void;
  /** Vaste waarde op een ingang (cv/gate), of los (`connected` false). */
  setIn(id: string, v: number, connected?: boolean): void;
  /** Rendert `seconds`; `feed(t)` vult per blok de ingangen, geeft per
   *  uitgang de samples terug. */
  render(seconds: number, feed?: (t: number, m: Mod) => void): Float32Array[];
  inBuf(id: string): Float32Array;
}

async function load(typeId: string): Promise<Mod> {
  const bytes = readFileSync(fileURLToPath(new URL(`../../../public/wasm/${typeId}.wasm`, import.meta.url)));
  const mod = await WebAssembly.compile(bytes);
  const imports: Record<string, Record<string, () => number>> = {};
  for (const imp of WebAssembly.Module.imports(mod)) {
    imports[imp.module] ??= {};
    imports[imp.module]![imp.name] = () => 0;
  }
  const ex = (await WebAssembly.instantiate(mod, imports)).exports as any;
  // Het geheugen kan groeien (STK alloceert); dus elke keer opnieuw pakken.
  const cstr = (p: number): string => {
    const m = new Uint8Array(ex.memory.buffer);
    let s = '';
    for (let i = p; m[i]; i++) s += String.fromCharCode(m[i]!);
    return s;
  };
  ex.mmb_init();
  const inputs: string[] = [], outputs: string[] = [], controls: string[] = [];
  for (let i = 0; i < ex.mmb_num_inputs(); i++)  inputs.push(cstr(ex.mmb_input_id(i)));
  for (let i = 0; i < ex.mmb_num_outputs(); i++) outputs.push(cstr(ex.mmb_output_id(i)));
  for (let i = 0; i < ex.mmb_num_controls(); i++) controls.push(cstr(ex.mmb_control_id(i)));
  const inView = (i: number): Float32Array => new Float32Array(ex.memory.buffer, ex.mmb_input_ptr(i), 256);
  const m: Mod = {
    ex, rate: ex.mmb_native_rate(), block: ex.mmb_block(), inputs, outputs, controls,
    setCtl: (id, v) => { const i = controls.indexOf(id); if (i < 0) throw new Error(`geen control ${id}`); ex.mmb_set_control(i, v); },
    setIn: (id, v, connected = true) => {
      const i = inputs.indexOf(id);
      if (i < 0) throw new Error(`geen ingang ${id}`);
      inView(i).fill(v);
      ex.mmb_input_connected(i, connected ? 1 : 0);
    },
    inBuf: (id) => {
      const i = inputs.indexOf(id);
      if (i < 0) throw new Error(`geen ingang ${id}`);
      ex.mmb_input_connected(i, 1);
      return inView(i);
    },
    render(seconds, feed) {
      const n = Math.round(this.rate * seconds);
      const out = outputs.map(() => new Float32Array(n));
      for (let t = 0; t < n; t += this.block) {
        feed?.(t / this.rate, this);
        ex.mmb_render(this.block);
        for (let o = 0; o < outputs.length; o++) {
          const b = new Float32Array(ex.memory.buffer, ex.mmb_output_ptr(o), 256);
          for (let k = 0; k < this.block && t + k < n; k++) out[o]![t + k] = b[k]!;
        }
      }
      return out;
    },
  };
  return m;
}

const peak = (a: Float32Array, from = 0, to = a.length): number => {
  let p = 0;
  for (let i = from; i < to; i++) p = Math.max(p, Math.abs(a[i]!));
  return p;
};
const rms = (a: Float32Array, from = 0, to = a.length): number => {
  let s = 0;
  for (let i = from; i < to; i++) s += a[i]! * a[i]!;
  return Math.sqrt(s / Math.max(1, to - from));
};

/** Poort- en control-namen moeten exact die van de catalogus zijn. */
async function expectMatchesCatalog(typeId: string): Promise<Mod> {
  const m = await load(typeId);
  const t = project.moduleTypes.find((x) => x.id === typeId);
  expect(t, `${typeId} staat niet in de catalogus`).toBeTruthy();
  expect([...m.inputs, ...m.outputs].sort()).toEqual(t!.ports.map((p) => p.id).sort());
  // LED's en displays zijn uitlezingen op het paneel, geen controls voor de firmware.
  const echte = t!.controls.filter((c) => !['led', 'display'].includes(String((c as { kind?: string }).kind)));
  expect([...m.controls].sort()).toEqual(echte.map((c) => c.id).sort());
  return m;
}

describe('tp_mmb_elements_reverb', () => {
  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_elements_reverb'); });

  it('laat een galmstaart na als de invoer stopt', async () => {
    const m = await load('tp_mmb_elements_reverb');
    m.setCtl('amount', 0.6); m.setCtl('time', 0.7);
    let ph = 0;
    // 50 ms toon, dan stilte; de galm moet daarna nog doorklinken.
    const [l, r] = m.render(1.0, (t, mm) => {
      const bl = mm.inBuf('in_l'), br = mm.inBuf('in_r');
      for (let k = 0; k < mm.block; k++) {
        const v = t < 0.05 ? 0.5 * Math.sin(ph) : 0;
        bl[k] = v; br[k] = v; ph += 2 * Math.PI * 440 / mm.rate;
      }
    });
    const staart = Math.round(m.rate * 0.4), eind = Math.round(m.rate * 0.6);
    expect(rms(l!, staart, eind)).toBeGreaterThan(0.002);
    expect(rms(r!, staart, eind)).toBeGreaterThan(0.002);
    // Stereo: links en rechts zijn niet hetzelfde signaal.
    let diff = 0;
    for (let i = staart; i < eind; i++) diff += Math.abs(l![i]! - r![i]!);
    expect(diff).toBeGreaterThan(0);
  });

  it('laat droog door zonder galm bij amount 0', async () => {
    const m = await load('tp_mmb_elements_reverb');
    m.setCtl('amount', 0);
    const [l] = m.render(0.6, (t, mm) => {
      const bl = mm.inBuf('in_l'); mm.inBuf('in_r').fill(0);
      for (let k = 0; k < mm.block; k++) bl[k] = t < 0.05 ? 0.5 : 0;
    });
    expect(peak(l!, Math.round(m.rate * 0.2))).toBeLessThan(0.001);
  });
});


describe('tp_mmb_octa_vca', () => {
  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_octa_vca'); });

  it('vermenigvuldigt elke cel met zijn eigen CV × Level', async () => {
    const m = await load('tp_mmb_octa_vca');
    m.setCtl('level', 0.5);
    for (let c = 1; c <= 8; c++) m.setIn(`in_${c}`, 0.8);
    m.setIn('cv_3', 1.0);
    m.setIn('cv_5', 0.5);
    const out = m.render(0.05);
    const eind = out[0]!.length - 1;
    expect(out[2]![eind]).toBeCloseTo(0.8 * 1.0 * 0.5, 4);   // cel 3
    expect(out[4]![eind]).toBeCloseTo(0.8 * 0.5 * 0.5, 4);   // cel 5
    // Zonder CV-kabel blijft een cel dicht, zoals op de Teensy.
    expect(out[0]![eind]).toBe(0);
  });

  it('slewt de gain in ~2 ms in plaats van te springen (geen klik)', async () => {
    const m = await load('tp_mmb_octa_vca');
    m.setIn('in_1', 1); m.setIn('cv_1', 1);
    const [o] = m.render(0.01);
    // Na één sample nog lang niet open, na 3 ms helemaal.
    expect(o![1]!).toBeLessThan(0.1);
    expect(o![Math.round(m.rate * 0.003)]!).toBeCloseTo(1, 4);
  });
});

describe('tp_mmb_stereo_vca', () => {
  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_stereo_vca'); });

  it('pant met equal power: midden −3 dB per kant, zijkanten één kant open', async () => {
    const eindOf = async (pan: number): Promise<[number, number]> => {
      const m = await load('tp_mmb_stereo_vca');
      m.setCtl('vol', 1); m.setCtl('pan', pan);
      m.setIn('in', 1);
      const [l, r] = m.render(0.01);
      return [l![l!.length - 1]!, r![r!.length - 1]!];
    };
    const [ml, mr] = await eindOf(0);
    expect(ml).toBeCloseTo(Math.SQRT1_2, 4);
    expect(mr).toBeCloseTo(Math.SQRT1_2, 4);
    expect(ml * ml + mr * mr).toBeCloseTo(1, 4);            // vermogen constant
    const [ll, lr] = await eindOf(-1);
    expect(ll).toBeCloseTo(1, 4); expect(lr).toBeCloseTo(0, 4);
    const [rl, rr] = await eindOf(1);
    expect(rl).toBeCloseTo(0, 4); expect(rr).toBeCloseTo(1, 4);
  });

  it('laat de CV de knop overnemen zolang de kabel erin zit', async () => {
    const m = await load('tp_mmb_stereo_vca');
    m.setCtl('vol', 1); m.setCtl('pan', 0);
    m.setIn('in', 1); m.setIn('vol_cv', 0.25);
    const [l] = m.render(0.01);
    expect(l![l!.length - 1]!).toBeCloseTo(0.25 * Math.SQRT1_2, 4);
  });
});

describe('tp_mmb_material_bridge', () => {
  it.each([
    [0, 0.25], [0.3, 0.55], [-0.2, 0.05], [9, 1], [-9, 0],
    [NaN, 0.25], [Infinity, 0.25], [-Infinity, 0.25],
  ])('CV %s telt bij de knop op, met sanitizing en begrenzing', async (cv, expected) => {
    const actual = await load('tp_mmb_material_bridge');
    const reference = await load('tp_mmb_material_bridge');
    for (const control of ['coupling', 'pickup']) {
      actual.setCtl(control, 0.25);
      actual.setIn(`${control}_cv`, cv);
      reference.setCtl(control, expected);
    }
    actual.setIn('gate', 1); reference.setIn('gate', 1);
    const rendered = actual.render(0.2), wanted = reference.render(0.2);
    for (let channel = 0; channel < 3; channel++) {
      const error = rendered[channel]!.map((value, sample) => value - wanted[channel]![sample]!);
      expect(peak(error)).toBeLessThan(0.0001);
    }
  });

  it('loskoppelen valt gesmoothd terug op de knop, ook als de buffer nog CV bevat', async () => {
    const actual = await load('tp_mmb_material_bridge');
    const reference = await load('tp_mmb_material_bridge');
    for (const control of ['coupling', 'pickup']) {
      actual.setCtl(control, 0.25); actual.setIn(`${control}_cv`, 0.5);
      reference.setCtl(control, 0.75);
    }
    for (const module of [actual, reference]) { module.setIn('gate', 1); module.render(0.1); }
    for (const control of ['coupling', 'pickup']) {
      actual.setIn(`${control}_cv`, 0.5, false);
      reference.setCtl(control, 0.25);
    }
    const rendered = actual.render(0.2), wanted = reference.render(0.2);
    for (let channel = 0; channel < 3; channel++) expect(rendered[channel]).toEqual(wanted[channel]);
  });

  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_material_bridge'); });

  it('blijft stil zonder excitatie', async () => {
    const module = await load('tp_mmb_material_bridge');
    for (const output of module.render(0.1)) expect(peak(output)).toBe(0);
  });

  it('draagt alleen met koppeling energie over naar de andere pickup', async () => {
    for (const coupling of [0, 1]) {
      const module = await load('tp_mmb_material_bridge');
      module.setCtl('coupling', coupling);
      module.setCtl('spread', 0);
      module.setCtl('memory', 0);
      module.setIn('gate', 1);
      const [left, right] = module.render(0.2);
      expect(peak(left!)).toBeGreaterThan(0.1);
      if (coupling === 0) expect(peak(right!)).toBe(0);
      else expect(peak(right!)).toBeGreaterThan(0.05);
    }
  });

  it('slaat met gate_b de rechterkant aan en respecteert velocity nul', async () => {
    const module = await load('tp_mmb_material_bridge');
    module.setCtl('coupling', 0);
    module.setIn('gate_b', 1);
    module.setIn('vel', 0);
    for (const output of module.render(0.02)) expect(peak(output)).toBe(0);
    module.setIn('gate_b', 0);
    module.render(0.01);
    module.setIn('gate_b', 1);
    module.setIn('vel', 1);
    const [left, right] = module.render(0.1);
    expect(peak(left!)).toBe(0);
    expect(peak(right!)).toBeGreaterThan(0.1);
  });

  it('bouwt materiaalgeheugen op, herstelt en reset energie en geheugen', async () => {
    const module = await load('tp_mmb_material_bridge');
    module.setCtl('decay', 8);
    module.setCtl('recovery', 0.1);
    module.setIn('gate', 1);
    const stressed = module.render(0.2)[2]!;
    expect(peak(stressed)).toBeGreaterThan(0.6);
    module.setIn('gate', 0);
    const recovered = module.render(2)[2]!;
    expect(recovered[recovered.length - 1]!).toBeLessThan(0.05);
    module.setIn('reset', 1);
    for (const output of module.render(0.02)) expect(peak(output)).toBe(0);
  });

  /** Een harde aanslag (breekt de brug), dan 0,8 s uitklank per variant. */
  const tailAfterHardHit = async (memory: number, fatigue: number) => {
    const module = await load('tp_mmb_material_bridge');
    module.setCtl('decay', 8);
    module.setCtl('memory', memory);
    module.setCtl('fatigue', fatigue);
    module.setIn('gate', 1);
    const [left, right] = module.render(0.8);
    return { left: left!, right: right! };
  };

  it('Fatigue dempt de uitklank onder belasting', async () => {
    const reference = await tailAfterHardHit(0, 0);
    const fatigued = await tailAfterHardHit(0, 1);
    expect(rms(fatigued.left, 22050)).toBeLessThan(rms(reference.left, 22050) * 0.7);
  });

  it('Memory verandert na een harde aanslag de pickupbalans, zonder de uitklank te verkorten', async () => {
    const reference = await tailAfterHardHit(0, 0);
    const bridged = await tailAfterHardHit(1, 0);
    const half = 22050;
    // Gebroken brug: minder energie bereikt de rechterkant, meer blijft links.
    expect(rms(bridged.right, half)).toBeLessThan(rms(reference.right, half) * 0.8);
    expect(rms(bridged.left, half)).toBeGreaterThan(rms(reference.left, half));
    // Geen extra dissipatie: L+R-energie in de staart blijft in dezelfde orde.
    const energy = ({ left, right }: { left: Float32Array; right: Float32Array }) =>
      rms(left, half) ** 2 + rms(right, half) ** 2;
    expect(energy(bridged)).toBeGreaterThan(energy(reference) * 0.7);
  });

  it('blijft eindig en begrensd bij uitersten en ongeldige inputs', async () => {
    const module = await load('tp_mmb_material_bridge');
    module.setCtl('coupling', 1);
    module.setCtl('decay', 8);
    module.setCtl('level', 1);
    module.setCtl('spread', Number.NaN);
    const outputs = module.render(0.5, (time, current) => {
      current.setIn('gate', Math.floor(time * 1000) % 2);
      current.setIn('gate_b', Math.floor(time * 700) % 2);
      current.setIn('in', time < 0.2 ? 1 : Number.NaN);
      current.setIn('voct', time < 0.3 ? 100 : Number.POSITIVE_INFINITY);
    });
    for (const output of outputs) {
      expect(output.every(Number.isFinite)).toBe(true);
      expect(peak(output)).toBeLessThanOrEqual(1);
    }
  });
});

describe('tp_mmb_scanned', () => {
  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_scanned'); });

  it('blijft stil zonder aanslag of druk', async () => {
    const module = await load('tp_mmb_scanned');
    for (const output of module.render(0.2)) expect(peak(output)).toBe(0);
  });

  it('klinkt na een aanslag en wordt luider met velocity', async () => {
    const peaks: number[] = [];
    for (const velocity of [0.3, 1]) {
      const module = await load('tp_mmb_scanned');
      module.setIn('vel', velocity);
      const [out, energy] = module.render(0.5, (time, current) => current.setIn('gate', time < 0.01 ? 1 : 0));
      peaks.push(peak(out!));
      expect(peak(energy!)).toBeGreaterThan(0.01);
    }
    expect(peaks[0]!).toBeGreaterThan(0.05);
    expect(peaks[1]!).toBeGreaterThan(peaks[0]! * 2);
  });

  it('geeft bij gehouden druk een stilstaande golfvorm op de toonhoogte van V/Oct', async () => {
    const module = await load('tp_mmb_scanned');
    module.setCtl('damping', 1);
    module.setCtl('speed', 0.5);
    module.setIn('press', 1);
    module.setIn('voct', 1); // C5 = 523,25 Hz
    module.render(1.5);
    const [out] = module.render(0.2);
    const period = module.rate / 523.251;
    // Autocorrelatie: beste lag moet de periode zijn.
    let best = 0, bestLag = 0;
    for (let lag = 20; lag < 400; lag++) {
      let sum = 0;
      for (let index = 0; index + lag < out!.length; index++) sum += out![index]! * out![index + lag]!;
      if (sum > best) { best = sum; bestLag = lag; }
    }
    expect(Math.abs(bestLag - period)).toBeLessThanOrEqual(1);
    expect(peak(out!)).toBeGreaterThan(0.2);
  });

  it('veert na loslaten terug en reset wist de ring', async () => {
    const module = await load('tp_mmb_scanned');
    module.setCtl('damping', 0.8);
    module.setIn('press', 1);
    const [pressed, energyPressed] = module.render(1);
    module.setIn('press', 0);
    const [, energyReleased] = module.render(2);
    expect(energyReleased![energyReleased!.length - 1]!).toBeLessThan(energyPressed![energyPressed!.length - 1]! * 0.2);
    expect(peak(pressed!)).toBeGreaterThan(0.1);
    module.setIn('press', 1);
    module.render(0.5);
    module.setIn('reset', 1);
    module.setIn('press', 0);
    const [, energy] = module.render(0.05);
    expect(energy![energy!.length - 1]!).toBe(0);
  });

  it('blijft eindig en begrensd bij uitersten en ongeldige inputs', async () => {
    const module = await load('tp_mmb_scanned');
    module.setCtl('speed', 1);
    module.setCtl('tension', 1);
    module.setCtl('level', 1);
    module.setCtl('restore', Number.NaN);
    const outputs = module.render(0.5, (time, current) => {
      current.setIn('gate', Math.floor(time * 500) % 2);
      current.setIn('press', time < 0.3 ? 1 : Number.NaN);
      current.setIn('in', time < 0.2 ? 1 : Number.POSITIVE_INFINITY);
      current.setIn('voct', time < 0.3 ? 100 : Number.NEGATIVE_INFINITY);
    });
    for (const output of outputs) {
      expect(output.every(Number.isFinite)).toBe(true);
      expect(peak(output)).toBeLessThanOrEqual(1);
    }
  });
});

describe('tp_mmb_gendyn', () => {
  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_gendyn'); });

  it('klinkt direct, blijft begrensd en de cyclusteller volgt V/Oct', async () => {
    const module = await load('tp_mmb_gendyn');
    module.setIn('voct', 1); // C5 = 523,25 Hz
    const [out, cycle] = module.render(2);
    expect(peak(out!)).toBeGreaterThan(0.1);
    expect(peak(out!)).toBeLessThanOrEqual(1);
    let cycles = 0;
    for (let index = 1; index < cycle!.length; index++) if (cycle![index - 1]! < 0.5 && cycle![index]! >= 0.5) cycles++;
    expect(cycles).toBeGreaterThan(1000);
    expect(cycles).toBeLessThan(1100);
  });

  it('start met Hit en dezelfde Seed reproduceerbaar; een andere Seed klinkt anders', async () => {
    const render = async (seed: number) => {
      const module = await load('tp_mmb_gendyn');
      module.setCtl('seed', seed);
      module.setCtl('amp_step', 0.8);
      return module.render(0.3, (time, current) => current.setIn('gate', time < 0.01 ? 1 : 0))[0]!;
    };
    const first = await render(5), second = await render(5), other = await render(6);
    expect(first).toEqual(second);
    let difference = 0;
    for (let index = 0; index < first.length; index++) difference += Math.abs(first[index]! - other[index]!);
    expect(difference).toBeGreaterThan(10);
  });

  it('zonder stappen is de golf stilstaand en periodiek', async () => {
    const module = await load('tp_mmb_gendyn');
    module.setCtl('amp_step', 0);
    module.setCtl('dur_step', 0);
    module.setCtl('settle', 0);
    module.render(0.2);
    const [out] = module.render(0.1);
    const period = Math.round(module.rate / 261.6256);
    let mismatch = 0, magnitude = 0;
    for (let index = 0; index + period < out!.length; index++) {
      mismatch += Math.abs(out![index]! - out![index + period]!);
      magnitude += Math.abs(out![index]!);
    }
    expect(magnitude).toBeGreaterThan(0);
    expect(mismatch).toBeLessThan(magnitude * 0.05);
  });

  it('blijft eindig bij uitersten en ongeldige inputs', async () => {
    const module = await load('tp_mmb_gendyn');
    module.setCtl('amp_step', 1);
    module.setCtl('dur_step', 1);
    module.setCtl('points', 24);
    module.setCtl('smooth', Number.NaN);
    const outputs = module.render(0.5, (time, current) => {
      current.setIn('gate', Math.floor(time * 300) % 2);
      current.setIn('chaos_cv', time < 0.2 ? 5 : Number.NaN);
      current.setIn('voct', time < 0.3 ? 100 : Number.NEGATIVE_INFINITY);
    });
    for (const output of outputs) {
      expect(output.every(Number.isFinite)).toBe(true);
      expect(peak(output)).toBeLessThanOrEqual(1);
    }
  });
});

describe('tp_mmb_excitable', () => {
  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_excitable'); });

  const pulses = (signal: Float32Array, threshold = 0.1): number => {
    let count = 0, above = false;
    for (const value of signal) { const now = value > threshold; if (now && !above) count++; above = now; }
    return count;
  };

  it('is stil zonder gate en geeft met Gate A pulsen op de toonhoogte van V/Oct', async () => {
    const module = await load('tp_mmb_excitable');
    module.setCtl('pickup', 0);
    for (const output of module.render(0.1)) expect(peak(output)).toBe(0);
    module.setIn('gate', 1);
    module.setIn('voct', -1); // C3 = 130,8 Hz
    module.render(0.2);
    const [left, , activity] = module.render(1);
    expect(pulses(left!)).toBeGreaterThan(125);
    expect(pulses(left!)).toBeLessThan(137);
    expect(peak(left!)).toBeGreaterThan(0.2);
    expect(peak(left!)).toBeLessThanOrEqual(1);
    expect(peak(activity!)).toBeGreaterThan(0);
  });

  it('dooft na loslaten en Reset wist het medium', async () => {
    const module = await load('tp_mmb_excitable');
    module.setIn('gate', 1);
    module.render(0.3);
    module.setIn('gate', 0);
    module.render(0.03);
    const [left, , activity] = module.render(0.1);
    expect(peak(left!)).toBeLessThan(0.02);
    expect(peak(activity!)).toBe(0);
    module.setIn('gate', 1);
    module.render(0.1);
    module.setIn('reset', 1);
    const [, , cleared] = module.render(0.01);
    expect(cleared![cleared!.length - 1]!).toBe(0);
  });

  it('blokkeert bij korte periode en lange refractaire tijd elke tweede prikkel (subharmoniek)', async () => {
    const count = async (refract: number) => {
      const module = await load('tp_mmb_excitable');
      module.setCtl('pickup', 0);
      module.setCtl('pitch', 24);
      module.setCtl('refract', refract);
      module.setIn('gate', 1);
      module.render(0.2);
      return pulses(module.render(1)[0]!);
    };
    expect(await count(2)).toBeGreaterThan(1000);
    expect(await count(60)).toBeLessThan(600);
  });

  it('laat botsende fronten elkaar vernietigen: het midden hoort minder pulsen dan beide bronnen samen', async () => {
    const module = await load('tp_mmb_excitable');
    module.setCtl('pickup', 1);
    module.setCtl('detune', 7);
    module.setIn('gate', 1);
    module.setIn('gate_b', 1);
    module.render(0.2);
    const [left] = module.render(1);
    expect(pulses(left!)).toBeGreaterThan(100);
    expect(pulses(left!)).toBeLessThan(262 + 392);
  });

  it('blijft eindig en begrensd bij uitersten en ongeldige inputs', async () => {
    const module = await load('tp_mmb_excitable');
    module.setCtl('speed', 1);
    module.setCtl('excite', 8);
    module.setCtl('refract', Number.NaN);
    module.setCtl('level', 1);
    const outputs = module.render(0.3, (time, current) => {
      current.setIn('gate', 1);
      current.setIn('gate_b', Math.floor(time * 200) % 2);
      current.setIn('voct', time < 0.15 ? 100 : Number.POSITIVE_INFINITY);
      current.setIn('voct_b', Number.NaN);
    });
    for (const output of outputs) {
      expect(output.every(Number.isFinite)).toBe(true);
      expect(peak(output)).toBeLessThanOrEqual(1);
    }
  });
});

describe('tp_mmb_tapestrip (Mellotron-mechanica om de samplerbank)', () => {
  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_tapestrip'); });

  /** Synthetische bank: 3 s sinus op 261,6 Hz, root 60, over alle toetsen. */
  const withBank = async (seconds = 3): Promise<Mod> => {
    const m = await load('tp_mmb_tapestrip');
    const n = Math.round(44100 * seconds);
    const data = Int16Array.from({ length: n }, (_, i) => Math.round(20000 * Math.sin(2 * Math.PI * 261.6256 * i / 44100)));
    const p = m.ex.mmb_blob_ptr(0, data.byteLength);
    expect(p).not.toBe(0);
    new Uint8Array(m.ex.memory.buffer).set(new Uint8Array(data.buffer), p);
    m.ex.mmb_blob_commit(0, n, 44100, 1);
    m.ex.mmb_zone_set(0, 0, 0, 127, 1, 127, 60, 0, 1, 0, 0, 0, 0, 0, 0.02, 0, 0);
    m.ex.mmb_zone_count(1);
    m.setCtl('wow', 0); m.setCtl('flutter', 0); m.setCtl('wear', 0); m.setCtl('motor', 0);
    return m;
  };

  it('speelt de bank op de toets en stopt na Length, hoe lang de toets ook vast blijft', async () => {
    const m = await withBank(3);
    m.setCtl('length', 1);
    m.setIn('gate_1', 1);
    const [left, , tape] = m.render(1.6);
    const rate = m.rate;
    expect(rms(left!, Math.round(0.2 * rate), Math.round(0.9 * rate))).toBeGreaterThan(0.1);
    expect(peak(left!, Math.round(1.1 * rate))).toBeLessThan(0.002);
    expect(tape![tape!.length - 1]!).toBeCloseTo(1, 1);
  });

  it('spoelt na loslaten terug en speelt bij snel herhalen vanaf de plek waar het bandje staat', async () => {
    const m = await withBank(3);
    m.setCtl('length', 2); m.setCtl('return', 2);   // terugloop 1 s per seconde band
    m.setIn('gate_1', 1);
    m.render(1.0);                                   // bandje op 1 s
    m.setIn('gate_1', 0);
    m.render(0.5);                                   // half terug: 0,5 s
    const [, , tape] = m.render(0.001);
    expect(tape![0]!).toBeCloseTo(0.25, 1);          // 0,5 s van 2 s
    m.setIn('gate_1', 1);
    const [left, , tape2] = m.render(0.3);
    expect(tape2![tape2!.length - 1]!).toBeCloseTo((0.5 + 0.3) / 2, 1);
    expect(rms(left!, Math.round(0.1 * m.rate))).toBeGreaterThan(0.1);
    // Lang genoeg los: helemaal terug naar nul.
    m.setIn('gate_1', 0);
    m.render(1.5);
    const [, , tape3] = m.render(0.001);
    expect(tape3![0]!).toBe(0);
  });

  it('een gelust kort sample blijft klinken als het bandje voorbij de opname staat', async () => {
    // 0,5 s sinus, hele sample als lus (loopMode 2 = continu): zoals de
    // fluit- en strijkersbanken uit een SoundFont.
    const m = await load('tp_mmb_tapestrip');
    const n = 22050;
    const data = Int16Array.from({ length: n }, (_, i) => Math.round(20000 * Math.sin(2 * Math.PI * 441 * i / 44100)));
    const p = m.ex.mmb_blob_ptr(0, data.byteLength);
    new Uint8Array(m.ex.memory.buffer).set(new Uint8Array(data.buffer), p);
    m.ex.mmb_blob_commit(0, n, 44100, 1);
    m.ex.mmb_zone_set(0, 0, 0, 127, 1, 127, 60, 0, 1, 0, 2, 0, 22000, 0, 0.02, 0, 0);   // lus 0..22000: hele perioden
    m.ex.mmb_zone_count(1);
    m.setCtl('wow', 0); m.setCtl('flutter', 0); m.setCtl('wear', 0); m.setCtl('motor', 0);
    m.setCtl('length', 4); m.setCtl('return', 4);
    m.setIn('gate_1', 1);
    const [held] = m.render(2.0);                    // ruim voorbij de 0,5 s van het sample
    expect(rms(held!, Math.round(1.5 * m.rate))).toBeGreaterThan(0.1);
    m.setIn('gate_1', 0);
    m.render(0.2);                                   // bandje op ~1,8 s
    m.setIn('gate_1', 1);
    const [again, , tape] = m.render(0.3);
    expect(tape![0]!).toBeGreaterThan(0.4);          // niet teruggespoeld
    expect(rms(again!, Math.round(0.1 * m.rate))).toBeGreaterThan(0.1);
  });

  it('kopcontact: zachte opkomst en een pitch-dip die wegtrekt; zonder contact direct vol', async () => {
    const soft = await withBank(3); soft.setCtl('contact', 1);
    const hard = await withBank(3); hard.setCtl('contact', 0);
    soft.setIn('gate_1', 1); hard.setIn('gate_1', 1);
    const softOut = soft.render(0.3)[0]!, hardOut = hard.render(0.3)[0]!;
    const early = Math.round(0.005 * soft.rate);
    expect(peak(softOut, 0, early)).toBeLessThan(peak(hardOut, 0, early) * 0.5);
    expect(rms(softOut, Math.round(0.2 * soft.rate))).toBeGreaterThan(rms(hardOut, Math.round(0.2 * soft.rate)) * 0.7);
  });

  it('motor: meer stemmen trekken de toonhoogte iets omlaag, Load volgt de belasting', async () => {
    const hz = (signal: Float32Array, rate: number): number => {
      let crossings = 0;
      for (let i = 1; i < signal.length; i++) if (signal[i - 1]! < 0 && signal[i]! >= 0) crossings++;
      return crossings / (signal.length / rate);
    };
    const one = await withBank(3); one.setCtl('motor', 1); one.setCtl('contact', 0);
    const eight = await withBank(3); eight.setCtl('motor', 1); eight.setCtl('contact', 0);
    one.setIn('gate_1', 1);
    for (let k = 1; k <= 8; k++) eight.setIn(`gate_${k}`, 1);
    one.render(0.5); eight.render(0.5);
    const [oneOut, , , oneLoad] = one.render(1);
    const [eightOut, , , eightLoad] = eight.render(1);
    expect(hz(eightOut!, eight.rate)).toBeLessThan(hz(oneOut!, one.rate) * 0.995);
    expect(eightLoad![eightLoad!.length - 1]!).toBeGreaterThan(0.9);
    expect(oneLoad![oneLoad!.length - 1]!).toBeCloseTo(0.125, 1);
  });

  it('blijft stil zonder bank en begrensd met slijtage en alle stemmen tegelijk', async () => {
    const empty = await load('tp_mmb_tapestrip');
    empty.setIn('gate_1', 1);
    for (const output of empty.render(0.2).slice(0, 2)) expect(peak(output)).toBe(0);
    const worn = await withBank(2);
    worn.setCtl('wear', 1); worn.setCtl('level', 1); worn.setCtl('wow', 1); worn.setCtl('flutter', 1);
    for (let k = 1; k <= 8; k++) { worn.setIn(`gate_${k}`, 1); worn.setIn(`voct_${k}`, (k - 4) / 12); }
    const outputs = worn.render(0.5, (time, current) => current.setIn('press', time < 0.2 ? 1 : Number.NaN));
    for (const output of outputs) {
      expect(output.every(Number.isFinite)).toBe(true);
      expect(peak(output)).toBeLessThanOrEqual(1);
    }
    expect(rms(outputs[0]!)).toBeGreaterThan(0.05);
  });
});

describe('tp_mmb_resonator', () => {
  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_resonator'); });

  /** Eén klap in, alleen nat eruit; geeft de uitgang terug. */
  const klap = async (root: number): Promise<Float32Array> => {
    const m = await load('tp_mmb_resonator');
    m.setCtl('mix', 1); m.setCtl('decay', 0.95); m.setCtl('structure', 0);
    m.setCtl('scale', 3);                     // kwint/octaaf: weinig slijtage
    m.setCtl('root', root);
    const [o] = m.render(0.8, (t, mm) => {
      const b = mm.inBuf('in');
      for (let k = 0; k < mm.block; k++) b[k] = t === 0 && k === 0 ? 1 : 0;
    });
    return o!;
  };

  it('blijft natrillen na één klap', async () => {
    const o = await klap(0);
    expect(rms(o, Math.round(44100 * 0.4), Math.round(44100 * 0.6))).toBeGreaterThan(0.001);
  });

  it('stemt een octaaf hoger als de grondtoon 12 halve tonen stijgt', async () => {
    // Op de harmonische schaal (4) zijn de twaalf snaren boventonen van de
    // grondtoon, dus de som herhaalt zich met díe periode. Autocorrelatie
    // vindt hem; een octaaf hoger moet de periode halveren.
    const periode = async (root: number): Promise<number> => {
      const m = await load('tp_mmb_resonator');
      m.setCtl('mix', 1); m.setCtl('decay', 0.95); m.setCtl('structure', 0);
      m.setCtl('scale', 4); m.setCtl('root', root);
      const [o] = m.render(0.8, (t, mm) => {
        const b = mm.inBuf('in');
        for (let k = 0; k < mm.block; k++) b[k] = t === 0 && k === 0 ? 1 : 0;
      });
      const a = o!.slice(15000, 30000);
      let mean = 0; for (const v of a) mean += v; mean /= a.length;
      for (let i = 0; i < a.length; i++) a[i] = a[i]! - mean;
      let best = 0, bestLag = 0;
      for (let lag = 150; lag < 1500; lag++) {
        let c = 0;
        for (let i = 0; i + lag < a.length; i++) c += a[i]! * a[i + lag]!;
        if (c > best) { best = c; bestLag = lag; }
      }
      return bestLag;
    };
    // C2 = 65,4 Hz → ~674 samples; C3 → ~337.
    const laag = await periode(0), hoog = await periode(12);
    expect(laag / hoog).toBeGreaterThan(1.8);
    expect(laag / hoog).toBeLessThan(2.2);
    expect(Math.abs(laag - 44100 / 65.41)).toBeLessThan(20);
  });
});

describe('tp_mmb_cr78', () => {
  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_cr78'); });

  it('slaat elke drum aan op een stijgende gate en klinkt dan uit', async () => {
    const stil: string[] = [];
    const namen = ['Kick','Snare','Rim','Claves','Cowbell','HiHat','Cymbal','Maracas','Guiro','Bongo','Conga','Tamb'];
    for (let d = 0; d < 12; d++) {
      const m = await load('tp_mmb_cr78');
      m.setCtl('drum', d);
      const [o] = m.render(1.5, (t, mm) => mm.setIn('gate', t < 0.01 ? 1 : 0));
      const kop = peak(o!, 0, Math.round(44100 * 0.2));
      const staart = peak(o!, Math.round(44100 * 1.3));
      if (kop < 0.02) stil.push(`${namen[d]} (piek ${kop.toFixed(4)})`);
      expect(staart, namen[d]).toBeLessThan(kop * 0.1);   // hij sterft uit
    }
    expect(stil).toEqual([]);
  });

  it('zwijgt zonder aanslag', async () => {
    const m = await load('tp_mmb_cr78');
    const [o] = m.render(0.3);
    expect(peak(o!)).toBe(0);
  });

  it('slaat harder aan met accent', async () => {
    const meet = async (acc: number): Promise<number> => {
      const m = await load('tp_mmb_cr78');
      m.setIn('accent_cv', acc);
      const [o] = m.render(0.2, (t, mm) => mm.setIn('gate', t < 0.01 ? 1 : 0));
      return peak(o!);
    };
    expect(await meet(1)).toBeGreaterThan(await meet(0) * 1.3);
  });
});

describe('tp_mmb_comp', () => {
  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_comp'); });

  /** RMS van de uitgang bij een sinus met amplitude `amp`, na insteltijd. */
  const uit = async (amp: number, ctl: Record<string, number>): Promise<number> => {
    const m = await load('tp_mmb_comp');
    for (const [k, v] of Object.entries(ctl)) m.setCtl(k, v);
    let ph = 0;
    const [o] = m.render(0.5, (_t, mm) => {
      const b = mm.inBuf('in');
      for (let k = 0; k < mm.block; k++) { b[k] = amp * Math.sin(ph); ph += 2 * Math.PI * 220 / mm.rate; }
    });
    return rms(o!, Math.round(44100 * 0.3));
  };

  it('drukt harde signalen meer in dan zachte', async () => {
    const ctl = { threshold: -30, ratio: 8, drive: 0, makeup: 0 };
    const zacht = await uit(0.01, ctl), hard = await uit(0.8, ctl);
    // Ingang 38 dB uit elkaar; na een 8:1-compressor boven −30 dB veel minder.
    const inVerschil = 20 * Math.log10(0.8 / 0.01);
    const uitVerschil = 20 * Math.log10(hard / zacht);
    expect(uitVerschil).toBeLessThan(inVerschil - 20);
  });

  it('laat alles door bij ratio 1 zonder drive', async () => {
    const r = await uit(0.5, { threshold: -30, ratio: 1, drive: 0, makeup: 0 });
    expect(r).toBeCloseTo(0.5 * Math.SQRT1_2, 3);
  });
});

describe('tp_mmb_comb', () => {
  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_comb'); });

  /** Lusperiode na één klap, via autocorrelatie van de natte staart. */
  const lusperiode = async (coarse: number): Promise<number> => {
    const m = await load('tp_mmb_comb');
    m.setCtl('mix', 1); m.setCtl('feedback', 0.95); m.setCtl('coarse', coarse);
    const [o] = m.render(0.5, (t, mm) => {
      const b = mm.inBuf('in');
      for (let k = 0; k < mm.block; k++) b[k] = t === 0 && k === 0 ? 1 : 0;
    });
    const a = o!.slice(2000, 12000);
    let best = 0, bestLag = 0;
    for (let lag = 50; lag < 1500; lag++) {
      let c = 0;
      for (let i = 0; i + lag < a.length; i++) c += a[i]! * a[i + lag]!;
      if (c > best) { best = c; bestLag = lag; }
    }
    return bestLag;
  };

  it('resoneert zoals de hardware: lus = vertraging + één Teensy-blok', async () => {
    // Deze test legt hardwaregedrag vast dat ik voor een firmware-fout houd:
    // de feedback loopt door de Teensy-audiograaf en komt daardoor 128
    // samples te laat. Bij C4 is de vertraging 169 samples, de lus dus 297 —
    // 148 Hz in plaats van 262. Wordt de firmware ooit rechtgezet (een kernel
    // met een lus van één sample), dan hoort deze test mee te veranderen.
    expect(await lusperiode(0)).toBe(169 + 128);
    // Een octaaf hoger halveert alleen de vertraging, niet het blok erbij:
    // C5 = 1,911 ms → 84 samples, lus 84 + 128 = 212. De comb volgt V/Oct
    // dus niet: de toon gaat 297/212 = 1,4× omhoog in plaats van 2×.
    expect(await lusperiode(12)).toBe(84 + 128);
  });

  it('laat droog door bij mix 0', async () => {
    const m = await load('tp_mmb_comb');
    m.setCtl('mix', 0);
    m.setIn('in', 0.5);
    const [o] = m.render(0.05);
    expect(o![o!.length - 1]!).toBeCloseTo(0.5, 5);
  });
});

describe('tp_mmb_quant (firmwareklasse zelf)', () => {
  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_quant'); });

  it('klikt een ruwe CV vast op de dichtstbijzijnde noot van de schaal', async () => {
    const m = await load('tp_mmb_quant');
    m.setCtl('scale', 1); m.setCtl('root', 0); m.setCtl('glide', 0);   // majeur
    m.setIn('in', 1.56 / 12);                    // 1,56 halve toon → D (2)
    let [o] = m.render(0.05);
    expect(o![o!.length - 1]!).toBeCloseTo(2 / 12, 4);
    m.setIn('in', 4.8 / 12);                     // 4,8 → F (5), niet E
    [o] = m.render(0.05);
    expect(o![o!.length - 1]!).toBeCloseTo(5 / 12, 4);
  });

  it('vuurt een trig bij elke nootwissel', async () => {
    const m = await load('tp_mmb_quant');
    m.setCtl('scale', 0);                        // chromatisch
    const [, trig] = m.render(1.0, (t, mm) => mm.setIn('in', Math.floor(t * 5) / 12));
    let flanken = 0;
    for (let i = 1; i < trig!.length; i++) if (trig![i - 1]! < 0.5 && trig![i]! >= 0.5) flanken++;
    expect(flanken).toBeGreaterThanOrEqual(4);  // vijf noten → vier wissels (+ de eerste)
  });
});

describe('tp_mmb_reservoir (firmwareklasse zelf)', () => {
  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_reservoir'); });

  it('begint vol en loopt leeg onder belasting; de uitgang is belasting maal aanbod', async () => {
    const m = await load('tp_mmb_reservoir');
    m.setCtl('drain', 1); m.setCtl('recover', 20); m.setCtl('floor', 0); m.setCtl('curve', 1);
    const [outA, , , , level] = m.render(0.01);
    expect(level![0]!).toBeCloseTo(1, 3);
    expect(outA![0]!).toBe(0);
    m.setIn('in_a', 1);
    const after = m.render(0.5);
    const last = after[4]!.length - 1;
    expect(after[4]![last]!).toBeLessThan(0.55);
    expect(after[4]![last]!).toBeGreaterThan(0.4);
    expect(after[0]![last]!).toBeCloseTo(after[4]![last]!, 4); // belasting 1 x aanbod (floor 0, curve 1)
  });

  it('deelt de bron: vier stemmen trekken sneller leeg dan een, en herstel volgt Recover', async () => {
    const single = await load('tp_mmb_reservoir');
    const quartet = await load('tp_mmb_reservoir');
    for (const m of [single, quartet]) { m.setCtl('drain', 1); m.setCtl('recover', 20); }
    single.setIn('in_a', 0.5);
    for (const port of ['in_a', 'in_b', 'in_c', 'in_d']) quartet.setIn(port, 0.5);
    const levelSingle = single.render(0.4)[4]!, levelQuartet = quartet.render(0.4)[4]!;
    expect(levelQuartet[levelQuartet.length - 1]!).toBeLessThan(levelSingle[levelSingle.length - 1]! - 0.3);
    // Loslaten: in 2 s (Recover) ~63 % van het tekort ingelopen.
    for (const port of ['in_a', 'in_b', 'in_c', 'in_d']) quartet.setIn(port, 0);
    quartet.setCtl('recover', 2);
    const start = levelQuartet[levelQuartet.length - 1]!;
    const recovered = quartet.render(2)[4]!;
    expect(recovered[recovered.length - 1]!).toBeCloseTo(start + (1 - start) * (1 - Math.exp(-1)), 1);
  });

  it('Empty-gate heeft hysterese en Reset maakt de bron direct vol', async () => {
    const m = await load('tp_mmb_reservoir');
    m.setCtl('drain', 1); m.setCtl('recover', 20); m.setCtl('thresh', 0.3);
    m.setIn('in_a', 1);
    const [, , , , level, starve, empty] = m.render(1.2);
    const last = level!.length - 1;
    expect(empty![last]!).toBe(1);
    expect(starve![last]!).toBeCloseTo(1 - level![last]!, 5);
    // Net boven de drempel herstellen: nog steeds leeg (hysterese 0,1).
    m.setIn('in_a', 0); m.setCtl('recover', 0.5);
    const [, , , , level2, , empty2] = m.render(0.2, (time, current) => {
      if (time > 0.1) current.setIn('in_a', 0.4);
    });
    const index = level2!.findIndex((value, i) => value > 0.32 && value < 0.38 && i > 0);
    if (index >= 0) expect(empty2![index]!).toBe(1);
    m.setIn('in_a', 0);
    m.setIn('reset', 1);
    const [, , , , level3, , empty3] = m.render(0.01);
    expect(level3![level3!.length - 1]!).toBe(1);
    expect(empty3![empty3!.length - 1]!).toBe(0);
  });
});

describe('tp_mmb_chord (firmwareklasse zelf)', () => {
  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_chord'); });

  it('bouwt een majeur- en een mineurdrieklank op de grondtoon', async () => {
    const stemmen = async (chord: number): Promise<number[]> => {
      const m = await load('tp_mmb_chord');
      m.setCtl('chord', chord); m.setCtl('inv', 0); m.setCtl('spread', 0);
      m.setIn('voct', 0);
      const outs = m.render(0.01);
      return outs.map((o) => Math.round(o[o.length - 1]! * 12 * 100) / 100);
    };
    const maj = await stemmen(0), min = await stemmen(1);
    expect(maj.slice(0, 3)).toEqual([0, 4, 7]);
    expect(min.slice(0, 3)).toEqual([0, 3, 7]);
  });
});

describe('tp_mmb_grids (firmwareklasse zelf)', () => {
  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_grids'); });

  it('speelt een patroon op een externe klok', async () => {
    const m = await load('tp_mmb_grids');
    m.setCtl('extclock', 1);
    // 16e noten op 120 BPM = 8 per seconde; 10 ms hoog.
    const outs = m.render(4.0, (t, mm) => mm.setIn('clock', (t * 8) % 1 < 0.08 ? 1 : 0));
    const flanken = (a: Float32Array): number => {
      let n = 0;
      for (let i = 1; i < a.length; i++) if (a[i - 1]! < 0.5 && a[i]! >= 0.5) n++;
      return n;
    };
    const [bd, sd, hh] = outs.map(flanken);
    expect(bd).toBeGreaterThan(0);
    expect(sd).toBeGreaterThan(0);
    expect(hh).toBeGreaterThan(0);
    // Niet elke tel slaat alles: het is een patroon, geen klok-doorgifte.
    expect(bd).toBeLessThan(32);
  });

  it('loopt op zijn eigen tempo zonder externe klok, en sneller bij een hoger tempo', async () => {
    const tel = async (bpm: number): Promise<number> => {
      const m = await load('tp_mmb_grids');
      m.setCtl('extclock', 0); m.setCtl('tempo', bpm); m.setCtl('hh', 1);
      const outs = m.render(4.0);
      let n = 0;
      const hh = outs[2]!;
      for (let i = 1; i < hh.length; i++) if (hh[i - 1]! < 0.5 && hh[i]! >= 0.5) n++;
      return n;
    };
    const langzaam = await tel(60), snel = await tel(180);
    expect(langzaam).toBeGreaterThan(0);
    expect(snel).toBeGreaterThan(langzaam * 2);
  });
});

describe('tp_mmb_lfo (firmwareklasse zelf)', () => {
  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_lfo'); });

  /** Aantal opgaande nuldoorgangen — voor een sinus: aantal periodes. */
  const cycles = (a: Float32Array): number => {
    let n = 0;
    for (let i = 1; i < a.length; i++) if (a[i - 1]! < 0 && a[i]! >= 0) n++;
    return n;
  };

  it('geeft een sinus van 1 Hz op ±depth, en out_inv is het spiegelbeeld', async () => {
    const m = await load('tp_mmb_lfo');
    m.setCtl('rate', 1); m.setCtl('depth', 0.5);
    const [out, inv] = m.render(4.0);
    expect(cycles(out!)).toBeGreaterThanOrEqual(3);
    expect(cycles(out!)).toBeLessThanOrEqual(4);
    expect(peak(out!)).toBeCloseTo(0.5, 2);
    for (let i = 0; i < out!.length; i += 97) expect(inv![i]).toBeCloseTo(-out![i]!, 6);
  });

  it('bipolar uit geeft 0..depth — de toggle komt als bool binnen, zoals op de Teensy', async () => {
    // Lfo::setControl leest `bipolar` als bool of int, niet als float. Kreeg
    // hij een float, dan bleef hij bipolair en zakte dit onder nul.
    const m = await load('tp_mmb_lfo');
    m.setCtl('bipolar', 0);
    const [out] = m.render(2.0);
    let lo = Infinity, hi = -Infinity;
    for (const v of out!) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    expect(lo).toBeGreaterThanOrEqual(0);
    expect(lo).toBeLessThan(0.01);
    expect(hi).toBeGreaterThan(0.99);
  });

  it('rate_cv is exponentieel: +0,25 is één octaaf sneller', async () => {
    const m = await load('tp_mmb_lfo');
    m.setCtl('rate', 2);
    m.setIn('rate_cv', 0.25);
    const [out] = m.render(4.0);
    expect(cycles(out!)).toBeGreaterThanOrEqual(15);
    expect(cycles(out!)).toBeLessThanOrEqual(16);
  });

  it('rate_cv_amt verzwakt en keert om: 0 negeert de CV, −1 is een octaaf trager', async () => {
    const off = await load('tp_mmb_lfo');
    off.setCtl('rate', 2); off.setCtl('rate_cv_amt', 0);
    off.setIn('rate_cv', 0.25);
    const [a] = off.render(4.0);
    expect(cycles(a!)).toBeGreaterThanOrEqual(7);
    expect(cycles(a!)).toBeLessThanOrEqual(8);
    const inv = await load('tp_mmb_lfo');
    inv.setCtl('rate', 2); inv.setCtl('rate_cv_amt', -1);
    inv.setIn('rate_cv', 0.25);
    const [b] = inv.render(4.0);
    expect(cycles(b!)).toBeGreaterThanOrEqual(3);
    expect(cycles(b!)).toBeLessThanOrEqual(4);
  });

  it('een reset-flank zet de fase terug op nul', async () => {
    const m = await load('tp_mmb_lfo');
    m.setCtl('rate', 1); m.setCtl('wave', 2);           // zaagtand: fase is direct af te lezen
    m.setIn('reset', 0);
    const [out] = m.render(0.6, (t, mm) => mm.setIn('reset', t >= 0.5 ? 1 : 0));
    expect(out![499]!).toBeGreaterThan(-0.05);          // halverwege: rond 0
    expect(out![505]!).toBeLessThan(-0.95);             // na de reset: weer onderaan
  });
});

describe('tp_mmb_string (AudioSynthKarplusStrong overgeschreven)', () => {
  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_string'); });

  /** Lag met de hoogste autocorrelatie tussen `lo` en `hi`. */
  const period = (a: Float32Array, from: number, lo: number, hi: number): number => {
    let best = lo, bestR = -Infinity;
    for (let lag = lo; lag <= hi; lag++) {
      let r = 0;
      for (let i = from; i < from + 4096; i++) r += a[i]! * a[i + lag]!;
      if (r > bestR) { bestR = r; best = lag; }
    }
    return best;
  };

  const pluck = async (voct: number, level = 0.8): Promise<Float32Array> => {
    const m = await load('tp_mmb_string');
    m.setCtl('level', level);
    m.setIn('voct', voct);
    m.setIn('gate', 0);
    return m.render(1.0, (t, mm) => mm.setIn('gate', t >= 0.1 ? 1 : 0))[0]!;
  };

  it('zwijgt tot de gate opgaat, en slaat dan aan op een Teensy-blokgrens', async () => {
    const out = await pluck(0);
    expect(peak(out, 0, 4410)).toBe(0);
    let first = -1;
    for (let i = 0; i < out.length; i++) if (out[i] !== 0) { first = i; break; }
    expect(first).toBeGreaterThanOrEqual(4410);
    expect(first % 128).toBe(0);
    expect(peak(out)).toBeGreaterThan(0.3);
  });

  it('klinkt op 44100 / (len + ½): C4 = 169 samples, een octaaf hoger 84', async () => {
    const c4 = await pluck(0), c5 = await pluck(1);
    // Een halve sample valt tussen twee lags in: len of len + 1.
    expect([169, 170]).toContain(period(c4, 6000, 100, 250));
    expect([84, 85]).toContain(period(c5, 6000, 60, 120));
  });

  it('sterft uit', async () => {
    const out = await pluck(0);
    expect(rms(out, 36000, 44100)).toBeLessThan(rms(out, 5000, 13000) * 0.5);
  });

  it('gaat lager dan de oude Teensy-buffer van 536 samples (~82 Hz; fw 0.5.135: 2205)', async () => {
    const out = await pluck(-2);                        // C2 is 674 samples
    expect([674, 675]).toContain(period(out, 6000, 400, 800));
  });

  it('level 0 is stil', async () => {
    expect(peak(await pluck(0, 0))).toBe(0);
  });
});

describe('tp_mmb_echo (Teensy-graaf nagebootst)', () => {
  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_echo'); });

  /** Eén klik op t = 0, dan stilte; geeft de uitgang terug. */
  const impulse = async (time: number, fbk: number): Promise<Float32Array> => {
    const m = await load('tp_mmb_echo');
    m.setCtl('time', time); m.setCtl('feedback', fbk); m.setCtl('mix', 1);
    return m.render(1.5, (t, mm) => mm.setIn('in', t === 0 ? 1 : 0))[0]!;
  };
  const firstAbove = (a: Float32Array, from: number, thr = 0.01): number => {
    for (let i = from; i < a.length; i++) if (Math.abs(a[i]!) > thr) return i;
    return -1;
  };

  it('eerste echo op time, de tweede op 2·time + 128 (feedback één Teensy-blok later)', async () => {
    // De klik vult het eerste blok van 32; de flank ligt op sample 0.
    const out = await impulse(0.1, 0.5);
    expect(firstAbove(out, 1)).toBe(4410);
    expect(firstAbove(out, 4410 + 32)).toBe(2 * 4410 + 128);
  });

  it('elke herhaling is feedback × de vorige', async () => {
    const out = await impulse(0.1, 0.5);
    const a = peak(out, 4410, 4410 + 32), b = peak(out, 8948, 8948 + 32);
    expect(b / a).toBeCloseTo(0.5, 3);
  });

  it('time klemt op 500 ms, zoals EchoModule::kMaxDelayMs', async () => {
    const out = await impulse(2.0, 0);
    expect(firstAbove(out, 1)).toBe(22050);
  });
});

describe('tp_mmb_phaser (mmb_dsp::Phaser, gedeeld met de firmware)', () => {
  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_phaser'); });

  /** Sinus van `hz` door de phaser; rms per venster van 50 ms. */
  const sweep = async (hz: number, set: (m: Mod) => void): Promise<number[]> => {
    const m = await load('tp_mmb_phaser');
    set(m);
    const out = m.render(2.0, (t, mm) => {
      const b = mm.inBuf('in');
      for (let k = 0; k < mm.block; k++) b[k] = 0.5 * Math.sin(2 * Math.PI * hz * (t + k / mm.rate));
    })[0]!;
    const win = 2205, r: number[] = [];
    for (let i = 0; i + win <= out.length; i += win) r.push(rms(out, i, i + win));
    return r;
  };

  it('mix 0 en feedback 0 laten het droge signaal door', async () => {
    const r = await sweep(1000, (m) => { m.setCtl('mix', 0); m.setCtl('feedback', 0); });
    for (const v of r.slice(2)) expect(v).toBeCloseTo(0.5 / Math.SQRT2, 3);
  });

  it('het droge pad zit ná de feedback — mix 0 is dus niet helemaal droog (zoals de firmware)', async () => {
    // PhaserModule telt fbState·feedback op bij x en mengt daarna x met y.
    const r = await sweep(1000, (m) => { m.setCtl('mix', 0); m.setCtl('feedback', 0.9); });
    const dev = Math.max(...r.slice(2).map((v) => Math.abs(v - 0.5 / Math.SQRT2)));
    expect(dev).toBeGreaterThan(0.01);
  });

  it('de notch zwaait: het niveau van een vaste toon ademt mee met de LFO', async () => {
    const r = await sweep(1000, (m) => { m.setCtl('rate', 1); m.setCtl('depth', 1); m.setCtl('mix', 0.5); });
    const lo = Math.min(...r.slice(2)), hi = Math.max(...r.slice(2));
    expect(hi / lo).toBeGreaterThan(2);
  });

  it('rate_cv stelt de LFO in (Hz), net als de knop', async () => {
    // Met rate 0 staat de LFO stil; rate_cv 1 laat hem weer lopen.
    const stil = await sweep(1000, (m) => { m.setCtl('rate', 0); m.setCtl('depth', 1); });
    const loopt = await sweep(1000, (m) => { m.setCtl('rate', 0); m.setCtl('depth', 1); m.setIn('rate_cv', 1); });
    const spread = (r: number[]): number => Math.max(...r.slice(2)) / Math.min(...r.slice(2));
    expect(spread(stil)).toBeLessThan(1.05);
    expect(spread(loopt)).toBeGreaterThan(2);
  });
});

describe('tp_mmb_ladder (AudioFilterLadder overgeschreven)', () => {
  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_ladder'); });

  const sine = (hz: number, amp = 0.5) => (t: number, m: Mod): void => {
    const b = m.inBuf('in');
    for (let k = 0; k < m.block; k++) b[k] = amp * Math.sin(2 * Math.PI * hz * (t + k / m.rate));
  };
  const gainAt = async (hz: number): Promise<number> => {
    const m = await load('tp_mmb_ladder');
    m.setCtl('cutoff', 1000); m.setCtl('q', 0);
    const out = m.render(0.5, sine(hz))[0]!;
    return rms(out, 11025) / (0.5 / Math.SQRT2);
  };
  /** Zelfoscillatie: toonhoogte via nuldoorgangen, na een tikje. */
  const selfOsc = async (cutoff: number, set?: (m: Mod) => void): Promise<number> => {
    const m = await load('tp_mmb_ladder');
    m.setCtl('cutoff', cutoff); m.setCtl('q', 1.8);
    set?.(m);
    const out = m.render(1.0, (t, mm) => mm.setIn('in', t === 0 ? 0.5 : 0))[0]!;
    let n = 0;
    for (let i = 22050; i < 44100; i++) if (out[i - 1]! < 0 && out[i]! >= 0) n++;
    return n * 2;                                        // halve seconde → Hz
  };

  it('is een laagdoorlaat van 24 dB/oct', async () => {
    const laag = await gainAt(100), hoog = await gainAt(8000);
    // passbandGain 0,5 is de standaard: de doorlaat staat op −6 dB.
    expect(laag).toBeGreaterThan(0.4);
    expect(hoog).toBeLessThan(0.01);
  });

  it('oscilleert zelf bij Q 1,8, rond de cutoff', async () => {
    const f = await selfOsc(1000);
    expect(f).toBeGreaterThan(700);
    expect(f).toBeLessThan(1300);
  });

  it('cv × cv_amt is octaven: cv 0,5 bij 2 oct is één octaaf hoger', async () => {
    const f0 = await selfOsc(500), f1 = await selfOsc(500, (m) => m.setIn('cv', 0.5));
    expect(f1 / f0).toBeGreaterThan(1.85);
    expect(f1 / f0).toBeLessThan(2.15);
  });
});

describe('tp_mmb_octa_vcf (AudioFilterStateVariable overgeschreven)', () => {
  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_octa_vcf'); });

  /** Versterking van cel `cell` voor een sinus van `hz` (0,5 amplitude). */
  const gain = async (hz: number, set?: (m: Mod) => void, cell = 1): Promise<number> => {
    const m = await load('tp_mmb_octa_vcf');
    set?.(m);
    const out = m.render(0.5, (t, mm) => {
      const b = mm.inBuf(`in_${cell}`);
      for (let k = 0; k < mm.block; k++) b[k] = 0.5 * Math.sin(2 * Math.PI * hz * (t + k / mm.rate));
    })[cell - 1]!;
    return rms(out, 11025) / (0.5 / Math.SQRT2);
  };

  it('LP (type 0) laat laag door en dempt hoog met 12 dB/oct', async () => {
    expect(await gain(100)).toBeGreaterThan(0.9);
    const g4 = await gain(6400), g8 = await gain(12800);
    expect(g4).toBeLessThan(0.05);
    expect(g4 / g8).toBeGreaterThan(3);                  // ~4× per octaaf
  });

  it('HP (type 2) doet het omgekeerde', async () => {
    const hp = (m: Mod): void => m.setCtl('type', 2);
    expect(await gain(100, hp)).toBeLessThan(0.05);
    expect(await gain(8000, hp)).toBeGreaterThan(0.9);
  });

  it('cv_N × cv_amt is octaven, bovenop de gedeelde cv', async () => {
    // Twee octaven boven de cutoff: 12 dB/oct → een octaaf opschuiven ≈ 4×.
    const zonder = await gain(3200);
    const cel = await gain(3200, (m) => m.setIn('cv_1', 0.5));          // +1 oct
    const beide = await gain(3200, (m) => { m.setIn('cv_1', 0.25); m.setIn('cv', 0.25); });
    expect(cel / zonder).toBeGreaterThan(3);
    expect(beide / cel).toBeCloseTo(1, 1);
  });

  it('een cel zonder audiokabel zwijgt, de andere cellen spelen', async () => {
    const m = await load('tp_mmb_octa_vcf');
    const outs = m.render(0.2, (t, mm) => {
      const b = mm.inBuf('in_3');
      for (let k = 0; k < mm.block; k++) b[k] = 0.5 * Math.sin(2 * Math.PI * 200 * (t + k / mm.rate));
    });
    expect(peak(outs[2]!)).toBeGreaterThan(0.3);
    expect(peak(outs[0]!)).toBe(0);
  });
});

/** Frequentie via opgaande nuldoorgangen over een seconde signaal. */
const hzOf = (a: Float32Array, rate: number): number => {
  let first = -1, last = -1, n = 0;
  for (let i = 1; i < a.length; i++) if (a[i - 1]! < 0 && a[i]! >= 0) { if (first < 0) first = i; last = i; n++; }
  return n > 1 ? (n - 1) * rate / (last - first) : 0;
};

describe('tp_mmb_octa_vco (AudioSynthWaveform overgeschreven)', () => {
  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_octa_vco'); });

  it('staat op C4 bij 0 V, en V/Oct per cel', async () => {
    const m = await load('tp_mmb_octa_vco');
    m.setCtl('wave', 0);
    m.setIn('voct_2', 1); m.setIn('voct_3', -1);
    const outs = m.render(1.0);
    expect(hzOf(outs[0]!, m.rate)).toBeCloseTo(261.63, 0);
    expect(hzOf(outs[1]!, m.rate)).toBeCloseTo(523.25, 0);
    expect(hzOf(outs[2]!, m.rate)).toBeCloseTo(130.81, 0);
  });

  it('sinuspiek volgt level (magnitude = level · 65536)', async () => {
    const m = await load('tp_mmb_octa_vco');
    m.setCtl('wave', 0); m.setCtl('level', 0.5);
    expect(peak(m.render(0.2)[0]!)).toBeCloseTo(0.5, 2);
  });

  it('detune spreidt de cellen symmetrisch: cel 1 laagst, cel 8 hoogst', async () => {
    const m = await load('tp_mmb_octa_vco');
    m.setCtl('wave', 0); m.setCtl('detune', 50);
    const outs = m.render(1.0);
    const f1 = hzOf(outs[0]!, m.rate), f8 = hzOf(outs[7]!, m.rate);
    expect(1200 * Math.log2(f8 / f1)).toBeCloseTo(50, 0);
  });

  it('alle vier de golfvormen klinken', async () => {
    for (const w of [0, 1, 2, 3]) {
      const m = await load('tp_mmb_octa_vco');
      m.setCtl('wave', w);
      expect(peak(m.render(0.1)[0]!), `wave ${w}`).toBeGreaterThan(0.3);
    }
  });
});

describe('tp_mmb_wt_vco (AudioSynthWaveform arbitrary + fillBank)', () => {
  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_wt_vco'); });

  it('staat op C4 bij 0 V en volgt V/Oct', async () => {
    const m = await load('tp_mmb_wt_vco');
    m.setCtl('bank', 2);                                  // driehoek: schone nuldoorgangen
    expect(hzOf(m.render(1.0)[0]!, m.rate)).toBeCloseTo(261.63, 0);
    m.setIn('voct', 1);
    expect(hzOf(m.render(1.0)[0]!, m.rate)).toBeCloseTo(523.25, 0);
  });

  it('elke bank geeft een andere golfvorm op dezelfde piek', async () => {
    const vormen: Float32Array[] = [];
    for (let b = 0; b < 6; b++) {
      const m = await load('tp_mmb_wt_vco');
      m.setCtl('bank', b);
      const out = m.render(0.1)[0]!;
      expect(peak(out), `bank ${b}`).toBeGreaterThan(0.75);
      vormen.push(out);
    }
    for (let b = 1; b < 6; b++) expect(rms(vormen[b]!), `bank ${b}`).not.toBeCloseTo(rms(vormen[0]!), 3);
  });
});

describe('tp_mmb_draw_vco (getekende golf via blob-slot 0)', () => {
  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_draw_vco'); });

  /** Zoals mmb-worklet.js 'blob' afhandelt. */
  const blob = (m: Mod, data: Int16Array): void => {
    const p = m.ex.mmb_blob_ptr(0, data.byteLength);
    expect(p).not.toBe(0);
    new Uint8Array(m.ex.memory.buffer).set(new Uint8Array(data.buffer), p);
    m.ex.mmb_blob_commit(0, data.length, 44100, 1);
  };

  it('speelt een driehoek op C4 zolang er niets getekend is', async () => {
    const m = await load('tp_mmb_draw_vco');
    const out = m.render(1.0)[0]!;
    expect(hzOf(out, m.rate)).toBeCloseTo(261.63, 0);
    // Driehoek: rms = piek / √3.
    expect(rms(out) / peak(out)).toBeCloseTo(1 / Math.sqrt(3), 1);
  });

  it('neemt een tekening over, geresampled naar 256 punten', async () => {
    const m = await load('tp_mmb_draw_vco');
    // Blokgolf van 64 punten: rms = piek.
    blob(m, Int16Array.from({ length: 64 }, (_, i) => (i < 32 ? 32767 : -32767)));
    const out = m.render(0.5)[0]!;
    expect(rms(out, 2205) / peak(out)).toBeGreaterThan(0.95);
    expect(hzOf(out, m.rate)).toBeCloseTo(261.63, 0);
  });
});

describe('tp_mmb_noise (mmb_dsp::Noise, gedeeld met de firmware)', () => {
  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_noise'); });

  /** Verhouding hoog/laag: energie van het verschilsignaal t.o.v. het signaal. */
  const tilt = async (color: number): Promise<{ r: number; diff: number }> => {
    const m = await load('tp_mmb_noise');
    m.setCtl('color', color); m.setCtl('level', 1);
    const out = m.render(1.0)[0]!;
    const d = new Float32Array(out.length - 1);
    for (let i = 1; i < out.length; i++) d[i - 1] = out[i]! - out[i - 1]!;
    return { r: rms(out), diff: rms(d) / rms(out) };
  };

  it('wit, roze en bruin worden steeds donkerder', async () => {
    const w = await tilt(0), p = await tilt(1), b = await tilt(2);
    // Wit: verschil-rms ≈ √2 × rms. Hoe donkerder, hoe kleiner.
    expect(w.diff).toBeCloseTo(Math.SQRT2, 1);
    expect(p.diff).toBeLessThan(w.diff * 0.8);
    expect(b.diff).toBeLessThan(p.diff * 0.5);
    for (const x of [w, p, b]) expect(x.r).toBeGreaterThan(0.1);
  });

  it('level schaalt, en de reeks is deterministisch (zelfde seed als de firmware)', async () => {
    const a = await load('tp_mmb_noise'), b = await load('tp_mmb_noise');
    a.setCtl('level', 0.5); b.setCtl('level', 1);
    const ya = a.render(0.1)[0]!, yb = b.render(0.1)[0]!;
    for (let i = 0; i < ya.length; i += 101) expect(ya[i]!).toBeCloseTo(yb[i]! * 0.5, 6);
  });
});

// ── Stap 6, fase A: de modules achter de noot-dispatcher ─────────────────────

describe('tp_mmb_vco (VcoModule, AudioSynthWaveform)', () => {
  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_vco'); });

  it('zaagtand op C4, amplitude 0,9 — zoals de constructor', async () => {
    const m = await load('tp_mmb_vco');
    const out = m.render(1.0)[0]!;
    expect(hzOf(out, m.rate)).toBeCloseTo(261.63, 0);
    expect(peak(out)).toBeCloseTo(0.9, 2);
  });

  it('coarse herstemt meteen, ook tijdens een klinkende noot', async () => {
    // Tot 2026-09-30 wachtten firmware én wrapper op de volgende voct-schrijf
    // (review-bevinding 5); nu herberekenen beide direct.
    const m = await load('tp_mmb_vco');
    m.setCtl('wave', 0);
    m.setIn('voct', 0);
    m.render(0.05);
    m.setCtl('coarse', 12);
    expect(hzOf(m.render(1.0)[0]!, m.rate)).toBeCloseTo(523.3, 0);
    m.setCtl('fine', -1200);                                            // een octaaf terug, in centen
    expect(hzOf(m.render(1.0)[0]!, m.rate)).toBeCloseTo(261.63, 0);
  });
});

describe('tp_mmb_fm_vco (AudioSynthWaveformModulated)', () => {
  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_fm_vco'); });

  it('fm × fm_amt is octaven: +0,25 bij 4 oct is één octaaf hoger', async () => {
    const m = await load('tp_mmb_fm_vco');
    expect(hzOf(m.render(1.0)[0]!, m.rate)).toBeCloseTo(261.63, 0);
    m.setCtl('fm_amt', 4);
    m.setIn('fm', 0.25);
    expect(hzOf(m.render(1.0)[0]!, m.rate)).toBeCloseTo(523.25, -1);
  });
});

describe('tp_mmb_vca (AudioEffectMultiply + DC-proxy)', () => {
  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_vca'); });

  const feed = (t: number, mm: Mod): void => {
    const b = mm.inBuf('in');
    for (let k = 0; k < mm.block; k++) b[k] = 0.8 * Math.sin(2 * Math.PI * 220 * (t + k / mm.rate));
  };

  it('is dicht zonder CV-kabel bij gain 0; gain opent hem (sinds fw 0.5.108, wasmVca.test.ts)', async () => {
    const m = await load('tp_mmb_vca');
    m.setCtl('gain', 0);
    expect(peak(m.render(0.2, feed)[0]!)).toBe(0);
    m.setCtl('gain', 1);
    expect(peak(m.render(0.2, feed)[0]!, 441)).toBeCloseTo(0.8, 2);
  });

  it('cv is de versterking, met 2 ms slew', async () => {
    const m = await load('tp_mmb_vca');
    m.setIn('cv', 0.5);
    const out = m.render(0.2, feed)[0]!;
    expect(peak(out, 441)).toBeCloseTo(0.4, 2);
    expect(peak(out, 0, 20)).toBeLessThan(0.4 * 0.5);                   // nog aan het opengaan
  });
});

describe('tp_mmb_ahdsr (mb::runtime::Ahdsr zelf)', () => {
  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_ahdsr'); });

  it('een vastgehouden gate slaat één keer aan en blijft op sustain', async () => {
    const m = await load('tp_mmb_ahdsr');
    m.setCtl('attack', 10); m.setCtl('decay', 50); m.setCtl('sustain', 0.5); m.setCtl('release', 100);
    m.setIn('gate', 1);
    const [env] = m.render(0.5);
    expect(peak(env!, 0, 20)).toBeGreaterThan(0.95);                   // attack gehaald
    // Zou elke tick de gate opnieuw geschreven worden, dan sloeg hij telkens
    // opnieuw aan en haalde hij sustain nooit.
    expect(env![400]!).toBeCloseTo(0.5, 2);
  });

  it('loslaten zet de release in', async () => {
    const m = await load('tp_mmb_ahdsr');
    m.setCtl('release', 100);
    const [env] = m.render(1.0, (t, mm) => mm.setIn('gate', t < 0.5 ? 1 : 0));
    expect(env![499]!).toBeGreaterThan(0.6);
    expect(env![700]!).toBe(0);
  });

  it('loop komt als bool binnen — en loopt één keer, dan hangt hij op sustain (zoals de firmware)', async () => {
    // Ahdsr::advancePhase: Release → Attack bij loop, maar Decay → Sustain
    // wacht op een dalende gate die niet meer komt. Het paneel belooft een
    // quasi-LFO; de hardware doet dit (zie de Teensy-todo).
    const m = await load('tp_mmb_ahdsr');
    m.setCtl('attack', 20); m.setCtl('decay', 20); m.setCtl('sustain', 0.5); m.setCtl('release', 20); m.setCtl('loop', 1);
    const [env] = m.render(1.0, (t, mm) => mm.setIn('gate', t < 0.01 ? 1 : 0));
    expect(peak(env!, 20, 100)).toBeGreaterThan(0.95);                // de lus sloeg opnieuw aan
    expect(env![900]!).toBeCloseTo(0.5, 3);                              // en blijft op sustain
    // Zonder loop (bool genegeerd) was hij na de release op 0 gebleven.
  });
});

describe('tp_mmb_cvmath (mb::runtime::CvMath zelf)', () => {
  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_cvmath'); });

  it('som: a·ga + b·gb + c·gc + offset; product: (a·ga)·(b·gb)', async () => {
    const m = await load('tp_mmb_cvmath');
    m.setCtl('gain_a', 0.5); m.setCtl('offset', 0.1);
    m.setIn('a', 0.8); m.setIn('b', 0.2); m.setIn('c', -0.1);
    expect(m.render(0.01)[0]![5]).toBeCloseTo(0.4 + 0.2 - 0.1 + 0.1, 5);
    m.setCtl('mode', 1);
    expect(m.render(0.01)[0]![5]).toBeCloseTo(0.4 * 0.2, 2);
  });
});

describe('tp_mmb_seq8 (mb::runtime::Seq16 zelf)', () => {
  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_seq8'); });

  it('loopt op rate, zet de stap-cv en meldt de stap via telemetrie', async () => {
    const m = await load('tp_mmb_seq8');
    m.setCtl('rate', 4); m.setCtl('length', 4); m.setCtl('s2', 12);
    const [cv, gate] = m.render(2.0);
    let flanken = 0;
    for (let i = 1; i < gate!.length; i++) if (gate![i - 1]! < 0.5 && gate![i]! >= 0.5) flanken++;
    expect(flanken).toBeGreaterThanOrEqual(7);
    expect(flanken).toBeLessThanOrEqual(8);
    expect(Math.max(...cv!)).toBeCloseTo(1, 5);                            // s2 = +12 = +1 V
    expect(m.ex.mmb_telemetry()).toBeGreaterThanOrEqual(0);
    expect(m.ex.mmb_telemetry()).toBeLessThan(4);
  });
});

describe('tp_mmb_midiin (MidiInModule zelf)', () => {
  const idx = (m: Mod, id: string): number => m.outputs.indexOf(id);

  it('heeft de catalogus-poorten plus pitchK/gateK/velK per stem', async () => {
    const m = await load('tp_mmb_midiin');
    for (const id of ['pitch', 'gate', 'vel', 'press', 'rel', 'cv_mod', 'cv_bend', 'cv_cc1', 'cv_cc2', 'pitch16', 'gate16', 'vel16', 'press16', 'rel16'])
      expect(m.outputs).toContain(id);
    const t = project.moduleTypes.find((x) => x.id === 'tp_mmb_midiin')!;
    // `a4` (stemtoon) doet de engine zelf (sim/tuning.ts: offset op elke
    // pitch-kabel); de wasm krijgt die control bewust niet.
    const echte = t.controls.filter((c) => !['led', 'display'].includes(String((c as { kind?: string }).kind)) && c.id !== 'a4');
    for (const c of echte) expect(m.controls, c.id).toContain(c.id);
    expect(m.controls).toContain('voiceCount');
  });

  it('mono: noot 72 geeft pitch +1 V en gate; loslaten sluit', async () => {
    const m = await load('tp_mmb_midiin');
    m.ex.mmb_midi(0x90, 72, 100);
    let o = m.render(0.01);
    expect(o[idx(m, 'pitch')]![5]).toBeCloseTo(1, 5);
    expect(o[idx(m, 'gate')]![5]).toBe(1);
    expect(o[idx(m, 'vel')]![5]).toBeCloseTo(100 / 127, 5);
    m.ex.mmb_midi(0x80, 72, 0);
    o = m.render(0.01);
    expect(o[idx(m, 'gate')]![5]).toBe(0);
  });

  it('poly: drie noten landen op drie stemmen', async () => {
    const m = await load('tp_mmb_midiin');
    m.setCtl('voiceCount', 4);
    for (const n of [60, 64, 67]) m.ex.mmb_midi(0x90, n, 90);
    const o = m.render(0.01);
    const toonhoogtes = [1, 2, 3].map((k) => Math.round(o[idx(m, `pitch${k}`)]![5]! * 12)).sort((a, b) => a - b);
    expect(toonhoogtes).toEqual([0, 4, 7]);
    for (const k of [1, 2, 3]) expect(o[idx(m, `gate${k}`)]![5]).toBe(1);
    expect(o[idx(m, 'gate4')]![5]).toBe(0);
  });

  it('pitch-bend en mod-wiel komen op cv_bend en cv_mod', async () => {
    const m = await load('tp_mmb_midiin');
    m.ex.mmb_midi(0xE0, 0, 127);                                       // bijna maximaal omhoog
    m.ex.mmb_midi(0xB0, 1, 127);
    const o = m.render(0.01);
    expect(o[idx(m, 'cv_bend')]![5]).toBeCloseTo(2 / 12, 2);          // bendRange 2
    expect(o[idx(m, 'cv_mod')]![5]).toBeCloseTo(1, 5);
  });

  it('aftertouch op press/pressK, release-velocity op rel/relK', async () => {
    const m = await load('tp_mmb_midiin');
    m.setCtl('voiceCount', 2);
    m.ex.mmb_midi(0x90, 60, 100);
    m.ex.mmb_midi(0x90, 64, 100);
    m.ex.mmb_midi(0xD0, 127, 0);                                       // channel pressure: alle stemmen
    let o = m.render(0.01);
    expect(o[idx(m, 'press1')]![5]).toBeCloseTo(1, 5);
    expect(o[idx(m, 'press2')]![5]).toBeCloseTo(1, 5);
    expect(o[idx(m, 'press')]![5]).toBeCloseTo(1, 5);
    m.ex.mmb_midi(0xA0, 64, 0);                                        // poly: alleen stem 2
    o = m.render(0.01);
    expect(o[idx(m, 'press1')]![5]).toBeCloseTo(1, 5);
    expect(o[idx(m, 'press2')]![5]).toBeCloseTo(0, 5);
    m.ex.mmb_midi(0x80, 60, 100);                                      // note-off met release-velocity
    m.ex.mmb_midi(0x80, 64, 0);                                        // niet gemeld → 64
    o = m.render(0.01);
    expect(o[idx(m, 'rel1')]![5]).toBeCloseTo(100 / 127, 5);
    expect(o[idx(m, 'rel2')]![5]).toBeCloseTo(64 / 127, 5);
  });

  it('bendPitch vouwt de bend in pitch en pitchK; uit = alleen op cv_bend', async () => {
    const m = await load('tp_mmb_midiin');
    m.setCtl('voiceCount', 2);
    m.ex.mmb_midi(0x90, 60, 100);
    m.ex.mmb_midi(0x90, 72, 100);
    m.ex.mmb_midi(0xE0, 0, 127);
    let o = m.render(0.01);
    expect(o[idx(m, 'pitch')]![5]).toBeCloseTo(0, 5);
    expect(o[idx(m, 'pitch2')]![5]).toBeCloseTo(1, 5);
    m.setCtl('bendPitch', 1);
    m.setCtl('bendRange', 12);
    o = m.render(0.01);
    // 0xE0 0 127 = 16256/8192 → 0,984 V bij 12 st: net geen hele octaaf.
    expect(o[idx(m, 'pitch')]![5]).toBeCloseTo(0.984, 2);               // 60 + bend
    expect(o[idx(m, 'pitch2')]![5]).toBeCloseTo(1.984, 2);
    expect(o[idx(m, 'cv_bend')]![5]).toBeCloseTo(0.984, 2);             // cv_bend blijft ook
  });
});

describe('tp_mmb_sid', () => {
  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_sid'); });

  /** Stijgende nuldoorgangen per seconde over [from, to). */
  const hz = (a: Float32Array, rate: number, from: number, to: number): number => {
    let n = 0;
    for (let i = from + 1; i < to; i++) if (a[i - 1]! < 0 && a[i]! >= 0) n++;
    return n * rate / (to - from);
  };

  it('saw op V/oct 0 speelt C4 (261,6 Hz), en release dooft uit', async () => {
    const m = await load('tp_mmb_sid');
    m.setCtl('pulse', 0); m.setCtl('saw', 1); m.setCtl('attack', 0); m.setCtl('sustain', 15); m.setCtl('release', 0);
    const [out] = m.render(1.2, (t, mm) => { mm.setIn('voct_1', 0); mm.setIn('gate_1', t < 0.8 ? 1 : 0); });
    const f = hz(out!, m.rate, Math.round(m.rate * 0.1), Math.round(m.rate * 0.7));
    expect(f).toBeGreaterThan(259);
    expect(f).toBeLessThan(264);
    expect(rms(out!, Math.round(m.rate * 0.2), Math.round(m.rate * 0.7))).toBeGreaterThan(0.1);
    // Release 0 = ~6 ms: 100 ms na de gate is hij stil.
    expect(peak(out!, Math.round(m.rate * 0.9))).toBeLessThan(0.01);
  });

  it('drie cellen klinken tegelijk (akkoord)', async () => {
    const m = await load('tp_mmb_sid');
    m.setCtl('pulse', 0); m.setCtl('tri', 1); m.setCtl('sustain', 15);
    const [one] = m.render(0.5, (_t, mm) => { mm.setIn('voct_1', 0); mm.setIn('gate_1', 1); });
    const m3 = await load('tp_mmb_sid');
    m3.setCtl('pulse', 0); m3.setCtl('tri', 1); m3.setCtl('sustain', 15);
    const [three] = m3.render(0.5, (_t, mm) => {
      mm.setIn('voct_1', 0); mm.setIn('voct_2', 4 / 12); mm.setIn('voct_3', 7 / 12);
      mm.setIn('gate_1', 1); mm.setIn('gate_2', 1); mm.setIn('gate_3', 1);
    });
    const from = Math.round(m.rate * 0.1);
    expect(rms(three!, from)).toBeGreaterThan(1.4 * rms(one!, from));
  });
});

describe('tp_mmb_sid filter', () => {
  it('lowpass dooft de boventonen, EXT IN gaat door het filter', async () => {
    const run = async (ctl: Record<string, number>, feed: (t: number, m: Mod) => void): Promise<Float32Array> => {
      const m = await load('tp_mmb_sid');
      for (const [id, v] of Object.entries({ pulse: 0, saw: 1, sustain: 15, ...ctl })) m.setCtl(id, v);
      return m.render(0.5, feed)[0]!;
    };
    const note = (_t: number, mm: Mod): void => { mm.setIn('voct_1', -1); mm.setIn('gate_1', 1); };
    const dry = await run({ filt: 0 }, note);
    const lp = await run({ filt: 1, lp: 1, cutoff: 60, res: 0 }, note);       // ~380 Hz
    const from = 4410;
    // Saw op C3 (130,8 Hz): de 10e harmonische (1308 Hz) zakt ver weg.
    const h = (x: Float32Array, f: number): number => {
      let re = 0, im = 0;
      for (let i = from; i < x.length; i++) { const w = 2 * Math.PI * f * i / 44100; re += x[i]! * Math.cos(w); im += x[i]! * Math.sin(w); }
      return Math.hypot(re, im) / (x.length - from);
    };
    expect(h(lp, 1308) / h(dry, 1308)).toBeLessThan(0.1);
    expect(h(lp, 130.8) / h(dry, 130.8)).toBeGreaterThan(0.6);
    // EXT IN (2 kHz) door een lowpass op ~380 Hz: flink zachter dan met de cutoff open.
    const ext = (t: number, mm: Mod): void => {
      const b = mm.inBuf('ext_in');
      for (let k = 0; k < mm.block; k++) b[k] = 0.5 * Math.sin(2 * Math.PI * 2000 * (t + k / mm.rate));
    };
    const shut = await run({ lp: 1, cutoff: 60 }, ext);
    const open = await run({ lp: 1, cutoff: 2047 }, ext);
    expect(rms(shut, from)).toBeLessThan(0.2 * rms(open, from));
  });
});

describe('tp_mmb_sid3', () => {
  it('draagt de namen van de catalogus', async () => { await expectMatchesCatalog('tp_mmb_sid3'); });

  it('Stack: één noot laat drie stemmen klinken (C4, G4, C3); Split: alleen stem 1', async () => {
    const tone = (x: Float32Array, f: number, from: number): number => {
      let re = 0, im = 0;
      for (let i = from; i < x.length; i++) { const w = 2 * Math.PI * f * i / 44100; re += x[i]! * Math.cos(w); im += x[i]! * Math.sin(w); }
      return Math.hypot(re, im) / (x.length - from);
    };
    const run = async (stack: number): Promise<Float32Array> => {
      const m = await load('tp_mmb_sid3');
      const ctl: Record<string, number> = { stack, model: 1, sustain_1: 15, sustain_2: 15, sustain_3: 15,
        pulse_1: 0, tri_1: 1, saw_2: 0, tri_2: 1, fine_2: 0, coarse_2: 7, coarse_3: -12 };
      for (const [id, v] of Object.entries(ctl)) m.setCtl(id, v);
      return m.render(0.5, (_t, mm) => { mm.setIn('voct_1', 0); mm.setIn('gate_1', 1); })[0]!;
    };
    const st = await run(1), sp = await run(0);
    expect(tone(st, 392.0, 4410)).toBeGreaterThan(0.05);
    expect(tone(st, 130.81, 4410)).toBeGreaterThan(0.05);
    expect(tone(sp, 261.63, 4410)).toBeGreaterThan(0.05);
    expect(tone(sp, 392.0, 4410)).toBeLessThan(0.005);
  });
});

describe('tp_mmb_sid chips en stereo', () => {
  it('cel 4 klinkt pas met SIDs = 2; Spread zet chip 2 rechts; S2 is chip 2 apart', async () => {
    const run = async (chips: number): Promise<Float32Array[]> => {
      const m = await load('tp_mmb_sid');
      for (const [id, v] of Object.entries({ pulse: 0, tri: 1, sustain: 15, model: 1, chips, spread: 1 })) m.setCtl(id, v);
      return m.render(0.5, (_t, mm) => { mm.setIn('voct_4', 0); mm.setIn('gate_4', 1); });
    };
    const idx = (id: string) => ['out', 'out_l', 'out_r', 'sid_1', 'sid_2', 'sid_3', 'sid_4'].indexOf(id);
    const one = await run(1), two = await run(2);
    const from = 4410;
    expect(rms(one[idx('out')]!, from)).toBeLessThan(0.001);
    expect(rms(two[idx('sid_2')]!, from)).toBeGreaterThan(0.1);
    expect(rms(two[idx('out_r')]!, from)).toBeGreaterThan(0.05);
    expect(rms(two[idx('out_l')]!, from)).toBeLessThan(0.01 * rms(two[idx('out_r')]!, from));
  });
});

describe('tp_mmb_sid EXT per chip', () => {
  it('Ext 2 gaat door chip 2 en komt alleen op S2 uit', async () => {
    const m = await load('tp_mmb_sid');
    for (const [id, v] of Object.entries({ chips: 2, model: 1, cutoff: 2047 })) m.setCtl(id, v);
    const outs = m.render(0.5, (t, mm) => {
      const b = mm.inBuf('ext_2');
      for (let k = 0; k < mm.block; k++) b[k] = 0.5 * Math.sin(2 * Math.PI * 1000 * (t + k / mm.rate));
    });
    const idx = (id: string) => ['out', 'out_l', 'out_r', 'sid_1', 'sid_2', 'sid_3', 'sid_4'].indexOf(id);
    expect(rms(outs[idx('sid_2')]!, 4410)).toBeGreaterThan(0.03);
    expect(rms(outs[idx('sid_1')]!, 4410)).toBeLessThan(1e-4);
  });
});
