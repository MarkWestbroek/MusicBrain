// De MORPH-module in een morph-patch (ED-MORPH-3, stap 2) — zie
// doc/plans/morph-a-b.md.
//
// De stand van een morph is de knop `t0` van een module (`tp_mmb_morph`), en
// wat de stand beweegt is een kabel in zijn ingang `cv`. Daarmee hoort de
// sturing bij de patch: ze wordt bewaard, ze gaat mee naar de Teensy, en elke
// CV kan erin (mod wheel, druk, een LFO, een envelope).
//
// "Stuur met" op het MORPH-paneel is een snelkoppeling: het legt de kabel en
// zet waar nodig een hulpmodule in het rack (een LFO, of een CvMath die pitch
// bend opschaalt). Wat er ligt lees je terug uit de kabels (`readSteer`), dus
// een kabel die je zelf trekt ziet het paneel ook.
//
// Diepte op het paneel: 100 % = de hele weg. Voor een bron die beide kanten
// op gaat (LFO, bend) is dat vanuit het midden van A naar B, dus een halve
// slag per kant: de knop `depth` van de module staat dan op 0,5.

import { uid } from '../store';
import type { ModularProject, Patch, PatchConnection } from '../types';
import { addHelperModule } from './edits';
import { MORPH_TYPE, morphOwn } from './morph';
import { RecipeError } from './types';

export type MorphSource = 'none' | 'modwheel' | 'aftertouch' | 'bend' | 'lfo' | 'cable';
export const MORPH_SOURCES: { id: Exclude<MorphSource, 'cable'>; label: string }[] = [
  { id: 'none', label: 'niets' },
  { id: 'modwheel', label: 'mod wheel' },
  { id: 'aftertouch', label: 'aftertouch' },
  { id: 'bend', label: 'pitch bend' },
  { id: 'lfo', label: 'LFO' },
];
export const LFO_MIN = 0.05, LFO_MAX = 10;

const MIDIIN = 'tp_mmb_midiin', LFO = 'tp_mmb_lfo', CVMATH = 'tp_mmb_cvmath';

/** Hoe ver een bron op 100 % reikt (zie de kop). */
export function sourceSpan(source: MorphSource): number {
  return source === 'bend' || source === 'lfo' ? 0.5 : 1;
}

/** Wat de morph nu stuurt, teruggelezen uit de kabels. */
export interface MorphSteer {
  source: MorphSource;
  /** Diepte zoals het paneel hem toont, −1..1. */
  depth: number;
  /** De hulp-LFO en zijn snelheid (bij `lfo`). */
  lfoId?: string;
  rate?: number;
  /** Bij een zelf getrokken kabel: waar hij vandaan komt. */
  label?: string;
}

const patchOf = (p: ModularProject, id: string): Patch => {
  const x = p.patches.find((q) => q.id === id);
  if (!x?.morph) throw new RecipeError('Dit is geen morph-patch.');
  return x;
};
const typeOf = (p: ModularProject, moduleId: string): string | undefined => p.modules.find((m) => m.id === moduleId)?.typeId;
const inRack = (p: ModularProject, patch: Patch): string[] =>
  p.racks.filter((r) => patch.rackIds.includes(r.id)).flatMap((r) => r.slots.map((s) => s.moduleId));
const conn = (from: PatchConnection['from'], to: PatchConnection['to']): PatchConnection => ({ id: uid('conn'), from, to });

/**
 * Zorg dat de morph-patch een MORPH-module heeft. Een module die al in het
 * rack staat wordt hergebruikt: twee morphs op hetzelfde rack delen hem,
 * elk met zijn eigen knopstanden en kabels.
 */
export function ensureMorphModule(project: ModularProject, patchId: string): { project: ModularProject; moduleId: string } {
  let p = project;
  const patch = patchOf(p, patchId);
  let moduleId = patch.morph!.module && typeOf(p, patch.morph!.module) === MORPH_TYPE ? patch.morph!.module : undefined;
  if (!moduleId) moduleId = inRack(p, patch).find((id) => typeOf(p, id) === MORPH_TYPE);
  if (!moduleId) {
    const rackId = patch.rackIds[0];
    if (!rackId) throw new RecipeError('De morph-patch heeft geen rack.');
    const r = addHelperModule(p, rackId, MORPH_TYPE);
    p = r.project; moduleId = r.id;
  }
  const id = moduleId;
  p = { ...p, patches: p.patches.map((x) => (x.id === patchId && x.morph ? {
    ...x,
    morph: { ...x.morph, module: id },
    controlState: { ...x.controlState, [id]: { depth: 1, slew: 5, ...(x.controlState[id] ?? {}), t0: x.morph.t } },
  } : x)) };
  return { project: p, moduleId: id };
}

