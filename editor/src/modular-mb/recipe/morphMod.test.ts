import { describe, it, expect } from 'vitest';
import { emptyModularProject, type ControlValue, type ModularProject } from '../types';
import { seedInternals } from '../seedModules';
import { buildRecipe } from './compile';
import { mergeRacks } from './optimize';
import { addBusFx } from './edits';
import { morphDescriptor, upsertMorph } from './morph';
import { MorphModRunner, applyMidi, defaultMod, effectiveT, idleMidi, morphFrame, sourceValue, type MorphEngine, type MorphMod } from './morphMod';

/** A en B op één rack; B heeft een effect op de bus en een andere cutoff. */
function ab(): { p: ModularProject; a: string; b: string; vcf: string } {
  let p = buildRecipe(seedInternals(emptyModularProject()), { voices: 1, source: 'vco' });
  const a = p.activePatchId!;
  p = buildRecipe(p, { voices: 1, source: 'vco' });
  const b = p.activePatchId!;
  const racks = p.racks.filter((r) => r.kind !== 'internal' && r.slots.length > 0);
  p = mergeRacks(p, racks[0]!.id, racks[1]!.id).project;
  p = addBusFx(p, b, 'diode').project;
  const vcf = p.modules.find((m) => /vcf|filter|ladder/i.test(m.typeId) && p.patches.find((x) => x.id === a)!.rackIds.some((r) => p.racks.find((k) => k.id === r)!.slots.some((s) => s === m.id || (s as { moduleId?: string }).moduleId === m.id)))!.id;
  const set = (id: string, v: number): void => {
    p = { ...p, patches: p.patches.map((x) => (x.id === id ? { ...x, controlState: { ...x.controlState, [vcf]: { ...(x.controlState[vcf] ?? {}), cutoff: v } } } : x)) };
  };
  set(a, 200); set(b, 3200);
  return { p, a, b, vcf };
}

function fake(): MorphEngine & { weights: Map<string, number>; controls: Map<string, ControlValue>; live: Map<string, ControlValue>; send: (s: number, d1: number, d2: number) => void } {
  const taps = new Set<(s: number, d1: number, d2: number) => void>();
  const weights = new Map<string, number>(), controls = new Map<string, ControlValue>(), live = new Map<string, ControlValue>();
  return {
    weights, controls, live,
    setCableWeight: (id, w) => { weights.set(id, w); return true; },
    updateControl: (m, c, v) => { controls.set(`${m}/${c}`, v); return true; },
    showLive: (m, c, v) => { if (v === undefined) live.delete(`${m}/${c}`); else live.set(`${m}/${c}`, v); },
    onMidi: (fn) => { taps.add(fn); return () => { taps.delete(fn); }; },
    send: (s, d1, d2) => { for (const t of taps) t(s, d1, d2); },
  };
}

const withMod = (p: ModularProject, id: string, mod: MorphMod | undefined): ModularProject =>
  ({ ...p, patches: p.patches.map((x) => (x.id === id && x.morph ? { ...x, morph: { a: x.morph.a, b: x.morph.b, t: x.morph.t, ...(mod ? { mod } : {}) } } : x)) });

