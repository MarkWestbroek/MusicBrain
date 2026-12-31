// Funkgitaar en basgitaar: twee samplerbanken uit twee vrije (CC0) samplesets
// van Karoryfer Samples.
//
//   node tools/mmb-wasm/guitar-to-mmbs.mjs <bronmap> [uitmap]
//
// <bronmap> heeft twee submappen met losse wav-bestanden (zie
// editor/public/banks/README.md voor de precieze lijst):
//   green/  Black And Green Guitars (sfzinstruments/karoryfer.black-and-green-guitars),
//           de groene Gretsch: Samples/green/stac en Samples/green/ord
//   bass/   Black And Blue Basses (sfzinstruments/karoryfer.black-and-blue-basses),
//           de zwarte bas: Samples/darkblack/reg en Samples/darkblack/ghost
//
// Bank 37 "funkgitaar": per twee halve tonen een opname, vier speelwijzen op
// aanslag. Zacht = dode tik (uit de staccato-opname gemaakt: alleen de inzet),
// midden = staccato (gedempt, speelt uit), hard = doorklinkend (twee lagen);
// loslaten dempt de doorklinkende noot af.
// Bank 38 "basgitaar": per kleine terts een opname. Zacht = dode noot (ghost),
// midden en hard = geplukt; loslaten dempt af.
//
// De opnames staan niet precies op 440 Hz, en een hard geplukte snaar begint
// tot 20 cent te hoog: per noot en per laag wordt de afwijking in de eerste
// halve seconde gemeten en in de zone gecorrigeerd.
//
// De bestandsnamen van Karoryfer tellen het octaaf zo dat e3 = MIDI 40.
// ffmpeg moet op het pad staan.

import { writeFileSync, readFileSync, mkdtempSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const [src, outArg] = process.argv.slice(2);
if (!src) { console.error('gebruik: guitar-to-mmbs.mjs <bronmap> [uitmap]'); process.exit(1); }
const outDir = outArg ?? join(root, 'editor/public/banks');
const RATE = 44100, VEL_TRACK_DB = 6;
const PC = ['c', 'db', 'd', 'eb', 'e', 'f', 'gb', 'g', 'ab', 'a', 'bb', 'b'];
const nm = (midi) => `${PC[midi % 12]}${Math.floor(midi / 12)}`;

const tmp = mkdtempSync(join(tmpdir(), 'mmb-gitaar-'));
const { build } = createRequire(join(root, 'editor/package.json'))('esbuild');
await build({
  entryPoints: [join(root, 'editor/src/modular-mb/sampleBank.ts')],
  bundle: true, format: 'esm', platform: 'neutral', outdir: tmp, outExtension: { '.js': '.mjs' }, logLevel: 'silent',
});
const B = await import(pathToFileURL(join(tmp, 'sampleBank.mjs')).href);

function decode(file) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-f', 'f32le', '-ac', '1', '-ar', String(RATE), '-'], { maxBuffer: 1 << 30 });
  if (r.status !== 0) throw new Error(`ffmpeg: ${file}: ${r.stderr}`);
  return new Float32Array(r.stdout.buffer.slice(r.stdout.byteOffset, r.stdout.byteOffset + r.stdout.byteLength));
}
/** Stilte ervoor weg, staart onder -60 dB weg (hooguit maxSec), korte uitloop. */
function trim(x, maxSec, fadeSec = 0.03) {
  let peak = 0;
  for (const v of x) peak = Math.max(peak, Math.abs(v));
  let first = 0, last = x.length - 1;
  while (first < x.length && Math.abs(x[first]) < peak * 0.003) first++;
  first = Math.max(0, first - 16);
  while (last > first && Math.abs(x[last]) < peak * 0.001) last--;
  const end = Math.min(x.length, last + Math.round(0.03 * RATE), first + Math.round(maxSec * RATE));
  const y = x.slice(first, end), fade = Math.min(y.length, Math.round(fadeSec * RATE));
  for (let i = 0; i < fade; i++) y[y.length - 1 - i] *= 0.5 - 0.5 * Math.cos(Math.PI * (i + 1) / fade);
  return y;
}
/** Dode tik: alleen de inzet van een gedempte noot, snel uitstervend. */
function tick(x) {
  const y = trim(x, 0.07, 0.01), tau = 0.012 * RATE;
  for (let i = 0; i < y.length; i++) y[i] *= Math.exp(-i / tau);
  return y;
}
/**
 * Hoeveel cent de opname naast de noot zit (+ = te hoog), gemeten van 0,05
 * tot 0,6 s na de inzet: autocorrelatie rond de verwachte periode, met
 * parabolische verfijning. Een hard geplukte snaar begint tot 20 cent te hoog
 * en zakt daarna; in een baslijn of een funkslag hoor je vooral dat begin,
 * dus daar wordt op gestemd (een lang aangehouden harde noot eindigt dan een
 * paar cent te laag).
 */
