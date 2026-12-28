// Tests voor de bounce (bounce.mts). Draaien vanuit de repo-root:
//   node tools/mmb-mcp/node_modules/tsx/dist/cli.mjs --test tools/mmb-wasm/bounce.test.mts
// Of de uitvoer gelijk is aan de editor meet bounce-vergelijk.mts (met Chrome).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { applyOverrides, automationMoves, bouncePatch, loadPatch, midiEvents, renderPatch, type MidiEvent } from './bounce.mts';
import { buildAutomationFile, type AutomationEvent } from '../../editor/src/modular-mb/automation';
import type { ModularProject, Patch } from '../../editor/src/modular-mb/types';

const chord = (notes: number[], on = 0.2, off = 0.9): MidiEvent[] => notes.flatMap((n) => [
  { t: on, status: 0x90, d1: n, d2: 100 }, { t: off, status: 0x80, d1: n, d2: 0 }]);
const peak = (a: Float32Array): number => { let p = 0; for (const v of a) p = Math.max(p, Math.abs(v)); return p; };

test('Synthex ×8 klinkt, in stereo, en twee keer renderen geeft hetzelfde', async () => {
  const lp = await loadPatch('catalog:Synthex ×8');
  const opts = { sampleRate: 44100, seconds: 1.5, events: chord([48, 60, 67]) };
  const a = bouncePatch(lp.project, lp.patch, opts);
  const b = bouncePatch(lp.project, lp.patch, opts);
  assert.ok(peak(a.left) > 0.05 && peak(a.right) > 0.05, `piek L ${peak(a.left)} R ${peak(a.right)}`);
  assert.deepEqual(a.warnings, []);
  assert.ok(a.left.every((v, i) => v === b.left[i]) && a.right.every((v, i) => v === b.right[i]), 'niet herhaalbaar');
  // Vóór de eerste noot is het (op het ruisvloertje van de module na) stil.
  assert.ok(peak(a.left.subarray(0, 4410)) < 0.001);
});

test('zonder gate-kabels speelt een module mee met de toetsen (klavier-gemak)', async () => {
  const lp = await loadPatch('catalog:Synthex ×8');
  const patch = { ...lp.patch, connections: lp.patch.connections.filter((c) => !/^(gate|voct)_?\d*$/.test(c.to.portId)) };
  assert.ok(patch.connections.length < lp.patch.connections.length);
  const out = bouncePatch(lp.project, patch, { sampleRate: 44100, seconds: 1.5, events: chord([48, 60, 67]) });
  assert.ok(peak(out.left) > 0.05, `piek ${peak(out.left)}`);
});

test('de lengte volgt de laatste noot plus de uitklank', async () => {
  const lp = await loadPatch('catalog:Synthex ×8');
  const out = bouncePatch(lp.project, lp.patch, { sampleRate: 48000, tail: 0.5, events: chord([60], 0.1, 1.0) });
  assert.ok(Math.abs(out.seconds - 1.5) < 0.01, String(out.seconds));
  assert.equal(out.left.length % 128, 0);
});

test('knoppen overschrijven op typenaam; een onbekende module is een fout', async () => {
  const lp = await loadPatch('catalog:Synthex ×8');
  const done = applyOverrides(lp, ['out.level=0']);
  assert.equal(done.length, 1);
  const out = bouncePatch(lp.project, lp.patch, { sampleRate: 44100, seconds: 1, events: chord([60]) });
  assert.equal(peak(out.left), 0);
  assert.throws(() => applyOverrides(lp, ['bestaatniet.level=1']), /geen module/);
  assert.throws(() => applyOverrides(lp, ['onzin']), /module\.control=waarde/);
});

test('een .mid wordt de berichten voor MIDI-In', () => {
  // Type 0, 480 tikken per kwart, 120 bpm: noot aan (kanaal 3), programmawissel,
  // dezelfde noot "aan" met velocity 0 een kwart later, dan pitch bend.
  const track = [0x00, 0x92, 60, 100, 0x00, 0xC2, 5, 0x83, 0x60, 0x92, 60, 0, 0x00, 0xE2, 0x00, 0x50, 0x00, 0xFF, 0x2F, 0x00];
  const smf = new Uint8Array([0x4D, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0x01, 0xE0, 0x4D, 0x54, 0x72, 0x6B, 0, 0, 0, track.length, ...track]);
  const { events } = midiEvents(smf);
  assert.deepEqual(events.map((e) => [e.status, e.d1, e.d2]), [[0x90, 60, 100], [0x80, 60, 0], [0xE0, 0, 0x50]]);
  assert.ok(Math.abs(events[1]!.t - 0.5) < 1e-6, String(events[1]!.t));
});

