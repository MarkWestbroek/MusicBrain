// Demo-patches bij het modulatorpakket en de klassiekers van 2026-10-02:
//
//   seedAcidJamPatch    — Clock → Seq → ACID, met Euclid op Accent en Slide,
//                         Chaos op de cutoff en een kick op de tel.
//   seedWestCoastPatch  — Turing → Quantizer → VCO (sinus) → FOLDER → LPG →
//                         REVERB; LFO-8 en Chaos bewegen de folder, de pulsen
//                         van Turing pingen de gate.
//   seedOrganPolyPatch  — MIDI-in → ORGAN (twaalf toetsen) → ROTARY → OUT.
//
// De eerste twee spelen zichzelf; het orgel bespeel je. Alle drie staan in
// de contract-test (allSeededProject), dus elke kabel is tegen de firmware
// gecontroleerd.

import type {
  ControlValue, FrontItem, ModularProject, ModuleInstance, Patch, PatchConnection, PatchFront, Rack, RackSlot,
} from './types';
import { uid } from './store';
import { seedInternals } from './seedModules';

type Wire = [from: ModuleInstance, output: string, to: ModuleInstance, input: string];

/** Een ontworpen front voor een seed ("Spelen"): kopjes als tekst, knoppen
 *  als [module, control, label?, groot?]. Het automatische front is goed
 *  voor de meeste patches; een seed krijgt een eigen front als de keuze
 *  niet uit de modules af te leiden is (alle negen trekstangen van het
 *  orgel, de pads naast de ritmenaam). */
type FrontRow = string | [mod: ModuleInstance, control: string, label?: string, size?: 'small' | 'large'];
function playFront(columns: number, rows: FrontRow[]): PatchFront {
  const items = rows.map((r): FrontItem => (typeof r === 'string'
    ? { kind: 'group', text: r }
    : { kind: 'control', moduleId: r[0].id, controlId: r[1], ...(r[2] ? { label: r[2] } : {}), ...(r[3] ? { size: r[3] } : {}) }));
  return { id: uid('front'), name: 'Spelen', columns, items };
}

/** Verse instanties van interne types, in één rij in een nieuw rack. */
function build(
  project: ModularProject,
  typeIds: string[],
  rackName: string, rackDescription: string,
): { p: ModularProject; mods: ModuleInstance[]; rack: Rack } {
  const missing = typeIds.some((typeId) => !project.moduleTypes.some((type) => type.id === typeId));
  const p = missing ? seedInternals(project) : project;
  const mods = typeIds.map((typeId): ModuleInstance => {
    const proto = p.modules.find((module) => module.typeId === typeId)!;
    return { ...proto, id: uid('mod'), internal: false, visual: proto.visual };
  });
  let offset = 0;
  const slots = mods.map((module): RackSlot => {
    const slot: RackSlot = { id: uid('slot'), moduleId: module.id, row: 0, hpOffset: offset };
    offset += module.visual.hpWidth;
    return slot;
  });
  const rack: Rack = {
    id: uid('rack'), name: rackName, description: rackDescription,
    rows: 1, hpPerRow: Math.max(64, offset + 4), slots, kind: 'physical',
  };
  return { p, mods, rack };
}

const cables = (wires: Wire[]): PatchConnection[] => wires.map(([from, output, to, input]) => ({
  id: uid('conn'), from: { moduleId: from.id, portId: output }, to: { moduleId: to.id, portId: input },
}));

function finish(p: ModularProject, mods: ModuleInstance[], rack: Rack, patch: Patch): ModularProject {
  return {
    ...p, racks: [...p.racks, rack], modules: [...p.modules, ...mods],
    patches: [...p.patches, patch], activeRackId: rack.id, activePatchId: patch.id,
  };
}

/**
 * Acid jam: een 303-lijn die zichzelf varieert. De sequencer levert noten en
 * gates op de zestienden van de Clock; twee Euclid-kanalen met een andere
 * lengte dan de reeks bepalen welke noten een accent en welke een slide
 * krijgen, zodat de lijn pas na vele maten herhaalt. Chaos laat de cutoff
 * langzaam drijven.
 */
export function seedAcidJamPatch(project: ModularProject): ModularProject {
  const { p, mods, rack } = build(project,
    ['tp_mmb_clock', 'tp_mmb_seq8', 'tp_mmb_euclid', 'tp_mmb_chaos', 'tp_mmb_acid', 'tp_mmb_peaks', 'tp_mmb_mixer', 'tp_mmb_out'],
    'Acid jam', 'Clock → Seq → ACID; Euclid op Accent en Slide, Chaos op de cutoff, kick op de tel.');
  const [clock, seq, euclid, chaos, acid, kick, mixer, out] = mods as [ModuleInstance, ModuleInstance, ModuleInstance, ModuleInstance, ModuleInstance, ModuleInstance, ModuleInstance, ModuleInstance];
  const line = [0, 0, 12, 0, 3, 0, 10, 12, 0, 0, 15, 0, 3, 5, 0, 12];
  const steps: Record<string, ControlValue> = Object.fromEntries(line.map((semi, i) => [`s${i + 1}`, semi]));
  const patch: Patch = {
    id: uid('patch'), name: 'Acid jam',
    description: 'Zelfspelende acid-lijn. De Clock klokt de sequencer op zestienden; Euclid 1 (5 op 16) zet accenten, Euclid 2 (2 op 7) slides, en omdat 7 niet in 16 past verschuift het patroon elke maat. Chaos drijft de cutoff. Draai aan Cutoff, Reso, Env mod en Accent op ACID; verander Fill en Steps op EUCLID voor een andere lijn; Swing op CLOCK.',
    voiceCount: 1, rackIds: [rack.id],
    connections: cables([
      [clock, 'x4', seq, 'clock'],
      [clock, 'x4', euclid, 'clock'],
      [clock, 'bar', euclid, 'reset'],
      [clock, 'beat', kick, 'gate'],
      [seq, 'cv', acid, 'voct'],
      [seq, 'gate_out', acid, 'gate'],
      [euclid, 'out_1', acid, 'accent'],
      [euclid, 'out_2', acid, 'slide'],
      [chaos, 'x', acid, 'cutoff_cv'],
      [acid, 'out', mixer, 'in1'],
      [kick, 'out', mixer, 'in2'],
      [mixer, 'out_l', out, 'l'],
      [mixer, 'out_r', out, 'r'],
    ]),
    controlState: {
      [clock.id]: { tempo: 126, swing: 0.15, width: 0.5, div: 6, run: 1 },
      // Met een externe klok bepaalt Rate alleen nog de gate-lengte (Gate x 1/Rate):
      // 8,4 Hz is een zestiende op 126 bpm.
      [seq.id]: { ...steps, root: 36, rate: 8.4, gate: 0.55, length: 16, run: 0 },
      [euclid.id]: {
        steps_1: 16, fill_1: 5, rot_1: 0, steps_2: 7, fill_2: 2, rot_2: 1, steps_3: 16, fill_3: 4, rot_3: 0,
        tempo: 126, extclock: 1,
      },
      [chaos.id]: { rate: 0.06, model: 0, shape: 0.3, depth: 0.12, rate_cv_amt: 1, bipolar: 1 },
      [acid.id]: { wave: 0, tune: 0, cutoff: 0.3, res: 0.85, envmod: 0.65, decay: 0.3, accent: 0.8, level: 0.8 },
      [kick.id]: { drum: 0, tone: 0.45, decay: 0.45, snap: 0.5, coarse: 0, level: 0.8 },
      [mixer.id]: { vol1: 0.6, pan1: 0, vol2: 0.6, pan2: 0 },
      [out.id]: { level: 0.8 },
    },
    fronts: [playFront(4, [
      'Acid', [acid, 'cutoff', undefined, 'large'], [acid, 'res'], [acid, 'envmod'], [acid, 'decay'],
      [acid, 'accent'], [acid, 'wave'],
      'Klok', [clock, 'tempo'], [clock, 'swing'],
    ])],
    envelopes: [], lfos: [],
  };
  return finish(p, mods, rack, patch);
}

