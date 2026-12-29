// ─────────────────────────────────────────────────────────────────────────
// Modular Music Brain (MMB) — data model v2 (2026-05-19)
//
// v2 introduces the three-layer module model:
//   Category  → ModuleType (template) → Module (concrete realisation)
//                                          ↑
//                                  placed in Rack(s)
//                                          ↑
//                                referenced by Patch (connections + controlState)
//
// The v1 model (single `ModuleDef`) is migrated on import — see
// `migrateProject()` in this file.
// ─────────────────────────────────────────────────────────────────────────

// ═══════════════════════════════════════════════════════════════════════
//  Cable / signal types
// ═══════════════════════════════════════════════════════════════════════

import { CONTRACT_VERSION } from './contractHistory';

export type SignalType = 'cv' | 'gate' | 'trigger' | 'audio' | 'midi';

export const SIGNAL_COLOUR: Record<SignalType, string> = {
  cv:      '#2563eb',
  gate:    '#16a34a',
  trigger: '#eab308',
  audio:   '#ea580c',
  midi:    '#9333ea',
};

export const SIGNAL_LABEL: Record<SignalType, string> = {
  cv: 'CV', gate: 'Gate', trigger: 'Trig', audio: 'Audio', midi: 'MIDI',
};

/** Mensvriendelijke labels voor de CV-carrier-formaten (Port.cvFormat). */
export const CV_FORMAT_LABEL: Record<'analog' | 'dcv12' | 'dcv16', string> = {
  analog: 'Analoog', dcv12: 'dCV 12-bit', dcv16: 'dCV 16-bit',
};

export const SIGNAL_COMPATIBILITY: Record<SignalType, SignalType[]> = {
  cv:      ['cv'],
  gate:    ['gate', 'cv'],
  trigger: ['trigger', 'gate'],
  audio:   ['audio'],
  midi:    ['midi'],
};

export function canConnect(src: SignalType, dst: SignalType): boolean {
  return SIGNAL_COMPATIBILITY[src].includes(dst);
}

export interface CvRange {
  min: number;
  max: number;
  bipolar: boolean;
}

// ═══════════════════════════════════════════════════════════════════════
//  Ports
// ═══════════════════════════════════════════════════════════════════════

export interface Port {
  id: string;
  name: string;
  signalType: SignalType;
  /** in = jack accepts a signal; out = jack drives one. */
  direction: 'in' | 'out';
  range?: CvRange;
  /**
   *  Polyphony metadata (sketch §3.2). Only event-source outputs need
   *  this flag; for every other port the poly/single status is derived
   *  from cell/group membership at expansion time.
   *    'voice'  — produced once per voice (note-on, velocity, per-note CC).
   *    'global' — not voice-derived (mod wheel, breath, master pitch-bend).
   */
  eventKind?: 'voice' | 'global';
  /**
   *  If this port belongs to a cell-group on a multi-module, the id of
   *  that group (see `ModuleType.cellGroups`). Unset = module-global port.
   */
  cellGroupId?: string;
  /**
   *  CV carrier format (sketch §3.5). Only meaningful for `signalType:'cv'`
   *  ports. Distinguishes analogue CV from digital CV at 12- or 16-bit so
   *  the resolution is visible as a port property; a cable inherits the
   *  format of its source (out) port. Unset = unspecified / analogue.
   *    'analog' — continuous analogue voltage.
   *    'dcv12'  — digital CV, 12-bit (e.g. classic DAC).
   *    'dcv16'  — digital CV, 16-bit (high-resolution).
   */
  cvFormat?: 'analog' | 'dcv12' | 'dcv16';
}

// ═══════════════════════════════════════════════════════════════════════
//  Controls (knobs, sliders, switches, …) — discriminated union
// ═══════════════════════════════════════════════════════════════════════

export type KnobStyle =
  | 'generic'
  | 'bakelite-pointer'
  | 'mutable-small'
  | 'mutable-large'
  | 'davies-1900h'
  | 'rogan-pointer'
  | 'thonk-d-shaft'
  | 'tube';

export type SliderStyle = 'fader' | 'mini-fader';
export type ButtonStyle = 'momentary' | 'push' | 'led';
export type Taper       = 'lin' | 'log' | 'exp';
export type ControlSize = 'small' | 'medium' | 'large';

export interface KnobControl {
  kind: 'knob';
  id: string;
  label: string;
  min: number;
  max: number;
  defaultValue: number;
  /**
   * Optional quantisation step. When set (e.g. 1 for a CC-number picker),
   * the knob drag, the properties-panel input and any bound display snap to
   * multiples of this value, so the stored control value stays an integer
   * instead of a continuous float.
   */
  step?: number;
  unit?: string;
  taper?: Taper;
  style?: KnobStyle;
  /** Cap colour, e.g. for Mutable Instruments' red/cyan/white system. */
  color?: string;
  size?: ControlSize;
  /**
   * Optional rotary-stepper rendering: draw tick marks around the skirt at
   * every integer step from `min` to `max`. Positions in `highlight` get
   * longer/thicker marks. Currently only honoured when `min`/`max` are
   * integers and the range is ≤ 24. `labels` zet bij een gemarkeerde
   * positie een tekst in plaats van het getal (bv. `{ 4: '8580' }`).
   */
  ticks?: { every?: number; highlight?: number[]; labels?: Record<number, string> };
}

export interface SliderControl {
  kind: 'slider';
  id: string;
  label: string;
  min: number;
  max: number;
  defaultValue: number;
  unit?: string;
  orientation: 'v' | 'h';
  lengthMm?: number;
  style?: SliderStyle;
}

export interface ToggleControl {
  kind: 'toggle';
  id: string;
  label: string;
  offLabel?: string;
  onLabel?: string;
  defaultValue: boolean;
}

