// Blazers: trompet, altsax en trombone als samplerbank, uit twee vrije (CC0)
// samplesets.
//
//   node tools/mmb-wasm/winds-to-mmbs.mjs <bronmap> [uitmap]
//
// <bronmap> heeft drie submappen met losse wav-bestanden (zie
// editor/public/banks/README.md voor de precieze lijst):
//   trumpet/   VSCO 2 Community Edition (sgossner/VSCO-2-CE): Brass/Trumpet/sus en /stac
//   trombone/  VSCO 2 CE: Brass/Tenor Trombone/sus en /stac, Brass/OldTrombone/Fall
//   sax/       Weresax van Karoryfer Samples (sfzinstruments/karoryfer.weresax):
//              Samples/alto, de condensatormicrofoon (*_cnd.wav)
// In de bestandsnamen van VSCO staat '#' als 's' (As3 = A#3), zo komen ze uit
// de download.
//
// Eén bank per instrument, de speelwijze op aanslag: tot 103 een aangehouden
// noot (loslaten dempt af) in twee of drie sterktes van de opname, vanaf 104
// een korte stoot die uitspeelt, met afwisselende opnames. De altsax heeft
// geen staccato-opnames: de stoot is daar de inzet van de harde noot. De
// trombone heeft daarnaast falls, drie octaven boven de noot waar ze op
// beginnen (toetsen 79 tot 101).
//
// Bank 42 is de sectie: de drie samen in één stereobank, trompet en altsax
// op de gespeelde noot en de trombone een octaaf lager, per kleine terts
// gemengd uit de drie banken (trompet iets links, trombone iets rechts, de sax
// en de trombone 5 en 9 ms na de trompet). Eén sampler speelt zo de hele
// sectie; wie de drie los wil mengen neemt drie samplers.
//
// De opnames staan niet precies op 440 Hz: per opnamepunt en per laag wordt de
// afwijking in de eerste halve seconde gemeten en in de zone gecorrigeerd.
//
// VSCO telt de octaven zo dat C3 = MIDI 60, Weresax zo dat db2 = MIDI 49.
// ffmpeg moet op het pad staan.