function centsOff(x, midi) {
  const period = RATE / (440 * Math.pow(2, (midi - 69) / 12));
  const from = Math.round(0.05 * RATE), n = Math.min(Math.round(0.55 * RATE), x.length - from - Math.ceil(period * 1.07) - 2);
  if (n < period * 8) return 0;
  const lo = Math.floor(period / 1.06), hi = Math.ceil(period * 1.06);
  const r = (lag) => { let a = 0; for (let i = 0; i < n; i++) a += x[from + i] * x[from + i + lag]; return a; };
  let best = lo, bestV = -Infinity;
  const vals = new Map();
  for (let lag = lo; lag <= hi; lag++) { const v = r(lag); vals.set(lag, v); if (v > bestV) { bestV = v; best = lag; } }
  if (best === lo || best === hi) return 0;                    // geen top binnen een halve toon: niet corrigeren
  const a = vals.get(best - 1), b = vals.get(best), c = vals.get(best + 1);
  const lag = best + 0.5 * (a - c) / (a - 2 * b + c);
  return 1200 * Math.log2(period / lag);
}
const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
const peakOf = (x) => { let p = 0; for (const v of x) p = Math.max(p, Math.abs(v)); return p; };

/**
 * @param notes  [{ root, lowKey, highKey, layers: [{ name, tune (cent, corrigeert de stemming van de opnames in de laag), lowVel, highVel, level, loop, release, takes: Float32Array[] }] }]
 * `level` is de piek van de laag in dB (bij volle aanslag binnen de laag).
 */
function makeBank(file, title, notes) {
  const slots = [], zones = [];
  let sec = 0;
  for (const i of notes[0].layers.keys()) console.log(`${file}: ${notes[0].layers[i].name}: opnames cent te hoog, per noot: ${notes.map((n) => (-n.layers[i].tune).toFixed(0)).join(' ')}`);
  for (const n of notes) {
    for (const L of n.layers) {
      const top = Math.max(...L.takes.map(peakOf));
      const norm = Math.pow(10, L.level / 20) / top;
      const loopMode = B.zoneMode(L.loop, { roundRobin: L.takes.length > 1, choke: 0 });
      for (const x of L.takes) {
        const data = new Int16Array(x.length);
        for (let k = 0; k < x.length; k++) data[k] = Math.max(-32768, Math.min(32767, Math.round(x[k] * norm * 32767)));
        zones.push({
          slot: slots.length, lowKey: n.lowKey, highKey: n.highKey, lowVel: L.lowVel, highVel: L.highVel,
          root: n.root, tuneCents: L.tune, gain: 1, pan: 0, loopMode, loopStart: 0, loopEnd: 0, decay: 0,
          release: L.release, velTrack: VEL_TRACK_DB, attack: 0,
        });
        slots.push({ data, channels: 1, rate: RATE, name: `${nm(n.root)} ${L.name}` });
        sec += x.length / RATE;
      }
    }
  }
  if (slots.length > 256 || zones.length > 512) throw new Error(`${file}: ${slots.length} samples / ${zones.length} zones: boven de grens (256 / 512)`);
  const out = join(outDir, file);
  writeFileSync(out, Buffer.from(B.buildBank(title, slots, zones)));
  const back = readFileSync(out);
  const p = B.parseBank(back.buffer.slice(back.byteOffset, back.byteOffset + back.byteLength));
  console.log(`${file}: ${notes.length} noten, ${slots.length} samples, ${zones.length} zones, ${sec.toFixed(0)} s, ${(back.length / 1048576).toFixed(1)} MB; teruggelezen "${p.name}": ${p.slots.length} / ${p.zones.length}`);
}