export interface SwitchControl {
  kind: 'switch';
  id: string;
  label: string;
  positions: string[];
  defaultIndex: number;
  orientation?: 'v' | 'h' | 'rotary';
  /**
   * Geordende standen (20/30/60/100 Hz, ratio 4:1…All): een morph loopt
   * dan langs de tussenliggende standen (index interpoleren en afronden).
   * Zonder vlag beslist een heuristiek op de standlabels; niet-geordende
   * schakelaars (LP/HP/BP, golfvorm) snappen bij t = 0,5. Zie
   * doc/plans/morph-a-b.md.
   */
  ordinal?: boolean;
}

export interface ButtonControl {
  kind: 'button';
  id: string;
  label: string;
  momentary: boolean;
  defaultValue?: boolean;
  style?: ButtonStyle;
  /** Doorsnede op het paneel; standaard 'small' (4,4 mm). 'large' is een
   *  drukknop om met de muis of een vinger op te slaan (PADS). */
  size?: 'small' | 'medium' | 'large';
}

export interface JoystickControl {
  kind: 'joystick';
  id: string;
  label: string;
  axes: ('x' | 'y')[];
  defaultValue: { x: number; y: number };
}

export interface ExoticControl {
  kind: 'exotic';
  id: string;
  label: string;
  description: string;
  defaultValue: number;
}

/** Read-only display: toont een numerieke waarde of statische tekst.
 *  - bindTo (control-id) → toont de live waarde van die control.
 *  - format → 'int' | 'float1' | 'float2' | 'midi'.
 *  - text (zonder bindTo) → statische tekst als fallback. */
export interface DisplayControl {
  kind: 'display';
  id: string;
  label?: string;
  /** Aantal tekens dat past op het display. */
  digits: number;
  /** 'led' = rode 7-segment look, 'oled' = blauw monospace, 'led-green' = groen. */
  style?: 'led' | 'oled' | 'led-green';
  /** Wanneer gezet, leest het display de waarde van die control uit het patch-controlState. */
  bindTo?: string;
  /** Tweede gebonden control voor 2D-lookups (rij-index; zie `lookup`). */
  bindTo2?: string;
  /** Tekst-lookup: toont `lookup[bindTo2-waarde ?? 0][bindTo-waarde]`
   *  (bijv. DX7-voicenamen per bank/program). Buiten bereik → `text`/'--'. */
  lookup?: string[][];
  /** Kopjes van de rijen van `lookup` in de keuzelijst (DX7: '1A'…'USR'). */
  lookupRows?: string[];
  format?: 'int' | 'float1' | 'float2' | 'midi' | 'onoff';
  /** Fallback-tekst als bindTo leeg is of niet bestaat. */
  text?: string;
  /** Visuele grootte van het display. Default 'medium'. */
  size?: 'small' | 'medium' | 'large';
}

/** Read-only LED-indicator. Statische kleur, of gebonden aan een toggle. */
export interface LedControl {
  kind: 'led';
  id: string;
  label?: string;
  color?: string;   // off-kleur is dim variant van deze
  size?: 'small' | 'medium' | 'large';
  /** Optioneel: aan/uit volgt de waarde van deze control (toggle of >0). */
  bindTo?: string;
  /** Als gezet: LED is enkel "aan" wanneer de gebonden waarde exact gelijk is aan bindMatch. */
  bindMatch?: number;
}

export type Control =
  | KnobControl | SliderControl | ToggleControl
  | SwitchControl | ButtonControl | JoystickControl | ExoticControl
  | DisplayControl | LedControl;

/** Value stored per (module, control) in a patch. Shape depends on kind. */
export type ControlValue = number | boolean | { x: number; y: number };

export function defaultValueOf(c: Control): ControlValue {
  switch (c.kind) {
    case 'knob':
    case 'slider':
    case 'exotic':    return c.defaultValue;
    case 'toggle':    return c.defaultValue;
    case 'switch':    return c.defaultIndex;
    case 'button':    return c.defaultValue ?? false;
    case 'joystick':  return c.defaultValue;
    case 'display':   return 0;
    case 'led':       return false;
  }
}

// ═══════════════════════════════════════════════════════════════════════
//  Visual / panel layout — millimetres, top-left origin.
//  1 HP = 5.08 mm; 3U Eurorack = 128.5 mm tall.
// ═══════════════════════════════════════════════════════════════════════

export const MM_PER_HP = 5.08;
export const PANEL_HEIGHT_MM = 128.5;

export type PanelTexture =
  | 'aluminum'
  | 'pcb-black'
  | 'mi-cream'
  | 'gold-plate'
  | 'wood';

export interface PanelDecoration {
  kind: 'rect' | 'line' | 'text' | 'tubeSlot' | 'ledMarker' | 'jackBlock';
  x: number; y: number;
  w?: number; h?: number;
  x2?: number; y2?: number;
  color?: string;
  /** Lijn: gestippeld (zoals de verbindingslijntjes op een MI-paneel). */
  dash?: boolean;
  text?: string;
  fontSize?: number;
}

export interface ControlPlacement {
  x: number;
  y: number;
  rotation?: number;
  sizeOverride?: ControlSize;
  /** Wat er op het paneel bij de knop staat, als dat anders is dan het
   *  label (dat lijsten, help en CC-mapping gebruiken). Bv. "− +" bij een
   *  attenuverter; "" = niets. */
  panelLabel?: string;
  /** Keuzedisplay (ADR 0017) boven de knop: de naam van de samplebank, klik =
   *  lijst, ‹ › = stap. Zet het front bij de Bank-knop van een sampler. */
  bankStrip?: boolean;
}

export interface PortPlacement {
  x: number;
  y: number;
  labelPos?: 'above' | 'below' | 'left' | 'right' | 'none';
}

export interface ModuleVisual {
  hpWidth: number;
  heightMm?: number;
  texture: PanelTexture;
  baseColor?: string;
  decorations?: PanelDecoration[];
  /** Text-only labels (no logos — copyright-safe). */
  texts?: { x: number; y: number; text: string; fontSize?: number; color?: string; align?: 'start' | 'middle' | 'end' }[];
  controlPlacements: Record<string, ControlPlacement>;
  portPlacements:    Record<string, PortPlacement>;
}

// ═══════════════════════════════════════════════════════════════════════
//  Categories (top layer)
// ═══════════════════════════════════════════════════════════════════════

