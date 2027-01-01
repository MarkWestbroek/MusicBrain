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

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { NONE, ONE_SHOT, RATE, SUS_FADE, SUS_REL, SUS_SEC, decode as read, makeBank as write, root, trim, vsco } from './winds-common.mjs';

const [src, outArg] = process.argv.slice(2);
if (!src) { console.error('gebruik: winds-to-mmbs.mjs <bronmap> [uitmap]'); process.exit(1); }
const outDir = outArg ?? join(root, 'editor/public/banks');
if (!existsSync(outDir)) throw new Error(`geen map ${outDir}`);
const KPC = ['c', 'db', 'd', 'eb', 'e', 'f', 'gb', 'g', 'ab', 'a', 'bb', 'b'];
/** Nootnaam zoals Weresax hem schrijft (db2 = 49). */
const kar = (midi) => `${KPC[midi % 12]}${Math.floor(midi / 12) - 2}`;
const decode = (dir, file) => read(join(src, dir, file));
const makeBank = (...args) => write(outDir, ...args);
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
