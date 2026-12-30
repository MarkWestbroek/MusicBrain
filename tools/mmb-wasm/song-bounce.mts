// song-bounce: een songbestand uit ≣ Sporen in één keer naar losse wavs per
// spoor, opnieuw gerenderd zonder browser.
//
//   node tools/mmb-mcp/node_modules/tsx/dist/cli.mjs tools/mmb-wasm/song-bounce.mts <song.mmbsong.zip|map> --out <map>
//        [--sr 48000] [--tail 3] [--format f32|i24|i16] [--only 1,3] [--mix]
//        [--lyric [nn=]bestand.mmbl] [--dx7-user bank.syx] [--bank bestand]
//
// Elk spoor draagt zijn eigen patch (momentopname), zijn MIDI en zijn
// knopbewegingen. Die drie gaan door dezelfde bounce als bounce.mts, zodat
// elk spoor een schone stem wordt: <n>-<naam>.wav, allemaal even lang en
// vanaf hetzelfde begin. Volume, pan en mute van het spoor zitten daar niet
// in; die gelden alleen voor de mix (--mix, <naam>-mix.wav), opgeteld zoals
// ≣ Sporen dat doet.
//
// Een spoor zonder patch of zonder MIDI (alleen audio, bv. een microfoon-
// opname) kan niet opnieuw gerenderd worden: daarvan gaat de opname zelf mee
// (wav direct, FLAC via ffmpeg). Een leeg spoor wordt overgeslagen.
//
// <map> in plaats van een zip: een uitgepakte song (song.json plus opnames).

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { automationMoves, bouncePatch, loadPatchJson, writeWav, type MidiEvent, type WavFormat } from './bounce.mts';
import { trackAutomationFile, type AutomationEvent } from '../../editor/src/modular-mb/automation';
import { mixdown, type SongTrack } from '../../editor/src/modular-mb/sim/song';
import { unzipStore } from '../../editor/src/modular-mb/sim/songFile';
import { parseWav } from '../../editor/src/modular-mb/sim/takeEdit';
import { flacInfo, isFlac } from '../../editor/src/modular-mb/sim/trackAudio';
import type { ModularProject } from '../../editor/src/modular-mb/types';

interface JsonTrack {
  name: string; gain: number; pan: number; mute: boolean; wav: string | null;
  midi?: { t: number; status: number; d1: number; d2: number }[];
  automation?: AutomationEvent[];
  patch?: unknown;
}
interface SongJson { format: string; name: string; bpm: number; tracks: JsonTrack[] }

export interface SongBounceRequest {
  /** Een .mmbsong.zip, of een map met song.json en de opnames. */
  song: string;
  /** Map voor de wavs (wordt gemaakt). */
  out: string;
  sampleRate?: number;
  /** Uitklank na het eind van de song, in seconden (standaard 3). */
  tail?: number;
  format?: WavFormat;
  /** Spoornummers vanaf 1; weggelaten: alle sporen. */
  only?: number[];
  /** Ook de mix schrijven, met volume, pan en mute van elk spoor. */
  mix?: boolean;
  lyric?: string[];
  dx7User?: string;
  bank?: string;
}
export interface SongBounceTrack {
  spoor: number; naam: string;
  /** `bounce` = opnieuw gerenderd; `opname` = de opname zelf; `overgeslagen`. */
  bron: 'bounce' | 'opname' | 'overgeslagen';
  uit: string | null; noten: number; knoppen: string[]; piekDb: number | null; waarschuwingen: string[];
}
export interface SongBounceReport {
  song: string; bpm: number; seconden: number; sampleRate: number; formaat: WavFormat;
  sporen: SongBounceTrack[]; mix: { uit: string; piekDb: number | null } | null; waarschuwingen: string[];
}

const safe = (s: string): string => s.trim().replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
const peakDb = (...a: Float32Array[]): number | null => {
  let p = 0;
  for (const x of a) for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]!); if (v > p) p = v; }
  return p > 0 ? +(20 * Math.log10(p)).toFixed(1) : null;
};

function readSong(path: string): Map<string, Uint8Array> {
  if (!existsSync(path)) throw new Error(`${path} bestaat niet`);
  if (!statSync(path).isDirectory()) return unzipStore(new Uint8Array(readFileSync(path)));
  const files = new Map<string, Uint8Array>();
  for (const f of readdirSync(path)) if (statSync(join(path, f)).isFile()) files.set(f, new Uint8Array(readFileSync(join(path, f))));
  return files;
}

/** De MIDI van een spoor (t in ms) zoals de bounce hem wil: seconden, een
 *  noot met velocity 0 is loslaten, program change niet (zie midiEvents). */