export type ModuleKind =
  | 'vco' | 'vcf' | 'vca' | 'mixer' | 'mult' | 'attenuator' | 'breakout'
  | 'envelope' | 'lfo' | 'midiRouter' | 'sequencer'
  | 'effect' | 'drum' | 'noise' | 'utility'
  | 'custom';

export interface ModuleCategory {
  id: string;
  label: string;
  kind: ModuleKind | string;
  defaultCvRange?: CvRange;
}

// ═══════════════════════════════════════════════════════════════════════
//  ModuleType (middle layer — template)
// ═══════════════════════════════════════════════════════════════════════

/**
 *  Polyphony role of a module (sketch §1.1 vocabulary).
 *  Distinct from `ModuleCategory.kind`, which classifies by function
 *  (vco / vcf / vca / …). `role` classifies by how the module participates
 *  in polyphonic expansion.
 */
export type ModuleRole =
  | 'event-source'   // converts external events to CV/gate (MIDI-in, breath …)
  | 'normal'         // plain module, becomes poly when grouped
  | 'multi'          // contains N cell-groups internally (dual osc, quad VCO …)
  | 'poly-to-mono'   // collapses N voices to 1 (audio mixer, sum bus)
  | 'mono-to-poly'   // expands 1 stream to N (chord-splitter …)
  | 'break-in'       // aCV → dCV converter board
  | 'break-out';     // dCV → aCV converter board

/**
 *  Multi-module support (sketch §3.1). A CellGroup is the *template* of
 *  a repeating sub-part: a frame around the ports + controls + displays
 *  that make up ONE instance, plus how many instances exist.
 *  A *cell* is a single realisation, addressed as
 *  `(moduleId, cellGroupId, cellIndex)`, and behaves like a sub-module.
 */
export interface CellGroup {
  /** Stable id, unique within the ModuleType. */
  id: string;
  /** Human label of one cell ("Oscillator", "VCA", "CV channel"). */
  label: string;
  /** How many cells of this kind exist on the panel. */
  count: number;
  /**
   *  Port ids that belong to ONE cell, replicated `count` times.
   *  Convention: cell-port-id format is `<portId>_<index>` (1-based).
   */
  portIds: string[];
  /** Control ids that belong to ONE cell. Empty array = shared-controls multi-module. */
  controlIds: string[];
  /** Optional display ids that belong to ONE cell. */
  displayIds?: string[];
}

export interface ModuleType {
  id: string;
  categoryId: string;
  /** Variant within the category, e.g. "ladder", "AHDSR", "pitch-CV 16-bit". */
  variant: string;
  notes?: string;
  ports: Port[];
  controls: Control[];
  /**
   *  True = an internal MMB module implemented by the brain itself
   *  (envelopes, LFOs, mixer, …). Internal modules carry their jack names
   *  only in data (no printed faceplate art), so the rack view shows their
   *  port labels explicitly. Eurorack faceplates keep theirs printed.
   */
  internal?: boolean;
  /**
   *  Polyphony role. Optional; missing = 'normal'. See `ModuleRole`.
   */
  role?: ModuleRole;
  /**
   *  Multi-module cell-groups. Present iff `role === 'multi'` (or one of
   *  the break-in/break-out variants that internally repeat a function).
   *  Ports/controls listed in any cell-group are per-cell; everything
   *  else stays module-global.
   */
  cellGroups?: CellGroup[];
  /**
   * External-module simulation proxy (ADR 0009, layer 1).
   * If set, the audio engine constructs the runtime class registered
   * for this `typeId` instead of looking up the external type itself.
   * Used so external Eurorack modules can be auditioned in the web
   * simulator by mapping onto an existing internal MMB module.
   */
  simulatedBy?: string;
  /**
   * Maps this external module's control ids to the simulated internal
   * module's control ids. Controls without an entry keep their id if
   * the internal module has one with the same name; otherwise they are
   * silently ignored in the simulator.
   */
  simulationControlMap?: Record<string, string>;
}

// ═══════════════════════════════════════════════════════════════════════
//  Module (bottom layer — concrete realisation)
// ═══════════════════════════════════════════════════════════════════════

export interface ModuleInstance {
  id: string;
  typeId: string;
  /** True = the brain itself implements this (envelopes, LFOs, MIDI router). */
  internal: boolean;
  name: string;
  brand?: string;
  modelNumber?: string;
  /** If present, overrides the type's port set. */
  portsOverride?: Port[];
  controlsOverride?: Control[];
  visual: ModuleVisual;
  notes?: string;
}

export function resolvePorts(mod: ModuleInstance, types: ModuleType[]): Port[] {
  if (mod.portsOverride) return mod.portsOverride;
  const t = types.find((x) => x.id === mod.typeId);
  return t ? t.ports : [];
}

export function resolveControls(mod: ModuleInstance, types: ModuleType[]): Control[] {
  if (mod.controlsOverride) return mod.controlsOverride;
  const t = types.find((x) => x.id === mod.typeId);
  return t ? t.controls : [];
}

// ═══════════════════════════════════════════════════════════════════════
//  Rack
// ═══════════════════════════════════════════════════════════════════════

export interface RackSlot {
  id: string;
  moduleId: string;
  row: number;
  hpOffset: number;
}

export interface Rack {
  id: string;
  name: string;
  description?: string;
  rows: number;
  hpPerRow: number;
  slots: RackSlot[];
  /** 'physical' = echte Eurorack-case (HP-budget telt). 'internal' = virtuele
   *  rack voor MMB-brain modules (AHDSR/LFO/Seq/…); groeit automatisch mee. */
  kind?: 'physical' | 'internal';
  /**
   *  Rack-level polyphony groups (sketch §3.3). Each group marks N cells
   *  (whole modules or cells inside a multi-module) as the voices of one
   *  polyphonic stack. Several groups with different N values may coexist.
   *  Empty / missing = mono rack.
   */
  polyGroups?: PolyGroup[];
}

