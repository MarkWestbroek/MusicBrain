// Morph moduleren (ED-MORPH-3, stap 1): de morphschuif krijgt een bron en een
// diepte. Werkelijke stand = clamp(t0 + diepte · bron, 0, 1), zoals de
// MORPH-module uit doc/plans/morph-a-b.md straks rekent (t0 = de schuif).
//
// Bronnen: mod wheel (0..1), aftertouch (0..1), pitch bend (−1..1) en een
// ingebouwde LFO (sinus, −1..1). De bron komt van buiten de patch (MIDI of
// een eigen LFO), dus er kan geen lus ontstaan.
//
// Alleen in de simulator: de runner zet kabelgewichten en gemorphte knoppen
// rechtstreeks op de engine, een paar tientallen keren per seconde, en toont
// ze op de panelen (showLive). De patch in de store verandert niet: geen
// Bewaar-melding, geen undo-punten. De Teensy volgt pas met de MORPH-module
// in de firmware (FW-MORPH-2). CMI-profielen (Page 4) bewegen niet mee met
// de modulatie; die volgen alleen de schuif zelf.

import { resolveControls, type ControlValue, type ModularProject, type Patch } from '../types';
import { cableWeight, morphControlValue, morphDescriptor, type MorphDescriptor } from './morph';

export type MorphSource = 'none' | 'modwheel' | 'aftertouch' | 'bend' | 'lfo';
export interface MorphMod {
  source: MorphSource;
  /** −1..1: hoe ver de bron de morph beweegt (1 = de hele weg). */
  depth: number;
  /** LFO-snelheid in Hz. */
  rate?: number;
}

export const MORPH_SOURCES: { id: MorphSource; label: string }[] = [
  { id: 'none', label: 'niets' },
  { id: 'modwheel', label: 'mod wheel' },
  { id: 'aftertouch', label: 'aftertouch' },
  { id: 'bend', label: 'pitch bend' },
  { id: 'lfo', label: 'LFO' },
];
export const LFO_MIN = 0.05, LFO_MAX = 10;

/** Een zinnige beginstand per bron. */
export function defaultMod(source: MorphSource): MorphMod {
  switch (source) {
    case 'bend': return { source, depth: 0.5 };
    case 'lfo': return { source, depth: 0.5, rate: 0.5 };
    case 'none': return { source, depth: 0 };
    default: return { source, depth: 1 };
  }
}

const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));

/** De werkelijke morphstand. */
export function effectiveT(t0: number, depth: number, x: number): number {
  return clamp01(t0 + Math.max(-1, Math.min(1, depth)) * x);
}

/** Wat de MIDI-bronnen nu doen. */
export interface MidiState { mod: number; at: number; bend: number }
export const idleMidi = (): MidiState => ({ mod: 0, at: 0, bend: 0 });

/** Eén MIDI-bericht verwerken (status met of zonder kanaal). */
export function applyMidi(s: MidiState, status: number, d1: number, d2: number): MidiState {
  switch (status & 0xF0) {
    case 0xB0: return d1 === 1 ? { ...s, mod: d2 / 127 } : s;
    case 0xD0: return { ...s, at: d1 / 127 };
    case 0xA0: return { ...s, at: d2 / 127 };
    case 0xE0: return { ...s, bend: Math.max(-1, Math.min(1, (((d2 << 7) | d1) - 8192) / 8191)) };
    default: return s;
  }
}

/** De bronwaarde: 0..1 voor wiel en druk, −1..1 voor bend en LFO. */
export function sourceValue(mod: MorphMod, midi: MidiState, seconds: number): number {
  switch (mod.source) {
    case 'modwheel': return midi.mod;
    case 'aftertouch': return midi.at;
    case 'bend': return midi.bend;
    case 'lfo': return Math.sin(2 * Math.PI * Math.max(LFO_MIN, Math.min(LFO_MAX, mod.rate ?? 0.5)) * seconds);
    default: return 0;
  }
}

/** Alles wat op stand t anders staat dan in A of B: gewichten en knoppen. */
export interface MorphFrame {
  weights: Map<string, number>;                                   // kabel-id → gewicht
  controls: Map<string, { moduleId: string; controlId: string; value: ControlValue }>;   // `module/control`
}
export function morphFrame(p: ModularProject, desc: MorphDescriptor, t: number): MorphFrame {
  const weights = new Map<string, number>();
  for (const w of desc.weighted) weights.set(w.connection.id, cableWeight(w, t));
  const controls: MorphFrame['controls'] = new Map();
  const mods = new Map(p.modules.map((m) => [m.id, m]));
  for (const e of desc.controls) {
    const m = mods.get(e.moduleId); if (!m) continue;
    const c = resolveControls(m, p.moduleTypes).find((x) => x.id === e.controlId); if (!c) continue;
    controls.set(`${e.moduleId}/${e.controlId}`, { moduleId: e.moduleId, controlId: e.controlId, value: morphControlValue(c, e, t) });
  }
  return { weights, controls };
}

/** Wat de runner van de engine nodig heeft (AudioEngine voldoet). */
export interface MorphEngine {
  setCableWeight(connId: string, weight: number): boolean;
  updateControl(moduleId: string, controlId: string, value: ControlValue): boolean;
  showLive(moduleId: string, controlId: string, value: ControlValue | undefined): void;
  onMidi(fn: (status: number, d1: number, d2: number) => void): () => void;
}

