// Voorstellen voor de patch-pool met CZ, CRUSH, PITCH en AY (fw 0.5.130-0.5.132).
//
//   node tools/mmb-mcp/node_modules/tsx/dist/cli.mjs tools/patch-library/chip-proposals.mts <uit>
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
if (!outDir) { console.error('gebruik: chip-proposals.mts <uit>'); process.exit(1); }

type Ctl = Record<string, ControlValue>;
/** per: één exemplaar per stem; cells: de stemmen zijn cellen van één module (cellGroup-id). */
interface Mod { k: string; t: string; ctl?: Ctl; per?: boolean; cells?: string }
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
    if (N > 1 && m.cells) {
      polyGroups.push({ id: uid('poly'), label: m.k, voiceCount: N, members: Array.from({ length: N }, (_, i) => ({ kind: 'cell' as const, moduleId: list[0]!.id, cellGroupId: m.cells!, cellIndex: i })) });
    }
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

const CZ = {
  brass: { wave1: 0, wave2: 0, dcw: 0.1, envamt: 0.8, wattack: 0.35, wdecay: 0.5, wsustain: 0.55, wrelease: 0.35, attack: 0.3, decay: 0.5, sustain: 0.85, release: 0.35, interval: 0, fine: 0.14, mix: 0.5, ring: false, keyfollow: 0.3, level: 0.8 },
  resobas: { wave1: 5, wave2: 0, dcw: 0.1, envamt: 0.7, wattack: 0, wdecay: 0.42, wsustain: 0.1, wrelease: 0.3, attack: 0, decay: 0.5, sustain: 0.7, release: 0.3, interval: -12, fine: 0, mix: 0.35, ring: false, keyfollow: 0.3, level: 0.8 },
  epiano: { wave1: 3, wave2: 0, dcw: 0.05, envamt: 0.6, wattack: 0, wdecay: 0.5, wsustain: 0, wrelease: 0.4, attack: 0, decay: 0.72, sustain: 0, release: 0.45, interval: 12, fine: 0.04, mix: 0.4, ring: false, keyfollow: 0.3, level: 0.8 },
  klok: { wave1: 0, wave2: 3, dcw: 0.3, envamt: 0.4, wattack: 0, wdecay: 0.7, wsustain: 0, wrelease: 0.7, attack: 0, decay: 0.8, sustain: 0, release: 0.75, interval: 7, fine: 0.3, mix: 0.6, ring: true, keyfollow: 0.3, level: 0.8 },
  strijkers: { wave1: 0, wave2: 4, dcw: 0.35, envamt: 0.3, wattack: 0.6, wdecay: 0.6, wsustain: 0.7, wrelease: 0.6, attack: 0.6, decay: 0.5, sustain: 0.9, release: 0.62, interval: 0, fine: 0.22, mix: 0.5, ring: false, keyfollow: 0.3, level: 0.8 },
} satisfies Record<string, Ctl>;
const MIX4: Ctl = { vol1: 0.7, pan1: -0.45, vol2: 0.7, pan2: 0.45, vol3: 0.7, pan3: -0.15, vol4: 0.7, pan4: 0.15 };
const POLY_IN: [string, string][] = [['mi.pitch', 'cz.voct'], ['mi.gate', 'cz.gate'], ['cz.out', 'mix.in1']];
const NB = ' Nog niet vergeleken met een echt apparaat.';

