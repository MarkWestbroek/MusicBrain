import { describe, it, expect } from 'vitest';
import { emptyModularProject, type ModularProject, type PatchConnection } from '../types';
import { seedInternals } from '../seedModules';
import { expandPatchConnections } from '../polyExpand';
import { buildRecipe, validateOps } from './compile';
import { mergeRacks } from './optimize';
import { addBusFx, findModuleByWord } from './edits';
import {
  morphDescriptor, morphPatch, morphControlValue, cableWeight, upsertMorph, isOrdinalSwitch, ruleFor, describeMorph,
} from './morph';
import { RecipeError } from './types';
import { buildConfigPayload } from '../teensyLink';

const base = () => seedInternals(emptyModularProject());
const active = (p: ModularProject) => p.patches.find((x) => x.id === p.activePatchId)!;
const typeOf = (p: ModularProject, id: string) => p.modules.find((m) => m.id === id)!.typeId;
const label = (p: ModularProject, c: PatchConnection) => `${typeOf(p, c.from.moduleId)}.${c.from.portId}>${typeOf(p, c.to.moduleId)}.${c.to.portId}`;

/** A = vco → vcf → … → mixer → out ; B = zelfde maar met een diode-comp op de bus. Zelfde rack via merge. */
function abBus(): { p: ModularProject; a: string; b: string } {
  let p = buildRecipe(base(), { voices: 2, source: 'vco' });
  const a = p.activePatchId!;
  p = buildRecipe(p, { voices: 2, source: 'vco' });
  const b = p.activePatchId!;
  const racks = p.racks.filter((r) => r.kind !== 'internal' && r.slots.length > 0);
  p = mergeRacks(p, racks[0]!.id, racks[1]!.id).project;
  p = addBusFx(p, b, 'diode').project;
  return { p, a, b };
}

