// Meetlat voor de meespelende drummer: laat de luisteraar (src/drummer) los op
// GuitarSet (akoestische gitaar met genoteerde tellen, maten en stijl) en telt
// hoe vaak tempo, tel en de één kloppen.
//
//   npx tsx scripts/drummerEval.ts <map met GuitarSet> [--only comp|solo] [--json uit.json] [--limit N]
//
// De map bevat `annotation/` (.jams) en `audio_mono-mic/` (.wav), zoals de
// zips van https://zenodo.org/record/3371780 uitpakken (CC BY 4.0).
//
// Maten (tolerantie 70 ms, de gebruikelijke in beat-tracking-onderzoek):
//   tempo  — mediaan van de gevolgde tel tegen het genoteerde tempo: goed,
//            half, dubbel, anderhalf/twee-derde, of mis;
//   tel    — F-maat van de gevolgde tellen tegen de genoteerde, vanaf 8 s
//            (de eerste seconden zoekt hij nog) en over het hele fragment;
//   één    — van de genoteerde enen waar een tel op valt: het deel dat de drummer ook als één telt
//            (toeval is 25 %);
//   paar   — telt de drummer 1 en 3 waar 1 en 3 genoteerd staan (kick en snare
//            niet om)? Toeval is 50 %;
//   inval  — vanaf wanneer de tellen aaneengesloten kloppen.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Drummer } from '../src/drummer/feel';
import type { BeatTrackerOptions } from '../src/drummer/beatTracker';
import { readWav } from './drummerWav';

interface Ref { t: number; pos: number }
interface Est { t: number; bar: number; playing: boolean; hatOnly: boolean; energy: number }
export interface Row {
  file: string; style: string; mode: string; refBpm: number; estBpm: number; tempo: string;
  f8: number; fAll: number; offbeat: number; one: number; pair: number; lock: number; played: number; full: number;
  /** Stijlkenmerken (Drummer.features) over het hele fragment en halverwege. */
  features: number[] | null; featuresMid: number[] | null;
}

const TOL = 0.07;
const STYLES: Record<string, string> = { BN: 'bossa nova', Funk: 'funk', Jazz: 'jazz', Rock: 'rock', SS: 'singer-songwriter' };

function loadRef(jams: string): Ref[] {
  const j = JSON.parse(readFileSync(jams, 'utf8')) as { annotations: { namespace: string; data: { time: number; value: { position: number } }[] }[] };
  const a = j.annotations.find((x) => x.namespace === 'beat_position');
  if (!a) throw new Error(`${jams}: geen beat_position`);
  return a.data.map((d) => ({ t: d.time, pos: d.value.position })).sort((p, q) => p.t - q.t);
}

function fMeasure(est: number[], ref: number[]): number {
  if (!est.length || !ref.length) return 0;
  let hit = 0, j = 0;
  const used = new Uint8Array(ref.length);
  for (const e of est) {
    while (j < ref.length - 1 && ref[j + 1]! <= e) j++;
    for (const k of [j, j + 1]) if (k < ref.length && !used[k] && Math.abs(ref[k]! - e) <= TOL) { used[k] = 1; hit++; break; }
  }
  const p = hit / est.length, r = hit / ref.length;
  return p + r > 0 ? (2 * p * r) / (p + r) : 0;
}

const median = (v: number[]): number => { const s = [...v].sort((a, b) => a - b); return s.length ? s[s.length >> 1]! : 0; };

export function evalFile(wav: string, jams: string, opt: BeatTrackerOptions = {}): Omit<Row, 'file' | 'style' | 'mode'> {
  const { x, sr } = readWav(wav);
  const ref = loadRef(jams);
  const d = new Drummer(sr, opt);
  const est: Est[] = [];
  d.onBeat = (t, bar, s) => est.push({ t, bar, playing: s.playing, hatOnly: s.hatOnly, energy: s.energy });
  let featuresMid: number[] | null = null;
  for (let i = 0; i < x.length; i += 128) {
    d.push(x.subarray(i, Math.min(x.length, i + 128)));
    if (!featuresMid && i / sr >= 14) featuresMid = d.features(16);
  }
  const dur = x.length / sr;

  const refT = ref.map((r) => r.t);
  const refIv = median(refT.slice(1).map((t, i) => t - refT[i]!));
  const late = est.filter((e) => e.t >= 8);
  const estIv = median(late.slice(1).map((e, i) => e.t - late[i]!.t));
  const refBpm = 60 / refIv, estBpm = estIv ? 60 / estIv : 0;
  const ratio = estBpm / refBpm;
  const near = (r: number): boolean => Math.abs(Math.log2(ratio / r)) < 0.06;
  const tempo = near(1) ? 'goed' : near(2) ? 'dubbel' : near(0.5) ? 'half' : near(1.5) || near(2 / 3) || near(0.75) || near(4 / 3) ? 'anderhalf' : 'mis';

  const fAll = fMeasure(est.map((e) => e.t), refT);
  const f8 = fMeasure(late.map((e) => e.t), refT.filter((t) => t >= 8));

  // Tussentel: deel van de late tellen dat precies tussen twee genoteerde tellen valt.
  let off = 0, oneOk = 0, oneN = 0, pairOk = 0, pairN = 0;
  const matched: boolean[] = [];
  for (const e of est) {
    let best = 0;
    for (let k = 1; k < ref.length; k++) if (Math.abs(ref[k]!.t - e.t) < Math.abs(ref[best]!.t - e.t)) best = k;
    const dist = Math.abs(ref[best]!.t - e.t);
    matched.push(dist <= TOL);
    if (e.t >= 8) {
      if (Math.abs(dist - refIv / 2) <= TOL) off++;
      // Alleen de genoteerde enen tellen: zette de drummer daar ook zijn één?
      if (dist <= TOL && ref[best]!.pos === 1) { oneN++; if (e.bar === 0) oneOk++; }
      // Het paar: telt de drummer 1/3 waar 1/3 genoteerd staat (toeval 50 %)? Laatste helft.
      if (dist <= TOL && e.t >= dur / 2) { pairN++; if ((e.bar % 2 === 0) === (ref[best]!.pos % 2 === 1)) pairOk++; }
    }
  }
  // Inval: begin van het laatste aaneengesloten stuk waarin de tellen kloppen
  // (één misser per vier tellen toegestaan).
  let lock = dur;
  for (let i = est.length - 1, miss = 0; i >= 0; i--) {
    if (matched[i]) { lock = est[i]!.t; miss = 0; } else if (++miss > 1) break;
  }
  if (!matched.some(Boolean)) lock = dur;
  return {
    refBpm, estBpm, tempo, f8, fAll, offbeat: late.length ? off / late.length : 0,
    one: oneN ? oneOk / oneN : 0, pair: pairN ? pairOk / pairN : 0, lock,
    played: est.length ? est.filter((e) => e.playing).length / est.length : 0,
    full: est.length ? est.filter((e) => e.playing && !e.hatOnly).length / est.length : 0,
    features: d.features(64), featuresMid,
  };
}

