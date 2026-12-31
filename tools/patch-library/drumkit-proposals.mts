// Voorstellen voor de patch-pool: de twee drumstellen in de sampler
// (akoestisch, bank 31; elektronisch, bank 32), elk met een demo.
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
import { seedDrumKitPatch, seedElectronicKitPatch } from '../../editor/src/modular-mb/seedDrumKit';
import { checkPatch } from '../../editor/src/modular-mb/patchCheck';
import { bouncePatch, loadPatchJson, writeWav, type MidiEvent } from '../mmb-wasm/bounce.mts';

const outDir = process.argv[2];
if (!outDir) { console.error('gebruik: drumkit-proposals.mts <uit>'); process.exit(1); }

type Hit = [beat: number, note: number, vel: number];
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
  const events: MidiEvent[] = s.hits.flatMap(([t, n, vel]): MidiEvent[] => [
    { t: t * beat, status: 0x90, d1: n, d2: vel }, { t: t * beat + 0.08, status: 0x80, d1: n, d2: 0 },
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