const rms = (a: Float32Array, from: number, to: number): number => { let q = 0; for (let i = from; i < to; i++) q += a[i]! * a[i]!; return Math.sqrt(q / (to - from)); };

test('een knopbeweging klinkt op alle stemmen vanaf zijn moment, en ervoor niets', async () => {
  const lp = await loadPatch('catalog:Synthex ×8');
  const syn = lp.project.modules.find((m) => m.typeId === 'tp_mmb_synthex' && lp.patch.controlState[m.id])!;
  const file = buildAutomationFile(lp.project, lp.patch, [{ t: 1000, moduleId: syn.id, controlId: 'level', value: 0 }], 2000);
  const { moves, missing } = automationMoves(file, lp.project, lp.patch);
  assert.deepEqual(missing, []);
  const opts = { sampleRate: 44100, seconds: 2, events: chord([48, 60, 67], 0.1, 1.9) };
  const a = bouncePatch(lp.project, lp.patch, opts), b = bouncePatch(lp.project, lp.patch, { ...opts, moves });
  const at = 44100;
  let first = -1;
  for (let i = 0; i < a.left.length && first < 0; i++) if (a.left[i] !== b.left[i]) first = i;
  assert.ok(first >= at && first < at + 1000, `eerste verschil op monster ${first}`);
  // Alle drie de noten vallen stil, dus alle stemmen kregen de knop.
  assert.ok(rms(a.left, at + 22050, at + 35000) > 0.05);
  assert.ok(rms(b.left, at + 22050, at + 35000) < 0.0001);
});

test('de OUT-knop glijdt naar zijn nieuwe stand', async () => {
  const lp = await loadPatch('catalog:Synthex ×8');
  const out = lp.project.modules.find((m) => m.typeId === 'tp_mmb_out' && lp.patch.controlState[m.id])!;
  const file = buildAutomationFile(lp.project, lp.patch, [{ t: 500, moduleId: out.id, controlId: 'level', value: 0 }], 2000);
  const { moves } = automationMoves(file, lp.project, lp.patch);
  const r = bouncePatch(lp.project, lp.patch, { sampleRate: 44100, seconds: 1, events: chord([60], 0.1, 0.9), moves });
  assert.ok(rms(r.left, 20000, 24000) > 0.01);
  assert.equal(peak(r.left.subarray(Math.ceil(0.63 * 44100))), 0);
});

test('volume en pan van een mixer bewegen mee', async () => {
  const lp = await loadPatch('6-stemmig-ladder-filter');
  const mix = lp.project.modules.find((m) => m.typeId === 'tp_mmb_mixer8' && lp.patch.controlState[m.id])!;
  const run = (controlId: string, value: number): ReturnType<typeof bouncePatch> => {
    const ev = Array.from({ length: 8 }, (_, i) => ({ t: 500, moduleId: mix.id, controlId: `${controlId}${i + 1}`, value }));
    const { moves, missing } = automationMoves(buildAutomationFile(lp.project, lp.patch, ev, 1000), lp.project, lp.patch);
    assert.deepEqual(missing, []);
    return bouncePatch(lp.project, lp.patch, { sampleRate: 44100, seconds: 1, events: chord([48, 60], 0.05, 0.95), moves });
  };
  const late = Math.ceil(0.63 * 44100), early = 15000;
  const vol = run('vol', 0);
  assert.deepEqual(vol.warnings, []);
  assert.ok(rms(vol.left, early, 22000) > 0.005);
  assert.equal(peak(vol.left.subarray(late)), 0);
  const pan = run('pan', -1);
  assert.ok(rms(pan.right, early, 22000) > 0.005);
  assert.ok(rms(pan.left, late, 41000) > 0.005 && peak(pan.right.subarray(late)) < 1e-6);
});