/** Lees uit de kabels wat de morph stuurt. */
export function readSteer(p: ModularProject, patch: Patch): MorphSteer {
  const moduleId = patch.morph?.module;
  if (!moduleId) return { source: 'none', depth: 0 };
  const raw = Number(patch.controlState[moduleId]?.depth ?? 1);
  const feeders = patch.connections.filter((c) => c.to.moduleId === moduleId && c.to.portId === 'cv');
  if (feeders.length === 0) return { source: 'none', depth: raw };
  const of = (source: MorphSource, extra: Partial<MorphSteer> = {}): MorphSteer =>
    ({ source, depth: Math.max(-1, Math.min(1, raw / sourceSpan(source))), ...extra });
  const A = p.patches.find((x) => x.id === patch.morph!.a), B = p.patches.find((x) => x.id === patch.morph!.b);
  // Zonder A en B (een geëxporteerde morph) is niet na te gaan wat van wie is: dan telt alles als eigen.
  const own: { has(id: string): boolean } = A && B ? morphOwn(patch, A, B).modules : { has: () => true };
  if (feeders.length === 1) {
    const f = feeders[0]!.from;
    const t = typeOf(p, f.moduleId);
    if (t === MIDIIN && f.portId === 'cv_mod') return of('modwheel');
    if (t === MIDIIN && f.portId === 'press') return of('aftertouch');
    if (t === LFO && f.portId === 'out' && own.has(f.moduleId)) {
      // De LFO heeft zelf ook een Depth-knop. Het paneel toont wat er samen
      // uitkomt; met Diepte van de MORPH op een halve slag (de beginstand)
      // is dat precies de Depth van de LFO.
      const lfoDepth = Number(patch.controlState[f.moduleId]?.depth ?? 1);
      return { ...of('lfo', { lfoId: f.moduleId, rate: Number(patch.controlState[f.moduleId]?.rate ?? 1) }),
        depth: Math.max(-1, Math.min(1, lfoDepth * raw / sourceSpan('lfo'))) };
    }
    if (t === CVMATH && own.has(f.moduleId)) {
      const up = patch.connections.filter((c) => c.to.moduleId === f.moduleId);
      if (up.length === 1 && typeOf(p, up[0]!.from.moduleId) === MIDIIN && up[0]!.from.portId === 'cv_bend') return of('bend');
    }
  }
  const names = feeders.map((c) => `${p.modules.find((m) => m.id === c.from.moduleId)?.name ?? c.from.moduleId} · ${c.from.portId}`);
  return of('cable', { label: names.join(' + ') });
}

/** Een hulpmodule van dit type die A en B niet gebruiken, of een nieuwe. */
function helper(project: ModularProject, patch: Patch, typeId: string): { project: ModularProject; id: string } {
  const A = project.patches.find((x) => x.id === patch.morph!.a), B = project.patches.find((x) => x.id === patch.morph!.b);
  const used = new Set([...(A?.connections ?? []), ...(B?.connections ?? [])].flatMap((c) => [c.from.moduleId, c.to.moduleId]));
  const free = inRack(project, patch).find((id) => typeOf(project, id) === typeId && !used.has(id));
  if (free) return { project, id: free };
  return addHelperModule(project, patch.rackIds[0]!, typeId);
}

/**
 * Kies wat de morph stuurt: legt de kabel(s) naar de MORPH-module, zet zo
 * nodig een hulpmodule in het rack en geeft de diepte een zinnige beginstand.
 * Wat er eerder in de cv-ingang zat verdwijnt; hulpmodules blijven staan.
 */