describe('divergentieregel', () => {
  it('bus-effect alleen in B: gewogen bij OUT, de comp-ingang draait vol', () => {
    const { p, a, b } = abBus();
    const d = morphDescriptor(p, a, b);
    // Gewogen: mixer→out (A) en comp→out (B), op out.l en out.r.
    const w = d.weighted.map((x) => `${x.side}:${label(p, x.connection)}`).sort();
    expect(w).toEqual([
      'a:tp_mmb_mixer.out_l>tp_mmb_out.l', 'a:tp_mmb_mixer.out_r>tp_mmb_out.r',
      'b:tp_mmb_diode_comp.out_l>tp_mmb_out.l', 'b:tp_mmb_diode_comp.out_r>tp_mmb_out.r',
    ]);
    // Vol: mixer→comp (alleen in B, maar stroomopwaarts van het divergentiepunt).
    expect(d.full.map((c) => label(p, c)).sort()).toEqual(['tp_mmb_mixer.out_l>tp_mmb_diode_comp.in_l', 'tp_mmb_mixer.out_r>tp_mmb_diode_comp.in_r']);
    expect(d.common.length).toBe(active({ ...p, activePatchId: a }).connections.length - 2);
    expect(d.weighted.every((x) => !x.snap)).toBe(true);
    // Gewichten en fusie op t.
    const wa = d.weighted.find((x) => x.side === 'a')!, wb = d.weighted.find((x) => x.side === 'b')!;
    expect([cableWeight(wa, 0), cableWeight(wa, 0.25), cableWeight(wa, 1)]).toEqual([1, 0.75, 0]);
    expect([cableWeight(wb, 0), cableWeight(wb, 0.25), cableWeight(wb, 1)]).toEqual([0, 0.25, 1]);
    const m = morphPatch(p, d, 0.25);
    expect(m.morph).toMatchObject({ a, b, t: 0.25 });
    expect(m.connections.filter((c) => c.attenuation !== undefined).length).toBe(4);
    expect(m.connections.filter((c) => c.attenuation === undefined).length).toBe(d.common.length + d.full.length);
    // De fusie is een geldige patch (poorten, flatten).
    const q = { ...p, patches: [...p.patches, m], activePatchId: m.id };
    validateOps(q, [], m.id);
    expect(expandPatchConnections(m, q).length).toBeGreaterThan(0);
    expect(describeMorph(p, d)).toMatch(/4 gewogen kabels, 2 vol/);
  });

  it('gate-ingang die divergeert snapt; audio crossfadet', () => {
    // A: midi.gate → envAmp.gate ; B: idem maar de envFlt-gate ontbreekt → envFlt.gate divergeert (alleen A).
    let p = buildRecipe(base(), { source: 'vco' });
    const a = p.activePatchId!;
    const envFlt = p.modules.find((m) => m.typeId === 'tp_mmb_ahdsr' && active(p).connections.some((c) => c.to.moduleId === m.id && c.to.portId === 'gate')
      && active(p).connections.some((c) => c.from.moduleId === m.id && typeOf(p, c.to.moduleId) === 'tp_mmb_vcf'))!;
    const B = { ...JSON.parse(JSON.stringify(active(p))), id: 'patch_b', name: 'B',
      connections: active(p).connections.filter((c) => !(c.to.moduleId === envFlt.id && c.to.portId === 'gate')) };
    p = { ...p, patches: [...p.patches, B] };
    const d = morphDescriptor(p, a, 'patch_b');
    const g = d.weighted.find((x) => x.connection.to.portId === 'gate');
    expect(g).toBeDefined();
    expect(g!.snap).toBe(true);
    expect(cableWeight(g!, 0.4)).toBe(1);
    expect(cableWeight(g!, 0.6)).toBe(0);
  });

  it('zelfde modules in andere volgorde: geen volle kabels in gedeelde modules, geen lus op welke t dan ook', () => {
    // A: mixer → tape(L/R) → EQ → out.  B: dezelfde modules, mixer → EQ → tape → out.
    let p = buildRecipe(base(), { source: 'vco', bus: ['tape', 'program eq'] });
    const A = active(p);
    const id = (t: string, nth = 0) => p.modules.filter((m) => m.typeId === t && p.racks.some((r) => A.rackIds.includes(r.id) && r.slots.some((s) => s.moduleId === m.id)))[nth]!.id;
    const mix = id('tp_mmb_mixer'), tL = id('tp_mmb_tape_echo', 0), tR = id('tp_mmb_tape_echo', 1), eq = id('tp_mmb_program_eq'), out = id('tp_mmb_out');
    const bus = new Set([mix, tL, tR, eq, out]);
    const c = (fm: string, fp: string, tm: string, tp: string): PatchConnection => ({ id: `b_${fm}_${fp}_${tm}_${tp}`, from: { moduleId: fm, portId: fp }, to: { moduleId: tm, portId: tp } });
    const keep = A.connections.filter((x) => !(bus.has(x.from.moduleId) && bus.has(x.to.moduleId)));
    const B = { ...JSON.parse(JSON.stringify(A)), id: 'patch_b', name: 'B', connections: [
      ...keep,
      c(mix, 'out_l', eq, 'in_l'), c(mix, 'out_r', eq, 'in_r'),
      c(eq, 'out_l', tL, 'in'), c(eq, 'out_r', tR, 'in'),
      c(tL, 'out', out, 'l'), c(tR, 'out', out, 'r'),
    ] };
    p = { ...p, patches: [...p.patches, B] };
    const d = morphDescriptor(p, A.id, 'patch_b');
    // Geen enkele eenzijdige kabel draait vol in tape of EQ.
    expect(d.full.filter((x) => [tL, tR, eq].includes(x.to.moduleId))).toEqual([]);
    // De lus tape → EQ (A) en EQ → tape (B) is exclusief gewogen.
    const loopA = d.weighted.find((w) => w.connection.from.moduleId === tL && w.connection.to.moduleId === eq)!;
    const loopB = d.weighted.find((w) => w.connection.from.moduleId === eq && w.connection.to.moduleId === tL)!;
    expect(loopA.exclusive).toBe(true);
    expect(loopB.exclusive).toBe(true);
    for (let t = 0; t <= 1.0001; t += 0.05) expect(cableWeight(loopA, t) * cableWeight(loopB, t)).toBe(0);
    expect(d.warnings.some((w) => /andere volgorde/.test(w))).toBe(true);
    // Op t = 0 en t = 1 klinkt precies A resp. B: alle B-kabels 0, alle A-kabels 1 (en omgekeerd).
    for (const w of d.weighted) {
      expect(cableWeight(w, 0)).toBe(w.side === 'a' ? 1 : 0);
      expect(cableWeight(w, 1)).toBe(w.side === 'b' ? 1 : 0);
    }
    // Push naar de Teensy (die nog geen gewichten kent): op geen enkele t
    // zitten tape → EQ en EQ → tape allebei in de payload.
    for (const t of [0, 0.25, 0.4, 0.5, 0.6, 0.75, 1]) {
      const q = upsertMorph(p, A.id, 'patch_b', t);
      const mp = q.patches.find((x) => x.morph)!;
      const payload = JSON.parse(buildConfigPayload({ ...q, activePatchId: mp.id, compareSet: [] }).json) as { project: { patches: { connections: PatchConnection[] }[] } };
      const cs = payload.project.patches[0]!.connections;
      const ab = cs.some((x) => x.from.moduleId === tL && x.to.moduleId === eq);
      const ba = cs.some((x) => x.from.moduleId === eq && x.to.moduleId === tL);
      expect(ab && ba).toBe(false);
    }
  });

  it('weigert ander rack of ander stemmental', () => {
    let p = buildRecipe(base(), { voices: 2, source: 'vco' });
    const a = p.activePatchId!;
    p = buildRecipe(p, { voices: 2, source: 'vco' });
    expect(() => morphDescriptor(p, a, p.activePatchId!)).toThrowError(/zelfde rack/);
    const racks = p.racks.filter((r) => r.kind !== 'internal' && r.slots.length > 0);
    p = mergeRacks(p, racks[0]!.id, racks[1]!.id).project;
    p = { ...p, patches: p.patches.map((x) => (x.id === a ? { ...x, voiceCount: 4 } : x)) };
    expect(() => morphDescriptor(p, a, p.activePatchId!)).toThrowError(/stemmental/);
    expect(() => morphDescriptor(p, a, a)).toThrowError(RecipeError);
  });
});

