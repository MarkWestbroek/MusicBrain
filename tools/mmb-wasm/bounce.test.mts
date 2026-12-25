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
