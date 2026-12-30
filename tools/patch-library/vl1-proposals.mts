// Voorstellen voor de patch-pool met de Casio VL-1-modules (VL-TONE, VL-RHYTHM).
//
//   node tools/mmb-mcp/node_modules/tsx/dist/cli.mjs tools/patch-library/vl1-proposals.mts <uit>
//
// Schrijft per patch <slug>.patch.json, .mid en .wav (offline gerenderd met
// tools/mmb-wasm/bounce.mts) plus index.json, in de vorm die submit.mts
// instuurt. Dit script stuurt zelf niets naar de server. Tags hebben de vorm
// as/woord (TAG_AXES in editor/src/modular-mb/sim/patchPool.ts).

import fs from 'node:fs';
import path from 'node:path';
import {
  emptyModularProject, resolvePorts, canConnect,
  type ModularProject, type ModuleInstance, type Patch, type PatchConnection,
  type PolyGroup, type Rack, type RackSlot, type ControlValue,
} from '../../editor/src/modular-mb/types';
import { uid } from '../../editor/src/modular-mb/store';
import { patchSnapshot, encodeSmf } from '../../editor/src/modular-mb/sim/midiRecorder';
import { slugName } from '../../editor/src/modular-mb/sim/mediaLibrary';
import { seedInternals } from '../../editor/src/modular-mb/seedModules';
import { sanitizeControls } from '../../editor/src/modular-mb/recipe/compile';
import { checkPatch } from '../../editor/src/modular-mb/patchCheck';
import { bouncePatch, loadPatchJson, writeWav, type MidiEvent } from '../mmb-wasm/bounce.mts';

const outDir = process.argv[2];
if (!outDir) { console.error('gebruik: vl1-proposals.mts <uit>'); process.exit(1); }

type Ctl = Record<string, ControlValue>;
interface Mod { k: string; t: string; ctl?: Ctl; per?: boolean }
/** [tel, noot of akkoord, duur in tellen, velocity] */
type Hit = [number, number | number[], number, number?];
interface Spec {
  title: string; tags: string[]; description: string; voices?: number;
  mods: Mod[]; cables: [string, string][];
  bpm?: number; hits?: Hit[]; seconds?: number; tail?: number;
}

const warnings: string[] = [];

function build(p0: ModularProject, s: Spec): { p: ModularProject; patch: Patch } {
  const N = Math.max(1, s.voices ?? 1);
  const inst = new Map<string, ModuleInstance[]>();
  const slots: RackSlot[] = [];
  const polyGroups: PolyGroup[] = [];
  const controlState: Record<string, Ctl> = {};
  let offset = 0;
  for (const m of s.mods) {
    const typeId = `tp_mmb_${m.t}`;
    const proto = p0.modules.find((x) => x.typeId === typeId);
    const type = p0.moduleTypes.find((x) => x.id === typeId);
    if (!proto || !type) throw new Error(`${s.title}: moduletype ${typeId} ontbreekt`);
    const list = Array.from({ length: m.per && N > 1 ? N : 1 }, (): ModuleInstance => ({ ...proto, id: uid('mod'), internal: false }));
    inst.set(m.k, list);
    list.forEach((mod, v) => {
      slots.push({ id: uid('slot'), moduleId: mod.id, row: v, hpOffset: offset });
      const w: string[] = [];
      const ctl: Ctl = sanitizeControls(type, m.ctl ?? {}, w);
      for (const x of w) warnings.push(`${s.title}/${m.k}: ${x}`);
      if (typeId === 'tp_mmb_midiin') { ctl.channel = ctl.channel ?? 0; ctl.voiceCount = N; }
      if (Object.keys(ctl).length) controlState[mod.id] = ctl;
    });
    offset += list[0]!.visual.hpWidth;
    if (N > 1 && m.per) {
      polyGroups.push({ id: uid('poly'), label: m.k, voiceCount: N, members: list.map((mod) => ({ kind: 'module' as const, moduleId: mod.id })) });
    }
  }
  const perVoice = N > 1 && s.mods.some((m) => m.per);
  const rack: Rack = {
    id: uid('rack'), name: `${s.title} rack`, description: s.description,
    rows: perVoice ? N : 1, hpPerRow: Math.max(64, offset + 4), slots, kind: 'physical', polyGroups,
  };
  const end = (ref: string) => {
    const dot = ref.indexOf('.');
    const list = inst.get(ref.slice(0, dot));
    if (!list) throw new Error(`${s.title}: onbekende module in kabel "${ref}"`);
    return { moduleId: list[0]!.id, portId: ref.slice(dot + 1) };
  };
  const connections: PatchConnection[] = s.cables.map(([a, b]) => ({ id: uid('conn'), from: end(a), to: end(b) }));
  const patch: Patch = {
    id: uid('patch'), name: s.title, description: s.description,
    voiceCount: N, rackIds: [rack.id], connections, controlState, envelopes: [], lfos: [],
  };
  const p: ModularProject = {
    ...p0, racks: [...p0.racks, rack], modules: [...p0.modules, ...[...inst.values()].flat()],
    patches: [...p0.patches, patch], activeRackId: rack.id, activePatchId: patch.id,
  };
  // Elke kabel: bestaan de poorten en past het signaal?
  const byId = new Map(p.modules.map((m) => [m.id, m]));
  for (const c of connections) {
    const fm = byId.get(c.from.moduleId)!, tm = byId.get(c.to.moduleId)!;
    const fp = resolvePorts(fm, p.moduleTypes).find((q) => q.id === c.from.portId && q.direction === 'out');
    const tp = resolvePorts(tm, p.moduleTypes).find((q) => q.id === c.to.portId && q.direction === 'in');
    if (!fp) throw new Error(`${s.title}: ${fm.typeId} heeft geen uitgang "${c.from.portId}"`);
    if (!tp) throw new Error(`${s.title}: ${tm.typeId} heeft geen ingang "${c.to.portId}"`);
    if (!canConnect(fp.signalType, tp.signalType)) throw new Error(`${s.title}: ${fm.typeId}.${fp.id} past niet op ${tm.typeId}.${tp.id}`);
  }
  return { p, patch };
}