/**
 * West Coast: geen filter dat boventonen weghaalt, maar een sinus die
 * gevouwen wordt en een low-pass gate die tikt. Turing levert een lus die
 * langzaam verandert; de Quantizer houdt hem in de toonsoort.
 */
export function seedWestCoastPatch(project: ModularProject): ModularProject {
  const { p, mods, rack } = build(project,
    ['tp_mmb_clock', 'tp_mmb_turing', 'tp_mmb_quant', 'tp_mmb_lfo8', 'tp_mmb_chaos', 'tp_mmb_vco', 'tp_mmb_folder', 'tp_mmb_lpg', 'tp_mmb_reverb', 'tp_mmb_out'],
    'West Coast', 'Turing → Quantizer → VCO (sinus) → FOLDER → LPG → REVERB; LFO-8 en Chaos bewegen de folder.');
  const [clock, turing, quant, lfo8, chaos, vco, folder, lpg, reverb, out] = mods as [ModuleInstance, ModuleInstance, ModuleInstance, ModuleInstance, ModuleInstance, ModuleInstance, ModuleInstance, ModuleInstance, ModuleInstance, ModuleInstance];
  const patch: Patch = {
    id: uid('patch'), name: 'West Coast',
    description: 'Zelfspelend, in de Buchla-traditie: een sinus door de wavefolder (stand 259) en een low-pass gate die door de pulsen van Turing aangetikt wordt. De melodie is een schuifregister-lus van acht stappen die af en toe een noot verandert (Change op TURING: 0 = vast, hoger = sneller anders). LFO-8 opent en sluit de folder in een trage golf, Chaos schuift de symmetrie. Draai aan Fold en Type op FOLDER en aan Decay op LPG.',
    voiceCount: 1, rackIds: [rack.id],
    connections: cables([
      [clock, 'x2', turing, 'clock'],
      [turing, 'cv', quant, 'in'],
      [quant, 'out', vco, 'voct'],
      [turing, 'pulse', lpg, 'trig'],
      [lfo8, 'out_4', folder, 'fold_cv'],
      [chaos, 'x', folder, 'sym_cv'],
      [lfo8, 'out_6', lpg, 'cv'],
      [vco, 'out', folder, 'in'],
      [folder, 'out', lpg, 'in'],
      [lpg, 'out', reverb, 'in_l'],
      [reverb, 'out_l', out, 'l'],
      [reverb, 'out_r', out, 'r'],
    ]),
    controlState: {
      [clock.id]: { tempo: 96, swing: 0.25, width: 0.3, div: 6, run: 1 },
      [turing.id]: { change: 0.12, length: 8, range: 2, tempo: 96, extclock: 1 },
      [quant.id]: { scale: 4, root: 2, glide: 0 },
      [lfo8.id]: { rate: 0.8, spread: 1.6, shape: 1, depth: 0.3, bipolar: 0 },
      [chaos.id]: { rate: 0.1, model: 2, shape: 0.5, depth: 0.35, rate_cv_amt: 1, bipolar: 1 },
      [vco.id]: { wave: 0, coarse: -12, fine: 0, fm_amt: 0, level: 1 },
      [folder.id]: { fold: 0.22, symmetry: 0, type: 2, mix: 1, level: 0.8 },
      [lpg.id]: { offset: 0, decay: 0.3, mode: 1, res: 0.15, level: 0.9 },
      [reverb.id]: { size: 0.6, mode: 0, damp: 0.5, predelay: 20, mod: 0.3, mix: 0.3 },
      [out.id]: { level: 1 },
    },
    envelopes: [], lfos: [],
  };
  return finish(p, mods, rack, patch);
}

