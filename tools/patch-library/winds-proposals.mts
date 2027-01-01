// Voorstellen voor de patch-pool: de echte blazers in de sampler (trompet,
// bank 39; altsax, bank 40; trombone, bank 41; blazerssectie, bank 42) en de
// houtblazers, hoorn en tuba (banken 43 tot 48), elk met een demo.
//
//   node tools/mmb-mcp/node_modules/tsx/dist/cli.mjs tools/patch-library/winds-proposals.mts <uit> [banken, bv. 43,44]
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
import {
  seedAltoSaxPatch, seedBassoonPatch, seedClarinetPatch, seedFlutePatch, seedFrenchHornPatch, seedHornSectionPatch,
  seedOboePatch, seedTrombonePatch, seedTrumpetPatch, seedTubaPatch,
} from '../../editor/src/modular-mb/seedDrumKit';
import { checkPatch } from '../../editor/src/modular-mb/patchCheck';
import { bouncePatch, loadPatchJson, writeWav, type MidiEvent } from '../mmb-wasm/bounce.mts';

const outDir = process.argv[2];
if (!outDir) { console.error('gebruik: winds-proposals.mts <uit> [banken]'); process.exit(1); }
const only = process.argv[3]?.split(',').map(Number);

/** `len` in tellen. */
type Hit = [beat: number, note: number, vel: number, len?: number];
interface Spec { bank: number; title: string; tags: string[]; description: string; bpm: number; seed: (p: ModularProject) => ModularProject; hits: Hit[] }

/** Een lijn van acht tellen: eerst zacht, dan hard, dan stoten. `root` is de grondtoon. */
function line(root: number): Hit[] {
  const n = (s: number): number => root + s;
  return [
    [0, n(0), 60, 1.8], [2, n(3), 60, 0.9], [3, n(5), 64, 0.9],
    [4, n(7), 96, 1.8], [6, n(10), 100, 0.9], [7, n(12), 100, 0.9],
    [8, n(12), 110, 0.25], [8.75, n(12), 110, 0.25], [9.5, n(10), 120, 0.25], [10.5, n(7), 110, 0.25],
    [11, n(10), 120, 0.25], [11.5, n(12), 124, 0.25], [12, n(7), 98, 3],
  ];
}

/** Funk-stoten van de sectie: akkoordstoten op de zestienden, dan een aangehouden akkoord. */
function stabs(): Hit[] {
  const h: Hit[] = [];
  const chord = (t: number, notes: number[], vel: number, len: number): void => { for (const x of notes) h.push([t, x, vel, len]); };
  const e9 = [62, 68, 71], a9 = [67, 73, 76];
  for (let bar = 0; bar < 2; bar++) {
    const b = bar * 4, c = bar === 0 ? e9 : a9;
    chord(b, c, 120, 0.2); chord(b + 1.5, c, 112, 0.2); chord(b + 1.75, c, 120, 0.2); chord(b + 3, c, 112, 0.2); chord(b + 3.5, c.map((x) => x + 2), 122, 0.2);
  }
  chord(8, e9, 64, 1.8); chord(10, e9.map((x) => x + 2), 98, 1.8); chord(12, e9, 120, 0.2); chord(12.5, e9, 122, 0.2); chord(13, e9, 100, 2.5);
  return h;
}