function eventsOf(s: Spec): MidiEvent[] {
  const beat = 60 / (s.bpm ?? 100);
  const ev: MidiEvent[] = [];
  for (const [t, n, dur, vel] of s.hits ?? []) {
    for (const note of Array.isArray(n) ? n : [n]) {
      ev.push({ t: t * beat, status: 0x90, d1: note, d2: vel ?? 100 });
      ev.push({ t: (t + dur) * beat - 0.005, status: 0x80, d1: note, d2: 0 });
    }
  }
  return ev.sort((a, b) => a.t - b.t || a.status - b.status);
}
/** Een reeks noten achter elkaar; null is een rust. */
const run = (start: number, step: number, len: number, notes: (number | null)[], vel = 100): Hit[] =>
  notes.flatMap((n, i): Hit[] => (n === null ? [] : [[start + i * step, n, len, vel]]));

// De acht cijfers van het ADSR-getal van de VL-1 als knopstanden.
const adsr = (code: string, extra: Ctl = {}): Ctl => {
  const d = code.split('').map(Number);
  return { sound: d[0]!, attack: d[1]!, decay: d[2]!, suslevel: d[3]!, sustime: d[4]!, release: d[5]!, vibrato: d[6]!, tremolo: d[7]!, octave: 1, tune: 0, level: 0.8, ...extra };
};
const BRON = ' Gebouwd met VL-TONE en VL-RHYTHM, nagebouwd naar de VL1-emulatie van PolyValens; nog niet geijkt tegen een echt apparaat.';