describe('controls', () => {
  it('geordende en ongeordende schakelaars', () => {
    const types = base().moduleTypes;
    const sw = (typeId: string, id: string) => types.find((t) => t.id === typeId)!.controls.find((c) => c.id === id) as Extract<ReturnType<typeof ruleFor>, never> | never;
    void sw;
    const ctl = (typeId: string, id: string) => types.find((t) => t.id === typeId)!.controls.find((c) => c.id === id)!;
    const lowHz = ctl('tp_mmb_program_eq', 'low_freq');
    const ratio = ctl('tp_mmb_fet_comp', 'ratio');
    const vcfType = ctl('tp_mmb_vcf', 'type');
    expect(lowHz.kind).toBe('switch'); expect(ratio.kind).toBe('switch'); expect(vcfType.kind).toBe('switch');
    expect(isOrdinalSwitch(lowHz as never)).toBe(true);     // 20/30/60/100
    expect(isOrdinalSwitch(ratio as never)).toBe(true);     // 4:1 … All
    expect(isOrdinalSwitch(vcfType as never)).toBe(false);  // LP/HP/BP
    expect(ruleFor(lowHz)).toBe('ordinal');
    expect(ruleFor(vcfType)).toBe('snap');
    expect(ruleFor(ctl('tp_mmb_vcf', 'cutoff'))).toBe('taper');
    expect(ruleFor(ctl('tp_mmb_ahdsr', 'loop'))).toBe('snap');
    // Van stand 0 naar 3 langs 1 en 2.
    const e = { moduleId: 'x', controlId: 'low_freq', a: 0, b: 3, rule: 'ordinal' as const };
    expect([0, 0.2, 0.4, 0.6, 0.9, 1].map((t) => morphControlValue(lowHz, e, t))).toEqual([0, 1, 1, 2, 3, 3]);
    const s = { moduleId: 'x', controlId: 'type', a: 0, b: 2, rule: 'snap' as const };
    expect([0.49, 0.5].map((t) => morphControlValue(vcfType, s, t))).toEqual([0, 2]);
  });

  it('knoppen interpoleren in het taperdomein (cutoff per octaaf)', () => {
    const cutoff = base().moduleTypes.find((t) => t.id === 'tp_mmb_vcf')!.controls.find((c) => c.id === 'cutoff')!;
    const e = { moduleId: 'x', controlId: 'cutoff', a: 200, b: 3200, rule: 'taper' as const };
    const mid = Number(morphControlValue(cutoff, e, 0.5));
    expect(mid).toBeCloseTo(800, 0);          // meetkundig midden, niet 1700
    expect(Number(morphControlValue(cutoff, e, 0))).toBeCloseTo(200, 3);
    expect(Number(morphControlValue(cutoff, e, 1))).toBeCloseTo(3200, 3);
  });

  it('upsertMorph: maakt en ververst de morph-patch; alleen verschillende controls morphen', () => {
    const { p, a, b } = abBus();
    const vcf = findModuleByWord(p, a, 'filter')!;
    const q = { ...p, patches: p.patches.map((x) => (x.id === b ? { ...x, controlState: { ...x.controlState, [vcf.id]: { ...x.controlState[vcf.id], cutoff: 3200 } } } : x)) };
    let r = upsertMorph(q, a, b, 0);
    const m0 = r.patches.find((x) => x.morph)!;
    expect(Number(m0.controlState[vcf.id]!.cutoff)).toBeCloseTo(800, 6);
    r = upsertMorph(r, a, b, 1, m0.id);
    expect(r.patches.filter((x) => x.morph).length).toBe(1);
    expect(r.patches.find((x) => x.morph)!.controlState[vcf.id]!.cutoff).toBeCloseTo(3200, 3);
    expect(r.patches.find((x) => x.morph)!.morph!.t).toBe(1);
    const d = morphDescriptor(q, a, b);
    expect(d.controls.map((c) => c.controlId)).toEqual(['cutoff']);
  });
});

