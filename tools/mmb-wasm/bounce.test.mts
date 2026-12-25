// Tests voor de bounce (bounce.mts). Draaien vanuit de repo-root:
//   node tools/mmb-mcp/node_modules/tsx/dist/cli.mjs --test tools/mmb-wasm/bounce.test.mts
// Of de uitvoer gelijk is aan de editor meet bounce-vergelijk.mts (met Chrome).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyOverrides, bouncePatch, loadPatch, midiEvents, type MidiEvent } from './bounce.mts';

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