const SPECS: Spec[] = [
  { title: 'VL-1: piano met Rock 1', tags: ['klank/keys', 'klank/drums', 'stemmen/mono', 'sfeer/speels', 'tijdperk/jaren-80'],
    description: 'De Casio VL-1 zoals hij uit de doos kwam: de pianoklank (ADSR 00453200) boven het ritme Rock 1, droog en zonder effecten. Dit is de combinatie die begin jaren tachtig op de hitlijsten te horen was. Kies een ander ritme met Rhythm en een andere klank met Sound; het tempo staat op de ritmebox.' + BRON,
    mods: [
      { k: 'mi', t: 'midiin' },
      { k: 'tone', t: 'vltone', ctl: adsr('00453200') },
      { k: 'box', t: 'vlrhythm', ctl: { rhythm: 4, tempo: 150, run: 1, extclock: 0, level: 0.8 } },
      { k: 'mix', t: 'mixer', ctl: { vol1: 0.9, pan1: 0, vol2: 0.65, pan2: 0, vol3: 0, vol4: 0 } },
      { k: 'out', t: 'out', ctl: { level: 0.85 } },
    ],
    cables: [['mi.pitch', 'tone.voct'], ['mi.gate', 'tone.gate'], ['tone.out', 'mix.in1'], ['box.out', 'mix.in2'], ['mix.out_l', 'out.l'], ['mix.out_r', 'out.r']],
    bpm: 150, tail: 2,
    hits: [...run(8, 1, 0.45, [60, 60, 60, null, 60, 60, 60, null, 64, 64, 64, null, 62, 62, 60, null]),
      ...run(24, 1, 0.45, [60, 60, 60, null, 60, 60, 60, null, 65, 65, 65, null, 67, 64, 60, null])] },

  { title: 'VL-1: Fantasy in de ruimte', tags: ['klank/lead', 'klank/fx', 'stemmen/mono', 'sfeer/dromerig', 'tijdperk/jaren-80'],
    description: 'De klank Fantasy (ADSR 10099630): een blokgolf een octaaf hoger met trage vibrato en lange uitklank, hier door een BBD-chorus en een plaatgalm. Het trapsgewijze uitsterven van de envelope blijft hoorbaar; dat is het karakter van de chip. Speel langzame melodieën.' + BRON,
    mods: [
      { k: 'mi', t: 'midiin' },
      { k: 'tone', t: 'vltone', ctl: adsr('10099630') },
      { k: 'cho', t: 'bbd_chorus', ctl: { rate: 0.5, depth: 0.5, delay: 9, feedback: 0, mix: 0.5, spread: 1, age: 0.4, tone: 0.55 } },
      { k: 'rev', t: 'reverb', ctl: { size: 0.8, mode: 0, damp: 0.45, predelay: 25, mod: 0.35, mix: 0.4 } },
      { k: 'out', t: 'out', ctl: { level: 0.85 } },
    ],
    cables: [['mi.pitch', 'tone.voct'], ['mi.gate', 'tone.gate'], ['tone.out', 'cho.in_l'], ['cho.out_l', 'rev.in_l'], ['cho.out_r', 'rev.in_r'], ['rev.out_l', 'out.l'], ['rev.out_r', 'out.r']],
    bpm: 72, tail: 5,
    hits: [[0, 57, 1.8], [2, 60, 0.9], [3, 64, 0.9], [4, 62, 2.8], [7, 59, 0.9], [8, 60, 1.8], [10, 64, 0.9], [11, 67, 0.9], [12, 69, 3.5]] },

  { title: 'VL-1: viool met bandecho', tags: ['klank/lead', 'klank/fx', 'stemmen/mono', 'sfeer/dromerig', 'tijdperk/jaren-80'],
    description: 'De vioolklank (ADSR 23099130): een rijtje pulsen van afnemende breedte, met trage aanzet en vibrato, door een bandecho en een beetje veergalm. Houd de noten lang aan; de echo vult de rusten.' + BRON,
    mods: [
      { k: 'mi', t: 'midiin' },
      { k: 'tone', t: 'vltone', ctl: adsr('23099130') },
      { k: 'echo', t: 'tape_echo', ctl: { time: 0.38, feedback: 0.45, mix: 0.35, tone: 0.5, wow: 0.35, flutter: 0.2, drive: 0.3 } },
      { k: 'rev', t: 'reverb', ctl: { size: 0.5, mode: 1, damp: 0.5, predelay: 10, mod: 0.2, mix: 0.2 } },
      { k: 'out', t: 'out', ctl: { level: 0.85 } },
    ],
    cables: [['mi.pitch', 'tone.voct'], ['mi.gate', 'tone.gate'], ['tone.out', 'echo.in'], ['echo.out', 'rev.in_l'], ['rev.out_l', 'out.l'], ['rev.out_r', 'out.r']],
    bpm: 80, tail: 5,
    hits: [[0, 62, 1.9], [2, 65, 0.9], [3, 69, 2.9], [6, 67, 0.9], [7, 65, 0.9], [8, 64, 1.9], [10, 60, 1.9], [12, 62, 3.6]] },

  { title: 'VL-1: fluitkwartet', tags: ['klank/pad', 'klank/keys', 'stemmen/poly', 'sfeer/rustig', 'tijdperk/jaren-80'],
    description: 'Vier VL-1-stemmen naast elkaar, wat het origineel niet kon: de fluitklank (ADSR 33099130, een blokgolf met trage aanzet en vibrato) vierstemmig, door een ensemble-chorus en een plaatgalm. Elke stem heeft een eigen vibrato, dus akkoorden zweven vanzelf.' + BRON,
    voices: 4,
    mods: [
      { k: 'mi', t: 'midiin' },
      { k: 'tone', t: 'vltone', per: true, ctl: adsr('33099130') },
      // Elke stem komt op een eigen mixerkanaal uit, licht over het stereobeeld verdeeld.
      { k: 'mix', t: 'mixer', ctl: { vol1: 0.7, pan1: -0.45, vol2: 0.7, pan2: 0.45, vol3: 0.7, pan3: -0.15, vol4: 0.7, pan4: 0.15 } },
      { k: 'ens', t: 'ensemble', ctl: { depth: 0.6, slow: 0.6, fast: 6, tone: 0.55, mix: 0.7, level: 1 } },
      { k: 'rev', t: 'reverb', ctl: { size: 0.7, mode: 0, damp: 0.45, predelay: 20, mod: 0.3, mix: 0.3 } },
      { k: 'out', t: 'out', ctl: { level: 0.85 } },
    ],
    cables: [['mi.pitch', 'tone.voct'], ['mi.gate', 'tone.gate'], ['tone.out', 'mix.in1'], ['mix.out_l', 'ens.in_l'], ['mix.out_r', 'ens.in_r'],
      ['ens.out_l', 'rev.in_l'], ['ens.out_r', 'rev.in_r'], ['rev.out_l', 'out.l'], ['rev.out_r', 'out.r']],
    bpm: 66, tail: 4,
    hits: [[0, [60, 64, 67], 3.6, 90], [4, [57, 60, 64, 69], 3.6, 90], [8, [53, 60, 65, 69], 3.6, 90], [12, [55, 59, 62, 67], 4, 90]] },

  { title: 'VL-1: sirene van de toekomst', tags: ['klank/lead', 'klank/fx', 'stemmen/mono', 'sfeer/fel', 'tijdperk/jaren-80'],
    description: 'Electro 3 met de langste uitklank en tremolo (ADSR 90099924): de vioolgolf die tientallen keren per seconde een octaaf heen en weer springt. Door een digitale echo met kruiskoppeling en een plaatgalm. Korte noten laten een lange staart achter.' + BRON,
    mods: [
      { k: 'mi', t: 'midiin' },
      { k: 'tone', t: 'vltone', ctl: adsr('90099924') },
      { k: 'echo', t: 'digital_echo', ctl: { time: 0.3, ratio: 1.5, feedback: 0.5, cross: 0.4, mod_rate: 0.6, mod_depth: 0.2, bits: 10, band: 6000, mix: 0.35 } },
      { k: 'rev', t: 'reverb', ctl: { size: 0.75, mode: 0, damp: 0.4, predelay: 20, mod: 0.4, mix: 0.3 } },
      { k: 'out', t: 'out', ctl: { level: 0.8 } },
    ],
    cables: [['mi.pitch', 'tone.voct'], ['mi.gate', 'tone.gate'], ['tone.out', 'echo.in_l'], ['echo.out_l', 'rev.in_l'], ['echo.out_r', 'rev.in_r'], ['rev.out_l', 'out.l'], ['rev.out_r', 'out.r']],
    bpm: 100, tail: 6,
    hits: [[0, 48, 0.4], [2, 60, 0.4], [4, 55, 0.4], [6, 67, 1.5], [10, 72, 0.4], [12, 60, 2]] },

  { title: 'VL-1: bossa nova met echo (zelfspelend)', tags: ['klank/drums', 'klank/fx', 'stemmen/zelfspelend', 'sfeer/speels', 'tijdperk/jaren-80'],
    description: 'Alleen de ritmebox: Po, Pi en Sha in het ritme Bossa nova, door een bandecho op driekwart tel en een korte plaatgalm. Speelt vanzelf; kies een ander ritme met Rhythm en draai aan Tempo. De drie klanken zijn blokgolfstoten en ruis uit een schuifregister, geen samples.' + BRON,
    mods: [
      { k: 'box', t: 'vlrhythm', ctl: { rhythm: 6, tempo: 124, run: 1, extclock: 0, level: 0.8 } },
      { k: 'echo', t: 'tape_echo', ctl: { time: 0.363, feedback: 0.35, mix: 0.3, tone: 0.45, wow: 0.25, flutter: 0.2, drive: 0.4 } },
      { k: 'rev', t: 'reverb', ctl: { size: 0.35, mode: 0, damp: 0.5, predelay: 5, mod: 0.2, mix: 0.18 } },
      { k: 'out', t: 'out', ctl: { level: 0.85 } },
    ],
    cables: [['box.out', 'echo.in'], ['echo.out', 'rev.in_l'], ['rev.out_l', 'out.l'], ['rev.out_r', 'out.r']],
    seconds: 16 },
];