if (!existsSync(outDir)) throw new Error(`geen map ${outDir}`);
const NONE = 0, ONE_SHOT = 1;

// --- Bank 37: funkgitaar (Gretsch) ------------------------------------------
const g = (f) => decode(join(src, 'green', f));
const guitar = [];
for (let m = 40; m <= 86; m += 2) {
  const n = nm(m);
  const stac = [1, 2].map((r) => trim(g(`staccato_${n}_rr${r}.wav`), 0.8));
  const tuneOf = (takes) => -mean(takes.map((x) => centsOff(x, m)));
  const ring = { mf: [trim(g(`twang_${n}_mf_rr1.wav`), 2.5, 0.3)], f: [1, 2].map((r) => trim(g(`twang_${n}_f_rr${r}.wav`), 2.5, 0.3)) };
  guitar.push({
    root: m, lowKey: m === 40 ? 36 : m, highKey: m === 86 ? 91 : m + 1,
    layers: [
      { name: 'tik', tune: tuneOf(stac), lowVel: 0, highVel: 39, level: -9, loop: ONE_SHOT, release: 0.02, takes: [1, 3].map((r) => tick(g(`staccato_${n}_rr${r}.wav`))) },
      { name: 'staccato', tune: tuneOf(stac), lowVel: 40, highVel: 89, level: -5, loop: ONE_SHOT, release: 0.03, takes: stac },
      { name: 'klinkend mf', tune: tuneOf(ring.mf), lowVel: 90, highVel: 109, level: -4, loop: NONE, release: 0.06, takes: ring.mf },
      { name: 'klinkend f', tune: tuneOf(ring.f), lowVel: 110, highVel: 127, level: -1, loop: NONE, release: 0.06, takes: ring.f },
    ],
  });
}
makeBank('funk-guitar.mmbs', 'Funkgitaar', guitar);

// --- Bank 38: basgitaar ------------------------------------------------------
const b = (f) => decode(join(src, 'bass', f));
const bass = [];
for (let m = 23; m <= 62; m += 3) {
  const n = nm(m);
  const tuneOf = (takes) => -mean(takes.map((x) => centsOff(x, m)));
  const pluck = { mp: [1, 2].map((r) => trim(b(`darkblack_${n}_mp_rr${r}.wav`), 4, 0.5)), f: [1, 2].map((r) => trim(b(`darkblack_${n}_f_rr${r}.wav`), 4, 0.5)) };
  bass.push({
    root: m, lowKey: m === 23 ? 21 : m - 1, highKey: m === 62 ? 67 : m + 1,
    layers: [
      { name: 'dood', tune: 0, lowVel: 0, highVel: 35, level: -8, loop: ONE_SHOT, release: 0.03, takes: [1, 2].map((r) => trim(b(`darkblack_${n}_ghost_f_rr${r}.wav`), 0.6, 0.1)) },
      { name: 'mp', tune: tuneOf(pluck.mp), lowVel: 36, highVel: 95, level: -5, loop: NONE, release: 0.08, takes: pluck.mp },
      { name: 'f', tune: tuneOf(pluck.f), lowVel: 96, highVel: 127, level: -1, loop: NONE, release: 0.08, takes: pluck.f },
    ],
  });
}
makeBank('bass-guitar.mmbs', 'Basgitaar', bass);
