// song-pack: van losse bestanden per spoor een songbestand voor ≣ Sporen.
//
//   node tools/mmb-mcp/node_modules/tsx/dist/cli.mjs tools/mmb-wasm/song-pack.mts lijst.json
//
// lijst.json:
//   { "name": "Dorp", "bpm": 100, "beatsPerBar": 4, "out": "dorp.mmbsong.zip",
//     "tracks": [ { "name": "Fluit", "wav": "fluit.wav", "midi": "fluit.mid",
//                   "patch": "mellotron-fluit-8", "set": ["sampler.bank=27"], "gain": 0.8, "pan": 0 } ] }
//
// De opnames gaan als FLAC de zip in, 16 bit ("audio": "flac16"); dat vraagt
// ffmpeg. "flac24" houdt 24 bit, "wav24" is ongecomprimeerd en zonder ffmpeg.
//
// Paden zijn relatief aan lijst.json. `patch` is wat de bounce ook aanneemt
// (pool-slug, bestand.json, url of catalog:Label), `set` schrijft als --set.
// `midi` en `patch` mogen ontbreken: dan is het spoor alleen audio. Hooguit
// acht sporen. De metronoom staat uit (een ingepakte song is af); met
// "metronome": true tikt hij mee bij afspelen. Het resultaat lees je in met 📁 van schijf in ≣ Sporen, of
// open je via een link: https://editor.musicbrain.nl/?song=<url van de zip>.

import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { applyOverrides, loadPatch } from './bounce.mts';
import { parseSmf } from '../../editor/src/modular-mb/sim/midiFilePlayer';
import { patchSnapshot, type MidiEvent } from '../../editor/src/modular-mb/sim/midiRecorder';
import { MAX_TRACKS, emptyTrack, newSong, songMs, type Song, type SongTrack } from '../../editor/src/modular-mb/sim/song';
import { songToFile, type EncodeAudio } from '../../editor/src/modular-mb/sim/songFile';
import { encodeWav } from '../../editor/src/modular-mb/sim/wavRecorder';
import { parseWav } from '../../editor/src/modular-mb/sim/takeEdit';

export interface PackTrack { name: string; wav: string; midi?: string; patch?: string; set?: string[]; gain?: number; pan?: number; mute?: boolean }
/** Vorm van de opnames in de zip. `flac16` (standaard) is het kleinst;
 *  `flac24` houdt 24 bit; `wav24` is wat de editor zelf schrijft. */
export type PackAudio = 'flac16' | 'flac24' | 'wav24';
function wav16(channels: Float32Array[], sampleRate: number): Uint8Array {
  const ch = channels.length, n = channels[0]!.length, b = Buffer.alloc(44 + n * ch * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * ch * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(ch, 22); b.writeUInt32LE(sampleRate, 24); b.writeUInt32LE(sampleRate * ch * 2, 28);
  b.writeUInt16LE(ch * 2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * ch * 2, 40);
  let o = 44;
  for (let i = 0; i < n; i++) for (const c of channels) { b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(c[i]! * 32768))), o); o += 2; }
  return b;
}
/** FLAC via ffmpeg. Naar een tijdelijk bestand en niet naar een pipe: alleen
 *  dan staat de lengte in de kop, en die controleert de editor. */
function flacEncoder(bits: 16 | 24): EncodeAudio {
  return (channels, sampleRate) => {
    const dir = mkdtempSync(join(tmpdir(), 'song-pack-'));
    try {
      const a = join(dir, 'in.wav'), b = join(dir, 'uit.flac');
      // Zelf naar 16 bit: ffmpeg kapt de onderste bits af, dit rondt af.
      writeFileSync(a, bits === 24 ? new Uint8Array(encodeWav(channels, sampleRate, 'i24')) : wav16(channels, sampleRate));
      const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', a, '-map_metadata', '-1', '-compression_level', '8',
        ...(bits === 16 ? ['-sample_fmt', 's16'] : ['-sample_fmt', 's32', '-bits_per_raw_sample', '24']), b], { encoding: 'utf8' });
      if (r.error) throw new Error(`ffmpeg start niet (${r.error.message}); installeer het of zet "audio": "wav24" in de lijst`);
      if (r.status !== 0) throw new Error(`ffmpeg: ${r.stderr.trim()}`);
      return { ext: 'flac', data: new Uint8Array(readFileSync(b)) };
    } finally { rmSync(dir, { recursive: true, force: true }); }
  };
}

export interface PackList { name: string; bpm: number; beatsPerBar?: number; metronome?: boolean; audio?: PackAudio; out: string; tracks: PackTrack[] }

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
  const audio = list.audio ?? 'flac16';
  if (!['flac16', 'flac24', 'wav24'].includes(audio)) throw new Error(`audio "${String(audio)}": kies flac16, flac24 of wav24`);
  const bytes = audio === 'wav24' ? songToFile(song) : songToFile(song, Date.now(), flacEncoder(audio === 'flac16' ? 16 : 24));
  report.push(`${list.name}: ${tracks.length} sporen, ${(songMs(song) / 1000).toFixed(1)} s, ${list.bpm} bpm, ${audio}, ${(bytes.length / 1e6).toFixed(1)} MB`);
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
