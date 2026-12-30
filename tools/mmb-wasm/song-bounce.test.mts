// Tests voor de bounce per spoor (song-bounce.mts). Vanuit de repo-root:
//   node tools/mmb-mcp/node_modules/tsx/dist/cli.mjs --test tools/mmb-wasm/song-bounce.test.mts

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bouncePatch, loadPatch } from './bounce.mts';
import { bounceSong } from './song-bounce.mts';
import { patchSnapshot, type MidiEvent } from '../../editor/src/modular-mb/sim/midiRecorder';
import { emptyTrack, mixdown, newSong, type Song, type SongTrack } from '../../editor/src/modular-mb/sim/song';
import { songToFile } from '../../editor/src/modular-mb/sim/songFile';
import { parseWav } from '../../editor/src/modular-mb/sim/takeEdit';
import type { AutomationEvent } from '../../editor/src/modular-mb/automation';

const RATE = 44100;
const note = (n: number, on: number, off: number): MidiEvent[] => [
  { t: on, status: 0x90, d1: n, d2: 100 }, { t: off, status: 0x80, d1: n, d2: 0 }];
const peak = (a: Float32Array): number => { let p = 0; for (const v of a) p = Math.max(p, Math.abs(v)); return p; };
const tone = (hz: number, sec: number): Float32Array => Float32Array.from({ length: Math.round(sec * RATE) }, (_, i) => 0.25 * Math.sin(2 * Math.PI * hz * i / RATE));

async function makeSong(): Promise<{ song: Song; mic: Float32Array }> {
  const lp = await loadPatch('catalog:Synthex ×8');
  const snap = patchSnapshot(lp.project, lp.patch);
  // De opname in het bestand is expres stilte: de bounce moet uit patch en
  // MIDI komen, niet uit de opname.
  const silent = (): SongTrack['audio'] => ({ channels: [new Float32Array(2 * RATE), new Float32Array(2 * RATE)], sampleRate: RATE });
  const mic = tone(440, 1.5);
  const tracks: SongTrack[] = [
    { ...emptyTrack('Laag'), gain: 0.8, pan: -1, audio: silent(), midi: note(48, 200, 900), patch: snap },
    { ...emptyTrack('Hoog'), gain: 0.5, pan: 1, audio: silent(), midi: note(72, 1000, 1700), patch: snap },
    { ...emptyTrack('Mic'), gain: 1, pan: 0, mute: true, audio: { channels: [mic, mic.slice()], sampleRate: RATE }, midi: [], patch: null },
    emptyTrack('Leeg'),
  ];
  return { song: { ...newSong(100), name: 'Proef', tracks }, mic };
}