const SPECS: Spec[] = [
  { bank: 42, title: 'Blazerssectie: trompet, altsax en trombone samen', bpm: 104, seed: seedHornSectionPatch, hits: stabs(),
    tags: ['klank/koper', 'techniek/sampler', 'stemmen/poly', 'sfeer/fel', 'tijdperk/jaren-70'],
    description: 'Een sectie van drie echte blazers onder elke toets: trompet links, altsax in het midden en de trombone een octaaf lager rechts. Bereik E3 tot A#5. '
      + 'De aanslag kiest de speelwijze: tot velocity 69 zacht geblazen, tot 103 hard, vanaf 104 een korte stoot met afwisselende opnames. Een aangehouden noot duurt hooguit vijf seconden. '
      + 'Samples: VSCO 2 Community Edition (Versilian Studios) en Weresax van Karoryfer Samples, CC0.' },
  { bank: 39, title: 'Trompet: echt geblazen, met stoten', bpm: 104, seed: seedTrumpetPatch, hits: line(65),
    tags: ['klank/koper', 'techniek/sampler', 'stemmen/poly', 'sfeer/helder', 'tijdperk/modern'],
    description: 'Een echte trompet in de sampler, E3 tot E6. Tot velocity 69 zacht geblazen, tot 103 hard, vanaf 104 een korte stoot en vanaf 116 een harde stoot; de stoten wisselen tussen twee opnames. '
      + 'Een aangehouden noot duurt hooguit vijf seconden. Samples: VSCO 2 Community Edition van Versilian Studios, CC0.' },
  { bank: 40, title: 'Altsax: echt geblazen, met stoten', bpm: 104, seed: seedAltoSaxPatch, hits: line(60),
    tags: ['klank/koper', 'techniek/sampler', 'stemmen/poly', 'sfeer/speels', 'tijdperk/modern'],
    description: 'Een echte altsaxofoon in de sampler, C3 tot A#5. Tot velocity 69 zacht geblazen, tot 103 hard met twee afwisselende opnames, vanaf 104 een korte stoot (de inzet van de harde noot). '
      + 'Een aangehouden noot duurt hooguit vijf seconden. Samples: Weresax van Karoryfer Samples, CC0.' },
  { bank: 41, title: 'Trombone: echt geblazen, met stoten en falls', bpm: 104, seed: seedTrombonePatch, hits: [...line(48), [16, 91, 110, 1.5], [18, 86, 110, 1.5]],
    tags: ['klank/koper', 'techniek/sampler', 'stemmen/poly', 'sfeer/donker', 'tijdperk/modern'],
    description: 'Een echte trombone in de sampler, A1 tot A#4. Drie sterktes voor de aangehouden noot (tot velocity 49, 84 en 103), vanaf 104 een korte stoot en vanaf 116 een harde. '
      + 'Op de toetsen G5 tot F7 zitten falls: de noot die wegglijdt, drie octaven boven de toon waar hij begint. '
      + 'Een aangehouden noot duurt hooguit vijf seconden. Samples: VSCO 2 Community Edition van Versilian Studios, CC0.' },
  { bank: 43, title: 'Fluit: echt geblazen, met stoten', bpm: 104, seed: seedFlutePatch, hits: line(72),
    tags: ['klank/lead', 'techniek/sampler', 'stemmen/poly', 'sfeer/dromerig', 'tijdperk/modern'],
    description: 'Een echte dwarsfluit in de sampler, C4 tot C7. Tot velocity 69 zacht zonder vibrato, tot 103 hard met vibrato, vanaf 104 een korte stoot en vanaf 116 een harde. De laagste noten zijn zacht opgenomen en hebben hoorbaar adem. '
      + 'Een aangehouden noot duurt hooguit vijf seconden. Samples: VSCO 2 Community Edition van Versilian Studios, CC0.' },
  { bank: 44, title: 'Klarinet: echt geblazen, met stoten', bpm: 104, seed: seedClarinetPatch, hits: line(60),
    tags: ['klank/lead', 'techniek/sampler', 'stemmen/poly', 'sfeer/speels', 'tijdperk/modern'],
    description: 'Een echte klarinet in de sampler, D3 tot F6. Drie sterktes voor de aangehouden noot (tot velocity 49, 84 en 103), vanaf 104 een korte stoot en vanaf 116 een harde; de stoten wisselen tussen twee opnames. '
      + 'Een aangehouden noot duurt hooguit vijf seconden. Samples: VSCO 2 Community Edition van Versilian Studios, CC0.' },
  { bank: 45, title: 'Hobo: echt geblazen, met stoten', bpm: 104, seed: seedOboePatch, hits: line(67),
    tags: ['klank/lead', 'techniek/sampler', 'stemmen/poly', 'sfeer/helder', 'tijdperk/modern'],
    description: 'Een echte hobo in de sampler, A#3 tot F6. Tot velocity 69 zacht zonder vibrato, tot 103 hard met vibrato, vanaf 104 een korte stoot en vanaf 116 een harde; de stoten wisselen tussen twee opnames. '
      + 'Een aangehouden noot duurt hooguit vijf seconden. Samples: VSCO 2 Community Edition van Versilian Studios, CC0.' },
  { bank: 46, title: 'Fagot: echt geblazen, met stoten', bpm: 104, seed: seedBassoonPatch, hits: line(43),
    tags: ['klank/bas', 'techniek/sampler', 'stemmen/poly', 'sfeer/speels', 'tijdperk/modern'],
    description: 'Een echte fagot in de sampler, A#1 tot D#5. Tot velocity 69 zacht geblazen, tot 103 hard, vanaf 104 een korte stoot en vanaf 116 een harde; de stoten wisselen tussen twee opnames. '
      + 'Een aangehouden noot duurt hooguit vijf seconden. Samples: VSCO 2 Community Edition van Versilian Studios, CC0.' },
  { bank: 47, title: 'Hoorn: echt geblazen, met stoten', bpm: 104, seed: seedFrenchHornPatch, hits: line(53),
    tags: ['klank/koper', 'techniek/sampler', 'stemmen/poly', 'sfeer/donker', 'tijdperk/modern'],
    description: 'Een echte hoorn in de sampler, A1 tot F5. Drie sterktes voor de aangehouden noot (tot velocity 49, 84 en 103), vanaf 104 een korte stoot en vanaf 116 een harde. Tussen C4 en D5 heeft de bron geen open opnames; daar is een noot tot zeven halve tonen verschoven. '
      + 'Een aangehouden noot duurt hooguit vijf seconden. Samples: VSCO 2 Community Edition van Versilian Studios, CC0.' },
  { bank: 48, title: 'Tuba: echt geblazen, met stoten', bpm: 104, seed: seedTubaPatch, hits: line(36),
    tags: ['klank/koper', 'techniek/sampler', 'stemmen/poly', 'sfeer/donker', 'tijdperk/modern'],
    description: 'Een echte tuba in de sampler, F1 tot D4. Tot velocity 69 zacht geblazen, tot 103 hard, vanaf 104 een korte stoot en vanaf 116 een harde; de stoten wisselen tussen drie of vier opnames. '
      + 'Een aangehouden noot duurt hooguit vijf seconden. Samples: VSCO 2 Community Edition van Versilian Studios, CC0.' },
];

fs.mkdirSync(outDir, { recursive: true });
const db = (x: number): number => (x > 0 ? Math.round(200 * Math.log10(x)) / 10 : -999);
const SR = 48000;
const report: Record<string, unknown>[] = [];

for (const s of SPECS) {
  if (only && !only.includes(s.bank)) continue;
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
  console.log(`${s.title.padEnd(46)} ${String(row.seconds).padStart(5)} s  ${row.notes} noten  piek ${row.peakDb}  rms ${row.rmsDb}`
    + (row.check.length ? `  controle: ${row.check.join(' | ')}` : '') + (row.warnings.length ? `  let op: ${row.warnings.join(' | ')}` : '') + (bad ? '  NaN!' : ''));
}
fs.writeFileSync(path.join(outDir, 'index.json'), JSON.stringify(report, null, 1));
