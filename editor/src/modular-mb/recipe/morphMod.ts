// Morph moduleren in de simulator (ED-MORPH-3) — zie doc/plans/morph-a-b.md.
//
// De stand van een morph komt van de MORPH-module (`tp_mmb_morph`): zijn knop
// `t0` is de schuif, een kabel in zijn ingang `cv` beweegt de stand. In de
// simulator draait die module als wasm (dezelfde kern als op de Teensy) en
// meldt hij de werkelijke stand. Deze runner zet daar de kabelgewichten en de
// gemorphte knoppen mee op de engine, een paar tientallen keren per seconde,
// en toont ze op de panelen (showLive). Op de Teensy doet `MorphRuntime` in
// de firmware hetzelfde.
//
// De patch in de store verandert niet door de modulatie: geen Bewaar-melding,
// geen undo-punten. CMI-profielen (Page 4) bewegen niet mee met de modulatie;
// die volgen alleen de schuif zelf.

import { resolveControls, type ControlValue, type ModularProject, type Patch } from '../types';
import { cableWeight, codeWeight, morphControlValue, morphDescriptor, tableValue, type MorphDescriptor } from './morph';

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

/**
 * Hetzelfde, uit de morph-patch alleen: de kabelsoorten staan op de kabels
 * (`morph`), de knoppen in `patch.morph.controls`. Werkt dus ook waar A en B
 * ontbreken, en rekent precies zoals de Teensy. `null` als de patch die
 * gegevens niet heeft (een morph van vóór 2026-12-28).
 */
export function patchFrame(patch: Patch, t: number): MorphFrame | null {
  const table = patch.morph?.controls;
  if (!table) return null;
  const weights = new Map<string, number>();
  for (const c of patch.connections) if (c.morph) weights.set(c.id, codeWeight(c.morph, t));
  const controls: MorphFrame['controls'] = new Map();
  for (const e of table) {
    const value = tableValue(e, t);
    for (const moduleId of e.m) controls.set(`${moduleId}/${e.c}`, { moduleId, controlId: e.c, value });
  }
  return { weights, controls };
}

/** Wat de runner van de engine nodig heeft (AudioEngine voldoet). */
export interface MorphEngine {
  setCableWeight(connId: string, weight: number): boolean;
  updateControl(moduleId: string, controlId: string, value: ControlValue): boolean;
  showLive(moduleId: string, controlId: string, value: ControlValue | undefined): void;
  /** De stand die de MORPH-module nu meldt, of undefined als hij niet draait. */
  morphStand(moduleId: string): number | undefined;
}

const TICK_MS = 25;
const same = (a: ControlValue | undefined, b: ControlValue | undefined): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);

export class MorphModRunner {
  private engine: MorphEngine | null = null;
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

  /** De werkelijke stand, of null als er niets gemoduleerd wordt. */
  current = (): number | null => this.t;
  subscribe = (fn: () => void): (() => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };

  /** Bij elke wijziging van project of actieve patch. */
  sync(engine: MorphEngine, project: ModularProject, patch: Patch | undefined): void {
    this.engine = engine;
    // Alleen als er iets in de cv-ingang van de MORPH-module zit: zonder
    // kabel is de stand gewoon de schuif, en die zet de store zelf.
    const moduleId = patch?.morph?.module;
    // Ontbreken A en B (een geëxporteerde morph), dan is de module ook de
    // enige die de schuif nog kan uitvoeren.
    const orphan = !!patch?.morph && !(project.patches.some((x) => x.id === patch.morph!.a) && project.patches.some((x) => x.id === patch.morph!.b));
    const active = !!patch?.morph && !!moduleId
      && (orphan || patch.connections.some((c) => c.to.moduleId === moduleId && c.to.portId === 'cv'));
    const switched = this.patch?.id !== patch?.id;
    if (!active || switched) this.release(patch);
    this.project = project;
    this.patch = patch ?? null;
    if (!active || !patch?.morph) { this.stopTimer(); return; }
    // De patch draagt zelf wat er morpht (kabelsoorten + knoptabellen). Een
    // oudere morph zonder tabellen valt terug op de descriptor van A en B,
    // die alleen opnieuw gerekend wordt als A, B of de modules veranderen.
    if (!patch.morph.controls) {
      const A = project.patches.find((x) => x.id === patch.morph!.a), B = project.patches.find((x) => x.id === patch.morph!.b);
      const key = JSON.stringify([patch.morph.a, patch.morph.b, A?.connections, A?.controlState, B?.connections, B?.controlState, project.modules.length]);
      if (key !== this.descKey || !this.desc) {
        try { this.desc = morphDescriptor(project, patch.morph.a, patch.morph.b); this.descKey = key; }
        catch { this.desc = null; this.descKey = ''; this.stopTimer(); return; }
      }
    }
    // De store (of een herbouw) heeft zojuist de stand van de schuif gezet:
    // vanaf daar rekent de volgende tik opnieuw.
    this.applied = this.frame(patch.morph.t);
    if (!this.applied) { this.stopTimer(); return; }
    this.force = true;
    if (!this.timer) this.timer = setInterval(() => this.tick(), TICK_MS);
    this.tick();
  }

  /** Eén stap; los aan te roepen in een test. */
  tick(): void {
    const { engine, project, patch, desc } = this;
    const moduleId = patch?.morph?.module;
    void desc;
    if (!engine || !project || !patch?.morph || !moduleId || !this.applied) return;
    const stand = engine.morphStand(moduleId);
    if (stand === undefined) return;          // de module draait (nog) niet
    const t = Math.max(0, Math.min(1, stand));
    // Kleine rimpels overslaan, maar de randen altijd halen: exact A of B.
    const edge = t !== this.t && (t <= 0 || t >= 1);
    if (!this.force && !edge && this.t !== null && Math.abs(t - this.t) < 0.0005) return;
    this.force = false;
    const base = this.frame(patch.morph.t), next = this.frame(t);
    if (!base || !next) return;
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

  /** De stand van zaken op t: uit de patch zelf, anders uit de descriptor. */
  private frame(t: number): MorphFrame | null {
    if (!this.patch) return null;
    const own = patchFrame(this.patch, t);
    if (own) return own;
    return this.project && this.desc ? morphFrame(this.project, this.desc, t) : null;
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
