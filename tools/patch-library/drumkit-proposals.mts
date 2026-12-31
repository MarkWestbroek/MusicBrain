// Voorstellen voor de patch-pool: de drumstellen in de sampler (akoestisch,
// bank 31; CR-8000, bank 32; CR-78, bank 35; VL-1, bank 36) en de
// wereldpercussie (banken 33 en 34), plus de funkgitaar (bank 37, met STRUM)
// en de basgitaar (bank 38), elk met een demo.
//
//   node tools/mmb-mcp/node_modules/tsx/dist/cli.mjs tools/patch-library/drumkit-proposals.mts <uit>
//
// Schrijft per patch <slug>.patch.json, .mid en .wav (offline gerenderd met
// tools/mmb-wasm/bounce.mts) plus index.json, in de vorm die submit.mts
// instuurt. Dit script stuurt zelf niets naar de server. De patches zijn de
// seeds uit editor/src/modular-mb/seedDrumKit.ts; de samples zitten niet in
// de patch maar in de bank waar de Bank-knop naar wijst.

import fs from 'node:fs';
import path from 'node:path';
import { emptyModularProject, type ModularProject } from '../../editor/src/modular-mb/types';
import { patchSnapshot, encodeSmf } from '../../editor/src/modular-mb/sim/midiRecorder';
import { slugName } from '../../editor/src/modular-mb/sim/mediaLibrary';
import { seedBassGuitarPatch, seedCr78KitPatch, seedDrumKitPatch, seedFunkGuitarPatch, seedElectronicKitPatch, seedHandDrumsPatch, seedVl1KitPatch, seedWorldPercussionPatch } from '../../editor/src/modular-mb/seedDrumKit';
import { checkPatch } from '../../editor/src/modular-mb/patchCheck';
import { bouncePatch, loadPatchJson, writeWav, type MidiEvent } from '../mmb-wasm/bounce.mts';

const outDir = process.argv[2];
if (!outDir) { console.error('gebruik: drumkit-proposals.mts <uit>'); process.exit(1); }

/** `len` in tellen; weggelaten = een korte tik van 0,08 s (drums). */
type Hit = [beat: number, note: number, vel: number, len?: number];
interface Spec { title: string; tags: string[]; description: string; bpm: number; seed: (p: ModularProject) => ModularProject; hits: Hit[] }

/** Vier maten rock: de laatste met een roffel over de toms; crash op de één. */
function rock(): Hit[] {
  const h: Hit[] = [[0, 49, 110]];
  for (let bar = 0; bar < 4; bar++) {
    const b = bar * 4;
    for (let e = 0; e < 8; e++) {
      if (bar === 3 && e >= 4) break;
      h.push([b + e / 2, e === 7 && bar % 2 === 1 ? 46 : 42, e % 2 === 0 ? 96 : 62]);
    }
    h.push([b, 36, 112], [b + 2.5, 36, 92], [b + 1, 38, 108]);
    if (bar < 3) h.push([b + 3, 38, 112], [b + 3.75, 38, 44]);
    if (bar === 1) h.push([b + 1.75, 38, 36], [b + 3.5, 36, 84]);
  }
  const fill: [number, number][] = [[14, 38], [14.25, 38], [14.5, 50], [14.75, 50], [15, 47], [15.25, 47], [15.5, 43], [15.75, 41]];
  fill.forEach(([t, n], i) => h.push([t, n, 70 + i * 7]));
  h.push([16, 36, 120], [16, 57, 118]);
  return h;
}
/** Vier maten elektro: vier op de vloer, clap op twee en vier, koebel en conga's erdoor. */
function electro(): Hit[] {
  const h: Hit[] = [];
  for (let bar = 0; bar < 4; bar++) {
    const b = bar * 4;
    for (let q = 0; q < 4; q++) h.push([b + q, 36, q === 0 ? 120 : 104]);
    for (let s = 0; s < 16; s++) {
      if (s % 4 === 2) h.push([b + s / 4, 46, 90]);
      else h.push([b + s / 4, 42, s % 2 === 0 ? 84 : 56]);
    }
    h.push([b + 1, 39, 110], [b + 3, 39, 114], [b + 1, 38, 80], [b + 3, 38, 100]);
    if (bar % 2 === 1) h.push([b + 2.75, 56, 100], [b + 3.25, 56, 80], [b + 3.5, 56, 110]);
    if (bar >= 2) h.push([b + 0.75, 62, 100], [b + 1.5, 63, 110], [b + 2.25, 64, 104], [b + 2.5, 62, 84]);
    if (bar === 3) h.push([b + 3.5, 45, 100], [b + 3.75, 41, 116]);
    h.push([b + 3.75, 37, 70]);
  }
  h.push([0, 49, 104], [16, 36, 122], [16, 49, 120], [16, 75, 100]);
  return h;
}