/**
 *  One member of a PolyGroup. Either a whole module (`kind:'module'`) or
 *  one cell inside a multi-module (`kind:'cell'`).
 */
export type PolyGroupMember =
  | { kind: 'module'; moduleId: string }
  | { kind: 'cell';   moduleId: string; cellGroupId: string; cellIndex: number };

/**
 *  Rack-level polyphony group. `members[0]` is the master (voice 1);
 *  `members[i]` is voice `i+1`. All members must be type-compatible:
 *  same `ModuleType.id` for whole-module members, same
 *  `(typeId, cellGroupId)` for cell members.
 */
export interface PolyGroup {
  id: string;
  label: string;          // shown on the master + cable tooltips
  voiceCount: number;     // N ≥ 2
  members: PolyGroupMember[];
  color?: string;         // UI tint for cells + cables that belong to this group
}

// ═══════════════════════════════════════════════════════════════════════
//  Envelope / LFO shapes (unchanged from v1)
// ═══════════════════════════════════════════════════════════════════════

export type CurveKind =
  | 'linear' | 'exp' | 'log' | 'sCurve'
  | { kind: 'bezier'; c1: number; c2: number };

export interface AhdsrShape {
  kind: 'ahdsr';
  attackMs: number; holdMs: number; decayMs: number;
  sustain: number; releaseMs: number; curve: CurveKind;
}

export interface Phase { value: number; time: number; curve: CurveKind; }

export interface MultiphaseShape {
  kind: 'multiphase';
  phases: Phase[];
  sustainPhase?: number;
}

export interface SampledShape {
  kind: 'sampled';
  sampleRateHz: number;
  variants: number[][];
}

export interface DrawnShape {
  kind: 'drawn';
  points: { t: number; v: number }[];
}

export interface HwEmulationShape {
  kind: 'hwEmulation';
  circuitId: string;
  params: Record<string, number>;
}

export type EnvelopeShape =
  | AhdsrShape | MultiphaseShape | SampledShape | DrawnShape | HwEmulationShape;

export type LfoWave = 'sine' | 'triangle' | 'saw' | 'rsaw' | 'square' | 'pulse';
export interface WaveShape { kind: 'wave'; wave: LfoWave; pwm?: number; }
export type LfoShape = WaveShape | MultiphaseShape | SampledShape | DrawnShape;

export type TriggerSource =
  | { kind: 'midiNote'; channel: number; noteFilter?: { min: number; max: number } }
  | { kind: 'gatePort'; moduleId: string; portId: string }
  | { kind: 'lfo';      lfoId: string; threshold: number }
  | { kind: 'manual' };

export interface EnvelopeInstance {
  id: string; label: string; shape: EnvelopeShape; loop: boolean;
  trigger: TriggerSource;
  outputs: { moduleId: string; portId: string }[];
}

export interface LfoInstance {
  id: string; label: string; shape: LfoShape;
  freqHz: number; startPhase: number; bipolar: boolean;
  running: 'always' | 'gated' | 'oneShot';
  trigger?: TriggerSource;
  outputs: { moduleId: string; portId: string }[];
}

// ═══════════════════════════════════════════════════════════════════════
//  Patch
// ═══════════════════════════════════════════════════════════════════════

export interface PatchConnection {
  id: string;
  from: { moduleId: string; portId: string };
  to:   { moduleId: string; portId: string };
  attenuation?: number;
  /**
   * Morph-kabel (recipe/morph.ts): hoe het gewicht de stand volgt. `a`/`b` =
   * crossfade (1 − t / t), `as`/`bs` = wisselen op de helft (gate, trigger),
   * `ax`/`bx` = exclusief (1 − 2t / 2t − 1, afgekapt op 0). `attenuation`
   * is het gewicht op de stand van de schuif; de MORPH-module beweegt het.
   */
  morph?: 'a' | 'b' | 'as' | 'bs' | 'ax' | 'bx';
  invert?: boolean;
  /** @deprecated — single bend (iter-5.5). Wordt op load gemigreerd naar `bends[0]`. */
  bend?: { dx: number; dy: number };
  /** Visuele kabel-buigers: lijst van knikpunten in flow-coördinaten. De
   *  kabel loopt als polyline source → bends[0] → bends[1] → ... → target.
   *  Geen audio-effect; puur cosmetisch. */
  bends?: { x: number; y: number }[];
  /**
   *  dCV ↔ aCV conversion (sketch §3.5). Present when the cable crosses
   *  the internal/external boundary. References the BI/BO cell-group that
   *  carries the conversion. For poly cables: `polyGroupId` defines the
   *  per-voice cell mapping. For single (global) cables: `cellIndex`
   *  picks the one cell to drive.
   */
  conversion?: {
    breakoutModuleId: string;
    cellGroupId: string;
    polyGroupId?: string;
    cellIndex?: number;
  };
}

/**
 *  Patch-local override of a rack-level PolyGroup (sketch §3.4). Lets a
 *  patch repartition an N=8 rack group into 2× N=4, ungroup it entirely,
 *  or mark it as a unison view — without touching the rack definition.
 */
export interface PatchPolyOverride {
  /** Which rack-level PolyGroup we're modifying. */
  rackPolyGroupId: string;
  /**
   *  Replacement partitioning. Empty array = ungroup completely (every
   *  cell becomes single). Each entry produces one patch-local poly-group;
   *  `memberIndices` references indices into the original group's members.
   */
  partition: { label: string; voiceCount: number; memberIndices: number[] }[];
  /** Unison view: all sub-groups driven by the same signal but with
   *  independent controls. Defer the wiring detail to v1.5. */
  unison?: boolean;
}

/** Eén item op een patch-front (doc/plans/patch-front.md §3): een control of
 *  poort van een module in de patch, of een groepskopje. Waarden staan niet
 *  hier maar in `Patch.controlState`; het front is een view. */