/** Orgel met twaalf toetsen door de draaiende luidspreker. */
export function seedOrganPolyPatch(project: ModularProject): ModularProject {
  const N = 12;
  const { p, mods, rack } = build(project, ['tp_mmb_midiin', 'tp_mmb_organ', 'tp_mmb_rotary', 'tp_mmb_out'],
    `Organ ×${N}`, `MidiIn → ORGAN (${N} toets-cellen als PolyGroup) → ROTARY → OUT.`);
  const [midi, organ, rotary, out] = mods as [ModuleInstance, ModuleInstance, ModuleInstance, ModuleInstance];
  rack.polyGroups = [{
    id: uid('poly'), label: 'ORGAN', voiceCount: N,
    members: Array.from({ length: N }, (_, i) => ({ kind: 'cell' as const, moduleId: organ.id, cellGroupId: 'voice', cellIndex: i })),
  }];
  const patch: Patch = {
    id: uid('patch'), name: `Organ ×${N}`,
    description: 'Tonewheel-orgel met twaalf toetsen door de ROTARY. Registratie 888000000 met percussie op de 3e harmonische en chorus C3: de jazz-stand. Het mod-wiel schakelt de luidspreker tussen langzaam en snel; hoor hoorn en trommel elk in hun eigen tempo opwinden. Speel legato: alleen de eerste noot krijgt de percussietik. Trek 16′ en 5⅓′ dicht en 4′ open voor een lichter geluid, of alles open voor vol orgel.',
    voiceCount: N, rackIds: [rack.id],
    connections: cables([
      [midi, 'pitch', organ, 'voct_1'],
      [midi, 'gate', organ, 'gate_1'],
      [midi, 'cv_mod', rotary, 'fast'],
      [organ, 'out', rotary, 'in_l'],
      [rotary, 'out_l', out, 'l'],
      [rotary, 'out_r', out, 'r'],
    ]),
    controlState: {
      [midi.id]: { channel: 0, voiceCount: N, steal: 0 },
      [organ.id]: {
        d16: 8, d513: 8, d8: 8, d4: 0, d223: 0, d2: 0, d135: 0, d113: 0, d1: 0,
        perc: 2, perc_fast: 1, perc_soft: 0, vib: 6, click: 0.4, leak: 0.3, level: 0.8,
      },
      [rotary.id]: { drive: 0.35, level: 1 },
      [out.id]: { level: 0.85 },
    },
    fronts: [playFront(5, [
      'Trekstangen', [organ, 'd16'], [organ, 'd513'], [organ, 'd8'], [organ, 'd4'], [organ, 'd223'],
      [organ, 'd2'], [organ, 'd135'], [organ, 'd113'], [organ, 'd1'],
      'Percussie', [organ, 'perc', '2e / 3e'],
      'Orgel', [organ, 'vib'], [organ, 'click'],
      'Rotary', [rotary, 'speed', 'Snelheid'], [rotary, 'drive'],
      'Uit', [out, 'level', 'Volume'],
    ])],
    envelopes: [], lfos: [],
  };
  return finish(p, mods, rack, patch);
}

/** DRIVE achter een solo-instrument: de overdrive-stand, halverwege. */
export const DRIVE_SOLO_FX = {
  typeId: 'tp_mmb_drive', label: 'DRIVE', mono: true,
  controls: { drive: 0.6, tone: 0.5, level: 0.5, mode: 0, mix: 1 },
} as const;

/** TUBE achter een solo-instrument: Marshall-stand, flink aangestuurd. */
export const TUBE_SOLO_FX = {
  typeId: 'tp_mmb_tube', label: 'TUBE',
  controls: { mode: 1, drive: 0.7, bias: 0.5, bass: 0.55, mid: 0.6, treble: 0.55, stack: 1, presence: 0.55, sag: 0.5, cab: 1, mix: 1, level: 0.6 },
} as const;

/** FOLDER achter een sinus: de 259-stand, een eind open. */
export const FOLDER_SOLO_FX = {
  typeId: 'tp_mmb_folder', label: 'FOLDER', mono: true,
  controls: { fold: 0.45, symmetry: 0.15, type: 2, mix: 1, level: 0.8 },
} as const;

/** FREQ SHIFT achter een solo-instrument: +35 Hz, klokachtig. */
export const FREQSHIFT_SOLO_FX = {
  typeId: 'tp_mmb_freqshift', label: 'FREQ SHIFT', mono: true,
  controls: { shift: 0.7, range: 1, fbk: 0.3, mix: 0.6, level: 0.8 },
} as const;

/**
 * Rungler: speelt zichzelf (twee oscillatoren en een schuifregister die
 * elkaar sturen); het klavier stemt oscillator A via V/Oct.
 */
export function seedRunglerPatch(project: ModularProject): ModularProject {
  const { p, mods, rack } = build(project, ['tp_mmb_midiin', 'tp_mmb_rungler', 'tp_mmb_out'],
    'Rungler', 'RUNGLER (Benjolin-stijl) → OUT; het klavier stemt oscillator A.');
  const [midi, rungler, out] = mods as [ModuleInstance, ModuleInstance, ModuleInstance];
  const patch: Patch = {
    id: uid('patch'), name: 'Rungler',
    description: 'Zelfspelende chaos naar de Benjolin: twee oscillatoren en een schuifregister die elkaar sturen. Links het filter, rechts de kale pulsgolf. Begin bij Run A en Freq B: kleine verdraaiingen kiezen een ander patroon. Loop aan bevriest het patroon van acht stappen. Het klavier stemt oscillator A. De uitgang Rung is de getrapte CV: prik hem in een andere module.',
    voiceCount: 1, rackIds: [rack.id],
    connections: cables([
      [midi, 'pitch', rungler, 'voct'],
      [rungler, 'out', out, 'l'],
      [rungler, 'pwm', out, 'r'],
    ]),
    controlState: {
      [midi.id]: { channel: 0, voiceCount: 1 },
      [rungler.id]: { freq_a: 110, freq_b: 3, run_a: 0.5, run_b: 0.35, cross_a: 0, cross_b: 0, cutoff: 900, res: 0.6, sweep: 0.6, loop: 0, level: 0.6 },
      [out.id]: { level: 0.7 },
    },
    envelopes: [], lfos: [],
  };
  return finish(p, mods, rack, patch);
}

// ── Tweede ronde (2026-10-02): SEM, complex-oscillator, wah, ensemble, e-piano ──

/**
 * Buchla-stem: de complex-oscillator onder het klavier. Slope maakt van de
 * gate een envelope die de low-pass gate opent en het timbre mee laat
 * bewegen: helder bij de aanslag, ronder in de staart.
 */
export function seedComplexVoicePatch(project: ModularProject): ModularProject {
  const { p, mods, rack } = build(project, ['tp_mmb_midiin', 'tp_mmb_slope', 'tp_mmb_complex', 'tp_mmb_lpg', 'tp_mmb_out'],
    'Buchla-stem', 'MidiIn → COMPLEX → LPG → OUT; SLOPE opent de gate en beweegt het timbre.');
  const [midi, slope, complex, lpg, out] = mods as [ModuleInstance, ModuleInstance, ModuleInstance, ModuleInstance, ModuleInstance];
  const patch: Patch = {
    id: uid('patch'), name: 'Buchla-stem',
    description: 'West Coast-stem onder het klavier: complex-oscillator (259-stijl) door een low-pass gate. Elke toets start SLOPE (snel op, traag terug, ook als je de toets vasthoudt); die envelope opent de LPG en duwt het timbre open, zodat elke noot helder begint en rond uitsterft, zoals een Buchla-pluk. De gate pingt de LPG ook rechtstreeks voor de tik. Draai aan Timbre, FM en Ratio op COMPLEX (hele Ratio = harmonisch, ertussen = klok), en aan Fall op SLOPE voor de lengte.',
    voiceCount: 1, rackIds: [rack.id],
    connections: cables([
      [midi, 'pitch', complex, 'voct'],
      [midi, 'gate', slope, 'trig'],
      [midi, 'gate', lpg, 'trig'],
      [slope, 'out', lpg, 'cv'],
      [slope, 'out', complex, 'timbre_cv'],
      [complex, 'out', lpg, 'in'],
      [lpg, 'out', out, 'l'],
      [lpg, 'out', out, 'r'],
    ]),
    controlState: {
      [midi.id]: { channel: 0, voiceCount: 1 },
      [slope.id]: { rise: 0.004, fall: 0.6, shape: -0.5, cycle: 0 },
      [complex.id]: { pitch: -12, ratio: 2, mod_wave: 0, fm: 0.25, am: 0, tmod: 0.2, timbre: 0.15, symmetry: 0.1, level: 0.9 },
      [lpg.id]: { offset: 0, decay: 0.2, mode: 1, res: 0.2, level: 0.9 },
      [out.id]: { level: 0.85 },
    },
    envelopes: [], lfos: [],
  };
  return finish(p, mods, rack, patch);
}