/** Vier maten Latijns: clave 3-2, koebel op de tel, conga-tumbao, shaker in achtsten. */
function latin(): Hit[] {
  const h: Hit[] = [];
  for (let bar = 0; bar < 4; bar++) {
    const b = bar * 4;
    const clave = bar % 2 === 0 ? [0, 1.5, 3] : [1, 2];
    for (const t of clave) h.push([b + t, 75, 104]);
    for (let q = 0; q < 4; q++) h.push([b + q, 56, q % 2 === 0 ? 100 : 70]);
    for (let e = 0; e < 8; e++) h.push([b + e / 2, 82, e % 2 === 0 ? 80 : 50]);
    // tumbao: gedempt, klap, gedempt, open open
    h.push([b, 62, 60], [b + 0.5, 62, 50], [b + 1, 63, 112], [b + 1.5, 62, 55], [b + 2, 62, 60], [b + 2.5, 62, 50], [b + 3, 64, 104], [b + 3.5, 64, 96]);
    if (bar >= 2) h.push([b + 0.5, 60, 96], [b + 1.5, 61, 100], [b + 2.25, 60, 70], [b + 2.75, 60, 108], [b + 3.5, 67, 92], [b + 3.75, 68, 100]);
    if (bar % 2 === 1) h.push([b + 2, 73, 90], [b + 3, 74, 100]);
  }
  h.push([16, 64, 120], [16, 54, 110], [16, 39, 110]);
  return h;
}
/** Een rondje langs de handtrommels: darbuka (maqsum), bobobo, cajon, lijsttrommel, tabla. */
function hands(): Hit[] {
  const h: Hit[] = [];
  // twee maten maqsum: doom tak . tak doom . tak .
  for (let bar = 0; bar < 2; bar++) {
    const b = bar * 4;
    h.push([b, 41, 112], [b + 0.5, 42, 100], [b + 1.5, 42, 96], [b + 2, 41, 108], [b + 3, 42, 104], [b + 3.5, 43, 70], [b + 1, 43, 48], [b + 2.5, 43, 52]);
  }
  // twee maten bobobo: bas op de tel, tenor en treble erdoor, oplopend in sterkte
  for (let bar = 2; bar < 4; bar++) {
    const b = bar * 4;
    for (let q = 0; q < 4; q++) h.push([b + q, 53, 96 + 6 * q]);
    [[0.5, 54], [1, 56], [1.5, 55], [2.25, 58], [2.5, 60], [2.75, 59], [3.25, 57], [3.5, 61], [3.75, 60]].forEach(([t, n], i) => h.push([b + t!, n!, 60 + 7 * i]));
  }
  // twee maten cajon en lijsttrommel
  for (let bar = 4; bar < 6; bar++) {
    const b = bar * 4;
    h.push([b, 50, 112], [b + 1, 51, 100], [b + 1.5, 52, 60], [b + 2, 50, 90], [b + 2.5, 50, 100], [b + 3, 51, 108], [b + 3.5, 52, 72], [b + 3.75, 52, 84]);
    h.push([b, 44, 100], [b + 2, 47, 96], [b + 3, 48, 90]);
  }
  // twee maten tabla
  const tabla: [number, number][] = [[0, 65], [0.5, 75], [1, 79], [1.5, 80], [2, 78], [2.5, 72], [3, 83], [3.5, 75], [4, 68], [4.5, 77], [5, 81], [5.5, 82], [6, 78], [6.5, 79], [7, 80], [7.5, 73]];
  tabla.forEach(([t, n], i) => h.push([24 + t, n, 84 + (i % 4 === 0 ? 24 : 0)]));
  h.push([32, 65, 120], [32, 83, 112], [32, 62, 100]);
  return h;
}