export function setMorphSource(project: ModularProject, patchId: string, source: Exclude<MorphSource, 'cable'>): ModularProject {
  const ensured = ensureMorphModule(project, patchId);
  let p = ensured.project;
  const moduleId = ensured.moduleId;
  let patch = patchOf(p, patchId);
  const A = p.patches.find((x) => x.id === patch.morph!.a), B = p.patches.find((x) => x.id === patch.morph!.b);
  if (!A || !B) throw new RecipeError('Patch A of B bestaat niet meer.');

  // De oude sturing eruit: alles wat de MORPH-ingang voedde, tot en met de keten erachter.
  const own = morphOwn(patch, A, B);
  const drop = new Set(own.cables.filter((c) => own.modules.has(c.to.moduleId)).map((c) => c.id));
  let connections = patch.connections.filter((c) => !drop.has(c.id));
  const controlState: Patch['controlState'] = { ...patch.controlState };
  const cv = { moduleId, portId: 'cv' };
  let depth = 1;

  if (source !== 'none' && source !== 'lfo') {
    const midiAll = inRack(p, patch).filter((id) => typeOf(p, id) === MIDIIN);
    const usedInA = new Set(A.connections.map((c) => c.from.moduleId));
    const midi = midiAll.find((id) => usedInA.has(id)) ?? midiAll[0];
    if (!midi) throw new RecipeError('Deze patch heeft geen MIDI-IN; kies de LFO of trek zelf een kabel naar de MORPH-module.');
    if (source === 'modwheel') connections = [...connections, conn({ moduleId: midi, portId: 'cv_mod' }, cv)];
    if (source === 'aftertouch') connections = [...connections, conn({ moduleId: midi, portId: 'press' }, cv)];
    if (source === 'bend') {
      // cv_bend is V/Oct: bij een bereik van 2 halve tonen ±1/6. Een CvMath
      // schaalt dat op naar ±1, zodat de diepte hetzelfde betekent als bij de LFO.
      const h = helper(p, patch, CVMATH); p = h.project;
      const range = Number(patch.controlState[midi]?.bendRange ?? 2) || 2;
      connections = [...connections, conn({ moduleId: midi, portId: 'cv_bend' }, { moduleId: h.id, portId: 'a' }), conn({ moduleId: h.id, portId: 'out' }, cv)];
      controlState[h.id] = { mode: 0, gain_a: 12 / range, gain_b: 1, gain_c: 1, offset: 0 };
      depth = sourceSpan('bend');            // 100 % op het paneel
    }
  }
  if (source === 'lfo') {
    const h = helper(p, patch, LFO); p = h.project;
    connections = [...connections, conn({ moduleId: h.id, portId: 'out' }, cv)];
    // De diepte zit op de LFO zelf (zijn knop Depth = wat het paneel toont);
    // de MORPH staat op een halve slag, zodat Depth 1 precies van A naar B gaat.
    controlState[h.id] = { rate: 0.5, wave: 0, bipolar: true, run: 0, rate_cv_amt: 1, ...(patch.controlState[h.id] ?? {}), depth: 0.5 };
    depth = sourceSpan('lfo');               // 50 % op het paneel: een kwart per kant
  }
  controlState[moduleId] = { slew: 5, ...(controlState[moduleId] ?? {}), t0: patch.morph!.t, depth };

  patch = patchOf(p, patchId);
  const { mod: _old, ...morph } = patch.morph!; void _old;
  return { ...p, patches: p.patches.map((x) => (x.id === patchId ? { ...x, connections, controlState, morph: { ...morph, module: moduleId } } : x)) };
}

/**
 * De knoppen die bij een diepte op het paneel horen (−1..1). Bij de LFO is
 * dat zijn eigen Depth, met het teken op de MORPH (een halve slag, plus of
 * min); bij de andere bronnen de Diepte van de MORPH.
 */
export function steerDepth(patch: Patch, steer: MorphSteer, ui: number): Patch['controlState'] {
  const moduleId = patch.morph?.module;
  if (!moduleId) return {};
  const u = Math.max(-1, Math.min(1, ui));
  const span = sourceSpan(steer.source);
  if (steer.source === 'lfo' && steer.lfoId) {
    const sign = u < 0 || (u === 0 && Number(patch.controlState[moduleId]?.depth ?? 1) < 0) ? -1 : 1;
    return {
      [moduleId]: { ...(patch.controlState[moduleId] ?? {}), depth: sign * span },
      [steer.lfoId]: { ...(patch.controlState[steer.lfoId] ?? {}), depth: Math.abs(u) },
    };
  }
  return { [moduleId]: { ...(patch.controlState[moduleId] ?? {}), depth: u * span } };
}

/**
 * Stap 1 (2026-12-28) bewaarde bron en diepte los in `morph.mod`. Zet dat om
 * naar kabels, zodat er één manier overblijft. Een patch zonder `mod` blijft
 * zoals hij is.
 */
export function migrateMorphMod(project: ModularProject, patchId: string): ModularProject {
  const patch = project.patches.find((x) => x.id === patchId);
  const old = patch?.morph?.mod;
  if (!patch?.morph || !old) return project;
  const strip = (p: ModularProject): ModularProject => ({
    ...p, patches: p.patches.map((x) => { if (x.id !== patchId || !x.morph) return x; const { mod: _m, ...morph } = x.morph; void _m; return { ...x, morph }; }),
  });
  if (old.source === 'none' || old.depth === 0) return strip(project);
  let p: ModularProject;
  try { p = setMorphSource(project, patchId, old.source); } catch { return strip(project); }
  const next = p.patches.find((x) => x.id === patchId)!;
  const moduleId = next.morph!.module!;
  const steer = readSteer(p, next);
  const cs = { ...next.controlState, ...steerDepth(next, steer, old.depth) };
  if (steer.lfoId && old.rate) cs[steer.lfoId] = { ...(cs[steer.lfoId] ?? {}), rate: old.rate };
  return { ...p, patches: p.patches.map((x) => (x.id === patchId ? { ...x, controlState: cs } : x)) };
}
