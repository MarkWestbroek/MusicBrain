// song-pack: van losse bestanden per spoor een songbestand voor ≣ Sporen.
//
//   node tools/mmb-mcp/node_modules/tsx/dist/cli.mjs tools/mmb-wasm/song-pack.mts lijst.json
//
// lijst.json:
//   { "name": "Dorp", "bpm": 100, "beatsPerBar": 4, "out": "dorp.mmbsong.zip",
//     "tracks": [ { "name": "Fluit", "wav": "fluit.wav", "midi": "fluit.mid",
//                   "patch": "mellotron-fluit-8", "set": ["sampler.bank=27"], "gain": 0.8, "pan": 0 } ] }
//
// Paden zijn relatief aan lijst.json. `patch` is wat de bounce ook aanneemt
// (pool-slug, bestand.json, url of catalog:Label), `set` schrijft als --set.
// `midi` en `patch` mogen ontbreken: dan is het spoor alleen audio. Hooguit
// acht sporen. De metronoom staat uit (een ingepakte song is af); met
// "metronome": true tikt hij mee bij afspelen. Het resultaat lees je in met 📁 van schijf in ≣ Sporen, of
// open je via een link: https://editor.musicbrain.nl/?song=<url van de zip>.

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { applyOverrides, loadPatch } from './bounce.mts';
import { parseSmf } from '../../editor/src/modular-mb/sim/midiFilePlayer';
import { patchSnapshot, type MidiEvent } from '../../editor/src/modular-mb/sim/midiRecorder';
import { MAX_TRACKS, emptyTrack, newSong, songMs, type Song, type SongTrack } from '../../editor/src/modular-mb/sim/song';
import { songToFile } from '../../editor/src/modular-mb/sim/songFile';
import { parseWav } from '../../editor/src/modular-mb/sim/takeEdit';

export interface PackTrack { name: string; wav: string; midi?: string; patch?: string; set?: string[]; gain?: number; pan?: number; mute?: boolean }
export interface PackList { name: string; bpm: number; beatsPerBar?: number; metronome?: boolean; out: string; tracks: PackTrack[] }

export async function packSong(list: PackList, base: string): Promise<{ song: Song; bytes: Uint8Array; report: string[] }> {
  if (!Array.isArray(list.tracks) || list.tracks.length === 0) throw new Error('geen sporen in de lijst');
  if (list.tracks.length > MAX_TRACKS) throw new Error(`hooguit ${MAX_TRACKS} sporen (de lijst heeft er ${list.tracks.length})`);
  const report: string[] = [];
  const tracks: SongTrack[] = [];
  for (const [i, t] of list.tracks.entries()) {
    const w = parseWav(new Uint8Array(readFileSync(resolve(base, t.wav))));
    const channels = w.channels.length === 1 ? [w.channels[0]!, w.channels[0]!.slice()] : w.channels.slice(0, 2);
    let midi: MidiEvent[] = [];
    if (t.midi) {
      midi = parseSmf(new Uint8Array(readFileSync(resolve(base, t.midi)))).events
        .map((e) => ({ t: e.t, status: e.bytes[0] ?? 0, d1: e.bytes[1] ?? 0, d2: e.bytes[2] ?? 0 }));
    }
    let patch: SongTrack['patch'] = null;
    if (t.patch) {
      const ref = /^(catalog:|https?:)/.test(t.patch) || !/\.json$/i.test(t.patch) ? t.patch : resolve(base, t.patch);
      const lp = await loadPatch(ref);
      if (t.set?.length) applyOverrides(lp, t.set);
      patch = patchSnapshot(lp.project, lp.patch);
    }
    tracks.push({ ...emptyTrack(t.name), gain: t.gain ?? 0.8, pan: t.pan ?? 0, mute: t.mute ?? false, audio: { channels, sampleRate: w.sampleRate }, midi, patch });
    report.push(`${i + 1} ${t.name}: ${(channels[0]!.length / w.sampleRate).toFixed(1)} s, ${w.sampleRate} Hz, ${midi.length} MIDI-events, patch ${patch ? 'erbij' : 'geen'}`);
  }
  const song: Song = { ...newSong(list.bpm), name: list.name, beatsPerBar: list.beatsPerBar ?? 4, metronome: list.metronome ?? false, slots: tracks.length > 4 ? 8 : 4, tracks };
  const bytes = songToFile(song);
  report.push(`${list.name}: ${tracks.length} sporen, ${(songMs(song) / 1000).toFixed(1)} s, ${list.bpm} bpm, ${(bytes.length / 1048576).toFixed(1)} MB`);
  return { song, bytes, report };
}

if (process.argv[1] && /song-pack\.mts$/.test(process.argv[1].replace(/\\/g, '/'))) {
  const file = process.argv[2];
  if (!file) { console.error('gebruik: song-pack.mts lijst.json'); process.exit(2); }
  const base = dirname(resolve(file));
  const list = JSON.parse(readFileSync(file, 'utf8')) as PackList;
  packSong(list, base).then(({ bytes, report }) => {
    const out = resolve(base, list.out);
    writeFileSync(out, bytes);
    for (const r of report) console.log(r);
    console.log(`geschreven: ${out}`);
  }).catch((e) => { console.error(e instanceof Error ? e.message : String(e)); process.exit(1); });
}