/**
 * SEM sweep: een zaag op een sequencerlijn door het SEM-filter. SLOPE tikt de
 * cutoff per noot open, LFO-8 schuift Mode traag van laagdoorlaat via notch
 * naar hoogdoorlaat en terug.
 */
export function seedSemSweepPatch(project: ModularProject): ModularProject {
  const { p, mods, rack } = build(project, ['tp_mmb_seq8', 'tp_mmb_vco', 'tp_mmb_slope', 'tp_mmb_lfo8', 'tp_mmb_sem', 'tp_mmb_out'],
    'SEM sweep', 'Seq → VCO (zaag) → SEM → OUT; SLOPE op de cutoff, LFO-8 op Mode.');
  const [seq, vco, slope, lfo8, sem, out] = mods as [ModuleInstance, ModuleInstance, ModuleInstance, ModuleInstance, ModuleInstance, ModuleInstance];
  const line = [0, 12, 7, 0, 10, 0, 3, 7];
  const steps: Record<string, ControlValue> = Object.fromEntries(line.map((semi, i) => [`s${i + 1}`, semi]));
  const patch: Patch = {
    id: uid('patch'), name: 'SEM sweep',
    description: 'Zelfspelend: een doorlopende zaag op een lijn van acht noten door het SEM-filter. Elke noot tikt de cutoff open (SLOPE); LFO-8 schuift Mode in ongeveer een halve minuut van laagdoorlaat via notch naar hoogdoorlaat en terug, zodat je het karakter van het filter hoort veranderen. Draai aan Res, Drive en Cutoff op SEM; de bandpass heeft een eigen uitgang (BP).',
    voiceCount: 1, rackIds: [rack.id],
    connections: cables([
      [seq, 'cv', vco, 'voct'],
      [seq, 'gate_out', slope, 'trig'],
      [slope, 'out', sem, 'cutoff_cv'],
      [lfo8, 'out_6', sem, 'mode_cv'],
      [vco, 'out', sem, 'in'],
      [sem, 'out', out, 'l'],
      [sem, 'out', out, 'r'],
    ]),
    controlState: {
      [seq.id]: { ...steps, root: 36, rate: 4, gate: 0.5, length: 8, run: 0 },
      [vco.id]: { wave: 2, coarse: 0, fine: 0, fm_amt: 0, level: 0.5 },
      [slope.id]: { rise: 0.003, fall: 0.22, shape: -0.6, cycle: 0 },
      [lfo8.id]: { rate: 0.35, spread: 1.6, shape: 1, depth: 1, bipolar: 0 },
      [sem.id]: { cutoff: 220, res: 0.6, mode: 0, drive: 0.3, cv_amt: 4, level: 0.45 },
      [out.id]: { level: 0.8 },
    },
    envelopes: [], lfos: [],
  };
  return finish(p, mods, rack, patch);
}

/**
 * Karakterfilters: dezelfde zaaglijn als de SEM sweep, door CHARACTER. Elke
 * noot tikt de cutoff open; draai aan Model, Res en Drive om de drie filters
 * naast elkaar te horen.
 */
export function seedCharVcfPatch(project: ModularProject): ModularProject {
  const { p, mods, rack } = build(project, ['tp_mmb_seq8', 'tp_mmb_vco', 'tp_mmb_slope', 'tp_mmb_charvcf', 'tp_mmb_out'],
    'Karakterfilters', 'Seq → VCO (zaag) → CHARACTER → OUT; SLOPE op de cutoff.');
  const [seq, vco, slope, vcf, out] = mods as [ModuleInstance, ModuleInstance, ModuleInstance, ModuleInstance, ModuleInstance];
  const line = [0, 12, 7, 0, 10, 0, 3, 7];
  const steps: Record<string, ControlValue> = Object.fromEntries(line.map((semi, i) => [`s${i + 1}`, semi]));
  const patch: Patch = {
    id: uid('patch'), name: 'Karakterfilters',
    description: 'Zelfspelend: een doorlopende zaag op een lijn van acht noten door CHARACTER, drie filters die om hun vervorming bekend zijn. Elke noot tikt de cutoff open (SLOPE). '
      + 'Draai aan Model: Steiner (krijst bij hoge Res), Wasp (vuil en nasaal, zingt net niet) en Polivoks (hard en schurend). Res omhoog en Drive erbij laten het verschil het best horen; Mode kiest laag-, band- of hoogdoorlaat. '
      + 'Het zijn modellen naar het principe van de schakelingen, niet geijkt naast een origineel.',
    voiceCount: 1, rackIds: [rack.id],
    connections: cables([
      [seq, 'cv', vco, 'voct'],
      [seq, 'gate_out', slope, 'trig'],
      [slope, 'out', vcf, 'cutoff_cv'],
      [vco, 'out', vcf, 'in'],
      [vcf, 'out', out, 'l'],
      [vcf, 'out', out, 'r'],
    ]),
    controlState: {
      [seq.id]: { ...steps, root: 36, rate: 4, gate: 0.5, length: 8, run: 0 },
      [vco.id]: { wave: 2, coarse: 0, fine: 0, fm_amt: 0, level: 0.5 },
      [slope.id]: { rise: 0.003, fall: 0.22, shape: -0.6, cycle: 0 },
      [vcf.id]: { model: 0, cutoff: 260, res: 0.7, mode: 0, drive: 0.4, cv_amt: 4, level: 0.45 },
      [out.id]: { level: 0.8 },
    },
    envelopes: [], lfos: [],
  };
  return finish(p, mods, rack, patch);
}