export type FrontItem =
  | {
      kind: 'control'; moduleId: string; controlId: string;
      /** Eigen label; valt terug op `controlLabels`, dan op de gedrukte naam. */
      label?: string;
      size?: 'small' | 'large';
      /** Deelbereik van de knop dat het front toont (de "sweet spot"); een
       *  view, geen transformatie. Binnen min/max van de control. */
      range?: { min: number; max: number };
      /** Vrije plaats op het paneel in mm (stap 4); weggelaten = in het raster. */
      pos?: { x: number; y: number };
    }
  | { kind: 'port'; moduleId: string; portId: string; label?: string; pos?: { x: number; y: number } }
  | { kind: 'group'; text: string };

/** Een front: benoemde, geordende selectie uit de patch met rasterlayout.
 *  Eén patch kan er meerdere hebben (spelen, klankontwerp, live). */
export interface PatchFront {
  id: string;
  name: string;
  /** Uitleg voor de speler ("druk na de aanslag door"). */
  description?: string;
  /** Kolommen van het raster; weggelaten = 4. */
  columns?: number;
  items: FrontItem[];
}

export interface Patch {
  id: string;
  name: string;
  description?: string;
  /** Alleen op een patch die net van elders binnenkwam (pool, take, SysEx):
   *  het contract waarmee hij bewaard is, "" = onbekend. De patchcontrole
   *  haalt het weg; daarna geldt `contractVersion` van het project. */
  contractVersion?: string;
  /** Map in de Patches-tab (vrije tekst, bijv. "Physical modelling"). Alleen
   *  organisatie in de editor; gaat niet naar de firmware. */
  folder?: string;
  /**
   * Deze patch is een morph tussen patch `a` en `b` (zelfde rack) op stand
   * `t` (0 = A, 1 = B). `connections` en `controlState` zijn dan de
   * uitgerekende fusie M(A, B, t) (recipe/morph.ts) en worden bij elke
   * t-wijziging herschreven; bewerken doe je in A of B. Zie
   * doc/plans/morph-a-b.md.
   */
  morph?: {
    a: string; b: string; t: number;
    /**
     * De MORPH-module (`tp_mmb_morph`) van deze morph: zijn knop `t0` is de
     * schuif, zijn ingang `cv` beweegt de stand (mod wheel, LFO, …). Kabels
     * en knoppen van die module en van wat hem voedt horen bij de
     * morph-patch zelf en blijven bij een schuifbeweging bewaard.
     */
    module?: string;
    /**
     * De gemorphte knoppen als tabellen over de stand (`morphTable` in
     * recipe/morph.ts): per knop zijn waarden gelijk verdeeld over t = 0..1,
     * `s` = stappen in plaats van interpoleren. Samen met `morph` op de
     * kabels maakt dit de morph-patch zelfstandig: de sturing werkt ook
     * waar A en B ontbreken (een geëxporteerde patch, de pool, de bounce),
     * en het is precies wat de Teensy krijgt.
     */
    controls?: { m: string[]; c: string; v: ControlValue[]; s?: 1 }[];
    /** Verouderd (stap 1, 2026-12-28): bron en diepte zonder module. Wordt
     *  bij het openen omgezet naar kabels (recipe/morphModule.ts). */
    mod?: { source: 'none' | 'modwheel' | 'aftertouch' | 'bend' | 'lfo'; depth: number; rate?: number };
  };
  /**
   * Bewaarde versie (ED-RC-9), alleen aanwezig zolang de patch gewijzigd is
   * sinds de laatste Bewaar. Zie recipe/saved.ts.
   */
  saved?: Pick<Patch, 'connections' | 'controlState' | 'voiceCount' | 'rackIds' | 'envelopes' | 'lfos' | 'polyOverrides' | 'fronts' | 'moduleData' | 'tempo' | 'tempoOwn'>;
  /** Het tempo van de patch in bpm (doc/plans/tempo.md): alle tempoknoppen
   *  volgen het, tenzij ExtClk of `tempoOwn`. Weggelaten = de eerste knop. */
  tempo?: number;
  /** Modules die bewust hun eigen tempo houden. */
  tempoOwn?: string[];
  /**
   * Data van een module die niet in knopstanden past (doc/plans/fairlight.md):
   * nu het harmonischenprofiel van een CMI-stem (`cmi`, base64, ~1,4 KB),
   * onder de module (bij een PolyGroup: de master). Gaat mee in bewaren,
   * export en pool, niet in de config naar de Teensy (die krijgt de
   * uitgerekende golfvormen apart, zie cmiSync.ts). En de getekende golf van
   * een Draw-VCO (`wave`, base64 van 256 samples int16, zie drawWave.ts).
   */
  moduleData?: Record<string, { cmi?: string; wave?: string }>;
  /** Tijdens vergelijken staat de bewaarde versie voor en zit de bewerking in `saved`. */
  showingSaved?: boolean;
  /** Optional MIDI Program Change number (0–127) used to select this patch
   *  from a controller / DAW. Undefined = not mapped to a program. Numbers
   *  are expected to be unique within a project but this is not enforced. */
  programNumber?: number;
  voiceCount: number;
  /** Een patch kan kabels leggen tussen modules in meerdere racks tegelijk
   *  (typisch: een fysiek rack + het virtuele MMB-brain-rack). */
  rackIds: string[];
  connections: PatchConnection[];
  /** Per module: controlId → ControlValue. */
  controlState: Record<string, Record<string, ControlValue>>;
  /** Per module: controlId → label dat deze patch bij een bediening toont
   *  (PADS 1 = "Start/Stop", FADERS 1 = "Cutoff"). Vrije tekst, los van
   *  controlState; gaat (nog) niet naar de firmware — doc/plans/control-labels.md. */
  controlLabels?: Record<string, Record<string, string>>;
  envelopes: EnvelopeInstance[];
  lfos: LfoInstance[];
  /** Patch-local repartitioning of rack PolyGroups (sketch §3.4). */
  polyOverrides?: PatchPolyOverride[];
  /** Fronts: black-box-views op deze patch (doc/plans/patch-front.md).
   *  Optioneel en additief. Zit in de bewaarcyclus (`saved`): een front
   *  bewerk je tot je bewaart, net als een kabel. Items naar verdwenen
   *  modules worden bij laden en bij edits gesnoeid (`pruneFronts`). */
  fronts?: PatchFront[];
  /** Welke serverbank de simulator voor bank-knop NN laadt in deze patch
   *  (bestandsnaam in `public/banks/`, zie `sim/bankAutoLoad.ts`). Zo
   *  speelt een Mellotron-seed bij iedereen de fluit, ook al staat er op
   *  bank 7 standaard iets anders. Alleen voor de simulator: de Teensy
   *  neemt de bank van zijn SD-kaart. Een eigen keuze in de bankbalk gaat
   *  vóór. */
  simBanks?: Record<string, string>;
}