function main(): void {
  const args = process.argv.slice(2);
  const opt = (k: string): string | undefined => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
  const root = args.find((a) => !a.startsWith('--') && a !== opt('--only') && a !== opt('--json') && a !== opt('--limit'));
  if (!root) { console.error('gebruik: tsx scripts/drummerEval.ts <map met GuitarSet> [--only comp|solo] [--json uit.json] [--limit N]'); process.exit(1); }
  const only = opt('--only'), limit = Number(opt('--limit') ?? 1e9);
  const find = (dir: string, ext: string): string[] => readdirSync(dir, { withFileTypes: true, recursive: true }).filter((e) => e.isFile() && e.name.endsWith(ext)).map((e) => join(e.parentPath ?? (e as unknown as { path: string }).path, e.name));
  const wavs = new Map(find(join(root, 'audio_mono-mic'), '.wav').map((p) => [p.replace(/^.*[\\/]/, '').replace(/_mic\.wav$/, ''), p]));
  const rows: Row[] = [];
  for (const jams of find(join(root, 'annotation'), '.jams').sort()) {
    const id = jams.replace(/^.*[\\/]/, '').replace(/\.jams$/, '');
    const m = /^\d+_([A-Za-z]+)\d-(\d+)-[^_]+_(comp|solo)$/.exec(id);
    const wav = wavs.get(id);
    if (!m || !wav || (only && m[3] !== only) || rows.length >= limit) continue;
    rows.push({ file: id, style: STYLES[m[1]!] ?? m[1]!, mode: m[3]!, ...evalFile(wav, jams) });
    if (rows.length % 30 === 0) console.error(`${rows.length} fragmenten…`);
  }
  const out = opt('--json');
  if (out) writeFileSync(out, JSON.stringify(rows, null, 1));

  const pct = (v: number): string => `${Math.round(100 * v)}`.padStart(4);
  const mean = (v: number[]): number => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);
  const line = (name: string, r: Row[]): string => {
    const ok = r.filter((x) => x.tempo === 'goed');
    return `${name.padEnd(26)} ${String(r.length).padStart(4)} ${pct(ok.length / (r.length || 1))} ${pct(r.filter((x) => x.tempo === 'half' || x.tempo === 'dubbel').length / (r.length || 1))} ${pct(r.filter((x) => x.tempo === 'anderhalf').length / (r.length || 1))} ${pct(mean(r.map((x) => x.f8)))} ${pct(mean(ok.map((x) => x.f8)))} ${pct(mean(ok.map((x) => x.offbeat)))} ${pct(mean(ok.filter((x) => x.f8 > 0.6).map((x) => x.pair)))} ${pct(mean(ok.filter((x) => x.f8 > 0.6).map((x) => x.one)))} ${mean(ok.map((x) => x.lock)).toFixed(1).padStart(6)} ${pct(mean(r.map((x) => x.full)))}`;
  };
  console.log(`${'groep'.padEnd(26)}    n tmp% ½/2× 1½×  F8%  F8ok tus% paar% één% inval  vol%`);
  for (const mode of ['comp', 'solo']) {
    const r = rows.filter((x) => x.mode === mode);
    if (!r.length) continue;
    console.log(line(`${mode} (alles)`, r));
    for (const st of Object.values(STYLES)) console.log(line(`  ${st}`, r.filter((x) => x.style === st)));
    for (const [nm, lo, hi] of [['  tempo < 90', 0, 90], ['  tempo 90–140', 90, 140], ['  tempo > 140', 140, 999]] as const) console.log(line(nm, r.filter((x) => x.refBpm >= lo && x.refBpm < hi)));
  }
  console.log('\ntmp% = tempo goed; ½/2× = half of dubbel; 1½× = anderhalf of twee derde; F8 = tel-F-maat vanaf 8 s (alle / alleen bij goed tempo);');
  console.log('tus% = tellen op de tussentel (bij goed tempo); paar% = 1/3 tegenover 2/4 goed in de tweede helft (toeval 50); één% = genoteerde enen die de drummer ook als één telt (toeval 25); inval = s; vol% = tellen met volle maat.');
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('scripts/drummerEval.ts')) main();