/** Vier maten in de stijl van een ritmebox uit 1978: bossa op de CR-78. */
function cr78(): Hit[] {
  const h: Hit[] = [];
  for (let bar = 0; bar < 4; bar++) {
    const b = bar * 4;
    h.push([b, 36, 110], [b + 1.5, 36, 80], [b + 2, 36, 100], [b + 3.5, 36, 80]);
    for (const t of bar % 2 === 0 ? [0, 1.5, 3] : [1, 2.5]) h.push([b + t, 37, 104]);
    for (let e = 0; e < 8; e++) h.push([b + e / 2, e === 7 ? 46 : 42, e % 2 === 0 ? 100 : 60]);
    for (let s = 0; s < 16; s++) if (s % 2 === 1) h.push([b + s / 4, 70, 56]);
    if (bar >= 1) h.push([b + 0.5, 63, 100], [b + 1, 64, 108], [b + 2.5, 62, 80], [b + 3, 63, 104], [b + 3.25, 64, 90]);
    if (bar >= 2) h.push([b, 56, 100], [b + 2, 56, 80], [b + 1.5, 60, 100], [b + 1.75, 61, 104], [b + 3, 54, 100]);
    if (bar === 3) h.push([b + 2, 73, 100], [b + 3, 74, 110], [b + 3.5, 38, 100], [b + 3.75, 38, 116]);
  }
  h.push([16, 36, 120], [16, 49, 116], [16, 75, 100]);
  return h;
}
/** Vier maten Rock 2 van de VL-1 (P.I.S.IPP.P.S.I.), met de aanslag als enige dynamiek. */
function vl1(): Hit[] {
  const row = 'P.I.S.IPP.P.S.I.';
  const note: Record<string, number> = { P: 36, I: 42, S: 38 };
  const h: Hit[] = [];
  for (let bar = 0; bar < 4; bar++) {
    [...row].forEach((c, i) => { if (c !== '.') h.push([bar * 4 + i / 4, note[c]!, i % 4 === 0 ? 116 : 60 + 10 * bar]); });
    if (bar === 3) h.push([bar * 4 + 3.25, 38, 90], [bar * 4 + 3.75, 38, 110]);
  }
  h.push([16, 36, 124]);
  return h;
}

/** Funkslag in zestienden op E9, hoog op de hals: X = akkoord, s = gedempt, t = dode tik. */
function funk(): Hit[] {
  const E9 = [62, 66, 68, 71], Eb9 = E9.map((n) => n - 1), A13 = [61, 66, 67, 73];
  const rows = ['X.tX.ttXt.sXt.tt', 'X.tX.ttXt.sX.ttt', 'X.tX.ttXt.sXt.tt', 'XtsXt.ttX.X.tttt'];
  const h: Hit[] = [];
  rows.forEach((row, bar) => {
    [...row].forEach((c, i) => {
      if (c === '.') return;
      const t = bar * 4 + i / 4;
      const chord = bar === 3 && i >= 8 && i < 12 ? A13 : bar % 2 === 1 && i === 11 ? Eb9 : E9;
      const [vel, len] = c === 'X' ? [116, 0.2] : c === 's' ? [70, 0.1] : [26, 0.1];
      for (const n of chord) h.push([t, n, vel, len]);
    });
  });
  for (const n of E9) h.push([16, n, 120, 1.5]);
  return h;
}

/** Baslijn in E: grondtoon, dode noten ertussen, octaaf en een loopje omhoog. */
function bassline(): Hit[] {
  const h: Hit[] = [];
  for (let bar = 0; bar < 4; bar++) {
    const b = bar * 4, root = bar === 2 ? 33 : 28;
    h.push([b, root, 112, 0.45], [b + 0.75, root, 24, 0.1], [b + 1, root + 12, 104, 0.2], [b + 1.5, root, 24, 0.1],
      [b + 1.75, root, 92, 0.2], [b + 2.5, root + 10, 100, 0.2], [b + 2.75, root, 24, 0.1], [b + 3, root + 12, 108, 0.2]);
    if (bar === 1) h.push([b + 3.5, 31, 96, 0.2], [b + 3.75, 32, 100, 0.2]);
    if (bar === 3) h.push([b + 3.25, 26, 96, 0.2], [b + 3.5, 27, 100, 0.2], [b + 3.75, 27, 24, 0.1]);
  }
  h.push([16, 28, 118, 2]);
  return h;
}