describe('morph moduleren', () => {
  it('rekent de werkelijke stand en de bronnen', () => {
    expect(effectiveT(0, 1, 0.25)).toBe(0.25);
    expect(effectiveT(0.5, 0.5, -1)).toBe(0);
    expect(effectiveT(0.8, 1, 1)).toBe(1);
    expect(effectiveT(0.5, -1, 0.25)).toBe(0.25);
    let s = idleMidi();
    s = applyMidi(s, 0xB0, 1, 127); expect(s.mod).toBe(1);
    s = applyMidi(s, 0xB3, 7, 100); expect(s.mod).toBe(1);          // andere CC telt niet
    s = applyMidi(s, 0xD0, 64, 0); expect(s.at).toBeCloseTo(64 / 127);
    s = applyMidi(s, 0xA0, 60, 127); expect(s.at).toBe(1);
    s = applyMidi(s, 0xE0, 0, 64); expect(s.bend).toBe(0);
    s = applyMidi(s, 0xE0, 127, 127); expect(s.bend).toBe(1);
    s = applyMidi(s, 0xE0, 0, 0); expect(s.bend).toBe(-1);
    expect(sourceValue(defaultMod('modwheel'), s, 0)).toBe(1);
    expect(sourceValue(defaultMod('bend'), s, 0)).toBe(-1);
    expect(sourceValue({ source: 'lfo', depth: 1, rate: 1 }, s, 0.25)).toBeCloseTo(1);
    expect(sourceValue(defaultMod('none'), s, 0)).toBe(0);
  });

  it('het mod wheel beweegt gewichten en knoppen op de engine, niet in de patch', () => {
    const { p: p0, a, b, vcf } = ab();
    let p = upsertMorph(p0, a, b, 0);
    const mp = () => p.patches.find((x) => x.morph)!;
    p = withMod(p, mp().id, defaultMod('modwheel'));
    const e = fake(), r = new MorphModRunner(() => 0);
    r.sync(e, p, mp());
    expect(r.current()).toBe(0);
    expect(e.weights.size).toBe(0);                       // wiel op 0: niets gezet
    const before = JSON.stringify(mp());
    e.send(0xB0, 1, 127); r.tick();
    expect(r.current()).toBe(1);
    const f1 = morphFrame(p, morphDescriptor(p, a, b), 1);
    expect(f1.weights.size).toBeGreaterThan(0);
    for (const [id, w] of f1.weights) expect(e.weights.get(id)).toBe(w);
    expect(e.controls.get(`${vcf}/cutoff`)).toBe(3200);
    expect(e.live.get(`${vcf}/cutoff`)).toBe(3200);      // de knop draait mee
    expect(JSON.stringify(mp())).toBe(before);            // de patch is niet aangeraakt
    // Half: tussen A en B, in het taperdomein (dus niet het gemiddelde 1700).
    e.send(0xB0, 1, 64); r.tick();
    const c = Number(e.controls.get(`${vcf}/cutoff`));
    expect(c).toBeGreaterThan(200); expect(c).toBeLessThan(3200);
    // Wiel terug: alles weer op de schuif, en de panelen tonen de patch.
    e.send(0xB0, 1, 0); r.tick();
    expect(e.controls.get(`${vcf}/cutoff`)).toBe(200);
    expect(e.live.size).toBe(0);
  });

  it('na een schuifbeweging rekent de runner verder vanaf de nieuwe stand', () => {
    const { p: p0, a, b, vcf } = ab();
    let p = withMod(upsertMorph(p0, a, b, 0), '', undefined);
    const id = p.patches.find((x) => x.morph)!.id;
    p = withMod(p, id, { source: 'modwheel', depth: 0.5 });
    const e = fake(), r = new MorphModRunner(() => 0);
    r.sync(e, p, p.patches.find((x) => x.id === id));
    e.send(0xB0, 1, 127); r.tick();
    expect(r.current()).toBe(0.5);
    const half = e.controls.get(`${vcf}/cutoff`);
    // De schuif naar B (de store zet dan zelf de waarden van t = 1).
    p = upsertMorph(p, a, b, 1, id);
    expect(p.patches.find((x) => x.id === id)!.morph!.mod).toEqual({ source: 'modwheel', depth: 0.5 });   // de bron blijft bewaard
    e.controls.clear();
    r.sync(e, p, p.patches.find((x) => x.id === id));
    expect(r.current()).toBe(1);                          // 1 + 0,5 → begrensd op 1
    expect(e.controls.size).toBe(0);                      // gelijk aan de schuif: niets te zetten
    expect(half).not.toBe(3200);
  });

  it('bron uit of een andere patch: de engine gaat terug naar de patch', () => {
    const { p: p0, a, b, vcf } = ab();
    let p = upsertMorph(p0, a, b, 0);
    const id = p.patches.find((x) => x.morph)!.id;
    p = withMod(p, id, defaultMod('modwheel'));
    const e = fake(), r = new MorphModRunner(() => 0);
    let n = 0; r.subscribe(() => { n++; });
    r.sync(e, p, p.patches.find((x) => x.id === id));
    e.send(0xB0, 1, 127); r.tick();
    expect(e.controls.get(`${vcf}/cutoff`)).toBe(3200);
    p = withMod(p, id, defaultMod('none'));
    r.sync(e, p, p.patches.find((x) => x.id === id));
    expect(r.current()).toBeNull();
    expect(e.controls.get(`${vcf}/cutoff`)).toBe(200);
    expect(e.live.size).toBe(0);
    for (const c of p.patches.find((x) => x.id === id)!.connections) if (c.attenuation !== undefined) expect(e.weights.get(c.id)).toBe(c.attenuation);
    expect(n).toBeGreaterThan(0);
    // Een gewone patch: de runner doet niets.
    r.sync(e, p, p.patches.find((x) => x.id === a));
    r.tick();
    expect(r.current()).toBeNull();
  });

  it('de LFO loopt met de klok', () => {
    const { p: p0, a, b } = ab();
    let p = upsertMorph(p0, a, b, 0.5);
    const id = p.patches.find((x) => x.morph)!.id;
    p = withMod(p, id, { source: 'lfo', depth: 0.5, rate: 1 });
    let now = 0;
    const e = fake(), r = new MorphModRunner(() => now);
    r.sync(e, p, p.patches.find((x) => x.id === id));
    expect(r.current()).toBeCloseTo(0.5);
    now = 250; r.tick(); expect(r.current()).toBeCloseTo(1);
    now = 750; r.tick(); expect(r.current()).toBeCloseTo(0);
    r.sync(e, withMod(p, id, undefined), withMod(p, id, undefined).patches.find((x) => x.id === id));   // ruimt de timer op
  });
});