import { writeFileSync, readFileSync, mkdtempSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const [src, outArg] = process.argv.slice(2);
if (!src) { console.error('gebruik: winds-to-mmbs.mjs <bronmap> [uitmap]'); process.exit(1); }
const outDir = outArg ?? join(root, 'editor/public/banks');
const RATE = 44100, VEL_TRACK_DB = 6, NONE = 0, ONE_SHOT = 1;
const PC = ['C', 'Cs', 'D', 'Ds', 'E', 'F', 'Fs', 'G', 'Gs', 'A', 'As', 'B'];
/** Nootnaam zoals VSCO hem schrijft (C3 = 60). */
const vsco = (midi) => `${PC[midi % 12]}${Math.floor(midi / 12) - 2}`;
const KPC = ['c', 'db', 'd', 'eb', 'e', 'f', 'gb', 'g', 'ab', 'a', 'bb', 'b'];
/** Nootnaam zoals Weresax hem schrijft (db2 = 49). */
const kar = (midi) => `${KPC[midi % 12]}${Math.floor(midi / 12) - 2}`;

const tmp = mkdtempSync(join(tmpdir(), 'mmb-blazers-'));
const { build } = createRequire(join(root, 'editor/package.json'))('esbuild');
await build({
  entryPoints: [join(root, 'editor/src/modular-mb/sampleBank.ts')],
  bundle: true, format: 'esm', platform: 'neutral', outdir: tmp, outExtension: { '.js': '.mjs' }, logLevel: 'silent',
});
const B = await import(pathToFileURL(join(tmp, 'sampleBank.mjs')).href);

function decode(dir, file) {
  const path = join(src, dir, file);
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', path, '-f', 'f32le', '-ac', '1', '-ar', String(RATE), '-'], { maxBuffer: 1 << 30 });
  if (r.status !== 0) throw new Error(`ffmpeg: ${path}: ${r.stderr}`);
  return new Float32Array(r.stdout.buffer.slice(r.stdout.byteOffset, r.stdout.byteOffset + r.stdout.byteLength));
}
/** Stilte ervoor weg, staart onder -60 dB weg (hooguit maxSec), uitloop van fadeSec. */
function trim(x, maxSec, fadeSec) {
  let peak = 0;
  for (const v of x) peak = Math.max(peak, Math.abs(v));
  let first = 0, last = x.length - 1;
  while (first < x.length && Math.abs(x[first]) < peak * 0.003) first++;
  first = Math.max(0, first - 32);
  while (last > first && Math.abs(x[last]) < peak * 0.001) last--;
  const end = Math.min(x.length, last + Math.round(0.03 * RATE), first + Math.round(maxSec * RATE));
  const y = x.slice(first, end), fade = Math.min(y.length, Math.round(fadeSec * RATE));
  for (let i = 0; i < fade; i++) y[y.length - 1 - i] *= 0.5 - 0.5 * Math.cos(Math.PI * (i + 1) / fade);
  return y;
}
/** Cent naast de noot (+ = te hoog), 0,05 tot 0,6 s na de inzet; zie guitar-to-mmbs.mjs. */
function centsOff(x, midi) {
  const period = RATE / (440 * Math.pow(2, (midi - 69) / 12));
  const from = Math.min(Math.round(0.05 * RATE), Math.floor(x.length / 4));
  const n = Math.min(Math.round(0.55 * RATE), x.length - from - Math.ceil(period * 1.07) - 2);
  if (n < period * 8) return 0;
  const lo = Math.floor(period / 1.06), hi = Math.ceil(period * 1.06);
  const r = (lag) => { let a = 0; for (let i = 0; i < n; i++) a += x[from + i] * x[from + i + lag]; return a; };
  let best = lo, bestV = -Infinity;
  const vals = new Map();
  for (let lag = lo; lag <= hi; lag++) { const v = r(lag); vals.set(lag, v); if (v > bestV) { bestV = v; best = lag; } }
  if (best === lo || best === hi) return 0;
  const a = vals.get(best - 1), b = vals.get(best), c = vals.get(best + 1);
  return 1200 * Math.log2(period / (best + 0.5 * (a - c) / (a - 2 * b + c)));
}
const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
const peakOf = (x) => { let p = 0; for (const v of x) p = Math.max(p, Math.abs(v)); return p; };

/**
 * @param layers [{ name, lowVel, highVel, level (piek in dB), loop, release, lowKey?, highKey?, fixed?,
 *                  points: [{ root, takes: Float32Array[] }] }]
 * Elke laag verdeelt zijn eigen opnamepunten over [lowKey, highKey] (grens
 * halverwege twee punten). `fixed`: niet stemmen (falls).
 */
function makeBank(file, title, lowKey, highKey, layers, channels = 1) {
  const slots = [], zones = [];
  let sec = 0;
  for (const L of layers) {
    const pts = [...L.points].sort((a, b) => a.root - b.root);
    const lo = L.lowKey ?? lowKey, hi = L.highKey ?? highKey, tunes = [];
    pts.forEach((p, i) => {
      const from = i === 0 ? lo : Math.floor((pts[i - 1].root + p.root) / 2) + 1;
      const to = i === pts.length - 1 ? hi : Math.floor((p.root + pts[i + 1].root) / 2);
      const tune = L.fixed ? 0 : -mean(p.takes.map((x) => centsOff(x, p.root)));
      tunes.push(tune);
      p.tune = tune;
      const norm = Math.pow(10, L.level / 20) / Math.max(...p.takes.map(peakOf));
      p.norm = norm;
      const loopMode = B.zoneMode(L.loop, { roundRobin: p.takes.length > 1, choke: 0 });
      for (const x of p.takes) {
        const data = new Int16Array(x.length);
        for (let k = 0; k < x.length; k++) data[k] = Math.max(-32768, Math.min(32767, Math.round(x[k] * norm * 32767)));
        zones.push({
          slot: slots.length, lowKey: from, highKey: to, lowVel: L.lowVel, highVel: L.highVel,
          root: p.root, tuneCents: tune, gain: 1, pan: 0, loopMode, loopStart: 0, loopEnd: 0, decay: 0,
          release: L.release, velTrack: VEL_TRACK_DB, attack: 0,
        });
        slots.push({ data, channels, rate: RATE, name: `${p.root} ${L.name}` });
        sec += x.length / channels / RATE;
      }
    });
    console.log(`${file}: ${L.name} (${L.lowVel}-${L.highVel}), ${pts.length} punten ${pts[0].root}..${pts[pts.length - 1].root}; opnames cent te hoog: ${tunes.map((t) => (-t).toFixed(0)).join(' ')}`);
  }
  if (slots.length > 256 || zones.length > 512) throw new Error(`${file}: ${slots.length} samples / ${zones.length} zones: boven de grens (256 / 512)`);
  const out = join(outDir, file);
  writeFileSync(out, Buffer.from(B.buildBank(title, slots, zones)));
  const back = readFileSync(out);
  const p = B.parseBank(back.buffer.slice(back.byteOffset, back.byteOffset + back.byteLength));
  console.log(`${file}: ${slots.length} samples, ${zones.length} zones, ${sec.toFixed(0)} s, ${(back.length / 1048576).toFixed(1)} MB; teruggelezen "${p.name}": ${p.slots.length} / ${p.zones.length}`);
}

if (!existsSync(outDir)) throw new Error(`geen map ${outDir}`);
const SUS_SEC = 5, SUS_FADE = 0.5, SUS_REL = 0.12;
const sus = (dir, file) => trim(decode(dir, file), SUS_SEC, SUS_FADE);
const short = (dir, file) => trim(decode(dir, file), 0.9, 0.15);
let TP, SX, TB;

// --- Bank 39: trompet ---------------------------------------------------------
{
  const susRoots = [53, 57, 60, 63, 67, 70, 74, 77, 81, 84], stacRoots = [53, 57, 60, 63, 65, 67, 70, 74, 77, 81, 84];
  const S = (v) => susRoots.map((m) => ({ root: m, takes: [sus('trumpet', `Sum_SHTrumpet_sus_${vsco(m)}_v${v}_rr1.wav`)] }));
  const T = (v) => stacRoots.map((m) => ({ root: m, takes: [1, 2].map((r) => short('trumpet', `Sum_SHTrumpet_stac_${vsco(m)}_v${v}_rr${r}.wav`)) }));
  TP = [
    { name: 'zacht', lowVel: 0, highVel: 69, level: -10, loop: NONE, release: SUS_REL, points: S(1) },
    { name: 'hard', lowVel: 70, highVel: 103, level: -3, loop: NONE, release: SUS_REL, points: S(3) },
    { name: 'stoot', lowVel: 104, highVel: 115, level: -4, loop: ONE_SHOT, release: 0.05, points: T(2) },
    { name: 'stoot hard', lowVel: 116, highVel: 127, level: -1, loop: ONE_SHOT, release: 0.05, points: T(3) },
  ];
  makeBank('trumpet.mmbs', 'Trompet', 52, 88, TP);
}

// --- Bank 40: altsax ----------------------------------------------------------
{
  const roots = [];
  for (let m = 49; m <= 79; m += 2) roots.push(m);
  /** Stoot: de inzet van de harde noot, na 0,16 s in 0,09 s uitgedempt. */
  const stab = (x) => trim(x, 0.25, 0.09);
  const raw = (m, d, r) => decode('sax', `${kar(m)}_${d}_rr${r}_cnd.wav`);
  SX = [
    { name: 'zacht', lowVel: 0, highVel: 69, level: -8, loop: NONE, release: SUS_REL, points: roots.map((m) => ({ root: m, takes: [trim(raw(m, 'p', 1), SUS_SEC, SUS_FADE)] })) },
    { name: 'hard', lowVel: 70, highVel: 103, level: -3, loop: NONE, release: SUS_REL, points: roots.map((m) => ({ root: m, takes: [1, 2].map((r) => trim(raw(m, 'f', r), SUS_SEC, SUS_FADE)) })) },
    { name: 'stoot', lowVel: 104, highVel: 127, level: -1, loop: ONE_SHOT, release: 0.05, points: roots.map((m) => ({ root: m, takes: [1, 2].map((r) => stab(raw(m, 'f', r))) })) },
  ];
  makeBank('alto-sax.mmbs', 'Altsax', 48, 82, SX);
}

// --- Bank 41: trombone --------------------------------------------------------
{
  const susRoots = [34, 37, 39, 41, 46, 50, 53, 60, 61, 63, 65], stacRoots = [34, 41, 46, 53, 58, 62, 65];
  const noV3 = new Set([34, 37]);                                  // de laagste twee zijn niet hard opgenomen
  const S = (v) => susRoots.map((m) => ({ root: m, takes: [sus('trombone', `tenortbn_sus_${vsco(m)}_v${v === 3 && noV3.has(m) ? 2 : v}_1.wav`)] }));
  const stacFile = (m, v, r) => (m === 58 && v === 4 && r === 2 ? 'tenortbn_stac_As2_v4_r2.wav' : `tenortbn_stac_${vsco(m)}_v${v}_rr${r}.wav`);
  const T = (v) => stacRoots.map((m) => ({ root: m, takes: [1, 2].map((r) => short('trombone', stacFile(m, v, r))) }));
  // Falls: bestandsnaam → de noot waar hij op begint (gemeten; de octaven in de namen kloppen niet overal).
  const FALLS = {
    G1_1: 43, Gs1_1: 44, A1_1: 45, As1_1: 46, D2_1: 50, Ds2_1: 51, E2_1: 52, F2_1: 53, G2_1: 55, Gs2_1: 56, A2_1: 57,
    As2_1: 58, As2_2: 58, B2_1: 59, C2_1: 60, Cs2_1: 61, Cs2_2: 61, D2_2: 62, D2_3: 62, Ds2_2: 63, E2_2: 64, F2_2: 65,
  };
  const byNote = new Map();
  for (const [f, m] of Object.entries(FALLS)) byNote.set(m, [...(byNote.get(m) ?? []), trim(decode('trombone', `Trombone_Fall_${f}.wav`), 1.2, 0.05)]);
  const falls = [...byNote.entries()].map(([m, takes]) => ({ root: m + 36, takes }));
  TB = [
    { name: 'zacht', lowVel: 0, highVel: 49, level: -12, loop: NONE, release: SUS_REL, points: S(1) },
    { name: 'midden', lowVel: 50, highVel: 84, level: -7, loop: NONE, release: SUS_REL, points: S(2) },
    { name: 'hard', lowVel: 85, highVel: 103, level: -3, loop: NONE, release: SUS_REL, points: S(3) },
    { name: 'stoot', lowVel: 104, highVel: 115, level: -4, loop: ONE_SHOT, release: 0.05, points: T(3) },
    { name: 'stoot hard', lowVel: 116, highVel: 127, level: -1, loop: ONE_SHOT, release: 0.05, points: T(4) },
    { name: 'fall', lowVel: 0, highVel: 127, level: -3, loop: ONE_SHOT, release: 0.05, lowKey: 79, highKey: 101, fixed: true, points: falls },
  ];
  makeBank('trombone.mmbs', 'Trombone', 33, 70, TB);
}

// --- Bank 42: de sectie (stereo) ----------------------------------------------
{
  /** De opname van `layer` die bij `midi` hoort, op toonhoogte gebracht (Hermite) en op laagniveau. */
  const voice = (layer, midi, take) => {
    const p = layer.points.reduce((a, b) => (Math.abs(b.root - midi) < Math.abs(a.root - midi) ? b : a));
    const x = p.takes[take % p.takes.length], ratio = Math.pow(2, (midi - p.root + p.tune / 100) / 12);
    const y = new Float32Array(Math.floor((x.length - 3) / ratio));
    for (let i = 0; i < y.length; i++) {
      const t = i * ratio, k = Math.floor(t), f = t - k;
      const a = x[Math.max(0, k - 1)], b = x[k], c = x[k + 1], d = x[k + 2];
      y[i] = (b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)))) * p.norm;
    }
    return y;
  };
  /** Drie stemmen naar stereo: [signaal, pan -1..1, vertraging in s]. */
  const mixdown = (parts) => {
    const len = Math.max(...parts.map(([x, , d]) => x.length + Math.round(d * RATE)));
    const out = new Float32Array(len * 2);
    for (const [x, pan, d] of parts) {
      const a = (pan + 1) * Math.PI / 4, gl = Math.cos(a), gr = Math.sin(a), off = Math.round(d * RATE);
      for (let i = 0; i < x.length; i++) { out[(i + off) * 2] += x[i] * gl; out[(i + off) * 2 + 1] += x[i] * gr; }
    }
    return out;
  };
  const by = (layers, name) => layers.find((l) => l.name === name);
  const roots = [53, 56, 59, 62, 65, 68, 71, 74, 77, 80];
  const sect = (tp, sx, tb, takes) => roots.map((m) => ({
    root: m,
    takes: Array.from({ length: takes }, (_, r) => mixdown([
      [voice(by(TP, tp), m, r), -0.35, 0], [voice(by(SX, sx), m, r), 0, 0.005], [voice(by(TB, tb), m - 12, r), 0.35, 0.009],
    ])),
  }));
  // De lagen zijn al gestemd bij het mengen: niet nog eens meten.
  makeBank('horn-section.mmbs', 'Blazerssectie', 52, 82, [
    { name: 'zacht', lowVel: 0, highVel: 69, level: -9, loop: NONE, release: SUS_REL, fixed: true, points: sect('zacht', 'zacht', 'midden', 1) },
    { name: 'hard', lowVel: 70, highVel: 103, level: -3, loop: NONE, release: SUS_REL, fixed: true, points: sect('hard', 'hard', 'hard', 1) },
    { name: 'stoot', lowVel: 104, highVel: 127, level: -1, loop: ONE_SHOT, release: 0.05, fixed: true, points: sect('stoot hard', 'stoot', 'stoot hard', 2) },
  ], 2);
}