describe('knoppen die maar in één patch zijn opgeslagen', () => {
  it('tellen aan de andere kant als hun standaardwaarde (100 % = B)', () => {
    const { p: p0, a, b } = abBus();
    const vcf = active({ ...p0, activePatchId: b }).connections
      .map((c) => c.to.moduleId).find((id) => typeOf(p0, id) === 'tp_mmb_vcf')!;
    const def = p0.moduleTypes.find((t) => t.id === 'tp_mmb_vcf')!.controls.find((c) => c.id === 'q') as { defaultValue: number };
    const bq = def.defaultValue + 0.3;
    // A: q niet opgeslagen (standaard); B: q expliciet anders.
    const p: ModularProject = {
      ...p0,
      patches: p0.patches.map((x) => {
        if (x.id === a) { const { q: _q, ...rest } = x.controlState[vcf] ?? {}; void _q; return { ...x, controlState: { ...x.controlState, [vcf]: rest } }; }
        if (x.id === b) return { ...x, controlState: { ...x.controlState, [vcf]: { ...x.controlState[vcf], q: bq } } };
        return x;
      }),
    };
    const d = morphDescriptor(p, a, b);
    expect(d.controls.some((c) => c.moduleId === vcf && c.controlId === 'q')).toBe(true);
    expect(Number(morphPatch(p, d, 1).controlState[vcf]!.q)).toBeCloseTo(bq, 5);
    expect(Number(morphPatch(p, d, 0).controlState[vcf]!.q)).toBeCloseTo(def.defaultValue, 5);
  });
});