const SPECS: Spec[] = [
  { title: 'Drumstel: akoestisch, met aanslaglagen', bpm: 104, seed: seedDrumKitPatch, hits: rock(),
    tags: ['klank/drums', 'techniek/sampler', 'stemmen/poly', 'sfeer/helder', 'tijdperk/modern'],
    description: 'Een akoestisch drumstel op de General MIDI-noten: basdrum 35/36, snare 38/40 (37 is de gedempte slag), hihat 42 dicht, 44 pedaal en 46 open, toms 41 tot 50, crash 49/57, china 52, ride 51/59 en de bel op 53. '
      + 'Elke trommel heeft drie tot acht aanslaglagen en wisselt tussen meerdere opnames, zodat een roffel niet als een machine klinkt. De dichte hihat dempt de open. '
      + 'Samples: MuldjordKit van Lars Muldjord (FreePats-versie), CC BY 4.0.' },
  { title: 'Drumstel: elektronisch, de CR-8000 op noten', bpm: 118, seed: seedElectronicKitPatch, hits: electro(),
    tags: ['klank/drums', 'techniek/sampler', 'stemmen/poly', 'sfeer/fel', 'tijdperk/jaren-80'],
    description: 'De veertien stemmen van de CR-8000 op de General MIDI-noten: basdrum 35/36, rimshot 37, snare 38/40, handclap 39, toms 41 tot 50, hihat 42/44 dicht en 46 open, bekken 49/51/57, koebel 56, conga 62/63/64 en claves 75. '
      + 'Vanaf velocity 96 klinkt een slag met accent. De dichte hihat dempt de open. De samples komen uit de eigen CR-8000-module van MusicBrain.' },
  { title: 'Drumstel: de CR-78 op noten', bpm: 112, seed: seedCr78KitPatch, hits: cr78(),
    tags: ['klank/drums', 'techniek/sampler', 'stemmen/poly', 'sfeer/speels', 'tijdperk/jaren-70'],
    description: 'De klanken van de CR-78 op de General MIDI-noten: basdrum 35/36, rimshot 37, snare 38 en 40, hihat 42/44 en 46 open, bekken 49/57 en 51 kort, tamboerijn 54, koebel 56, bongo 60/61, conga 62 tot 64, maracas 70, guiro 73/74 en claves 75. '
      + 'Vanaf velocity 96 klinkt een slag met accent. De dichte hihat dempt de open. De samples komen uit de eigen CR-78-module van MusicBrain.' },
  { title: 'Drumstel: de Casio VL-1 op noten', bpm: 120, seed: seedVl1KitPatch, hits: vl1(),
    tags: ['klank/drums', 'techniek/sampler', 'stemmen/poly', 'sfeer/speels', 'tijdperk/jaren-80'],
    description: 'Po, Pi en Sha, de drie klanken van de ritmebox in de Casio VL-1, op de General MIDI-noten: Po op 35/36, Sha op 38/40 en Pi op 37, 42, 44 en 46. '
      + 'De chip kent geen accent; hier regelt de aanslag het volume. De samples komen uit de eigen VL-RHYTHM-module van MusicBrain.' },
  { title: 'Funkgitaar: geslagen akkoorden met dode tikken', bpm: 100, seed: seedFunkGuitarPatch, hits: funk(),
    tags: ['techniek/sampler', 'stemmen/poly', 'sfeer/speels', 'tijdperk/jaren-70'],
    description: 'Een elektrische gitaar in de sampler met STRUM ervoor: elk akkoord wordt een slag, om en om neer en op. '
      + 'De aanslag kiest de speelwijze: zacht is de dode tik, midden een gedempte korte noot, hard klinkt door tot je loslaat. '
      + 'Speel akkoorden hoog op het klavier en vul de zestienden met zachte tikken. Samples: Black And Green Guitars van Karoryfer Samples, CC0.' },
  { title: 'Basgitaar: geplukt, met dode noten', bpm: 100, seed: seedBassGuitarPatch, hits: bassline(),
    tags: ['klank/bas', 'techniek/sampler', 'stemmen/poly', 'sfeer/donker', 'tijdperk/modern'],
    description: 'Een elektrische basgitaar met vijf snaren in de sampler, lage B tot D4. Zacht aanslaan geeft een dode noot, daarboven twee aanslaglagen; loslaten dempt de snaar af. '
      + 'Samples: Black And Blue Basses van Karoryfer Samples, CC0.' },
  { title: 'Wereldpercussie: conga, bongo en klein slagwerk', bpm: 100, seed: seedWorldPercussionPatch, hits: latin(),
    tags: ['klank/drums', 'techniek/sampler', 'stemmen/poly', 'sfeer/speels', 'tijdperk/modern'],
    description: 'Latijnse en kleine percussie op de General MIDI-noten: handklap 39, tamboerijn 54, koebel 56, vibraslap 58, bongo 60/61, quinto 62 gedempt en 63 open, tumba 64, agogo 67/68, cabasa 69, maracas 70, guiro 73/74, claves 75, houtblok 76/77, shaker 82 en castagnetten 85. '
      + 'Vanaf noot 86 nog negentien klanken: conga open en gedempt, gedempte tumba en bongo, meer koebellen, shakers, klappende groep en vingerbekkens. '
      + 'Twee tot vier aanslaglagen, en waar er meerdere opnames zijn wisselen die af. Samples: Versilian Community Sample Library en FreePats, CC0.' },
  { title: 'Handtrommels: darbuka, bobobo, cajon en tabla', bpm: 96, seed: seedHandDrumsPatch, hits: hands(),
    tags: ['klank/drums', 'techniek/sampler', 'stemmen/poly', 'sfeer/rustig', 'tijdperk/modern'],
    description: 'Handtrommels van overal: darbuka 36 tot 40 (vijf slagen) en 41 doom, 42 tak, 43 pa; lijsttrommel groot 44 tot 46 en klein 47 tot 49; cajon 50 tot 52; bobobo uit Ghana 53 tot 61 (bas, tenor en treble); spleettrommel 62/63; tabla 64 tot 83. '
      + 'De bobobo heeft vier aanslaglagen met drie opnames per laag, de andere trommels twee of drie lagen; de tabla heeft er geen. '
      + 'Samples: Versilian Community Sample Library, Karoryfer Gogodze Phu Vol I, FreePats en de tabla uit Sonic Pi, alle CC0.' },
];

