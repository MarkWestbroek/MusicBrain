import { describe, it, expect } from 'vitest';
import { emptyModularProject, type ControlValue, type ModularProject } from '../types';
import { seedInternals } from '../seedModules';
import { buildRecipe } from './compile';
import { mergeRacks } from './optimize';
import { addBusFx } from './edits';
import { MORPH_TYPE, fillMorphTables, morphCableRefusal, morphCycle, morphDescriptor, morphLoop, morphTable, upsertMorph } from './morph';
import { MorphModRunner, morphFrame, patchFrame, type MorphEngine } from './morphMod';
import { migrateMorphMod, readSteer, setMorphSource, steerDepth } from './morphModule';
import { buildConfigPayload, fwAtLeast } from '../teensyLink';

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

function fake(): MorphEngine & { weights: Map<string, number>; controls: Map<string, ControlValue>; live: Map<string, ControlValue>; stand: number | undefined } {
  const weights = new Map<string, number>(), controls = new Map<string, ControlValue>(), live = new Map<string, ControlValue>();
  const e = {
    weights, controls, live,
    stand: undefined as number | undefined,
    setCableWeight: (id: string, w: number) => { weights.set(id, w); return true; },
    updateControl: (m: string, c: string, v: ControlValue) => { controls.set(`${m}/${c}`, v); return true; },
    showLive: (m: string, c: string, v: ControlValue | undefined) => { if (v === undefined) live.delete(`${m}/${c}`); else live.set(`${m}/${c}`, v); },
    morphStand: (): number | undefined => e.stand,
  };
  return e;
}

/** Een morph op stand t met een bron op de MORPH-module. */
function steered(source: 'modwheel' | 'aftertouch' | 'bend' | 'lfo', t = 0): { p: ModularProject; a: string; b: string; vcf: string; id: string; moduleId: string } {
  const { p: p0, a, b, vcf } = ab();
  let p = upsertMorph(p0, a, b, t);
  const id = p.patches.find((x) => x.morph)!.id;
  p = setMorphSource(p, id, source);
  return { p, a, b, vcf, id, moduleId: p.patches.find((x) => x.id === id)!.morph!.module! };
}
const patchOf = (p: ModularProject, id: string) => p.patches.find((x) => x.id === id)!;
const typeOf = (p: ModularProject, id: string) => p.modules.find((m) => m.id === id)?.typeId;