/** Elektrische piano met twaalf toetsen, velocity bekabeld. */
export function seedEPianoPolyPatch(project: ModularProject): ModularProject {
  const N = 12;
  const { p, mods, rack } = build(project, ['tp_mmb_midiin', 'tp_mmb_epiano', 'tp_mmb_out'],
    `E-piano ×${N}`, `MidiIn → E-PIANO (${N} toets-cellen als PolyGroup) → OUT.`);
  const [midi, piano, out] = mods as [ModuleInstance, ModuleInstance, ModuleInstance];
  rack.polyGroups = [{
    id: uid('poly'), label: 'E-PIANO', voiceCount: N,
    members: Array.from({ length: N }, (_, i) => ({ kind: 'cell' as const, moduleId: piano.id, cellGroupId: 'voice', cellIndex: i })),
  }];
  const patch: Patch = {
    id: uid('patch'), name: `E-piano ×${N}`,
    description: 'Elektrische piano met twaalf toetsen: een model van tine en pickup, zonder samples. Speel zacht en hard: de klank verandert met de aanslag, van rond naar rauw en grommend. Timbre is de plek van de tine voor de pickup (0 = dun en glazig, hoger = vol); Bell is de tik in de aanslag; Type Reed geeft de hollere Wurlitzer-kant. Tremolo wiegt tussen links en rechts. Het sustainpedaal (CC64) zit via MIDI-IN CC2 op Sust; Damper is hoe snel losgelaten toetsen stilvallen.',
    voiceCount: N, rackIds: [rack.id],
    connections: cables([
      [midi, 'pitch', piano, 'voct_1'],
      [midi, 'gate', piano, 'gate_1'],
      [midi, 'vel', piano, 'vel_1'],
      [midi, 'cv_cc2', piano, 'sustain'],
      [piano, 'out_l', out, 'l'],
      [piano, 'out_r', out, 'r'],
    ]),
    controlState: {
      [midi.id]: { channel: 0, voiceCount: N, steal: 0, cc2Num: 64 },
      [piano.id]: { type: 0, timbre: 0.35, bell: 0.5, decay: 0.5, drive: 0.4, tremolo: 0.3, trem_rate: 4.5, level: 1, damper: 0.6 },
      [out.id]: { level: 0.85 },
    },
    envelopes: [], lfos: [],
  };
  return finish(p, mods, rack, patch);
}

/** WAH achter een solo-instrument: touch-wah. */
export const WAH_SOLO_FX = {
  typeId: 'tp_mmb_wah', label: 'WAH', mono: true,
  controls: { pedal: 0.1, mode: 1, type: 0, sens: 0.7, rate: 2, q: 0.6, mix: 1, level: 0.8 },
} as const;

/** CRUSH achter een solo-instrument: de oude sampler. */
export const CRUSH_SOLO_FX = {
  typeId: 'tp_mmb_crush', label: 'CRUSH', mono: true,
  controls: { rate: 0.6, bits: 6, smooth: 0, mix: 1, level: 0.8 },
} as const;

/** ENSEMBLE achter een solo-instrument: de string-machine-stand. */
export const ENSEMBLE_SOLO_FX = {
  typeId: 'tp_mmb_ensemble', label: 'ENSEMBLE',
  controls: { depth: 0.75, slow: 0.6, fast: 6, tone: 0.6, mix: 0.8, level: 0.9 },
} as const;

/** Ritmebox met een paar drukknoppen ernaast: zelfspelend. */
export function seedRhythmBoxPatch(project: ModularProject): ModularProject {
  const { p, mods, rack } = build(project, ['tp_mmb_rhythm', 'tp_mmb_pads', 'tp_mmb_out'],
    'Ritmebox', 'RHYTHM (CR-78-presets) → OUT; PADS 1 start/stopt, PADS 2 zet terug op de één.');
  const [box, pads, out] = mods as [ModuleInstance, ModuleInstance, ModuleInstance];
  const patch: Patch = {
    id: uid('patch'), name: 'Ritmebox (CR-78)',
    description: 'De ritmebox met de presets van de CR-78. Draai aan Rhythm voor een ander ritme en zet Variation op A, B of A+B. Pad 1 start en stopt, pad 2 zet terug op de één. Rock 4 en Disco zijn onzeker overgenomen; Samba, Mambo, Cha-cha, Beguine en Rhumba ontbreken nog.',
    voiceCount: 1, rackIds: [rack.id],
    connections: cables([
      [pads, 'trig_1', box, 'start'],
      [pads, 'trig_2', box, 'reset'],
      [box, 'out_l', out, 'l'],
      [box, 'out_r', out, 'r'],
    ]),
    controlLabels: { [pads.id]: { b1: 'Start/Stop', b2: 'Restart' } },
    controlState: {
      [box.id]: { rhythm: 14, variation: 2, tempo: 128, run: 1, extclock: 0, accent: 0.6, bass: 0.8, snare: 0.8, metal: 0.7, perc: 0.7, level: 0.8 },
      [out.id]: { level: 0.85 },
    },
    fronts: [playFront(4, [
      'Ritme', [box, 'rhythmName', undefined, 'large'], [box, 'rhythm'], [box, 'variation'],
      [box, 'tempo'], [box, 'accent'],
      'Spelen', [pads, 'b1'], [pads, 'b2'],
      'Mix', [box, 'bass'], [box, 'snare'], [box, 'metal'], [box, 'perc'],
    ])],
    envelopes: [], lfos: [],
  };
  return finish(p, mods, rack, patch);
}

/** De CR-8000-ritmebox met drukknoppen: zelfspelend, met handclap en bekken onder de pads. */
export function seedCr8000Patch(project: ModularProject): ModularProject {
  const { p, mods, rack } = build(project, ['tp_mmb_cr8000', 'tp_mmb_pads', 'tp_mmb_out'],
    'CR-8000', 'CR-8000 → OUT; PADS 1 start/stopt, 2 zet terug op de één, 3 en 4 spelen handclap en bekken.');
  const [box, pads, out] = mods as [ModuleInstance, ModuleInstance, ModuleInstance];
  const patch: Patch = {
    id: uid('patch'), name: 'CR-8000 (ritmebox)',
    description: 'De ritmebox naar de Roland CR-8000: veertien stemmen met de waarden uit de Service Notes, zestien eigen ritmes. Draai aan Rhythm en zet Variation op A, B of A+B. Pad 1 start en stopt, pad 2 zet terug op de één; pad 3 en 4 spelen een handclap en een bekken erbij. De ritmes van het origineel zitten in het ROM en zijn niet overgenomen.',
    voiceCount: 1, rackIds: [rack.id],
    connections: cables([
      [pads, 'trig_1', box, 'start'],
      [pads, 'trig_2', box, 'reset'],
      [pads, 'trig_3', box, 'hcp'],
      [pads, 'trig_4', box, 'cy'],
      [box, 'out_l', out, 'l'],
      [box, 'out_r', out, 'r'],
    ]),
    controlLabels: { [pads.id]: { b1: 'Start/Stop', b2: 'Restart', b3: 'Clap', b4: 'Cymbal' } },
    controlState: {
      [box.id]: { rhythm: 3, variation: 2, tempo: 118, run: 1, extclock: 0, accent: 0.5, bass: 0.8, snare: 0.8, drums: 0.8, metal: 0.7, perc: 0.7, level: 0.8 },
      [out.id]: { level: 0.85 },
    },
    fronts: [playFront(4, [
      'Ritme', [box, 'rhythmName', undefined, 'large'], [box, 'rhythm'], [box, 'variation'],
      [box, 'tempo'], [box, 'accent'],
      'Spelen', [pads, 'b1'], [pads, 'b2'], [pads, 'b3'], [pads, 'b4'],
      'Mix', [box, 'bass'], [box, 'snare'], [box, 'drums'], [box, 'metal'], [box, 'perc'],
    ])],
    envelopes: [], lfos: [],
  };
  return finish(p, mods, rack, patch);
}