function trackEvents(midi: NonNullable<JsonTrack['midi']>): MidiEvent[] {
  const out: MidiEvent[] = [];
  for (const e of midi) {
    const s = e.status & 0xF0, t = e.t / 1000;
    if (s === 0x90 && e.d2 > 0) out.push({ t, status: 0x90, d1: e.d1, d2: e.d2 });
    else if (s === 0x80 || s === 0x90) out.push({ t, status: 0x80, d1: e.d1, d2: s === 0x80 ? e.d2 : 0 });
    else if (s === 0xD0) out.push({ t, status: 0xD0, d1: e.d1, d2: 0 });
    else if (s === 0xA0 || s === 0xB0 || s === 0xE0) out.push({ t, status: s, d1: e.d1, d2: e.d2 });
  }
  return out;
}

/** Lengte van een opname in seconden, uit de kop (zonder te decoderen). */
function recordingSeconds(b: Uint8Array): number {
  if (isFlac(b)) { const i = flacInfo(b); return i.sampleRate ? i.frames / i.sampleRate : 0; }
  const w = parseWav(b);
  return (w.channels[0]?.length ?? 0) / w.sampleRate;
}

/** De opname zelf als stereo; FLAC gaat via ffmpeg. */
function decodeRecording(b: Uint8Array): { channels: Float32Array[]; sampleRate: number } {
  let bytes = b;
  if (isFlac(b)) {
    const dir = mkdtempSync(join(tmpdir(), 'song-bounce-'));
    try {
      const a = join(dir, 'in.flac'), o = join(dir, 'uit.wav');
      writeFileSync(a, b);
      const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', a, '-c:a', 'pcm_s24le', o], { encoding: 'utf8' });
      if (r.error) throw new Error(`ffmpeg start niet (${r.error.message}); nodig om een FLAC-opname te lezen`);
      if (r.status !== 0) throw new Error(`ffmpeg: ${r.stderr.trim()}`);
      bytes = new Uint8Array(readFileSync(o));
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }
  const w = parseWav(bytes);
  return { sampleRate: w.sampleRate, channels: w.channels.length === 1 ? [w.channels[0]!, w.channels[0]!.slice()] : w.channels.slice(0, 2) };
}

const lyricArg = (s: string): { file: string; nn?: number } => {
  const m = /^(\d{1,2})=(.+)$/.exec(s);
  return m ? { nn: Number(m[1]), file: m[2]! } : { file: s };
};

export function bounceSong(req: SongBounceRequest): SongBounceReport {
  const files = readSong(req.song);
  const raw = files.get('song.json');
  if (!raw) throw new Error('geen song.json gevonden; is dit een song van de MusicBrain-editor?');
  const json = JSON.parse(new TextDecoder().decode(raw)) as SongJson;
  if (json.format !== 'musicbrain-song' || !Array.isArray(json.tracks)) throw new Error('song.json is geen MusicBrain-song');

  const sampleRate = req.sampleRate ?? 48000, tail = req.tail ?? 3, format = req.format ?? 'f32';
  const want = (n: number): boolean => !req.only?.length || req.only.includes(n);
  const recording = (t: JsonTrack): Uint8Array | undefined => (t.wav ? files.get(t.wav) ?? files.get(t.wav.toLowerCase()) : undefined);

  // De lengte van de song: de langste opname, of anders de laatste MIDI.
  let songSec = 0;
  for (const t of json.tracks) {
    const b = recording(t);
    if (b) songSec = Math.max(songSec, recordingSeconds(b));
    for (const e of t.midi ?? []) songSec = Math.max(songSec, e.t / 1000);
  }
  if (songSec <= 0) throw new Error('de song is leeg (geen opnames en geen MIDI)');
  // De bounce rekent in hele blokken van 128 monsters: zo lang wordt elk spoor.
  const seconds = songSec + tail, frames = Math.ceil(Math.round(seconds * sampleRate) / 128) * 128;

  mkdirSync(req.out, { recursive: true });
  const warnings: string[] = [];
  const sporen: SongBounceTrack[] = [];
  const forMix: SongTrack[] = [];
  for (const [i, t] of json.tracks.entries()) {
    const n = i + 1;
    const entry: SongBounceTrack = { spoor: n, naam: t.name, bron: 'overgeslagen', uit: null, noten: 0, knoppen: [], piekDb: null, waarschuwingen: [] };
    sporen.push(entry);
    if (!want(n)) { entry.waarschuwingen.push('niet gevraagd (--only)'); continue; }
    const events = trackEvents(t.midi ?? []);
    const notes = events.filter((e) => e.status === 0x90).length;
    const out = join(req.out, `${n}-${safe(t.name) || 'spoor'}.wav`);
    let left: Float32Array | null = null, right: Float32Array | null = null;
    if (t.patch && notes > 0) {
      const lp = loadPatchJson(JSON.stringify(t.patch), `spoor ${n}`);
      const autoFile = trackAutomationFile(t.patch as ModularProject, t.automation ?? [], songSec * 1000);
      const auto = autoFile ? automationMoves(autoFile, lp.project, lp.patch) : null;
      const r = bouncePatch(lp.project, lp.patch, {
        sampleRate, seconds, events, moves: auto?.moves, bankFile: req.bank,
        lyricBanks: (req.lyric ?? []).map(lyricArg), dx7UserBank: req.dx7User,
      });
      left = r.left; right = r.right;
      entry.bron = 'bounce'; entry.noten = notes; entry.knoppen = auto?.labels ?? [];
      entry.waarschuwingen.push(...lp.findings.map((f) => `patchcontrole: ${f}`), ...r.warnings);
      if (auto?.missing.length) entry.waarschuwingen.push(`knopbewegingen zonder plek op deze patch: ${auto.missing.join(', ')}`);
    } else {
      const b = recording(t);
      if (!b) { entry.waarschuwingen.push(t.wav ? `${t.wav} ontbreekt` : 'leeg spoor'); continue; }
      const why = !t.patch ? 'geen patch bij dit spoor' : 'geen noten bij dit spoor';
      let rec: { channels: Float32Array[]; sampleRate: number };
      try { rec = decodeRecording(b); } catch (e) { entry.waarschuwingen.push(`${why}, en de opname is niet te lezen: ${e instanceof Error ? e.message : String(e)}`); continue; }
      entry.bron = 'opname';
      entry.waarschuwingen.push(`${why}: de opname zelf gaat mee`);
      if (rec.sampleRate !== sampleRate) {
        // Niet omrekenen: dat zou stilletjes de klank veranderen.
        entry.waarschuwingen.push(`de opname is ${rec.sampleRate} Hz en de bounce ${sampleRate} Hz: los geschreven op ${rec.sampleRate} Hz, niet in de mix (gebruik --sr ${rec.sampleRate})`);
        writeWav(out, rec.channels[0]!, rec.channels[1]!, rec.sampleRate, format);
        entry.uit = out; entry.piekDb = peakDb(rec.channels[0]!, rec.channels[1]!);
        continue;
      }
      left = new Float32Array(frames); right = new Float32Array(frames);
      left.set(rec.channels[0]!.subarray(0, frames)); right.set(rec.channels[1]!.subarray(0, frames));
    }
    writeWav(out, left, right, sampleRate, format);
    entry.uit = out; entry.piekDb = peakDb(left, right);
    if (entry.piekDb === null) entry.waarschuwingen.push('de uitvoer is stil');
    else if (entry.piekDb > 0 && format !== 'f32') entry.waarschuwingen.push(`piek ${entry.piekDb} dB boven 0: ${format} is geklemd; gebruik f32`);
    forMix.push({ id: String(n), name: t.name, gain: t.gain, pan: t.pan, mute: t.mute, audio: { channels: [left, right], sampleRate }, midi: [], automation: [], patch: null });
  }

  let mix: SongBounceReport['mix'] = null;
  if (req.mix) {
    if (forMix.length === 0) warnings.push('geen sporen voor de mix');
    else {
      const [l, r] = mixdown(forMix, frames);
      const out = join(req.out, `${safe(json.name) || 'song'}-mix.wav`);
      writeWav(out, l!, r!, sampleRate, format);
      mix = { uit: out, piekDb: peakDb(l!, r!) };
      if (mix.piekDb !== null && mix.piekDb > 0) warnings.push(`de mix piekt ${mix.piekDb} dB boven 0${format === 'f32' ? '' : ` en is geklemd (${format})`}`);
    }
  }
  return { song: json.name, bpm: json.bpm, seconden: +seconds.toFixed(3), sampleRate, formaat: format, sporen, mix, waarschuwingen: warnings };
}

// ── opdrachtregel ─────────────────────────────────────────────────────────

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  const flags = new Set(['--mix']);
  const one = (k: string): string | undefined => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : undefined; };
  const many = (k: string): string[] => argv.flatMap((a, i) => (a === `--${k}` && argv[i + 1] ? [argv[i + 1]!] : []));
  const num = (k: string): number | undefined => { const v = one(k); return v === undefined ? undefined : Number(v); };
  const song = argv.find((a, i) => !a.startsWith('--') && (i === 0 || !argv[i - 1]!.startsWith('--') || flags.has(argv[i - 1]!)));
  const out = one('out');
  if (!song || !out) {
    console.error('gebruik: song-bounce.mts <song.mmbsong.zip|map> --out <map> [--sr 48000] [--tail 3] [--format f32|i24|i16] [--only 1,3] [--mix] [--lyric [nn=]bestand.mmbl] [--dx7-user bank.syx] [--bank bestand]');
    process.exit(2);
  }
  try {
    const report = bounceSong({
      song, out, sampleRate: num('sr'), tail: num('tail'), format: one('format') as WavFormat | undefined,
      only: one('only')?.split(',').map(Number).filter((x) => Number.isFinite(x)), mix: argv.includes('--mix'),
      lyric: many('lyric'), dx7User: one('dx7-user'), bank: one('bank'),
    });
    console.log(JSON.stringify(report, null, 1));
  } catch (e) { console.error(e instanceof Error ? e.message : String(e)); process.exit(1); }
}