describe('MORPH-paneel: knoppen aan een uiteinde bewaren in A of B', () => {
  it('morphEdits ziet een gedraaide knop; writeEditsTo zet hem in A; daarna is er niets meer af te wijken', async () => {
    const { morphEdits, writeEditsTo } = await import('./MorphPanel');
    const { p: p0, a, b } = abBus();
    let p = upsertMorph(p0, a, b, 0);
    const mp = p.patches.find((x) => x.morph)!;
    expect(morphEdits(p, mp)).toEqual([]);
    // Draai de cutoff van een VCF in de morph-patch.
    const vcf = mp.connections.map((c) => c.to.moduleId).find((id) => typeOf(p, id) === 'tp_mmb_vcf')!;
    const turned = { ...mp, controlState: { ...mp.controlState, [vcf]: { ...mp.controlState[vcf], cutoff: 777 } } };
    p = { ...p, patches: p.patches.map((x) => (x.id === mp.id ? turned : x)) };
    const edits = morphEdits(p, turned);
    expect(edits).toEqual([{ moduleId: vcf, controlId: 'cutoff', value: 777 }]);
    p = writeEditsTo(p, a, edits);
    expect(p.patches.find((x) => x.id === a)!.controlState[vcf]!.cutoff).toBe(777);
    expect(p.patches.find((x) => x.id === b)!.controlState[vcf]?.cutoff).not.toBe(777);
    expect(morphEdits(p, turned)).toEqual([]);
  });
});

describe('MORPH: bewust bewaren (Bewaar ▾)', () => {
  const morphAt = (t: number) => {
    const { p: p0, a, b } = abBus();
    const p = upsertMorph(p0, a, b, t);
    return { p, a, b, mid: p.patches.find((x) => x.morph)!.id };
  };

  it('Bewaar in A: knoppen van de tussenstand in A, B blijft, schuif naar A', async () => {
    const { saveMorphInto } = await import('./MorphPanel');
    const { p, a, b, mid } = morphAt(0.5);
    const mp = p.patches.find((x) => x.id === mid)!;
    const bBefore = JSON.stringify(p.patches.find((x) => x.id === b)!.controlState);
    const r = saveMorphInto(p, mid, 'a')!;
    const q = r.commit(r.write);
    const A = q.patches.find((x) => x.id === a)!;
    for (const [id, cs] of Object.entries(mp.controlState)) for (const [k, v] of Object.entries(cs ?? {})) expect(A.controlState[id]?.[k]).toEqual(v);
    expect(JSON.stringify(q.patches.find((x) => x.id === b)!.controlState)).toBe(bBefore);
    expect(q.patches.find((x) => x.id === mid)!.morph!.t).toBe(0);
    expect(A.saved).toBeUndefined();
  });

  it('Als nieuwe patch, op A: morph wijst naar de nieuwe patch; geen gewogen kabels', async () => {
    const { saveMorphAsNew } = await import('./MorphPanel');
    const { p, a, b, mid } = morphAt(0.3);
    const r = saveMorphAsNew(p, mid, 'Tussenstand', 'a')!;
    const neu = r.project.patches.find((x) => x.id === r.id)!;
    expect(neu.name).toBe('Tussenstand');
    expect(neu.morph).toBeUndefined();
    expect(neu.connections.every((c) => c.attenuation === undefined)).toBe(true);
    const m = r.project.patches.find((x) => x.id === mid)!.morph!;
    expect(m).toMatchObject({ a: r.id, b, t: 0 });
    expect(r.project.patches.find((x) => x.id === a)).toBeTruthy();   // oude A blijft bestaan
  });

  it('Morph onder een andere naam: tweede morph met eigen stand en eigen bron', async () => {
    const { saveMorphCopy } = await import('./MorphPanel');
    const { p: p0, a, b, mid } = morphAt(0.3);
    const p = { ...p0, patches: p0.patches.map((x) => (x.id === mid ? { ...x, morph: { ...x.morph!, mod: { source: 'lfo' as const, depth: 0.5, rate: 2 } } } : x)) };
    const r = saveMorphCopy(p, mid, 'Met LFO')!;
    const neu = r.project.patches.find((x) => x.id === r.id)!;
    expect(neu.name).toBe('Met LFO');
    expect(neu.morph).toMatchObject({ a, b, t: 0.3, mod: { source: 'lfo', depth: 0.5, rate: 2 } });
    // De schuif van de kopie raakt de eerste morph niet, en omgekeerd.
    const q = upsertMorph(r.project, a, b, 0.9, r.id);
    expect(q.patches.find((x) => x.id === r.id)!.morph!.t).toBe(0.9);
    expect(q.patches.find((x) => x.id === mid)!.morph!.t).toBe(0.3);
    expect(q.patches.filter((x) => x.morph).length).toBe(2);
  });
});