/** De Casio VL-1 als twee modules: de stem onder het toetsenbord, de ritmebox ernaast. */
export function seedVl1Patch(project: ModularProject): ModularProject {
  const { p, mods, rack } = build(project, ['tp_mmb_midiin', 'tp_mmb_vltone', 'tp_mmb_vlrhythm', 'tp_mmb_pads', 'tp_mmb_mixer', 'tp_mmb_out'],
    'VL-1', 'MidiIn → VL-TONE en VL-RHYTHM → Mixer → OUT; PADS 1 start/stopt het ritme.');
  const [midi, tone, box, pads, mixer, out] = mods as [ModuleInstance, ModuleInstance, ModuleInstance, ModuleInstance, ModuleInstance, ModuleInstance];
  const patch: Patch = {
    id: uid('patch'), name: 'VL-1 (stem + ritme)',
    description: 'De Casio VL-1 als twee modules. Speel de stem op het toetsenbord en kies de klank met Sound; de knoppen Attack tot en met Tremolo zijn de cijfers van het ADSR-getal (Fantasy is 1 0 0 9 9 6 3 0). De ritmebox loopt mee: draai aan Rhythm, pad 1 start en stopt, pad 2 zet terug op de één. Eén noot tegelijk, zoals het origineel. De klanken en ritmes komen uit een emulatie en zijn nog niet tegen een echt apparaat geijkt.',
    voiceCount: 1, rackIds: [rack.id],
    connections: cables([
      [midi, 'pitch', tone, 'voct'],
      [midi, 'gate', tone, 'gate'],
      [pads, 'trig_1', box, 'start'],
      [pads, 'trig_2', box, 'reset'],
      [tone, 'out', mixer, 'in1'],
      [box, 'out', mixer, 'in2'],
      [mixer, 'out_l', out, 'l'],
      [mixer, 'out_r', out, 'r'],
    ]),
    controlLabels: { [pads.id]: { b1: 'Start/Stop', b2: 'Restart' } },
    controlState: {
      [tone.id]: { sound: 1, attack: 0, decay: 0, suslevel: 9, sustime: 9, release: 6, vibrato: 3, tremolo: 0, octave: 1, tune: 0, level: 0.8 },
      [box.id]: { rhythm: 4, tempo: 150, run: 1, extclock: 0, level: 0.8 },
      [mixer.id]: { vol1: 0.7, pan1: 0, vol2: 0.55, pan2: 0 },
      [out.id]: { level: 0.85 },
    },
    fronts: [playFront(4, [
      'Stem', [tone, 'soundName', undefined, 'large'], [tone, 'sound'], [tone, 'octave'],
      [tone, 'attack'], [tone, 'decay'], [tone, 'suslevel'], [tone, 'sustime'],
      [tone, 'release'], [tone, 'vibrato'], [tone, 'tremolo'],
      'Ritme', [box, 'rhythmName', undefined, 'large'], [box, 'rhythm'], [box, 'tempo'],
      [pads, 'b1'], [pads, 'b2'],
      'Mix', [mixer, 'vol1', 'Stem'], [mixer, 'vol2', 'Ritme'],
    ])],
    envelopes: [], lfos: [],
  };
  return finish(p, mods, rack, patch);
}

/** PITCH: een fluit die je speelt, en een CZ die de fluit volgt, een octaaf lager. */
export function seedPitchFollowPatch(project: ModularProject): ModularProject {
  const { p, mods, rack } = build(project, ['tp_mmb_midiin', 'tp_mmb_stk_sound', 'tp_mmb_pitch', 'tp_mmb_cz', 'tp_mmb_mixer', 'tp_mmb_out'],
    'Pitch volgt', 'MidiIn → STK (fluit) → PITCH → CZ; fluit en CZ samen door de mixer.');
  const [midi, flute, pitch, cz, mixer, out] = mods as [ModuleInstance, ModuleInstance, ModuleInstance, ModuleInstance, ModuleInstance, ModuleInstance];
  const patch: Patch = {
    id: uid('patch'), name: 'Pitch volgt (schaduwstem)',
    description: 'Je speelt een fluit; PITCH luistert naar het geluid van die fluit, zoekt de toon en stuurt daarmee een CZ aan die een octaaf lager meespeelt. De CZ krijgt geen noten van het toetsenbord, alleen wat PITCH hoort. Je hoort dus ook de vertraging van de volger (ongeveer 50 ms). Vervang de fluit door AUDIO IN en zing: dan speelt de CZ mee met je stem. Octave verschuift de schaduwstem, Glide laat hem glijden.',
    voiceCount: 1, rackIds: [rack.id],
    connections: cables([
      [midi, 'pitch', flute, 'voct'],
      [midi, 'gate', flute, 'gate'],
      [flute, 'out', pitch, 'in'],
      [pitch, 'voct', cz, 'voct'],
      [pitch, 'gate', cz, 'gate'],
      [pitch, 'out', mixer, 'in1'],
      [cz, 'out', mixer, 'in2'],
      [mixer, 'out_l', out, 'l'],
      [mixer, 'out_r', out, 'r'],
    ]),
    controlState: {
      [flute.id]: { sound: 3, level: 0.9 },
      [pitch.id]: { range: 1, sens: 0.6, glide: 0.1, octave: -1 },
      [cz.id]: { wave1: 0, wave2: 1, dcw: 0.25, envamt: 0.5, wattack: 0.2, wdecay: 0.5, wsustain: 0.5, wrelease: 0.4,
        attack: 0.15, decay: 0.5, sustain: 0.9, release: 0.4, interval: 0, fine: 0.1, mix: 0.5, ring: 0, keyfollow: 0.3, level: 0.8 },
      [mixer.id]: { vol1: 0.6, pan1: -0.3, vol2: 0.6, pan2: 0.3 },
      [out.id]: { level: 0.85 },
    },
    fronts: [playFront(4, [
      'Volger', [pitch, 'sens'], [pitch, 'range'], [pitch, 'glide'], [pitch, 'octave'],
      'Schaduwstem', [cz, 'wave1'], [cz, 'dcw'], [cz, 'envamt'], [cz, 'mix'],
      'Mix', [mixer, 'vol1', 'Fluit'], [mixer, 'vol2', 'Schaduw'],
    ])],
    envelopes: [], lfos: [],
  };
  return finish(p, mods, rack, patch);
}