const SPECS: Spec[] = [
  { title: 'CZ: koper met chorus', tags: ['klank/koper', 'klank/keys', 'stemmen/poly', 'sfeer/helder', 'tijdperk/jaren-80'],
    description: 'Vier CZ-stemmen als koperblazers: twee zaagtanden per stem die bij de aanzet open gaan (de DCW-envelope doet wat bij een analoge synth het filter doet), door een BBD-chorus en een plaatgalm. Speel akkoorden en houd ze aan; harder aanslaan verandert hier niets, de aanzet zit in de envelope.' + NB,
    voices: 4,
    mods: [
      { k: 'mi', t: 'midiin' }, { k: 'cz', t: 'cz', per: true, ctl: CZ.brass }, { k: 'mix', t: 'mixer', ctl: MIX4 },
      { k: 'cho', t: 'bbd_chorus', ctl: { rate: 0.45, depth: 0.4, delay: 9, feedback: 0, mix: 0.4, spread: 1, age: 0.3, tone: 0.6 } },
      { k: 'rev', t: 'reverb', ctl: { size: 0.65, mode: 0, damp: 0.45, predelay: 20, mod: 0.3, mix: 0.25 } },
      { k: 'out', t: 'out', ctl: { level: 0.85 } },
    ],
    cables: [...POLY_IN, ['mix.out_l', 'cho.in_l'], ['mix.out_r', 'cho.in_r'], ['cho.out_l', 'rev.in_l'], ['cho.out_r', 'rev.in_r'], ['rev.out_l', 'out.l'], ['rev.out_r', 'out.r']],
    bpm: 96, tail: 4,
    hits: [[0, [53, 57, 60, 65], 1.4], [1.5, [53, 57, 60, 65], 0.4], [2, [55, 58, 62, 67], 1.9], [4, [56, 60, 63, 68], 1.4], [5.5, [56, 60, 63, 68], 0.4], [6, [58, 62, 65, 70], 1.9],
      [8, [53, 57, 60, 65], 0.4], [9, [53, 57, 60, 65], 0.4], [10, [51, 55, 58, 63], 1.9], [12, [53, 57, 60, 65], 3.5]] },

  { title: 'CZ: resonantiebas', tags: ['klank/bas', 'stemmen/mono', 'sfeer/fel', 'tijdperk/jaren-80'],
    description: 'De resonantiegolf van de CZ als bas: een sinus die binnen elke periode een paar keer sneller trilt, zodat het klinkt als een filter met resonantie dat dichtgaat, terwijl er geen filter is. Een octaaf lager gestemd, met een beetje bandecho. Draai aan DCW voor meer of minder "filter" en aan W decay voor de lengte van de veeg.' + NB,
    mods: [
      { k: 'mi', t: 'midiin' }, { k: 'cz', t: 'cz', ctl: CZ.resobas },
      { k: 'echo', t: 'tape_echo', ctl: { time: 0.375, feedback: 0.3, mix: 0.18, tone: 0.5, wow: 0.2, flutter: 0.15, drive: 0.35 } },
      { k: 'out', t: 'out', ctl: { level: 0.85 } },
    ],
    cables: [['mi.pitch', 'cz.voct'], ['mi.gate', 'cz.gate'], ['cz.out', 'echo.in'], ['echo.out', 'out.l']],
    bpm: 120, tail: 3,
    hits: [...run(0, 0.5, 0.4, [45, 45, 57, 45, null, 45, 55, 57, 43, 43, 55, 43, null, 43, 52, 55]),
      ...run(8, 0.5, 0.4, [41, 41, 53, 41, null, 41, 52, 53, 43, 43, 55, 43, 47, 50, 55, 59])] },

  { title: 'CZ: e-piano met phaser', tags: ['klank/keys', 'stemmen/poly', 'sfeer/dromerig', 'tijdperk/jaren-80'],
    description: 'De dubbele sinus van de CZ als elektrische piano: helder bij de aanslag en daarna snel rond, een octaaf hoger gestemd met een tweede lijn eronder. Vier stemmen door een stereo phaser en een korte galm.' + NB,
    voices: 4,
    mods: [
      { k: 'mi', t: 'midiin' }, { k: 'cz', t: 'cz', per: true, ctl: CZ.epiano }, { k: 'mix', t: 'mixer', ctl: { ...MIX4, vol1: 0.9, vol2: 0.9, vol3: 0.9, vol4: 0.9 } },
      { k: 'ph', t: 'stereo_phaser', ctl: { rate: 0.3, depth: 0.6, feedback: 0.35, spread: 0.6, mix: 0.4 } },
      { k: 'rev', t: 'reverb', ctl: { size: 0.5, mode: 0, damp: 0.5, predelay: 10, mod: 0.25, mix: 0.2 } },
      { k: 'out', t: 'out', ctl: { level: 0.85 } },
    ],
    cables: [...POLY_IN, ['mix.out_l', 'ph.in_l'], ['mix.out_r', 'ph.in_r'], ['ph.out_l', 'rev.in_l'], ['ph.out_r', 'rev.in_r'], ['rev.out_l', 'out.l'], ['rev.out_r', 'out.r']],
    bpm: 84, tail: 4,
    hits: [[0, [50, 57, 60, 65], 1.8], ...run(2, 0.5, 0.45, [69, 72, 77, 72]), [4, [48, 55, 59, 64], 1.8], ...run(6, 0.5, 0.45, [67, 71, 76, 71]),
      [8, [46, 53, 57, 62], 1.8], ...run(10, 0.5, 0.45, [65, 69, 74, 69]), [12, [45, 52, 55, 61], 3.5]] },

  { title: 'CZ: glazen klok', tags: ['klank/klokken', 'klank/keys', 'stemmen/poly', 'sfeer/helder', 'tijdperk/jaren-80'],
    description: 'Ringmodulatie tussen de twee lijnen van de CZ, de tweede een kwint hoger: dat geeft de onharmonische boventonen van een klok. Lange uitklank, vier stemmen, ruime galm. Speel losse noten en laat ze door elkaar klinken; Interval bepaalt hoe vals of hoe zuiver de klok is.' + NB,
    voices: 4,
    mods: [
      { k: 'mi', t: 'midiin' }, { k: 'cz', t: 'cz', per: true, ctl: { ...CZ.klok, level: 1 } }, { k: 'mix', t: 'mixer', ctl: { ...MIX4, vol1: 1, vol2: 1, vol3: 1, vol4: 1 } },
      { k: 'rev', t: 'reverb', ctl: { size: 0.85, mode: 0, damp: 0.35, predelay: 30, mod: 0.35, mix: 0.4 } },
      { k: 'out', t: 'out', ctl: { level: 1 } },
    ],
    cables: [...POLY_IN, ['mix.out_l', 'rev.in_l'], ['mix.out_r', 'rev.in_r'], ['rev.out_l', 'out.l'], ['rev.out_r', 'out.r']],
    bpm: 72, tail: 6,
    hits: [[0, 72, 1.5], [1.5, 79, 1.5], [3, 76, 1], [4, 84, 2], [6, 67, 1.5], [7.5, 74, 1.5], [9, 72, 1], [10, [60, 79], 3]] },

  { title: 'CRUSH: strijkers op een oude sampler', tags: ['klank/strijkers', 'klank/pad', 'klank/fx', 'stemmen/poly', 'sfeer/donker', 'tijdperk/jaren-80'],
    description: 'CZ-strijkers door de bitcrusher: acht bits en een samplefrequentie die een LFO langzaam op en neer schuift, zodat de spiegeltonen door het akkoord heen bewegen. Daarna een galm die de randen weer zacht maakt. Rate en Bits op CRUSH bepalen hoe ver terug in de tijd; Smooth haalt de trapjes eraf.',
    voices: 4,
    mods: [
      { k: 'mi', t: 'midiin' }, { k: 'cz', t: 'cz', per: true, ctl: CZ.strijkers }, { k: 'mix', t: 'mixer', ctl: { ...MIX4, pan1: 0, pan2: 0, pan3: 0, pan4: 0 } },
      { k: 'lfo', t: 'lfo', ctl: { rate: 0.12, wave: 0, depth: 0.5, bipolar: true, run: 0, rate_cv_amt: 0 } },
      { k: 'cr', t: 'crush', ctl: { rate: 0.5, bits: 8, smooth: false, mix: 0.85, level: 0.8 } },
      { k: 'rev', t: 'reverb', ctl: { size: 0.7, mode: 0, damp: 0.5, predelay: 15, mod: 0.3, mix: 0.35 } },
      { k: 'out', t: 'out', ctl: { level: 0.85 } },
    ],
    cables: [...POLY_IN, ['mix.out_l', 'cr.in'], ['lfo.out', 'cr.rate_cv'], ['cr.out', 'rev.in_l'], ['rev.out_l', 'out.l'], ['rev.out_r', 'out.r']],
    bpm: 60, tail: 5,
    hits: [[0, [50, 57, 62, 65], 3.8, 90], [4, [48, 55, 60, 64], 3.8, 90], [8, [46, 53, 58, 62], 3.8, 90], [12, [45, 52, 57, 61], 4, 90]] },

  { title: 'AY: chiptune met echo', tags: ['klank/lead', 'stemmen/poly', 'sfeer/speels', 'tijdperk/jaren-80'],
    description: 'De geluidschip van de ZX Spectrum 128 en de Atari ST, drie blokgolven over links, midden en rechts. Het volume zakt na de aanslag in de zestien stappen van de chip. Door een digitale echo met kruiskoppeling. Speel snelle gebroken akkoorden, zoals een tracker deed om met drie stemmen meer te laten horen.' + NB,
    voices: 3,
    mods: [
      { k: 'mi', t: 'midiin', ctl: { steal: 0 } },
      { k: 'ay', t: 'ay', cells: 'voice', ctl: { clock: 0, level_1: 13, tone_1: 1, noise_1: 0, env_1: 0, level_2: 13, tone_2: 1, noise_2: 0, env_2: 0, level_3: 13, tone_3: 1, noise_3: 0, env_3: 0,
        noise: 8, env_shape: 0, env_rate: 0.5, env_mode: 0, env_oct: 0, decay: 0.4, spread: 0.7, level: 1 } },
      { k: 'echo', t: 'digital_echo', ctl: { time: 0.3, ratio: 1.5, feedback: 0.4, cross: 0.4, mod_rate: 0.5, mod_depth: 0.05, bits: 12, band: 7000, mix: 0.25 } },
      { k: 'out', t: 'out', ctl: { level: 1 } },
    ],
    cables: [['mi.pitch', 'ay.voct_1'], ['mi.gate', 'ay.gate_1'], ['ay.out_l', 'echo.in_l'], ['ay.out_r', 'echo.in_r'], ['echo.out_l', 'out.l'], ['echo.out_r', 'out.r']],
    bpm: 150, tail: 3,
    hits: [...run(0, 0.25, 0.22, [57, 60, 64, 69, 72, 69, 64, 60, 57, 60, 64, 69, 72, 76, 72, 69]),
      ...run(4, 0.25, 0.22, [53, 57, 60, 65, 69, 65, 60, 57, 53, 57, 60, 65, 69, 72, 69, 65]),
      ...run(8, 0.25, 0.22, [55, 59, 62, 67, 71, 67, 62, 59, 55, 59, 62, 67, 71, 74, 71, 67]),
      ...run(12, 0.25, 0.22, [52, 56, 59, 64, 68, 64, 59, 56]), [14, [52, 64, 68], 2]] },

  { title: 'AY: buzzer-bas van de Atari ST', tags: ['klank/bas', 'stemmen/mono', 'sfeer/fel', 'tijdperk/jaren-80'],
    description: 'De truc van de Atari ST-demo\'s: de envelope van de chip op hoorbare snelheid laten lopen en hem de toonhoogte van kanaal A laten volgen. Dat geeft een zaagtand die de chip eigenlijk niet heeft, hier een octaaf onder de gespeelde noot. Eenstemmig; Buzz oct kiest het octaaf en Shape de golfvorm (zaag of driehoek).' + NB,
    mods: [
      { k: 'mi', t: 'midiin' },
      { k: 'ay', t: 'ay', ctl: { clock: 2, level_1: 15, tone_1: 0, noise_1: 0, env_1: 1, level_2: 0, tone_2: 0, noise_2: 0, env_2: 0, level_3: 0, tone_3: 0, noise_3: 0, env_3: 0,
        noise: 8, env_shape: 0, env_rate: 0.5, env_mode: 1, env_oct: 1, decay: 0.4, spread: 0, level: 1 } },
      { k: 'out', t: 'out', ctl: { level: 1 } },
    ],
    cables: [['mi.pitch', 'ay.voct_1'], ['mi.gate', 'ay.gate_1'], ['ay.out_l', 'out.l'], ['ay.out_r', 'out.r']],
    bpm: 125, tail: 2,
    hits: [...run(0, 0.5, 0.4, [45, 45, 57, 45, 48, 45, 55, 52, 43, 43, 55, 43, 47, 43, 50, 47]),
      ...run(8, 0.5, 0.4, [41, 41, 53, 41, 45, 41, 52, 48, 40, 40, 52, 40, 44, 47, 52, 56])] },

  { title: 'PITCH: viooltje met een bas eronder', tags: ['klank/lead', 'klank/bas', 'stemmen/mono', 'sfeer/speels', 'tijdperk/modern'],
    description: 'De toonhoogtevolger aan het werk: de vioolklank van de VL-1 gaat PITCH in, en wat PITCH hoort stuurt een CZ-resonantiebas die twee octaven lager meespeelt. De bas komt een fractie later dan de viool, want PITCH moet eerst een paar perioden horen. Vervang de VL-TONE door AUDIO IN en zing of speel er zelf in.',
    mods: [
      { k: 'mi', t: 'midiin' },
      { k: 'tone', t: 'vltone', ctl: { sound: 2, attack: 3, decay: 0, suslevel: 9, sustime: 9, release: 1, vibrato: 3, tremolo: 0, octave: 1, tune: 0, level: 0.8 } },
      { k: 'pf', t: 'pitch', ctl: { range: 1, sens: 0.6, glide: 0.1, octave: -2 } },
      { k: 'cz', t: 'cz', ctl: { ...CZ.resobas, interval: 0, wsustain: 0.25, sustain: 0.9 } },
      { k: 'mix', t: 'mixer', ctl: { vol1: 0.6, pan1: -0.3, vol2: 0.7, pan2: 0.3, vol3: 0, vol4: 0 } },
      { k: 'rev', t: 'reverb', ctl: { size: 0.5, mode: 0, damp: 0.5, predelay: 10, mod: 0.25, mix: 0.2 } },
      { k: 'out', t: 'out', ctl: { level: 0.85 } },
    ],
    cables: [['mi.pitch', 'tone.voct'], ['mi.gate', 'tone.gate'], ['tone.out', 'pf.in'], ['pf.voct', 'cz.voct'], ['pf.gate', 'cz.gate'],
      ['tone.out', 'mix.in1'], ['cz.out', 'mix.in2'], ['mix.out_l', 'rev.in_l'], ['mix.out_r', 'rev.in_r'], ['rev.out_l', 'out.l'], ['rev.out_r', 'out.r']],
    bpm: 80, tail: 3,
    hits: [[0, 69, 1.8], [2, 72, 0.9], [3, 76, 0.9], [4, 74, 1.8], [6, 71, 1.8], [8, 72, 0.9], [9, 69, 0.9], [10, 67, 1.8], [12, 69, 3.5]] },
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