fs.mkdirSync(outDir, { recursive: true });
const base = seedInternals(emptyModularProject());
const db = (x: number): number => (x > 0 ? Math.round(200 * Math.log10(x)) / 10 : -999);
const SR = 48000;
const report: Record<string, unknown>[] = [];

for (const s of SPECS) {
  const { p, patch } = build(base, s);
  const snap = patchSnapshot(p, patch);
  const slug = slugName(s.title);
  const json = JSON.stringify(snap, null, 1);
  const lp = loadPatchJson(json, slug);
  const check = checkPatch(lp.patch, lp.project).filter((f) => f.kind !== 'signal-mismatch').map((f) => f.message);
  const events = eventsOf(s);
  const r = bouncePatch(lp.project, lp.patch, { sampleRate: SR, seconds: s.seconds, tail: s.tail ?? 3, events });
  fs.writeFileSync(path.join(outDir, `${slug}.patch.json`), json);
  writeWav(path.join(outDir, `${slug}.wav`), r.left, r.right, SR, 'i24');
  fs.writeFileSync(path.join(outDir, `${slug}.mid`), encodeSmf(events.map((x) => ({ ...x, t: x.t * 1000 })), { lengthMs: r.seconds * 1000, name: s.title, bpm: s.bpm ?? 100 }));
  const W = Math.round(SR * 0.05);
  let peak = 0, sq = 0, side = 0, active = 0, wins = 0, bad = 0;
  for (let i = 0; i < r.left.length; i += W) {
    let e = 0; const end = Math.min(r.left.length, i + W);
    for (let k = i; k < end; k++) {
      const a = r.left[k]!, b = r.right[k]!;
      if (!Number.isFinite(a) || !Number.isFinite(b)) { bad++; continue; }
      peak = Math.max(peak, Math.abs(a), Math.abs(b)); e += a * a + b * b; side += ((a - b) / 2) ** 2;
    }
    sq += e; wins++; if (Math.sqrt(e / (2 * (end - i))) > 0.003) active++;
  }
  const row = {
    slug, title: s.title, from: s.title, tags: s.tags, description: s.description, seconds: Math.round(r.seconds * 10) / 10,
    peakDb: db(peak), rmsDb: db(Math.sqrt(sq / (2 * r.left.length))), sideDb: db(Math.sqrt(side / r.left.length)),
    activePct: Math.round(100 * active / wins), bad, notes: events.filter((x) => x.status === 0x90).length,
    check: [...lp.findings, ...check], warnings: r.warnings,
  };
  report.push(row);
  console.log(`${s.title.padEnd(40)} ${String(row.seconds).padStart(5)} s  piek ${String(row.peakDb).padStart(6)}  rms ${String(row.rmsDb).padStart(6)}  l/r ${String(row.sideDb).padStart(6)}  actief ${row.activePct} %`
    + (row.check.length ? `  controle: ${row.check.join(' | ')}` : '') + (row.warnings.length ? `  let op: ${row.warnings.join(' | ')}` : '') + (bad ? '  NaN!' : ''));
}
fs.writeFileSync(path.join(outDir, 'index.json'), JSON.stringify(report, null, 1));
for (const w of warnings) console.log('waarschuwing: ' + w);