/** Synthex met acht stemmen, de pitch-wheel op de joystick-X. */
export function seedSynthexPolyPatch(project: ModularProject): ModularProject {
  const N = 8;
  const { p, mods, rack } = build(project, ['tp_mmb_midiin', 'tp_mmb_synthex', 'tp_mmb_out'],
    `Synthex ×${N}`, `MidiIn → SYNTHEX (${N} stem-cellen als PolyGroup) → OUT.`);
  const [midi, synth, out] = mods as [ModuleInstance, ModuleInstance, ModuleInstance];
  rack.polyGroups = [{
    id: uid('poly'), label: 'SYNTHEX', voiceCount: N,
    members: Array.from({ length: N }, (_, i) => ({ kind: 'cell' as const, moduleId: synth.id, cellGroupId: 'voice', cellIndex: i })),
  }];
  const patch: Patch = {
    id: uid('patch'), name: `Synthex ×${N}`,
    description: 'Acht stemmen naar de Elka Synthex: een zaag en een pulsgolf, iets verstemd, door het vierpolige filter met wat envelope, en de chorus aan. De pitch-wheel is de joystick (X), het mod-wiel opent het filter (Y). Probeer Mode BP of HP, Ring op oscillator 2, of Sync met Transpose +7.',
    voiceCount: N, rackIds: [rack.id],
    connections: cables([
      [midi, 'pitch', synth, 'voct_1'],
      [midi, 'gate', synth, 'gate_1'],
      [midi, 'cv_bend', synth, 'bend'],
      [midi, 'cv_mod', synth, 'joy'],
      [synth, 'out_l', out, 'l'],
      [synth, 'out_r', out, 'r'],
    ]),
    controlState: {
      [midi.id]: { channel: 0, voiceCount: N, steal: 0 },
      [synth.id]: { o1_oct: 2, o1_wave: 0, o1_level: 10, o2_oct: 2, o2_transpose: 0, o2_detune: 9, o2_wave: 2, o2_level: 8, sync: 0, ring: 0,
        pw: 0.3, noise: 0, freq: 5, res: 3, env_amt: 5, kbd: 3, mode: 0, fa: 3, fd: 7, fs: 4, fr: 5, aa: 2, ad: 5, as: 8, ar: 6,
        lfo_rate: 5.5, lfo_wave: 0, lfo_osc: 0, lfo_pw: 0.4, lfo_vcf: 0, lfo_vca: 0, glide: 0, tune: 0, chorus: 1, level: 0.8 },
      [out.id]: { level: 0.85 },
    },
    envelopes: [], lfos: [],
  };
  return finish(p, mods, rack, patch);
}

/**
 * Trap-hats met roffels: Grids speelt kick, snare en de gewone hats; die
 * hats gaan door RATCHET (Thru) naar de CR-78-hat, die er de rolls aan
 * toevoegt (de CR-78 volgt accent en, sinds fw 0.5.114, V/Oct ook op de hat): een
 * zestiendentriool (3:2), zessen en achten aan het eind van de maat, met
 * een accent dat oploopt en een toon die meeklimt.
 */
export function seedRatchetTrapPatch(project: ModularProject): ModularProject {
  const { p, mods, rack } = build(project,
    ['tp_mmb_clock', 'tp_mmb_grids', 'tp_mmb_ratchet', 'tp_mmb_cr78', 'tp_mmb_peaks', 'tp_mmb_peaks', 'tp_mmb_mixer', 'tp_mmb_out'],
    'Ratchet trap', 'Clock → Grids (kick, snare, hats) → RATCHET (Thru) → CR-78-hat; rolls met accent-ramp en toonsweep.');
  const [clock, grids, ratchet, hat, kick, snare, mixer, out] = mods as [ModuleInstance, ModuleInstance, ModuleInstance, ModuleInstance, ModuleInstance, ModuleInstance, ModuleInstance, ModuleInstance];
  // Standen (RATCHET_STANDS): 0 rust, 1 één slag, 5 zes, 6 acht, 7 = 3:2.
  const a: Record<number, number> = { 7: 7, 15: 5, 16: 6 };
  const b: Record<number, number> = { 3: 7, 11: 7, 13: 4, 15: 5, 16: 6 };
  const steps: Record<string, ControlValue> = {};
  for (let i = 1; i <= 16; ++i) { steps[`a_${i}`] = a[i] ?? 0; steps[`b_${i}`] = b[i] ?? 0; }
  const patch: Patch = {
    id: uid('patch'), name: 'Ratchet trap',
    description: 'Trap op 140 bpm. Grids speelt kick, snare en hats op de zestienden van de Clock; de hats gaan via Thru door RATCHET, die er de roffels aan toevoegt: een zestiendentriool (3:2) halverwege en zessen en achten aan het eind van de maat. Over een roll loopt het accent op (Base → Base + Ramp) en klimt de toon mee (Sweep). Zet een gate op A/B voor patroon B, of op Roll voor een fill. Draai aan de standen per stap, aan Ramp en Sweep, en aan HH op Grids.',
    voiceCount: 1, rackIds: [rack.id],
    connections: cables([
      [clock, 'x4', grids, 'clock'],
      [clock, 'x4', ratchet, 'clock'],
      [clock, 'bar', ratchet, 'reset'],
      [grids, 'hh', ratchet, 'thru'],
      [grids, 'bd', kick, 'gate'],
      [grids, 'sd', snare, 'gate'],
      [ratchet, 'gate', hat, 'gate'],
      [ratchet, 'accent', hat, 'accent_cv'],
      [ratchet, 'pitch', hat, 'voct'],
      [hat, 'out', mixer, 'in1'],
      [kick, 'out', mixer, 'in2'],
      [snare, 'out', mixer, 'in3'],
      [mixer, 'out_l', out, 'l'],
      [mixer, 'out_r', out, 'r'],
    ]),
    controlState: {
      [clock.id]: { tempo: 140, swing: 0, width: 0.3, div: 6, run: 1 },
      [grids.id]: { x: 0.2, y: 0.3, bd: 0.45, sd: 0.4, hh: 0.55, chaos: 0, tempo: 140, extclock: 1 },
      [ratchet.id]: { ...steps, length: 16, base: 0.45, ramp: 0.5, sweep: 5, rollstand: 5, width: 40 },
      [hat.id]: { drum: 5, tone: 0.4, decay: 0.2, bend: 0, level: 0.7 },
      [kick.id]: { drum: 0, tone: 0.4, decay: 0.7, snap: 0.4, coarse: -5, level: 0.9 },
      [snare.id]: { drum: 1, tone: 0.5, decay: 0.45, snap: 0.6, coarse: 0, level: 0.7 },
      [mixer.id]: { vol1: 0.55, pan1: 0.15, vol2: 0.7, pan2: 0, vol3: 0.6, pan3: -0.05 },
      [out.id]: { level: 0.8 },
    },
    fronts: [playFront(4, [
      'Roffels', [ratchet, 'ramp', undefined, 'large'], [ratchet, 'sweep'], [ratchet, 'base'], [ratchet, 'rollstand'],
      'Ritme', [grids, 'hh'], [grids, 'x'], [grids, 'y'], [clock, 'tempo'],
    ])],
    envelopes: [], lfos: [],
  };
  return finish(p, mods, rack, patch);
}