describe('MORPH-module in een morph-patch', () => {
  it('mod wheel: module in het rack, kabel uit MIDI-IN, en dat overleeft de schuif', () => {
    const { p, a, b, id, moduleId } = steered('modwheel');
    const mp = patchOf(p, id);
    expect(typeOf(p, moduleId)).toBe(MORPH_TYPE);
    expect(p.racks.some((r) => mp.rackIds.includes(r.id) && r.slots.some((s) => s.moduleId === moduleId))).toBe(true);
    const cable = mp.connections.find((c) => c.to.moduleId === moduleId && c.to.portId === 'cv')!;
    expect(typeOf(p, cable.from.moduleId)).toBe('tp_mmb_midiin');
    expect(cable.from.portId).toBe('cv_mod');
    expect(readSteer(p, mp)).toMatchObject({ source: 'modwheel', depth: 1 });
    expect(mp.controlState[moduleId]).toMatchObject({ t0: 0, depth: 1 });
    // A en B weten van niets.
    for (const side of [a, b]) expect(patchOf(p, side).connections.some((c) => c.to.moduleId === moduleId)).toBe(false);
    // De schuif rekent de fusie opnieuw uit; de sturing blijft.
    const q = upsertMorph(p, a, b, 0.7, id);
    const mq = patchOf(q, id);
    expect(mq.connections.some((c) => c.id === cable.id)).toBe(true);
    expect(mq.morph).toMatchObject({ t: 0.7, module: moduleId });
    expect(mq.controlState[moduleId]).toMatchObject({ t0: 0.7, depth: 1 });
    expect(readSteer(q, mq).source).toBe('modwheel');
    // De knop van de MORPH-module morpht zelf niet mee.
    expect(morphDescriptor(q, a, b).controls.some((c) => c.moduleId === moduleId)).toBe(false);
  });

  it('LFO: een hulp-LFO erbij, 50 % = een kwart per kant, en geen tweede bij opnieuw kiezen', () => {
    const { p, a, b, id, moduleId } = steered('lfo', 0.5);
    const mp = patchOf(p, id);
    const steer = readSteer(p, mp);
    expect(steer).toMatchObject({ source: 'lfo', depth: 0.5, rate: 0.5 });
    // Eén diepte: de knop Depth van de LFO is wat het paneel toont; de MORPH
    // staat op een halve slag, zodat Depth 1 precies van A naar B gaat.
    expect(mp.controlState[moduleId]!.depth).toBe(0.5);
    expect(typeOf(p, steer.lfoId!)).toBe('tp_mmb_lfo');
    expect(mp.controlState[steer.lfoId!]).toMatchObject({ bipolar: true, depth: 0.5 });
    // Het paneel op 78 %: de LFO-knop staat op 0,78. Negatief: het teken op de MORPH.
    const at = (ui: number): ModularProject => ({ ...p, patches: p.patches.map((x) => (x.id === id ? { ...x, controlState: { ...x.controlState, ...steerDepth(x, readSteer(p, x), ui) } } : x)) });
    expect(patchOf(at(0.78), id).controlState[steer.lfoId!]!.depth).toBe(0.78);
    expect(readSteer(at(0.78), patchOf(at(0.78), id)).depth).toBeCloseTo(0.78);
    expect(patchOf(at(-0.4), id).controlState).toMatchObject({ [steer.lfoId!]: { depth: 0.4 }, [moduleId]: { depth: -0.5 } });
    expect(readSteer(at(-0.4), patchOf(at(-0.4), id)).depth).toBeCloseTo(-0.4);
    const lfos = (q: ModularProject): number => q.racks.filter((r) => mp.rackIds.includes(r.id)).flatMap((r) => r.slots).filter((s) => typeOf(q, s.moduleId) === 'tp_mmb_lfo').length;
    const n = lfos(p);
    // Snelheid aangepast, dan naar het mod wheel en terug: dezelfde LFO, dezelfde snelheid.
    let q: ModularProject = { ...p, patches: p.patches.map((x) => (x.id === id ? { ...x, controlState: { ...x.controlState, [steer.lfoId!]: { ...x.controlState[steer.lfoId!], rate: 3 } } } : x)) };
    q = upsertMorph(q, a, b, 0.2, id);
    expect(patchOf(q, id).controlState[steer.lfoId!]!.rate).toBe(3);
    q = setMorphSource(q, id, 'modwheel');
    expect(patchOf(q, id).connections.some((c) => c.from.moduleId === steer.lfoId)).toBe(false);
    q = setMorphSource(q, id, 'lfo');
    expect(lfos(q)).toBe(n);
    expect(readSteer(q, patchOf(q, id))).toMatchObject({ source: 'lfo', lfoId: steer.lfoId });
    // Niets: de kabel weg, de schuif blijft.
    q = setMorphSource(q, id, 'none');
    expect(readSteer(q, patchOf(q, id)).source).toBe('none');
    expect(patchOf(q, id).morph!.t).toBe(0.2);
  });

  it('de eigen knoppen van de morph tellen niet als gedraaid, en gaan niet mee naar A', async () => {
    const { morphEdits, saveMorphInto } = await import('./MorphPanel');
    const { p, a, id, moduleId } = steered('lfo', 0.3);
    const lfo = readSteer(p, patchOf(p, id)).lfoId!;
    expect(morphEdits(p, patchOf(p, id))).toEqual([]);
    const q = saveMorphInto(p, id, 'a')!.write;
    expect(patchOf(q, a).controlState[moduleId]).toBeUndefined();
    expect(patchOf(q, a).controlState[lfo]).toBeUndefined();
  });

  it('pitch bend: opgeschaald via een CvMath, 100 % = vanuit het midden van A naar B', () => {
    const { p, id, moduleId } = steered('bend', 0.5);
    const mp = patchOf(p, id);
    expect(readSteer(p, mp)).toMatchObject({ source: 'bend', depth: 1 });
    expect(mp.controlState[moduleId]!.depth).toBe(0.5);
    const cm = mp.connections.find((c) => c.to.moduleId === moduleId && c.to.portId === 'cv')!.from.moduleId;
    expect(typeOf(p, cm)).toBe('tp_mmb_cvmath');
    expect(mp.controlState[cm]!.gain_a).toBe(6);       // bereik 2 halve tonen: ±1/6 V → ±1
  });

  it('een zelf getrokken kabel is ook een bron; een bron die mee morpht loopt rond', () => {
    const { p, a, b, vcf, id, moduleId } = steered('modwheel');
    const d = morphDescriptor(p, a, b);
    expect(morphCycle(p, d, patchOf(p, id))).toEqual([]);      // MIDI-IN mag
    const q: ModularProject = { ...p, patches: p.patches.map((x) => (x.id === id ? { ...x, connections: [...x.connections.filter((c) => c.to.moduleId !== moduleId), { id: 'zelf', from: { moduleId: vcf, portId: 'out' }, to: { moduleId, portId: 'cv' } }] } : x)) };
    expect(readSteer(q, patchOf(q, id)).source).toBe('cable');
    expect(morphCycle(q, d, patchOf(q, id))).toEqual([vcf]);   // het filter morpht zelf (cutoff)
    // De eigen kabel overleeft de schuif.
    expect(patchOf(upsertMorph(q, a, b, 0.4, id), id).connections.some((c) => c.id === 'zelf')).toBe(true);
  });

  it('stap 1 (morph.mod) wordt omgezet naar kabels', () => {
    const { p: p0, a, b } = ab();
    let p = upsertMorph(p0, a, b, 0.5);
    const id = p.patches.find((x) => x.morph)!.id;
    p = { ...p, patches: p.patches.map((x) => (x.id === id ? { ...x, morph: { ...x.morph!, mod: { source: 'lfo' as const, depth: 0.8, rate: 2 } } } : x)) };
    const q = migrateMorphMod(p, id);
    const mq = patchOf(q, id);
    expect(mq.morph!.mod).toBeUndefined();
    expect(readSteer(q, mq)).toMatchObject({ source: 'lfo', depth: 0.8, rate: 2 });
    expect(migrateMorphMod(q, id)).toBe(q);                    // al omgezet: niets te doen
  });
});