// ═══════════════════════════════════════════════════════════════════════
//  MIDI control-surface map (ED-CS-1 / FW-CS-1)
//  Bindt CC's van een extern surface (Roto-Control) aan module-controls.
//  Zie doc/plans/control-surface.md.
// ═══════════════════════════════════════════════════════════════════════

export interface MidiBinding {
  /** MIDI-kanaal 1–16; 0 = omni. Volgt de usbMIDI-conventie van de firmware;
   *  NB: de editor-MIDI-bridge stuurt historisch 0-based kanalen, dus
   *  surface-verkeer via de bridge moet 1-based zenden (ED-CS-2). */
  ch: number;
  /** CC-nummer 0–127. */
  cc: number;
  /** Doelmodule + control — zelfde adressering als controlPoke. */
  mod: string;
  ctrl: string;
  /** Controlbereik waarop CC 0–127 wordt afgebeeld. */
  min: number;
  max: number;
  /** Responscurve; weggelaten = 'lin'. Zelfde drie curves als de knoppen
   *  (`taper.ts`) en als `MidiMap::scale` op de Teensy. */
  curve?: Taper;
  /** Kwantisatiestap van de doel-control (KnobControl.step), zodat een
   *  integer-control (DX7 bank/program) hele waardes gepoket krijgt.
   *  Weggelaten = continu. */
  step?: number;
}

/** Benoemd setje bindings ("Elements") dat los van de actieve bindings
 *  bewaard blijft en later aan een andere patch/module gekoppeld kan worden.
 *  `typeId` is een snapshot van het moduletype van `mod` op het moment van
 *  opslaan: bij het laden in een patch waar `mod` niet bestaat, wordt de
 *  binding hertarget naar de eerste patch-module met hetzelfde type. */
export interface MidiBindingGroup {
  id: string;
  name: string;
  bindings: (MidiBinding & { typeId?: string })[];
}

export interface MidiMapConfig {
  /** Kanaal (1–16) waarop program change een patch kiest; weglaten = uit.
   *  (Firmware-kant is een latere stap; zie het plan.) */
  pcChannel?: number;
  bindings: MidiBinding[];
  /** Opgeslagen binding-groepen (ED-CS-2b). */
  groups?: MidiBindingGroup[];
}

// ═══════════════════════════════════════════════════════════════════════
//  Top-level project
// ═══════════════════════════════════════════════════════════════════════

export interface ModularProject {
  version: 2;
  name: string;
  description?: string;
  configVersion?: string;
  /** Het firmwarecontract waar de patches in dit project bij passen
   *  (ED-ST-1 stap 6). De patchcontrole zet het na elke controle; ontbreekt
   *  het, dan is het project van vóór deze stempel of van elders. */
  contractVersion?: string;

  categories:  ModuleCategory[];
  moduleTypes: ModuleType[];
  modules:     ModuleInstance[];
  racks:       Rack[];
  patches:     Patch[];

  /** Control-surface-bindings (ED-CS-1); ontbreken = geen surface gekoppeld. */
  midiMap?: MidiMapConfig;

  activeRackId?:  string;
  activePatchId?: string;
  /** A/B-vergelijkset (ED-RC-8): patch-id's die je in de patcher snel
   *  afwisselt. Gaan bij een push mee naar de Teensy, zodat wisselen daar
   *  een selectPatch is (graph-herbouw) en geen nieuwe config. */
  compareSet?: string[];
  /** CMI-bank (doc/plans/fairlight.md §8): 32 klanken voor de CMI-stem,
   *  los van de patches. Ontbreekt = nog geen bank (cmiBank.ts maakt er een
   *  met de startpunten zodra je hem gebruikt). */
  cmiBank?: CmiBank;
}

/** Eén CMI-klank: het Page 4-profiel en de knoppen van de stem. */
export interface CmiVoice {
  name: string;
  /** Base64-profiel, zoals in `patch.moduleData[id].cmi`. */
  cmi: string;
  /** Seg, Smooth, Loop, Attack, Release, Filter. */
  controls: Record<string, number>;
}
export interface CmiBank { name: string; voices: (CmiVoice | null)[] }

// ═══════════════════════════════════════════════════════════════════════
//  Seed
// ═══════════════════════════════════════════════════════════════════════

export function defaultCategories(): ModuleCategory[] {
  const cv  = { min: -5, max: 5,  bipolar: true  };
  const uni = { min:  0, max: 10, bipolar: false };
  return [
    { id: 'vco',      label: 'VCO',       kind: 'vco',      defaultCvRange: cv  },
    { id: 'vcf',      label: 'VCF',       kind: 'vcf',      defaultCvRange: cv  },
    { id: 'vca',      label: 'VCA',       kind: 'vca',      defaultCvRange: uni },
    { id: 'mixer',    label: 'Mixer',     kind: 'mixer' },
    { id: 'breakout', label: 'Breakout',  kind: 'breakout' },
    { id: 'envelope', label: 'Envelope',  kind: 'envelope', defaultCvRange: uni },
    { id: 'lfo',      label: 'LFO',       kind: 'lfo',      defaultCvRange: cv  },
    { id: 'sequencer',label: 'Sequencer', kind: 'sequencer' },
    { id: 'drum',     label: 'Drum',      kind: 'drum' },
    { id: 'effect',   label: 'Effect',    kind: 'effect' },
    { id: 'noise',    label: 'Noise/Rand',kind: 'noise' },
    { id: 'utility',  label: 'Utility',   kind: 'utility' },
  ];
}