test('elk spoor wordt een eigen wav uit patch en MIDI, even lang en gelijk begonnen', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'song-bounce-test-'));
  try {
    const { song, mic } = await makeSong();
    const zip = join(dir, 'proef.mmbsong.zip');
    writeFileSync(zip, songToFile(song));
    const rep = bounceSong({ song: zip, out: join(dir, 'uit'), sampleRate: RATE, tail: 1, mix: true });
    assert.equal(rep.sporen.length, 4);
    assert.deepEqual(rep.sporen.map((s) => s.bron), ['bounce', 'bounce', 'opname', 'overgeslagen']);
    assert.equal(rep.seconden, 3);
    const read = (i: number) => parseWav(new Uint8Array(readFileSync(rep.sporen[i]!.uit!)));
    const a = read(0), b = read(1), m = read(2);
    const FR = Math.ceil(3 * RATE / 128) * 128;   // de bounce rekent in blokken van 128
    assert.equal(a.channels[0]!.length, FR);
    assert.equal(b.channels[0]!.length, FR);
    assert.equal(m.channels[0]!.length, FR);
    // Spoor 1 klinkt vanaf 0,2 s, spoor 2 pas vanaf 1,0 s.
    assert.ok(peak(a.channels[0]!.subarray(Math.round(0.3 * RATE), Math.round(0.9 * RATE))) > 0.02);
    assert.ok(peak(b.channels[0]!.subarray(0, Math.round(0.95 * RATE))) < 0.001, 'spoor 2 begint te vroeg');
    assert.ok(peak(b.channels[0]!.subarray(Math.round(1.1 * RATE), Math.round(1.7 * RATE))) > 0.02);
    // Hetzelfde als een losse bounce van die patch met die noten.
    const lp = await loadPatch('catalog:Synthex ×8');
    const ref = bouncePatch(lp.project, lp.patch, { sampleRate: RATE, seconds: 3, events: [{ t: 0.2, status: 0x90, d1: 48, d2: 100 }, { t: 0.9, status: 0x80, d1: 48, d2: 0 }] });
    let diff = 0;
    for (let i = 0; i < ref.left.length; i++) diff = Math.max(diff, Math.abs(ref.left[i]! - a.channels[0]![i]!));
    assert.ok(diff < 1e-6, `verschil met de losse bounce ${diff}`);
    // Het spoor zonder patch is de opname zelf, aangevuld met stilte.
    assert.ok(Math.abs(m.channels[0]![1000]! - mic[1000]!) < 1e-4);
    assert.equal(peak(m.channels[0]!.subarray(Math.round(1.6 * RATE))), 0);
    assert.match(rep.sporen[2]!.waarschuwingen.join(' '), /geen patch/);
    assert.equal(rep.sporen[3]!.uit, null);
    // De mix: volume, pan en mute van de sporen, zoals ≣ Sporen.
    const mix = parseWav(new Uint8Array(readFileSync(rep.mix!.uit)));
    const [l, r] = mixdown([
      { ...song.tracks[0]!, audio: { channels: a.channels, sampleRate: RATE } },
      { ...song.tracks[1]!, audio: { channels: b.channels, sampleRate: RATE } },
      { ...song.tracks[2]!, audio: { channels: m.channels, sampleRate: RATE } },
    ], FR);
    let md = 0;
    for (let i = 0; i < l!.length; i++) md = Math.max(md, Math.abs(l![i]! - mix.channels[0]![i]!), Math.abs(r![i]! - mix.channels[1]![i]!));
    assert.ok(md < 1e-6, `mix wijkt af: ${md}`);
    // Spoor 1 staat hard links, spoor 2 hard rechts; de gedempte mic zit er niet in.
    assert.ok(peak(mix.channels[1]!.subarray(0, Math.round(0.9 * RATE))) < 0.001);   // alleen het ruisvloertje van spoor 2
    assert.ok(peak(mix.channels[0]!.subarray(Math.round(0.3 * RATE), Math.round(0.9 * RATE))) > 0.02);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('--only rendert een deel, en een uitgepakte map werkt ook', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'song-bounce-test-'));
  try {
    const { song } = await makeSong();
    const { songParts } = await import('../../editor/src/modular-mb/sim/songFile');
    for (const f of songParts(song)) writeFileSync(join(dir, f.name), f.data);
    const rep = bounceSong({ song: dir, out: join(dir, 'uit'), sampleRate: RATE, tail: 0.5, only: [2], format: 'i16' });
    assert.deepEqual(rep.sporen.map((s) => s.uit !== null), [false, true, false, false]);
    assert.ok(existsSync(join(dir, 'uit', '2-Hoog.wav')));
    assert.equal(rep.mix, null);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('knopbewegingen van een spoor veranderen de klank', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'song-bounce-test-'));
  try {
    const lp = await loadPatch('catalog:Synthex ×8');
    const snap = patchSnapshot(lp.project, lp.patch);
    const patch = snap.patches[0]!;
    // Het filter van de Synthex, vanaf het begin ver open.
    const ids = new Set(snap.racks.flatMap((r) => r.slots.map((s) => s.moduleId)));
    let move: AutomationEvent | null = null;
    for (const [mid, st] of Object.entries(patch.controlState)) {
      if (!ids.has(mid)) continue;
      const k = Object.keys(st).find((c) => c === 'freq' && typeof st[c] === 'number');
      if (k) { move = { t: 0, moduleId: mid, controlId: k, value: 9.5 } as AutomationEvent; break; }
    }
    assert.ok(move, 'geen freq-knop in de patch gevonden');
    const audio = (): SongTrack['audio'] => ({ channels: [new Float32Array(2 * RATE), new Float32Array(2 * RATE)], sampleRate: RATE });
    const base = { ...emptyTrack('Stem'), audio: audio(), midi: note(48, 100, 1800), patch: snap };
    const run = (automation: AutomationEvent[], name: string) => {
      const zip = join(dir, `${name}.mmbsong.zip`);
      writeFileSync(zip, songToFile({ ...newSong(100), name, tracks: [{ ...base, automation }] }));
      const rep = bounceSong({ song: zip, out: join(dir, name), sampleRate: RATE, tail: 0 });
      return { rep, ch: parseWav(new Uint8Array(readFileSync(rep.sporen[0]!.uit!))).channels[0]! };
    };
    const plain = run([], 'zonder'), moved = run([move!], 'met');
    assert.ok(moved.rep.sporen[0]!.knoppen.length === 1, JSON.stringify(moved.rep.sporen[0]));
    let d = 0;
    for (let i = 0; i < plain.ch.length; i++) d = Math.max(d, Math.abs(plain.ch[i]! - moved.ch[i]!));
    assert.ok(d > 0.01, `de knopbeweging verandert niets (${d})`);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