fs.mkdirSync(outDir, { recursive: true });
const db = (x: number): number => (x > 0 ? Math.round(200 * Math.log10(x)) / 10 : -999);
const SR = 48000;
const report: Record<string, unknown>[] = [];

for (const s of SPECS) {
  const p = s.seed(emptyModularProject());
  const patch = p.patches.find((x) => x.id === p.activePatchId)!;
  const snap = patchSnapshot(p, patch);
  const slug = slugName(s.title);
  const json = JSON.stringify(snap, null, 1);
  const lp = loadPatchJson(json, slug);
  const check = checkPatch(lp.patch, lp.project).filter((f) => f.kind !== 'signal-mismatch').map((f) => f.message);
  const beat = 60 / s.bpm;
  const events: MidiEvent[] = s.hits.flatMap(([t, n, vel, len]): MidiEvent[] => [
    { t: t * beat, status: 0x90, d1: n, d2: vel }, { t: t * beat + (len ? len * beat : 0.08), status: 0x80, d1: n, d2: 0 },
  ]).sort((a, b) => a.t - b.t || a.status - b.status);
  const seconds = Math.max(...events.map((e) => e.t)) + 0.2;
  const r = bouncePatch(lp.project, lp.patch, { sampleRate: SR, seconds, tail: 3, events });
  fs.writeFileSync(path.join(outDir, `${slug}.patch.json`), json);
  writeWav(path.join(outDir, `${slug}.wav`), r.left, r.right, SR, 'i24');
  fs.writeFileSync(path.join(outDir, `${slug}.mid`), encodeSmf(events.map((x) => ({ ...x, t: x.t * 1000 })), { lengthMs: r.seconds * 1000, name: s.title, bpm: s.bpm }));
  let peak = 0, sq = 0, bad = 0;
  for (let k = 0; k < r.left.length; k++) {
    const a = r.left[k]!, b = r.right[k]!;
    if (!Number.isFinite(a) || !Number.isFinite(b)) { bad++; continue; }
    peak = Math.max(peak, Math.abs(a), Math.abs(b)); sq += a * a + b * b;
  }
  const row = {
    slug, title: s.title, from: s.title, tags: s.tags, description: s.description, seconds: Math.round(r.seconds * 10) / 10,
    peakDb: db(peak), rmsDb: db(Math.sqrt(sq / (2 * r.left.length))), bad, notes: s.hits.length,
    check: [...lp.findings, ...check], warnings: r.warnings,
  };
  report.push(row);
  console.log(`${s.title.padEnd(46)} ${String(row.seconds).padStart(5)} s  ${row.notes} slagen  piek ${row.peakDb}  rms ${row.rmsDb}`
    + (row.check.length ? `  controle: ${row.check.join(' | ')}` : '') + (row.warnings.length ? `  let op: ${row.warnings.join(' | ')}` : '') + (bad ? '  NaN!' : ''));
}
fs.writeFileSync(path.join(outDir, 'index.json'), JSON.stringify(report, null, 1));