export function emptyModularProject(): ModularProject {
  return {
    version: 2,
    name: 'ModularMB',
    // Wat hier vanaf nu in komt, wordt met het contract van deze editor gemaakt.
    contractVersion: CONTRACT_VERSION,
    categories:  defaultCategories(),
    moduleTypes: [],
    modules:     [],
    racks: [
      {
        id: 'rack_default',
        name: 'Mijn rack',
        rows: 3,
        hpPerRow: 84,
        slots: [],
        kind: 'physical',
      },
      {
        id: 'rack_internal',
        name: 'MMB Brain (intern)',
        description: 'Virtueel rack voor brain-modules (AHDSR, LFO, Sequencer, …). Groeit automatisch mee.',
        rows: 1,
        hpPerRow: 64,
        slots: [],
        kind: 'internal',
      },
    ],
    patches: [],
    activeRackId: 'rack_default',
  };
}

// ═══════════════════════════════════════════════════════════════════════
//  Migration: v1 → v2
//
//  v1 had a flat `modules: ModuleDef[]` with `inputs/outputs/params` per
//  module. We map each v1 module to a v2 (ModuleType, Module) pair and
//  place all modules in a default rack. Patch `moduleSettings` becomes
//  `controlState` (param values were always numbers).
// ═══════════════════════════════════════════════════════════════════════

interface V1Param {
  id: string; name: string; min: number; max: number; defaultValue: number;
  unit?: string; preferredView?: 'knob' | 'slider' | 'numeric' | 'toggle';
}
interface V1Port {
  id: string; name: string; signalType: SignalType; range?: CvRange;
}
interface V1ModuleDef {
  id: string; kind: ModuleKind; label: string;
  brand?: string; model?: string;
  inputs: V1Port[]; outputs: V1Port[]; params: V1Param[];
  notes?: string; x?: number; y?: number;
  visual?: unknown;
  externallyControlled?: boolean;
}
interface V1Patch {
  id: string; name: string; description?: string; voiceCount: number;
  connections: PatchConnection[];
  moduleSettings: Record<string, Record<string, number>>;
  envelopes: EnvelopeInstance[]; lfos: LfoInstance[];
}
interface V1Project {
  version: 1;
  name: string; description?: string; configVersion?: string;
  modules: V1ModuleDef[];
  categories: ModuleCategory[];
  patches: V1Patch[];
  activePatchId?: string;
}

function paramToControl(p: V1Param): Control {
  const view = p.preferredView ?? 'knob';
  if (view === 'toggle') {
    return { kind: 'toggle', id: p.id, label: p.name, defaultValue: p.defaultValue > 0 };
  }
  if (view === 'slider') {
    return {
      kind: 'slider', id: p.id, label: p.name,
      min: p.min, max: p.max, defaultValue: p.defaultValue,
      unit: p.unit, orientation: 'v',
    };
  }
  // 'knob' and 'numeric' both render as knob in v2 (numeric is still a view option in widgets).
  return {
    kind: 'knob', id: p.id, label: p.name,
    min: p.min, max: p.max, defaultValue: p.defaultValue,
    unit: p.unit, style: 'generic', size: 'medium',
  };
}

function isV1(p: unknown): p is V1Project {
  return !!p && typeof p === 'object' && (p as { version?: unknown }).version === 1;
}
function isV2(p: unknown): p is ModularProject {
  return !!p && typeof p === 'object' && (p as { version?: unknown }).version === 2;
}

/** Convert a v1 project to v2. Each v1 module becomes one type + one module. */
export function migrateV1toV2(v1: V1Project): ModularProject {
  const moduleTypes: ModuleType[] = [];
  const modules:     ModuleInstance[]     = [];
  const rackSlots:   RackSlot[]   = [];
  // patch settings: oldModuleId → newModuleId (kept identical for traceability)
  for (let i = 0; i < v1.modules.length; i++) {
    const m = v1.modules[i]!;
    const ports: Port[] = [
      ...m.inputs .map((p) => ({ ...p, direction: 'in'  as const })),
      ...m.outputs.map((p) => ({ ...p, direction: 'out' as const })),
    ];
    const controls = m.params.map(paramToControl);
    const typeId = `type_${m.id}`;
    moduleTypes.push({
      id: typeId,
      categoryId: m.kind,
      variant: `${m.kind} (uit v1)`,
      ports,
      controls,
    });
    // Best-effort visual: empty placement maps; renderer falls back to auto-layout.
    const visual: ModuleVisual = {
      hpWidth: Math.max(4, Math.min(20, controls.length + 4)),
      texture: 'aluminum',
      controlPlacements: {},
      portPlacements:    {},
    };
    modules.push({
      id: m.id,
      typeId,
      internal: m.kind === 'envelope' || m.kind === 'lfo'
             || m.kind === 'midiRouter' || m.kind === 'sequencer',
      name: m.label,
      brand: m.brand,
      modelNumber: m.model,
      notes: m.notes,
      visual,
    });
    // Lay out left-to-right, wrap every 84 HP across 3 rows.
    rackSlots.push({
      id: `slot_${m.id}`,
      moduleId: m.id,
      row: Math.floor((i * 6) / 84),
      hpOffset: (i * 6) % 84,
    });
  }
  const rack: Rack = {
    id: 'rack_default',
    name: 'Mijn rack',
    rows: 3, hpPerRow: 84,
    slots: rackSlots,
    kind: 'physical',
  };
  const internalRack: Rack = {
    id: 'rack_internal',
    name: 'MMB Brain (intern)',
    description: 'Virtueel rack voor brain-modules (groeit automatisch mee).',
    rows: 1, hpPerRow: 64, slots: [], kind: 'internal',
  };
  const patches: Patch[] = v1.patches.map((px) => ({
    id: px.id,
    name: px.name,
    description: px.description,
    voiceCount: px.voiceCount,
    rackIds: [rack.id, internalRack.id],
    connections: px.connections,
    controlState: px.moduleSettings,   // numbers are valid ControlValue
    envelopes: px.envelopes,
    lfos: px.lfos,
  }));
  return {
    version: 2,
    name: v1.name,
    description: v1.description,
    configVersion: v1.configVersion,
    categories: v1.categories.length ? v1.categories : defaultCategories(),
    moduleTypes,
    modules,
    racks: [rack, internalRack],
    patches,
    activeRackId: rack.id,
    activePatchId: v1.activePatchId,
  };
}