describe('morph-runner (simulator)', () => {
  it('de stand van de MORPH-module beweegt gewichten en knoppen op de engine, niet in de patch', () => {
    const { p, a, b, vcf, id } = steered('modwheel');
    const mp = patchOf(p, id);
    const e = fake(), r = new MorphModRunner();
    r.sync(e, p, mp);
    expect(r.current()).toBeNull();                       // de module draait nog niet
    e.stand = 0; r.tick();
    expect(r.current()).toBe(0);
    expect(e.weights.size).toBe(0);                       // gelijk aan de schuif: niets gezet
    const before = JSON.stringify(mp);
    e.stand = 1; r.tick();
    expect(r.current()).toBe(1);
    const f1 = morphFrame(p, morphDescriptor(p, a, b), 1);
    for (const [cid, w] of f1.weights) expect(e.weights.get(cid)).toBe(w);
    expect(e.controls.get(`${vcf}/cutoff`)).toBe(3200);
    expect(e.live.get(`${vcf}/cutoff`)).toBe(3200);       // het paneel draait mee
    expect(JSON.stringify(patchOf(p, id))).toBe(before);  // de patch zelf niet
    e.stand = 0.5; r.tick();
    expect(Number(e.controls.get(`${vcf}/cutoff`))).toBeCloseTo(800, 0);   // log: halverwege 200 en 3200
    // Terug op de schuif: het paneel toont weer de patch. Ook het laatste
    // stukje telt: de rand is exact A, hoe klein de stap ernaartoe ook is.
    e.stand = 0.0003; r.tick();
    e.stand = 0; r.tick();
    expect(r.current()).toBe(0);
    expect(e.controls.get(`${vcf}/cutoff`)).toBe(200);
    expect(e.live.size).toBe(0);
    r.sync(e, p, undefined);                              // ruimt de timer op
  });

  it('zonder kabel in de MORPH-module, of op een andere patch: de engine gaat terug naar de patch', () => {
    const { p, a, vcf, id } = steered('modwheel');
    const e = fake(), r = new MorphModRunner();
    let n = 0; r.subscribe(() => { n++; });
    r.sync(e, p, patchOf(p, id));
    e.stand = 1; r.tick();
    expect(e.controls.get(`${vcf}/cutoff`)).toBe(3200);
    const q = setMorphSource(p, id, 'none');
    r.sync(e, q, patchOf(q, id));
    expect(r.current()).toBeNull();
    expect(e.controls.get(`${vcf}/cutoff`)).toBe(200);
    expect(e.live.size).toBe(0);
    for (const c of patchOf(q, id).connections) if (c.attenuation !== undefined) expect(e.weights.get(c.id)).toBe(c.attenuation);
    expect(n).toBeGreaterThan(0);
    // Een gewone patch: de runner doet niets.
    r.sync(e, q, patchOf(q, a));
    r.tick();
    expect(r.current()).toBeNull();
  });
});