/**
 * French house-pomp: een Min7-akkoord uit vier zaagtanden (Chord → VCO's),
 * door de LADDER en een BBD-chorus, gaat stereo door PUMP. De kick (Peaks,
 * op de tel van de Clock) zit op de sidechain én in de mix: bij elke kick
 * zakt het akkoord weg en zwelt het daarna weer aan (doc/plans/sidechain-comp.md).
 */
export function seedFrenchPumpPatch(project: ModularProject): ModularProject {
  const { p, mods, rack } = build(project,
    ['tp_mmb_clock', 'tp_mmb_peaks', 'tp_mmb_chord', 'tp_mmb_vco', 'tp_mmb_vco', 'tp_mmb_vco', 'tp_mmb_vco',
     'tp_mmb_mixer', 'tp_mmb_ladder', 'tp_mmb_bbd_chorus', 'tp_mmb_pump', 'tp_mmb_mixer', 'tp_mmb_out'],
    'French pump', 'Clock → kick (Peaks) op de sidechain van PUMP; Chord → 4 zaagtanden → Ladder → BBD → PUMP.');
  const [clock, kick, chord, v1, v2, v3, v4, padMix, ladder, chorus, pump, mixer, out] = mods as [
    ModuleInstance, ModuleInstance, ModuleInstance, ModuleInstance, ModuleInstance, ModuleInstance, ModuleInstance,
    ModuleInstance, ModuleInstance, ModuleInstance, ModuleInstance, ModuleInstance, ModuleInstance];
  const saw = (fine: number) => ({ wave: 2, coarse: -12, fine, fm_amt: 0, level: 0.8 });
  const patch: Patch = {
    id: uid('patch'), name: 'French pump',
    description: 'French house op 124 bpm. Een Min7-akkoord uit vier licht ontstemde zaagtanden gaat door de Ladder en een BBD-chorus, en dan stereo door PUMP. De kick zit op SC (de sidechain) én in de mix: bij elke tel zakt het akkoord weg en zwelt het daarna weer aan. Draai aan Release (kort = hijgend, lang = traag ademend), Ratio en Threshold voor de diepte, en aan Cutoff voor de kleur. Zet Listen aan om de sleutel te horen.',
    voiceCount: 1, rackIds: [rack.id],
    connections: cables([
      [clock, 'beat', kick, 'gate'],
      [chord, 'out1', v1, 'voct'],
      [chord, 'out2', v2, 'voct'],
      [chord, 'out3', v3, 'voct'],
      [chord, 'out4', v4, 'voct'],
      [v1, 'out', padMix, 'in1'],
      [v2, 'out', padMix, 'in2'],
      [v3, 'out', padMix, 'in3'],
      [v4, 'out', padMix, 'in4'],
      [padMix, 'out_l', ladder, 'in'],
      [ladder, 'out', chorus, 'in_l'],
      [chorus, 'out_l', pump, 'in_l'],
      [chorus, 'out_r', pump, 'in_r'],
      [kick, 'out', pump, 'sc'],
      [pump, 'out_l', mixer, 'in1'],
      [pump, 'out_r', mixer, 'in2'],
      [kick, 'out', mixer, 'in3'],
      [mixer, 'out_l', out, 'l'],
      [mixer, 'out_r', out, 'r'],
    ]),
    controlState: {
      [clock.id]: { tempo: 124, swing: 0, width: 0.3, div: 6, run: 1 },
      [kick.id]: { drum: 0, tone: 0.35, decay: 0.6, snap: 0.4, coarse: -5, level: 0.9 },
      [chord.id]: { chord: 3, inv: 1, spread: 0.3 },
      [v1.id]: saw(0), [v2.id]: saw(6), [v3.id]: saw(-5), [v4.id]: saw(3),
      [padMix.id]: { vol1: 0.4, vol2: 0.4, vol3: 0.4, vol4: 0.4, pan1: 0, pan2: 0, pan3: 0, pan4: 0 },
      [ladder.id]: { cutoff: 1800, q: 0.3, drive: 1.2 },
      [chorus.id]: { rate: 0.5, depth: 0.6, delay: 8, feedback: 0, mix: 0.5, spread: 1, age: 0.3, tone: 0.6 },
      [pump.id]: { threshold: -14, ratio: 10, attack: 0.5, release: 180, mode: 0, knee: 0, output: 0, gate: -70, gate_rate: 200, sc_hp: 0, listen: 0, mix: 1, bypass: 0 },
      [mixer.id]: { vol1: 0.7, pan1: -1, vol2: 0.7, pan2: 1, vol3: 0.8, pan3: 0 },
      [out.id]: { level: 0.8 },
    },
    fronts: [playFront(4, [
      'Pomp', [pump, 'release', undefined, 'large'], [pump, 'ratio'], [pump, 'threshold'], [pump, 'listen'],
      'Klank', [ladder, 'cutoff'], [chord, 'chord'], [chorus, 'mix'], [clock, 'tempo'],
    ])],
    envelopes: [], lfos: [],
  };
  return finish(p, mods, rack, patch);
}