test('de .auto.json naast de .mid doet vanzelf mee, met auto: none niet; een dubbele CC-lane valt weg', async () => {
  const lp = await loadPatch('catalog:Synthex ×8');
  const syn = lp.project.modules.find((m) => m.typeId === 'tp_mmb_synthex' && lp.patch.controlState[m.id])!;
  const dir = mkdtempSync(join(tmpdir(), 'bounce-'));
  try {
    const track = [0x00, 0x90, 60, 100, 0x00, 0xB0, 74, 10, 0x83, 0x60, 0x90, 60, 0, 0x00, 0xFF, 0x2F, 0x00];
    const smf = new Uint8Array([0x4D, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0x01, 0xE0, 0x4D, 0x54, 0x72, 0x6B, 0, 0, 0, track.length, ...track]);
    writeFileSync(join(dir, 'take.mid'), smf);
    const ev: AutomationEvent[] = [{ t: 100, moduleId: syn.id, controlId: 'freq', value: 0.5 }, { t: 200, moduleId: 'weg', controlId: 'x', value: 1 }];
    const file = { ...buildAutomationFile(lp.project, lp.patch, ev, 500), events: ev, cc: [{ ch: 1, cc: 74 }] };
    writeFileSync(join(dir, 'take.auto.json'), JSON.stringify(file));
    const req = { patch: 'catalog:Synthex ×8', midi: join(dir, 'take.mid'), out: join(dir, 'uit.wav'), tail: 0.2 };
    const met = await renderPatch(req), zonder = await renderPatch({ ...req, auto: 'none' });
    assert.equal(met.automation?.bestand, 'take.auto.json');
    assert.equal(met.automation?.knoppen.length, 1);
    assert.ok(met.waarschuwingen.some((w) => /zonder plek/.test(w)));
    assert.equal(zonder.automation, null);
    assert.deepEqual(midiEvents(smf, file.cc).events.map((e) => e.status), [0x90, 0x80]);
    assert.equal(midiEvents(smf).events.length, 3);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ── morph-patch: de MORPH-module beweegt de klank ook in de bounce ───────

/** Een morph van een dof naar een helder filter, met een bus-effect in B, na
 *  export en import: dus zonder A en B, zoals de bounce een patch krijgt. */
async function exportedMorph(source: 'lfo' | 'none', voices = 1): Promise<{ project: ModularProject; patch: Patch }> {
  const { emptyModularProject } = await import('../../editor/src/modular-mb/types');
  const { seedInternals } = await import('../../editor/src/modular-mb/seedModules');
  const { buildRecipe } = await import('../../editor/src/modular-mb/recipe/compile');
  const { mergeRacks } = await import('../../editor/src/modular-mb/recipe/optimize');
  const { addBusFx } = await import('../../editor/src/modular-mb/recipe/edits');
  const { upsertMorph } = await import('../../editor/src/modular-mb/recipe/morph');
  const { setMorphSource } = await import('../../editor/src/modular-mb/recipe/morphModule');
  const { patchSnapshot } = await import('../../editor/src/modular-mb/sim/midiRecorder');
  const { addPatchSnapshot } = await import('../../editor/src/modular-mb/sim/takeLibrary');
  let p = buildRecipe(seedInternals(emptyModularProject()), { voices, source: 'vco' });
  const a = p.activePatchId!;
  p = buildRecipe(p, { voices, source: 'vco' });
  const b = p.activePatchId!;
  const racks = p.racks.filter((r) => r.kind !== 'internal' && r.slots.length > 0);
  p = mergeRacks(p, racks[0]!.id, racks[1]!.id).project;
  p = addBusFx(p, b, 'diode').project;
  // Alle filters (één per stem): A dof, B helder.
  const vcfs = p.modules.filter((m) => m.typeId === 'tp_mmb_vcf' && p.racks.some((r) => p.patches.find((x) => x.id === a)!.rackIds.includes(r.id) && r.slots.some((s) => s.moduleId === m.id)));
  const set = (id: string, v: number): void => {
    p = { ...p, patches: p.patches.map((x) => (x.id === id ? { ...x, controlState: { ...x.controlState, ...Object.fromEntries(vcfs.map((m) => [m.id, { ...(x.controlState[m.id] ?? {}), cutoff: v, resonance: 0 }])) } } : x)) };
  };
  set(a, 150); set(b, 6000);
  p = upsertMorph(p, a, b, 0.5);
  const id = p.patches.find((x) => x.morph)!.id;
  p = setMorphSource(p, id, source);
  if (source === 'lfo') {
    // Volle slag, 2 Hz: in een seconde twee keer van A naar B en terug.
    const mp = p.patches.find((x) => x.id === id)!, lfo = mp.connections.find((c) => c.to.moduleId === mp.morph!.module && c.to.portId === 'cv')!.from.moduleId;
    p = { ...p, patches: p.patches.map((x) => (x.id === id ? { ...x, controlState: { ...x.controlState, [lfo]: { ...x.controlState[lfo], rate: 2, depth: 1 }, [mp.morph!.module!]: { ...x.controlState[mp.morph!.module!], depth: 0.5 } } } : x)) };
  }
  let k = 0;
  const q = addPatchSnapshot(seedInternals(emptyModularProject()), JSON.parse(JSON.stringify(patchSnapshot(p, p.patches.find((x) => x.id === id)!))), 'Morph', (pre) => `${pre}_b${k++}`);
  return { project: q, patch: q.patches.find((x) => x.id === q.activePatchId)! };
}

/** Aandeel van de energie boven ~1 kHz, per venster van 1/8 s. */
function brightness(a: Float32Array, sr: number, from: number, to: number): number[] {
  const out: number[] = [], win = Math.round(sr / 8), k = Math.exp(-2 * Math.PI * 1000 / sr);
  for (let s = Math.round(from * sr); s + win <= Math.round(to * sr); s += win) {
    let y = 0, lo = 0, hi = 0;
    for (let i = s; i < s + win; i++) { y = (1 - k) * a[i]! + k * y; lo += y * y; hi += (a[i]! - y) ** 2; }
    out.push(hi / (lo + hi + 1e-12));
  }
  return out;
}

test('een morph-patch met een LFO op de MORPH-module beweegt in de bounce, zonder A en B', async () => {
  const opts = { sampleRate: 44100, seconds: 2.2, events: [{ t: 0.1, status: 0x90, d1: 48, d2: 100 }, { t: 2.1, status: 0x80, d1: 48, d2: 0 }] };
  const still = await exportedMorph('none'), moving = await exportedMorph('lfo');
  assert.ok(!still.project.patches.some((x) => x.id === still.patch.morph!.a), 'A hoort niet mee te komen');
  const s = bouncePatch(still.project, still.patch, opts), m = bouncePatch(moving.project, moving.patch, opts);
  assert.deepEqual(m.warnings, []);
  const bs = brightness(s.left, 44100, 0.5, 2.0), bm = brightness(m.left, 44100, 0.5, 2.0);
  const span = (x: number[]): number => Math.max(...x) - Math.min(...x);
  assert.ok(peak(s.left) > 0.01 && peak(m.left) > 0.01, 'geen geluid');
  assert.ok(span(bs) < 0.02, `zonder sturing hoort de klank stil te staan: ${bs.map((x) => x.toFixed(3)).join(' ')}`);
  assert.ok(span(bm) > 3 * span(bs) && span(bm) > 0.04, `met de LFO hoort de helderheid te bewegen: ${bm.map((x) => x.toFixed(3)).join(' ')}`);
  // Herhaalbaar.
  const m2 = bouncePatch(moving.project, moving.patch, opts);
  assert.ok(m.left.every((v, i) => v === m2.left[i]), 'niet herhaalbaar');
});

test('poly: de gewogen kabels van elke stem volgen de MORPH-module', async () => {
  const opts = { sampleRate: 44100, seconds: 1.6, events: [48, 55, 60].flatMap((n) => [{ t: 0.1, status: 0x90, d1: n, d2: 100 }, { t: 1.5, status: 0x80, d1: n, d2: 0 }]) };
  const moving = await exportedMorph('lfo', 4);
  const m = bouncePatch(moving.project, moving.patch, opts);
  const bm = brightness(m.left, 44100, 0.4, 1.4);
  assert.ok(Math.max(...bm) - Math.min(...bm) > 0.03, `helderheid: ${bm.map((x) => x.toFixed(3)).join(' ')}`);
});