describe('morph naar de Teensy (FW-MORPH-1/2)', () => {
  type Cfg = { project: { modules: { id: string; typeId: string }[]; patches: { id: string; connections: { morph?: string; attenuation?: number }[]; morph?: { module: string; controls: { m: string[]; c: string; v: (number | boolean)[]; s?: 1 }[] } }[] } };
  const cfg = (p: ModularProject, id: string, morphFw: boolean): Cfg =>
    JSON.parse(buildConfigPayload({ ...p, activePatchId: id, compareSet: [] }, { morphFw }).json) as Cfg;

  it('nieuwe firmware: alle gewogen kabels met hun soort, plus de knoptabellen', () => {
    const { p, a, b, vcf, id, moduleId } = steered('modwheel', 0.25);
    const d = morphDescriptor(p, a, b);
    const out = cfg(p, id, true).project;
    const patch = out.patches.find((x) => x.id === id)!;
    expect(out.modules.some((m) => m.id === moduleId && m.typeId === MORPH_TYPE)).toBe(true);
    const weighted = patch.connections.filter((c) => c.morph);
    expect(weighted.length).toBe(d.weighted.length);
    expect(weighted.length).toBeGreaterThan(0);
    for (const c of weighted) expect(['a', 'b', 'as', 'bs', 'ax', 'bx']).toContain(c.morph);
    expect(weighted.some((c) => c.morph === 'a' && c.attenuation === 0.75)).toBe(true);
    expect(patch.morph!.module).toBe(moduleId);
    const row = patch.morph!.controls.find((c) => c.c === 'cutoff' && c.m.includes(vcf))!;
    expect(row.s).toBeUndefined();
    expect(row.v.length).toBe(17);
    expect(row.v[0]).toBe(200); expect(row.v[16]).toBe(3200);
    expect(Number(row.v[8])).toBeCloseTo(800, 0);
  });

  it('oude firmware: de veilige vorm van vroeger (alleen gewicht ≥ 0,5, geen morph-blok)', () => {
    const { p, id } = steered('modwheel', 0.25);
    const patch = cfg(p, id, false).project.patches.find((x) => x.id === id)!;
    expect(patch.morph).toBeUndefined();
    expect(patch.connections.every((c) => c.morph === undefined && (c.attenuation === undefined || c.attenuation >= 0.5))).toBe(true);
  });

  it('schakelaars en toggles gaan als stappentabel; firmwareversies vergelijken', () => {
    const { p: p0, a, b } = ab();
    const d = morphDescriptor(p0, a, b);
    const m = d.controls[0]!;
    const rows = morphTable(p0, { ...d, controls: [
      { ...m, controlId: m.controlId, a: 200, b: 3200, rule: 'taper' },
      { moduleId: m.moduleId, controlId: m.controlId, a: 0, b: 3, rule: 'ordinal' },
      { moduleId: m.moduleId, controlId: m.controlId, a: false, b: true, rule: 'snap' },
    ] });
    expect(rows.map((r) => [r.s, r.v.length])).toEqual([[undefined, 17], [1, 4], [1, 2]]);
    expect(rows[1]!.v).toEqual([0, 1, 2, 3]);
    expect(rows[2]!.v).toEqual([false, true]);
    expect(fwAtLeast('0.5.127', '0.5.127')).toBe(true);
    expect(fwAtLeast('0.5.126', '0.5.127')).toBe(false);
    expect(fwAtLeast('0.6.0', '0.5.127')).toBe(true);
    expect(fwAtLeast(undefined, '0.5.127')).toBe(false);
  });
});