const TICK_MS = 25;
const same = (a: ControlValue | undefined, b: ControlValue | undefined): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);

export class MorphModRunner {
  private engine: MorphEngine | null = null;
  private offMidi: (() => void) | null = null;
  private midi = idleMidi();
  private timer: ReturnType<typeof setInterval> | null = null;
  private project: ModularProject | null = null;
  private patch: Patch | null = null;
  private desc: MorphDescriptor | null = null;
  private descKey = '';
  /** Wat nu op de engine staat (begint als de stand van de schuif). */
  private applied: MorphFrame | null = null;
  private shown = new Set<string>();
  private t: number | null = null;
  /** Na een sync staat de engine weer op de schuif: de tik moet opnieuw zetten. */
  private force = false;
  private listeners = new Set<() => void>();
  private clock: () => number;

  constructor(clock: () => number = () => performance.now()) { this.clock = clock; }

  /** De werkelijke stand, of null als er niets gemoduleerd wordt. */
  current = (): number | null => this.t;
  subscribe = (fn: () => void): (() => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };

  /** Bij elke wijziging van project of actieve patch. */
  sync(engine: MorphEngine, project: ModularProject, patch: Patch | undefined): void {
    if (engine !== this.engine) {
      this.offMidi?.();
      this.engine = engine;
      this.offMidi = engine.onMidi((s, d1, d2) => { this.midi = applyMidi(this.midi, s, d1, d2); });
    }
    const mod = patch?.morph?.mod;
    const active = !!patch?.morph && !!mod && mod.source !== 'none' && mod.depth !== 0;
    const switched = this.patch?.id !== patch?.id;
    if (!active || switched) this.release(patch);
    this.project = project;
    this.patch = patch ?? null;
    if (!active || !patch?.morph) { this.stopTimer(); return; }
    // De descriptor alleen opnieuw rekenen als A, B of de modules veranderen.
    const A = project.patches.find((x) => x.id === patch.morph!.a), B = project.patches.find((x) => x.id === patch.morph!.b);
    const key = JSON.stringify([patch.morph.a, patch.morph.b, A?.connections, A?.controlState, B?.connections, B?.controlState, project.modules.length]);
    if (key !== this.descKey || !this.desc) {
      try { this.desc = morphDescriptor(project, patch.morph.a, patch.morph.b); this.descKey = key; }
      catch { this.desc = null; this.descKey = ''; this.stopTimer(); return; }
    }
    // De store (of een herbouw) heeft zojuist de stand van de schuif gezet:
    // vanaf daar rekent de volgende tik opnieuw.
    this.applied = morphFrame(project, this.desc, patch.morph.t);
    this.force = true;
    if (!this.timer) this.timer = setInterval(() => this.tick(), TICK_MS);
    this.tick();
  }

  /** Eén stap; los aan te roepen in een test. */
  tick(): void {
    const { engine, project, patch, desc } = this;
    const mod = patch?.morph?.mod;
    if (!engine || !project || !patch?.morph || !desc || !mod || !this.applied) return;
    const t = effectiveT(patch.morph.t, mod.depth, sourceValue(mod, this.midi, this.clock() / 1000));
    if (!this.force && this.t !== null && Math.abs(t - this.t) < 0.0005) return;
    this.force = false;
    const base = morphFrame(project, desc, patch.morph.t);
    const next = morphFrame(project, desc, t);
    for (const [id, w] of next.weights) {
      if (this.applied.weights.get(id) === w) continue;
      engine.setCableWeight(id, w);
    }
    for (const [k, c] of next.controls) {
      if (same(this.applied.controls.get(k)?.value, c.value)) continue;
      engine.updateControl(c.moduleId, c.controlId, c.value);
      const away = !same(base.controls.get(k)?.value, c.value);
      engine.showLive(c.moduleId, c.controlId, away ? c.value : undefined);
      if (away) this.shown.add(k); else this.shown.delete(k);
    }
    this.applied = next;
    this.setT(t);
  }

  /** Modulatie stopt of de patch wisselt: de engine terug op de patch. */
  private release(now: Patch | undefined): void {
    const { engine, applied } = this;
    if (engine && applied && now) {
      for (const c of now.connections) {
        if (c.attenuation !== undefined && applied.weights.has(c.id) && applied.weights.get(c.id) !== c.attenuation) engine.setCableWeight(c.id, c.attenuation);
      }
      for (const [, c] of applied.controls) {
        const v = now.controlState[c.moduleId]?.[c.controlId];
        if (v !== undefined && !same(v, c.value)) engine.updateControl(c.moduleId, c.controlId, v);
      }
    }
    if (engine) for (const k of this.shown) { const [m, c] = k.split('/'); engine.showLive(m!, c!, undefined); }
    this.shown.clear();
    this.applied = null;
    this.setT(null);
  }

  private setT(t: number | null): void {
    if (t === this.t) return;
    this.t = t;
    for (const fn of this.listeners) fn();
  }

  private stopTimer(): void {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
  }
}

/** De ene runner van de editor (de simulator roept `sync` aan). */
export const morphMod = new MorphModRunner();