/** Accept v1 or v2 JSON and always return a v2 project. */
export function migrateProject(input: unknown): ModularProject | null {
  if (isV2(input)) return normaliseV2(input);
  if (isV1(input)) return migrateV1toV2(input);
  return null;
}

/**
 * Voice-groepen opruimen die naar verdwenen modules wijzen. Zo'n groep
 * ontstond bijvoorbeeld als modules eerst uit hun rackslot en daarna als
 * "losse module" uit het project werden gehaald: de groep bleef staan en
 * verscheen als extra "Vibe × 8" zonder werking.
 *   - een lid (module of cel) waarvan de module niet meer bestaat, gaat eruit;
 *   - een groep die daarna minder dan twee leden heeft, verdwijnt;
 *   - houdt een groep er minder over, dan volgt zijn stemmental.
 * Geeft ook terug hoeveel groepen en leden er weg zijn (0/0 = niets te doen,
 * en dan is `project` hetzelfde object).
 */
export function pruneOrphanGroups(p: ModularProject): { project: ModularProject; groups: number; members: number } {
  const alive = new Set(p.modules.map((m) => m.id));
  let groups = 0, members = 0;
  const racks = p.racks.map((r) => {
    if (!r.polyGroups?.length) return r;
    let changed = false;
    const kept: PolyGroup[] = [];
    for (const g of r.polyGroups) {
      const left = g.members.filter((m) => alive.has(m.moduleId));
      if (left.length === g.members.length) { kept.push(g); continue; }
      changed = true;
      members += g.members.length - left.length;
      if (left.length < 2) { groups++; continue; }
      kept.push({ ...g, members: left, voiceCount: Math.min(g.voiceCount, left.length) });
    }
    return changed ? { ...r, polyGroups: kept } : r;
  });
  return groups || members ? { project: { ...p, racks }, groups, members } : { project: p, groups: 0, members: 0 };
}

/** Snoei front-items die naar verdwenen modules, controls of poorten wijzen
 *  (zoals `pruneOrphanGroups` voor poly-groepen). Geeft dezelfde patch terug
 *  als er niets te snoeien was, zodat aanroepers op identiteit kunnen
 *  vergelijken. Staat hier en niet in fronts.ts omdat `normaliseV2` hem
 *  nodig heeft en types.ts niets importeert. */
export function pruneFronts(patch: Patch, project: ModularProject): Patch {
  if (!patch.fronts?.length) return patch;
  let changed = false;
  const fronts = patch.fronts.map((f) => {
    const items = f.items.filter((it) => {
      if (it.kind === 'group') return true;
      const m = project.modules.find((x) => x.id === it.moduleId);
      if (!m) return false;
      return it.kind === 'control'
        ? resolveControls(m, project.moduleTypes).some((c) => c.id === it.controlId)
        : resolvePorts(m, project.moduleTypes).some((p) => p.id === it.portId);
    });
    if (items.length === f.items.length) return f;
    changed = true;
    return { ...f, items };
  });
  return changed ? { ...patch, fronts } : patch;
}

/** `pruneFronts` over alle patches van een project. */
export function pruneAllFronts(project: ModularProject): ModularProject {
  let changed = false;
  const patches = project.patches.map((pa) => {
    const next = pruneFronts(pa, project);
    if (next !== pa) changed = true;
    return next;
  });
  return changed ? { ...project, patches } : project;
}

/** Repair a v2 project loaded from older snapshots:
 *  - fills `Patch.rackIds` from legacy `rackId`
 *  - geeft een patch zonder rack er één
 *  - haalt het prototype-rack weg waar het niet gebruikt wordt
 *  - ruimt voice-groepen op die naar verdwenen modules wijzen
 *  - snoeit front-items naar verdwenen modules, controls of poorten  */
function normaliseV2(p: ModularProject): ModularProject {
  p = pruneOrphanGroups(p).project;
  p = pruneAllFronts(p);
  const internalRack = p.racks.find((r) => r.kind === 'internal');
  // Het interne rack is de catalogus: één prototype per moduletype. Stond het
  // in een patch, dan tekende de patcher ze allemaal.
  const internalModules = new Set(internalRack?.slots.map((s) => s.moduleId) ?? []);
  const patches = p.patches.map((pa) => {
    const legacy = (pa as unknown as { rackId?: string }).rackId;
    let ids = Array.isArray(pa.rackIds) && pa.rackIds.length > 0
      ? [...pa.rackIds]
      : legacy ? [legacy] : [];
    // Drop verwijzingen naar verdwenen racks.
    ids = ids.filter((id) => p.racks.some((r) => r.id === id));
    // Vroeger werd het interne rack hier áltijd bijgezet ("altijd
    // bereikbaar"), dus kreeg een patch met alleen zijn eigen rack na elke
    // herstart de hele modulecatalogus in de patcher. Nu halen we het er juist
    // uit — maar alleen als de patch een ander rack heeft én er geen kabel op
    // een prototype-module zit, want dan zouden we een bestaande patch slopen.
    if (internalRack && ids.length > 1 && ids.includes(internalRack.id)) {
      const used = pa.connections.some((c) => internalModules.has(c.from.moduleId)
                                           || internalModules.has(c.to.moduleId));
      if (!used) ids = ids.filter((id) => id !== internalRack.id);
    }
    // Helemaal zonder rack kun je niets patchen: pak dan een fysiek rack.
    if (ids.length === 0) {
      const fallback = p.racks.find((r) => r.kind !== 'internal') ?? p.racks[0];
      if (fallback) ids = [fallback.id];
    }
    return { ...pa, rackIds: ids };
  });
  return { ...p, patches };
}