describe('zelfstandige morph-patch (zonder A en B)', () => {
  it('de patch draagt zijn eigen tabellen; de stand uit de patch is die van A en B', () => {
    const { p, a, b, vcf, id } = steered('lfo', 0.5);
    const mp = patchOf(p, id);
    expect(mp.morph!.controls!.some((e) => e.c === 'cutoff' && e.m.includes(vcf))).toBe(true);
    const d = morphDescriptor(p, a, b);
    for (const t of [0, 0.25, 0.5, 1]) {
      const own = patchFrame(mp, t)!, ref = morphFrame(p, d, t);
      expect([...own.weights]).toEqual([...ref.weights].map(([k, w]) => [k, w]).sort((x, y) => mp.connections.findIndex((c) => c.id === x[0]) - mp.connections.findIndex((c) => c.id === y[0])));
      const x = Number(own.controls.get(`${vcf}/cutoff`)!.value), y = Number(ref.controls.get(`${vcf}/cutoff`)!.value);
      expect(Math.abs(x - y) / y).toBeLessThan(0.01);      // 17 punten: binnen 1 %
    }
    expect(patchFrame(mp, 0)!.controls.get(`${vcf}/cutoff`)!.value).toBe(200);
    expect(patchFrame(mp, 1)!.controls.get(`${vcf}/cutoff`)!.value).toBe(3200);
  });

  it('je eigen voorstel openen: A en B staan nog in het project, maar de kopie blijft los en heel', async () => {
    const { patchSnapshot } = await import('../sim/midiRecorder');
    const { addPatchSnapshot } = await import('../sim/takeLibrary');
    const { p, a, id } = steered('lfo', 0.5);
    let k = 0;
    const q = addPatchSnapshot(p, JSON.parse(JSON.stringify(patchSnapshot(p, patchOf(p, id)))), 'Kopie', (pre) => `${pre}_k${k++}`);
    const np = q.patches.find((x) => x.id === q.activePatchId)!;
    expect(q.patches.some((x) => x.id === a)).toBe(true);                     // A staat er nog
    expect(np.morph!.a).not.toBe(a);                                          // maar de kopie wijst er niet meer naar
    const cable = np.connections.find((c) => c.to.moduleId === np.morph!.module && c.to.portId === 'cv')!;
    expect(typeOf(q, cable.from.moduleId)).toBe('tp_mmb_lfo');
    expect(readSteer(q, np)).toMatchObject({ source: 'lfo', depth: 0.5 });
    // Opnieuw mengen kan niet en mag de kopie niet aantasten.
    expect(() => upsertMorph(q, a, np.morph!.b, 0.2, np.id)).toThrow();
    const forced = { ...q, patches: q.patches.map((x) => (x.id === np.id ? { ...x, morph: { ...x.morph!, a, b: patchOf(p, id).morph!.b } } : x)) };
    expect(() => upsertMorph(forced, a, patchOf(p, id).morph!.b, 0.2, np.id)).toThrow(/ander rack/);
  });

  it('na export en import (nieuwe ids, geen A en B) werkt de sturing nog', async () => {
    const { patchSnapshot } = await import('../sim/midiRecorder');
    const { addPatchSnapshot } = await import('../sim/takeLibrary');
    const { p, id } = steered('lfo', 0.5);
    let k = 0;
    const q = addPatchSnapshot(seedInternals(emptyModularProject()), JSON.parse(JSON.stringify(patchSnapshot(p, patchOf(p, id)))), 'Los', (pre) => `${pre}_n${k++}`);
    const np = q.patches.find((x) => x.id === q.activePatchId)!;
    expect(q.patches.some((x) => x.id === np.morph!.a)).toBe(false);          // A is niet meegekomen
    const moduleId = np.morph!.module!;
    expect(typeOf(q, moduleId)).toBe(MORPH_TYPE);                             // de id is mee hernoemd
    expect(np.morph!.controls!.every((e) => e.m.every((m) => q.modules.some((x) => x.id === m)))).toBe(true);
    expect(readSteer(q, np)).toMatchObject({ source: 'lfo', depth: 0.5 });
    const vcf = np.morph!.controls!.find((e) => e.c === 'cutoff')!.m[0]!;
    const e = fake(), r = new MorphModRunner();
    r.sync(e, q, np);
    e.stand = 1; r.tick();
    expect(e.controls.get(`${vcf}/cutoff`)).toBe(3200);
    expect([...e.weights.values()].sort()).toEqual([0, 0, 1, 1]);
    // Ook zonder kabel blijft de module de schuif uitvoeren.
    const bare = { ...np, connections: np.connections.filter((c) => c.to.moduleId !== moduleId) };
    r.sync(e, q, bare);
    e.stand = 0; r.tick();
    expect(e.controls.get(`${vcf}/cutoff`)).toBe(200);
    r.sync(e, q, undefined);
    // En de Teensy krijgt dezelfde tabellen.
    const cfg = JSON.parse(buildConfigPayload({ ...q, compareSet: [] }, { morphFw: true }).json) as { project: { patches: { morph?: { module: string; controls: unknown[] } }[] } };
    expect(cfg.project.patches[0]!.morph).toMatchObject({ module: moduleId });
    expect(cfg.project.patches[0]!.morph!.controls.length).toBe(np.morph!.controls!.length);
  });
});

describe('morph afronden: lus weigeren en tabellen bij het laden', () => {
  it('een kabel uit een module die mee morpht wordt geweigerd; MIDI-IN en een eigen LFO niet', () => {
    const { p, id, moduleId, vcf } = steered('lfo');
    const patch = patchOf(p, id);
    const out = p.moduleTypes.find((t) => t.id === typeOf(p, vcf))!.ports.find((x) => x.direction === 'out')!.id;
    const bad = { id: 'x', from: { moduleId: vcf, portId: out }, to: { moduleId, portId: 'cv' } };
    expect(morphLoop(p, patch)).toEqual([]);
    expect(morphCableRefusal(p, patch, bad)).toMatch(/lus/);
    const midi = p.modules.find((m) => m.typeId === 'tp_mmb_midiin')!.id;
    expect(morphCableRefusal(p, patch, { id: 'y', from: { moduleId: midi, portId: 'cv_mod' }, to: { moduleId, portId: 'cv' } })).toBeNull();
    // Een kabel elders in de patch gaat de morph niet aan.
    expect(morphCableRefusal(p, patch, { id: 'z', from: { moduleId: midi, portId: 'cv_mod' }, to: { moduleId: vcf, portId: 'cv' } })).toBeNull();
    // Ligt de lus er al, dan wordt een onschuldige kabel niet alsnog geweigerd.
    const looped = { ...patch, connections: [...patch.connections, bad] };
    expect(morphLoop(p, looped)).toEqual([vcf]);
    expect(morphCableRefusal(p, looped, { id: 'y', from: { moduleId: midi, portId: 'cv_mod' }, to: { moduleId, portId: 'cv' } })).toBeNull();
  });

  it('een oude morph zonder tabellen krijgt ze bij het laden, met behoud van stand en sturing', () => {
    const { p, id } = steered('modwheel', 0.3);
    const old: ModularProject = { ...p, patches: p.patches.map((x) => {
      if (x.id !== id || !x.morph) return x;
      const { controls: _c, ...morph } = x.morph; void _c;
      return { ...x, morph, connections: x.connections.map((c) => { const { morph: _m, ...rest } = c; void _m; return rest; }) };
    }) };
    expect(patchOf(old, id).morph!.controls).toBeUndefined();
    const filled = fillMorphTables(old);
    const patch = patchOf(filled, id);
    expect(patch.morph!.controls!.length).toBeGreaterThan(0);
    expect(patch.morph!.t).toBeCloseTo(0.3);
    expect(readSteer(filled, patch).source).toBe('modwheel');
    expect(patch.connections.some((c) => c.morph)).toBe(true);
    // Een morph die ze al heeft, of waarvan A en B weg zijn, blijft onaangeroerd.
    expect(fillMorphTables(filled)).toBe(filled);
    const orphan: ModularProject = { ...old, patches: old.patches.filter((x) => x.id === id) };
    expect(fillMorphTables(orphan)).toBe(orphan);
  });
});
