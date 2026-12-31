// Bewerkingen op een bestaande patch (ED-RC-2) — de "werkwoorden":
//   replaceModule   vervang een module (of zijn hele poly-groep) door een ander type
//   setVoices       maak een patch ×N poly of terug naar mono
//   addBusFx        zet een effect tussen de laatste modules en OUT
//   addModulation   hang een LFO of envelope aan een cv-ingang
//
// Elke functie is puur: (project, …) → { project, summary, warnings } en
// gooit RecipeError bij een onmogelijke vraag. Module-id's blijven bij
// vervangen behouden, zodat kabels, slots, groepen en surface-bindings
// niet hoeven te verhuizen.

import {
  type ModularProject, type ModuleInstance, type ModuleType, type Patch,
  type PatchConnection, type PolyGroup, type Rack, type RackSlot, type ControlValue,
  resolvePorts, resolveControls, canConnect, pruneAllFronts,
} from '../types';
import { uid } from '../store';
import { seedInternals } from '../seedModules';
import {
  CATALOG, resolveTypeId, suggestTypeIds, shortName, playableControls, portRoles,
  type PortRoles,
} from './catalog';
import { RecipeError } from './types';
import { sanitizeControls } from './compile';

export interface EditResult {
  project: ModularProject;
  summary: string;
  warnings: string[];
}

// ── helpers ─────────────────────────────────────────────────────────────

function typeOf(p: ModularProject, typeId: string): ModuleType {
  const t = p.moduleTypes.find((x) => x.id === typeId);
  if (!t) throw new RecipeError(`Moduletype ${typeId} ontbreekt in het project.`);
  return t;
}

function moduleOf(p: ModularProject, moduleId: string): ModuleInstance {
  const m = p.modules.find((x) => x.id === moduleId);
  if (!m) throw new RecipeError(`Module ${moduleId} bestaat niet.`);
  return m;
}

function patchOf(p: ModularProject, patchId: string): Patch {
  const x = p.patches.find((q) => q.id === patchId);
  if (!x) throw new RecipeError('Geen actieve patch.');
  return x;
}

/** Zorg dat het type in het project zit (anders internals seeden). */
function ensureType(p: ModularProject, typeId: string): ModularProject {
  return p.moduleTypes.some((t) => t.id === typeId) ? p : seedInternals(p);
}

function resolveOrThrow(ref: string, types: ModuleType[]): string {
  const id = resolveTypeId(ref, types);
  if (id) return id;
  const sug = suggestTypeIds(ref).map((t) => shortName(t, types));
  throw new RecipeError(`Onbekende module "${ref}".` + (sug.length ? ` Bedoelde je: ${sug.join(', ')}?` : ''), sug);
}

function freshInstance(p: ModularProject, typeId: string, id = uid('mod')): ModuleInstance {
  const proto = p.modules.find((m) => m.typeId === typeId);
  if (!proto) throw new RecipeError(`Geen prototype-module voor ${typeId}.`);
  return { ...proto, id, internal: false, visual: proto.visual };
}

function slotOf(p: ModularProject, moduleId: string): { rack: Rack; slot: RackSlot } | null {
  for (const rack of p.racks) {
    const slot = rack.slots.find((s) => s.moduleId === moduleId);
    if (slot) return { rack, slot };
  }
  return null;
}

function groupOf(p: ModularProject, moduleId: string): { rack: Rack; group: PolyGroup; index: number } | null {
  for (const rack of p.racks) {
    for (const group of rack.polyGroups ?? []) {
      const index = group.members.findIndex((m) => m.kind === 'module' && m.moduleId === moduleId);
      if (index >= 0) return { rack, group, index };
    }
  }
  return null;
}

/** Racks waar deze patch over patcht. */
function patchRacks(p: ModularProject, patch: Patch): Rack[] {
  return p.racks.filter((r) => patch.rackIds.includes(r.id));
}

/** Modules met een slot in een van de patch-racks. */
function patchModuleIds(p: ModularProject, patch: Patch): Set<string> {
  const ids = new Set<string>();
  for (const r of patchRacks(p, patch)) for (const s of r.slots) ids.add(s.moduleId);
  return ids;
}

/** Einde (HP) van een rij in een rack. */
function rowEnd(p: ModularProject, rack: Rack, row: number): number {
  let end = 0;
  for (const s of rack.slots) {
    if (s.row !== row) continue;
    const m = p.modules.find((x) => x.id === s.moduleId);
    end = Math.max(end, s.hpOffset + (m?.visual.hpWidth ?? 0));
  }
  return end;
}

/**
 * Kopiëren bij schrijven: racks van deze patch die een andere patch ook
 * gebruikt (na "Bewaar als…" delen ze rack en modules) worden voor deze patch
 * gekopieerd, met nieuwe id's voor rack, slots, modules en poly-groepen; de
 * patch (kabels, knopstanden, fronts, moduledata …) gaat mee naar de nieuwe
 * id's. Daarna kan een bewerking het rack aanpassen zonder de andere patches
 * te raken (Marks melding 2026-10-11: 4- en 6-stemmig werden mee 8-stemmig).
 * Het interne Brain-rack wordt nooit gekopieerd. `saved` blijft naar het oude
 * rack wijzen, dus Terug werkt.
 */
export function forkSharedRacks(p: ModularProject, patchId: string): { project: ModularProject; forked: number } {
  const patch = p.patches.find((x) => x.id === patchId);
  if (!patch) return { project: p, forked: 0 };
  const shared = p.racks.filter((r) => patch.rackIds.includes(r.id) && r.kind !== 'internal' && r.id !== 'rack_internal'
    && p.patches.some((o) => o.id !== patchId && o.rackIds.includes(r.id)));
  if (!shared.length) return { project: p, forked: 0 };
  const ids = new Map<string, string>();
  const mods = new Map(p.modules.map((m) => [m.id, m]));
  for (const r of shared) {
    ids.set(r.id, uid('rack'));
    for (const sl of r.slots) {
      ids.set(sl.id, uid('slot'));
      const m = mods.get(sl.moduleId);
      if (m && !m.internal) ids.set(m.id, uid('mod'));
    }
    for (const g of r.polyGroups ?? []) ids.set(g.id, uid('poly'));
  }
  // Id's zijn unieke strings: als geheel vervangen waar ze als waarde of sleutel staan.
  const swap = <T>(v: T): T => JSON.parse(JSON.stringify(v).replace(/"([^"\\]+)"/g, (all, x: string) => {
    const n = ids.get(x);
    return n ? `"${n}"` : all;
  })) as T;
  const newModules = p.modules.filter((m) => ids.has(m.id)).map((m) => swap(m));
  const newRacks = shared.map((r) => ({ ...swap(r), name: `${r.name} · ${patch.name}` }));
  const { saved, ...rest } = patch;
  const moved: Patch = { ...swap(rest), ...(saved ? { saved } : {}) } as Patch;
  return {
    project: {
      ...p,
      modules: [...p.modules, ...newModules],
      racks: [...p.racks, ...newRacks],
      patches: p.patches.map((x) => (x.id === patchId ? moved : x)),
    },
    forked: shared.length,
  };
}

function withRack(p: ModularProject, rackId: string, fn: (r: Rack) => Rack): ModularProject {
  return { ...p, racks: p.racks.map((r) => (r.id === rackId ? fn(r) : r)) };
}

function withPatch(p: ModularProject, patchId: string, fn: (x: Patch) => Patch): ModularProject {
  return { ...p, patches: p.patches.map((x) => (x.id === patchId ? fn(x) : x)) };
}

/** Plaats een module aan het einde van een rij; groeit het rack mee. */
function placeAtRowEnd(p: ModularProject, rackId: string, row: number, mod: ModuleInstance): ModularProject {
  const rack = p.racks.find((r) => r.id === rackId)!;
  const hpOffset = rowEnd(p, rack, row);
  const slot: RackSlot = { id: uid('slot'), moduleId: mod.id, row, hpOffset };
  return withRack({ ...p, modules: [...p.modules, mod] }, rackId, (r) => ({
    ...r,
    rows: Math.max(r.rows, row + 1),
    hpPerRow: Math.max(r.hpPerRow, hpOffset + mod.visual.hpWidth + 2),
    slots: [...r.slots, slot],
  }));
}

/**
 * Een losse hulpmodule in een rack zetten (achteraan op de eerste rij):
 * voor modules die bij een morph-patch horen (MORPH, een LFO, een CvMath).
 */
export function addHelperModule(project: ModularProject, rackId: string, typeId: string): { project: ModularProject; id: string } {
  const p = ensureType(project, typeId);
  if (!p.racks.some((r) => r.id === rackId)) throw new RecipeError('Dat rack bestaat niet.');
  const mod = freshInstance(p, typeId);
  return { project: placeAtRowEnd(p, rackId, 0, mod), id: mod.id };
}

/** Schuif alles rechts van `slot` in dezelfde rij `delta` HP op. */
/** Plaats een module direct rechts naast @p slot; de rest van de rij schuift
 *  op met de breedte van de nieuwe module (het rack groeit mee). Zo blijven
 *  soortgelijke modules bij elkaar. */
function placeRightOf(p: ModularProject, rackId: string, slot: RackSlot, mod: ModuleInstance): ModularProject {
  const left = p.modules.find((m) => m.id === slot.moduleId);
  const hpOffset = slot.hpOffset + (left?.visual.hpWidth ?? 0);
  p = shiftRow(p, rackId, slot, mod.visual.hpWidth);
  const newSlot: RackSlot = { id: uid('slot'), moduleId: mod.id, row: slot.row, hpOffset };
  return withRack({ ...p, modules: [...p.modules, mod] }, rackId, (r) => ({
    ...r,
    hpPerRow: Math.max(r.hpPerRow, rowEnd({ ...p, modules: [...p.modules, mod] }, { ...r, slots: [...r.slots, newSlot] }, slot.row) + 2),
    slots: [...r.slots, newSlot],
  }));
}

function shiftRow(p: ModularProject, rackId: string, slot: RackSlot, delta: number): ModularProject {
  if (delta === 0) return p;
  return withRack(p, rackId, (r) => ({
    ...r,
    hpPerRow: Math.max(r.hpPerRow, rowEnd(p, r, slot.row) + Math.max(0, delta) + 2),
    slots: r.slots.map((s) => (s.row === slot.row && s.hpOffset > slot.hpOffset
      ? { ...s, hpOffset: s.hpOffset + delta } : s)),
  }));
}

const ROLE_KEYS: (keyof Omit<PortRoles, 'audioIn' | 'audioOut'>)[] =
  ['pitch', 'gate', 'vel', 'tune', 'modulation', 'strength', 'cv'];

/** Poort-mapping oud → nieuw op rol, daarna op gelijke id. */
function mapPorts(oldT: ModuleType, newT: ModuleType): Map<string, string> {
  const a = portRoles(oldT), b = portRoles(newT);
  const m = new Map<string, string>();
  const set = (from?: string, to?: string) => { if (from && to && !m.has(from)) m.set(from, to); };
  set(a.audioIn.mono,   b.audioIn.mono ?? b.audioIn.left);
  set(a.audioIn.left,   b.audioIn.left ?? b.audioIn.mono);
  set(a.audioIn.right,  b.audioIn.right ?? b.audioIn.mono);
  set(a.audioOut.mono,  b.audioOut.mono ?? b.audioOut.left);
  set(a.audioOut.left,  b.audioOut.left ?? b.audioOut.mono);
  set(a.audioOut.right, b.audioOut.right ?? b.audioOut.mono);
  for (const k of ROLE_KEYS) set(a[k], b[k]);
  for (const port of oldT.ports) {
    if (m.has(port.id)) continue;
    const same = newT.ports.find((q) => q.id === port.id && q.direction === port.direction && q.signalType === port.signalType);
    if (same) m.set(port.id, same.id);
  }
  return m;
}

// ── replaceModule ───────────────────────────────────────────────────────

/**
 * Hoe ver een vervanging reikt, als de module ook in andere patches op
 * hetzelfde rack wordt gebruikt:
 *   'all'   — de module zelf verandert, dus in álle patches (upgrade);
 *   'patch' — deze patch krijgt een eigen nieuwe module in hetzelfde rack
 *             (direct rechts naast de oude; de rij schuift op) en alleen
 *             zijn kabels gaan erheen;
 *   'rack'  — deze patch krijgt een eigen kopie van het rack, met daarin
 *             de nieuwe module;
 *   'auto'  — 'patch' als andere patches de module gebruiken, anders 'all'
 *             (voor de commandoregel, AI en MCP, die niet kunnen vragen).
 */
export type ReplaceScope = 'all' | 'patch' | 'rack' | 'auto';

/** Andere patches die deze module (of zijn poly-groep) bekabelen. */
export function otherPatchesUsing(p: ModularProject, patchId: string, moduleId: string): Patch[] {
  const grp = groupOf(p, moduleId);
  const ids = grp ? grp.group.members.flatMap((m) => (m.kind === 'module' ? [m.moduleId] : [])) : [moduleId];
  return p.patches.filter((x) => x.id !== patchId
    && x.connections.some((c) => ids.includes(c.from.moduleId) || ids.includes(c.to.moduleId)));
}

/** Vervang in één patch de module-ids volgens @p map (kabels, knopstanden,
 *  envelopes/LFO's — alles behalve id, naam en racks). */
function remapPatch(p: ModularProject, patchId: string, map: Map<string, string>): ModularProject {
  return withPatch(p, patchId, (x) => {
    const { id, name, rackIds, ...rest } = x;
    let json = JSON.stringify(rest);
    for (const [a, b] of map) json = json.split(`"${a}"`).join(`"${b}"`);
    return { ...(JSON.parse(json) as typeof rest), id, name, rackIds };
  });
}

/** Deze patch krijgt eigen kopieën van de module (of zijn hele poly-groep),
 *  direct rechts naast het origineel; zijn kabels en knoppen gaan naar de
 *  kopieën. */
function forkForPatch(p: ModularProject, patchId: string, moduleId: string): { project: ModularProject; id: string } {
  const grp = groupOf(p, moduleId);
  const ids = grp ? grp.group.members.flatMap((m) => (m.kind === 'module' ? [m.moduleId] : [])) : [moduleId];
  const map = new Map(ids.map((id) => [id, uid('mod')]));
  for (const id of ids) {
    const loc = slotOf(p, id);
    const copy = { ...moduleOf(p, id), id: map.get(id)! };
    p = loc ? placeRightOf(p, loc.rack.id, loc.slot, copy) : { ...p, modules: [...p.modules, copy] };
  }
  if (grp) {
    p = withRack(p, grp.rack.id, (r) => ({
      ...r,
      polyGroups: [...(r.polyGroups ?? []), {
        ...grp.group, id: uid('poly'),
        members: grp.group.members.map((m) => (m.kind === 'module' && map.has(m.moduleId) ? { ...m, moduleId: map.get(m.moduleId)! } : m)),
      }],
    }));
  }
  return { project: remapPatch(p, patchId, map), id: map.get(moduleId)! };
}

/** Deze patch krijgt een eigen kopie van het rack waarin de module staat. */
function forkRackForPatch(p: ModularProject, patchId: string, moduleId: string): { project: ModularProject; id: string } {
  const loc = slotOf(p, moduleId);
  if (!loc) throw new RecipeError('De module staat in geen rack.');
  const rack = loc.rack;
  const patch = patchOf(p, patchId);
  const map = new Map(rack.slots.map((sl) => [sl.moduleId, uid('mod')]));
  const copies = rack.slots.map((sl) => ({ ...moduleOf(p, sl.moduleId), id: map.get(sl.moduleId)! }));
  const newRack: Rack = {
    ...rack, id: uid('rack'), name: `${rack.name} — ${patch.name}`,
    slots: rack.slots.map((sl) => ({ ...sl, id: uid('slot'), moduleId: map.get(sl.moduleId)! })),
    polyGroups: (rack.polyGroups ?? []).map((g) => ({
      ...g, id: uid('poly'),
      members: g.members.map((m) => (map.has(m.moduleId) ? { ...m, moduleId: map.get(m.moduleId)! } : m)),
    })),
  };
  p = { ...p, modules: [...p.modules, ...copies], racks: [...p.racks, newRack] };
  p = withPatch(p, patchId, (x) => ({ ...x, rackIds: x.rackIds.map((r) => (r === rack.id ? newRack.id : r)) }));
  return { project: remapPatch(p, patchId, map), id: map.get(moduleId)! };
}

export function replaceModule(project: ModularProject, patchId: string, moduleId: string, newTypeRef: string,
                              scope: ReplaceScope = 'all'): EditResult {
  const warnings: string[] = [];
  let p = ensureType(project, resolveOrThrow(newTypeRef, seedInternals(project).moduleTypes));
  const newTypeId = resolveOrThrow(newTypeRef, p.moduleTypes);
  const newT = typeOf(p, newTypeId);
  const old = moduleOf(p, moduleId);
  if (old.typeId === newTypeId) throw new RecipeError(`${old.name} is al een ${shortName(newTypeId, p.moduleTypes)}.`);
  const oldT = typeOf(p, old.typeId);
  if (newT.role === 'multi' || oldT.role === 'multi') {
    throw new RecipeError(`${shortName((newT.role === 'multi' ? newT : oldT).id, p.moduleTypes)} is een multi-module (cellen, bijv. 8 stemmen in één module); vervangen van of door zo'n module kan nog niet.`);
  }
  // Wordt de module ook elders gebruikt? Dan eerst een eigen exemplaar (of
  // rack) voor deze patch, en díe vervangen: de andere patches blijven zoals
  // ze waren.
  const others = otherPatchesUsing(p, patchId, moduleId);
  if (scope === 'auto') scope = others.length ? 'patch' : 'all';
  if (scope !== 'all' && others.length) {
    const fork = scope === 'rack' ? forkRackForPatch(p, patchId, moduleId) : forkForPatch(p, patchId, moduleId);
    const r = replaceModule(fork.project, patchId, fork.id, newTypeId, 'all');
    const names = others.map((x) => x.name).join(', ');
    return {
      ...r,
      summary: `${r.summary} — alleen in deze patch (${scope === 'rack' ? 'eigen kopie van het rack' : 'nieuwe module naast de oude in het rack'})`,
      warnings: [...r.warnings, `${shortName(oldT.id, p.moduleTypes)} blijft in ${names}.`],
    };
  }
  // Mono ↔ stereo buiten een poly-groep: L/R-paar samenvoegen of splitsen.
  const kOld = stereoKind(oldT), kNew = stereoKind(newT);
  if (!groupOf(p, moduleId) && kOld !== kNew && kOld !== 'none' && kNew !== 'none') {
    return kOld === 'mono'
      ? monoToStereo(p, patchId, old, oldT, newT)
      : stereoToMono(p, old, oldT, newT);
  }
  const portMap = mapPorts(oldT, newT);

  // Doelwit: de hele poly-groep, of alleen deze module.
  const grp = groupOf(p, moduleId);
  const targets = grp
    ? grp.group.members.flatMap((m) => (m.kind === 'module' ? [m.moduleId] : []))
    : [moduleId];

  const proto = freshInstance(p, newTypeId);
  const dropped = new Set<string>();
  // 1. Instanties omzetten (zelfde id).
  p = {
    ...p,
    modules: p.modules.map((m) => (targets.includes(m.id)
      ? { ...proto, id: m.id, notes: m.notes } : m)),
  };
  // 2. Kabels in álle patches herbedraden; niet-mapbare poorten vervallen.
  p = {
    ...p,
    patches: p.patches.map((x) => ({
      ...x,
      connections: x.connections.flatMap((c): PatchConnection[] => {
        let from = c.from, to = c.to;
        if (targets.includes(c.from.moduleId)) {
          const np = portMap.get(c.from.portId);
          if (!np) { dropped.add(`${oldT.variant}.${c.from.portId} (uit)`); return []; }
          from = { ...from, portId: np };
        }
        if (targets.includes(c.to.moduleId)) {
          const np = portMap.get(c.to.portId);
          if (!np) { dropped.add(`${oldT.variant}.${c.to.portId} (in)`); return []; }
          to = { ...to, portId: np };
        }
        return [{ ...c, from, to }];
      }),
      controlState: Object.fromEntries(Object.entries(x.controlState).map(([id, v]) =>
        [id, targets.includes(id) ? playableControls(newT) : v])),
    })),
  };
  // 3. Knopstanden voor doelen die nog geen state hadden (in deze patch).
  p = withPatch(p, patchId, (x) => ({
    ...x,
    controlState: { ...x.controlState,
      ...Object.fromEntries(targets.filter((id) => !x.controlState[id]).map((id) => [id, playableControls(newT)])) },
  }));
  // 4. Groepslabel + breedte in het rack.
  if (grp) {
    p = withRack(p, grp.rack.id, (r) => ({
      ...r,
      polyGroups: (r.polyGroups ?? []).map((g) => (g.id === grp.group.id
        ? { ...g, label: shortName(newTypeId, p.moduleTypes) } : g)),
    }));
  }
  const delta = proto.visual.hpWidth - old.visual.hpWidth;
  for (const id of targets) {
    const loc = slotOf(p, id);
    if (loc) p = shiftRow(p, loc.rack.id, loc.slot, delta);
  }
  for (const d of dropped) warnings.push(`Kabel op ${d} had geen tegenhanger op ${shortName(newTypeId, p.moduleTypes)} en is verwijderd.`);
  // 5. Front-items op controls of poorten die het nieuwe type niet heeft.
  p = pruneAllFronts(p);

  const n = targets.length;
  return {
    project: p,
    summary: `${shortName(oldT.id, p.moduleTypes)} → ${shortName(newTypeId, p.moduleTypes)}${n > 1 ? ` (×${n}, hele poly-groep)` : ''}`,
    warnings,
  };
}

// ── mono ↔ stereo ───────────────────────────────────────────────────────

type StereoKind = 'mono' | 'stereo' | 'none';
function stereoKind(t: ModuleType): StereoKind {
  const r = portRoles(t);
  if (r.audioIn.left && r.audioIn.right && r.audioOut.left && r.audioOut.right) return 'stereo';
  if (r.audioIn.mono && r.audioOut.mono) return 'mono';
  return 'none';
}

/** L/R-tegenhanger van een poort-id (out_l ↔ out_r, l ↔ r, in_l ↔ in_r). */
function counterpart(port: string): string | null {
  const m = /^(.*?)(_?)([lr])$/.exec(port);
  if (!m) return null;
  return `${m[1]}${m[2]}${m[3] === 'l' ? 'r' : 'l'}`;
}
const isRightPort = (port: string) => /(^|_)r$/.test(port);

/**
 * De R-helft van een mono L/R-paar: een module van hetzelfde type die uit de
 * tegenhanger van dezelfde bronpoort gevoed wordt, of naar de tegenhanger van
 * dezelfde doelpoort voedt. Geeft [links, rechts] of null.
 */
export function findTwin(p: ModularProject, patch: Patch, mod: ModuleInstance): [ModuleInstance, ModuleInstance] | null {
  const r = portRoles(typeOf(p, mod.typeId));
  const sameType = (id: string) => p.modules.find((m) => m.id === id && m.id !== mod.id && m.typeId === mod.typeId);
  for (const c of patch.connections) {
    if (c.to.moduleId === mod.id && c.to.portId === r.audioIn.mono) {
      const cp = counterpart(c.from.portId); if (!cp) continue;
      const tw = patch.connections.find((x) => x.from.moduleId === c.from.moduleId && x.from.portId === cp && x.to.portId === r.audioIn.mono && sameType(x.to.moduleId));
      if (tw) { const twin = sameType(tw.to.moduleId)!; return isRightPort(c.from.portId) ? [twin, mod] : [mod, twin]; }
    }
    if (c.from.moduleId === mod.id && c.from.portId === r.audioOut.mono) {
      const cp = counterpart(c.to.portId); if (!cp) continue;
      const tw = patch.connections.find((x) => x.to.moduleId === c.to.moduleId && x.to.portId === cp && x.from.portId === r.audioOut.mono && sameType(x.from.moduleId));
      if (tw) { const twin = sameType(tw.from.moduleId)!; return isRightPort(c.to.portId) ? [twin, mod] : [mod, twin]; }
    }
  }
  return null;
}

/** Mono → stereo: een L/R-paar wordt één stereomodule (op de id van L);
 *  zonder paar gaat de mono-bron naar beide ingangen. In álle patches. */
function monoToStereo(p0: ModularProject, patchId: string, old: ModuleInstance, oldT: ModuleType, newT: ModuleType): EditResult {
  let p = p0;
  const warnings: string[] = [];
  const patch = patchOf(p, patchId);
  const pair = findTwin(p, patch, old);
  const [left, right] = pair ?? [old, null];
  const ro = portRoles(oldT), rn = portRoles(newT);
  const other = mapPorts(oldT, newT);
  const proto = freshInstance(p, newT.id);
  const dropped = new Set<string>();
  p = {
    ...p,
    modules: p.modules.filter((m) => m.id !== right?.id).map((m) => (m.id === left.id ? { ...proto, id: m.id, notes: m.notes } : m)),
    patches: p.patches.map((x) => {
      const conns: PatchConnection[] = [];
      for (const c of x.connections) {
        let { from, to } = c;
        const extra: PatchConnection[] = [];
        if (c.to.moduleId === left.id || c.to.moduleId === right?.id) {
          const isR = c.to.moduleId === right?.id;
          if (c.to.portId === ro.audioIn.mono) {
            to = { moduleId: left.id, portId: isR ? rn.audioIn.right! : rn.audioIn.left! };
            // Geen paar: dezelfde bron ook op de rechteringang.
            if (!right) extra.push({ ...c, id: uid('conn'), to: { moduleId: left.id, portId: rn.audioIn.right! } });
          } else if (!isR && other.get(c.to.portId)) {
            to = { moduleId: left.id, portId: other.get(c.to.portId)! };
          } else { dropped.add(`${oldT.variant}.${c.to.portId}`); continue; }
        }
        if (c.from.moduleId === left.id || c.from.moduleId === right?.id) {
          const isR = c.from.moduleId === right?.id;
          if (c.from.portId === ro.audioOut.mono) {
            const wantR = isR || (!right && isRightPort(c.to.portId));
            from = { moduleId: left.id, portId: wantR ? rn.audioOut.right! : rn.audioOut.left! };
          } else if (!isR && other.get(c.from.portId)) {
            from = { moduleId: left.id, portId: other.get(c.from.portId)! };
          } else { dropped.add(`${oldT.variant}.${c.from.portId}`); continue; }
        }
        conns.push({ ...c, from, to }, ...extra);
      }
      const cs = { ...x.controlState };
      const had = left.id in cs || (right && right.id in cs);
      if (right) delete cs[right.id];
      if (had) cs[left.id] = playableControls(newT);
      return { ...x, connections: conns, controlState: cs };
    }),
  };
  p = { ...p, racks: p.racks.map((r) => ({ ...r, slots: r.slots.filter((s) => s.moduleId !== right?.id) })) };
  const loc = slotOf(p, left.id);
  if (loc) p = shiftRow(p, loc.rack.id, loc.slot, proto.visual.hpWidth - left.visual.hpWidth);
  for (const d of dropped) warnings.push(`Kabel op ${d} had geen tegenhanger op ${shortName(newT.id, p.moduleTypes)} en is verwijderd.`);
  return {
    project: p, warnings,
    summary: right
      ? `${shortName(oldT.id, p.moduleTypes)} L/R-paar → één ${shortName(newT.id, p.moduleTypes)} (stereo).`
      : `${shortName(oldT.id, p.moduleTypes)} → ${shortName(newT.id, p.moduleTypes)} (stereo; de mono-bron voedt L en R).`,
  };
}

/** Stereo → mono: één stereomodule wordt een L/R-paar (L houdt de id). */
function stereoToMono(p0: ModularProject, old: ModuleInstance, oldT: ModuleType, newT: ModuleType): EditResult {
  let p = p0;
  const warnings: string[] = [];
  const ro = portRoles(oldT), rn = portRoles(newT);
  const other = mapPorts(oldT, newT);
  const protoL = freshInstance(p, newT.id);
  const twin = freshInstance(p, newT.id);
  const dropped = new Set<string>();
  const ctlL = playableControls(newT);
  const ctlR = CATALOG[newT.id]?.widen ? CATALOG[newT.id]!.widen!(ctlL) : { ...ctlL };
  p = {
    ...p,
    modules: [...p.modules.map((m) => (m.id === old.id ? { ...protoL, id: m.id, notes: m.notes } : m)), twin],
    patches: p.patches.map((x) => {
      const conns: PatchConnection[] = [];
      for (const c of x.connections) {
        let { from, to } = c;
        if (c.to.moduleId === old.id) {
          if (c.to.portId === ro.audioIn.left) to = { moduleId: old.id, portId: rn.audioIn.mono! };
          else if (c.to.portId === ro.audioIn.right) to = { moduleId: twin.id, portId: rn.audioIn.mono! };
          else if (other.get(c.to.portId)) to = { moduleId: old.id, portId: other.get(c.to.portId)! };
          else { dropped.add(`${oldT.variant}.${c.to.portId}`); continue; }
        }
        if (c.from.moduleId === old.id) {
          if (c.from.portId === ro.audioOut.left) from = { moduleId: old.id, portId: rn.audioOut.mono! };
          else if (c.from.portId === ro.audioOut.right) from = { moduleId: twin.id, portId: rn.audioOut.mono! };
          else if (other.get(c.from.portId)) from = { moduleId: old.id, portId: other.get(c.from.portId)! };
          else { dropped.add(`${oldT.variant}.${c.from.portId}`); continue; }
        }
        conns.push({ ...c, from, to });
      }
      const cs = { ...x.controlState };
      if (old.id in cs) { cs[old.id] = { ...ctlL }; cs[twin.id] = { ...ctlR }; }
      return { ...x, connections: conns, controlState: cs };
    }),
  };
  const loc = slotOf(p, old.id);
  if (loc) {
    p = shiftRow(p, loc.rack.id, loc.slot, protoL.visual.hpWidth - old.visual.hpWidth + twin.visual.hpWidth);
    const slot: RackSlot = { id: uid('slot'), moduleId: twin.id, row: loc.slot.row, hpOffset: loc.slot.hpOffset + protoL.visual.hpWidth };
    p = withRack(p, loc.rack.id, (r) => ({ ...r, slots: [...r.slots, slot] }));
  }
  for (const d of dropped) warnings.push(`Kabel op ${d} had geen tegenhanger op ${shortName(newT.id, p.moduleTypes)} en is verwijderd.`);
  return { project: p, warnings, summary: `${shortName(oldT.id, p.moduleTypes)} (stereo) → ${shortName(newT.id, p.moduleTypes)} als L/R-paar.` };
}

// ── knoppen zetten ──────────────────────────────────────────────────────

/** Zoek een control op een module bij id, label of een deel ervan ("cutoff", "Pan 3"). */
export function findControlByWord(p: ModularProject, m: ModuleInstance, word: string): string | null {
  const ctls = resolveControls(m, p.moduleTypes).filter((c) => c.kind !== 'display' && c.kind !== 'led');
  const w = word.trim().toLowerCase().replace(/\s+/g, '');
  return (ctls.find((c) => c.id.toLowerCase() === w)
    ?? ctls.find((c) => c.label.toLowerCase().replace(/\s+/g, '') === w)
    ?? ctls.find((c) => c.id.toLowerCase().startsWith(w) || c.label.toLowerCase().startsWith(w)))?.id ?? null;
}

/**
 * Zet knoppen van een module in de actieve patch. Waarden worden tegen het
 * type gehouden (bereik, schakelaarstanden, ook op naam). Een lid van een
 * poly-groep: alle stemmen krijgen dezelfde stand, zoals een knop op de
 * master in de patcher.
 */
export function setControls(project: ModularProject, patchId: string, moduleId: string, raw: Record<string, unknown>): EditResult {
  const m = moduleOf(project, moduleId);
  const t = typeOf(project, m.typeId);
  const warnings: string[] = [];
  // Namen/labels naar control-id's.
  const byId: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    const id = findControlByWord(project, m, k);
    if (!id) { warnings.push(`${shortName(m.typeId, project.moduleTypes)}: geen knop "${k}".`); continue; }
    byId[id] = v;
  }
  const values = sanitizeControls(t, byId, warnings);
  if (!Object.keys(values).length) throw new RecipeError(warnings.join(' ') || 'Geen knoppen om te zetten.');
  const g = groupOf(project, moduleId);
  const targets = g ? g.group.members.flatMap((mm) => (mm.kind === 'module' ? [mm.moduleId] : [])) : [moduleId];
  const p = withPatch(project, patchId, (x) => {
    const cs = { ...x.controlState };
    for (const id of targets) cs[id] = { ...(cs[id] ?? {}), ...values };
    return { ...x, controlState: cs };
  });
  const list = Object.entries(values).map(([k, v]) => `${k}=${typeof v === 'number' ? Math.round(v * 1000) / 1000 : v}`).join(', ');
  return { project: p, warnings, summary: `${shortName(m.typeId, project.moduleTypes)}${targets.length > 1 ? ` (×${targets.length})` : ''}: ${list}.` };
}

/**
 * Stemmen over het stereobeeld verdelen: de mixer achter de stemmen krijgt
 * pan1..panN van helemaal links (−1) tot helemaal rechts (+1), met N het
 * aantal stemmen (of, mono, het aantal bekabelde mixerkanalen). `width`
 * 0..1 knijpt het beeld in (0,5 = van −0,5 tot +0,5).
 */
export function spreadVoices(project: ModularProject, patchId: string, width = 1): EditResult {
  const patch = patchOf(project, patchId);
  const ids = patchModuleIds(project, patch);
  const mixer = project.modules.find((m) => ids.has(m.id) && /^tp_mmb_mixer/.test(m.typeId));
  if (!mixer) throw new RecipeError('Geen mixer in deze patch om te pannen.');
  const t = typeOf(project, mixer.typeId);
  const channels = t.controls.filter((c) => /^pan\d+$/.test(c.id)).length;
  const cabled = patch.connections.filter((c) => c.to.moduleId === mixer.id && /^in\d+$/.test(c.to.portId)).map((c) => Number(c.to.portId.slice(2)));
  const n = Math.min(channels, patch.voiceCount > 1 ? patch.voiceCount : Math.max(1, ...cabled));
  if (n < 2) throw new RecipeError('Er is maar één stem/kanaal; pannen over het stereobeeld heeft dan geen zin.');
  const w = Math.max(0, Math.min(1, width));
  const values: Record<string, number> = {};
  for (let k = 1; k <= n; k++) values[`pan${k}`] = Math.round((-w + (2 * w * (k - 1)) / (n - 1)) * 1000) / 1000;
  const r = setControls(project, patchId, mixer.id, values);
  return { ...r, summary: `${n} stemmen verdeeld van links naar rechts (${Object.values(values).join(', ')}).` };
}

/**
 * Unison: één toets speelt alle stemmen van de patch, licht ontstemd. Dat is
 * de schakelaar Uni en de knop Sprd op de MIDI-IN (ED-RV-9); dit werkwoord
 * zet ze in één keer, en maakt een mono-patch eerst meerstemmig.
 *
 *  - `voices`: zoveel stemmen onder één toets. Weggelaten: wat de patch heeft,
 *    en bij een mono-patch twee.
 *  - `spread`: totale spreiding in centen (0..100, het bereik van de knop Sprd),
 *    symmetrisch rond de toon.
 *    Weggelaten: wat er stond, en anders 20 ct.
 *  - `on: false` zet unison uit; de stemmen blijven en spelen weer polyfoon.
 */
export function setUnison(project: ModularProject, patchId: string, opts: { on?: boolean; voices?: number; spread?: number } = {}): EditResult {
  const on = opts.on !== false;
  const warnings: string[] = [];
  let p = project;
  const findMidi = () => {
    const ids = patchModuleIds(p, patchOf(p, patchId));
    return p.modules.find((m) => ids.has(m.id) && m.typeId === 'tp_mmb_midiin');
  };
  if (!findMidi()) throw new RecipeError('Geen MIDI-IN in deze patch; unison is een stand van de MIDI-IN.');
  if (!on) {
    const r = setControls(p, patchId, findMidi()!.id, { unison: 0 });
    const n = patchOf(r.project, patchId).voiceCount;
    return { ...r, summary: n > 1 ? `Unison uit: de patch speelt weer ${n}-stemmig polyfoon.` : 'Unison uit.' };
  }
  const current = patchOf(p, patchId).voiceCount;
  const want = opts.voices !== undefined ? Math.max(2, Math.min(16, Math.round(opts.voices))) : current > 1 ? current : 2;
  if (want !== current) {
    const v = setVoices(p, patchId, want);
    p = v.project; warnings.push(...v.warnings);
    if (opts.voices === undefined) warnings.push('De patch was mono en heeft nu 2 stemmen onder één toets. Voller: "unison 4".');
  }
  const mi = findMidi()!;
  const had = Number(patchOf(p, patchId).controlState[mi.id]?.spread ?? 0);
  const spread = opts.spread !== undefined ? Math.max(0, Math.min(100, opts.spread)) : had > 0 ? had : 20;
  const r = setControls(p, patchId, mi.id, { unison: 1, spread });
  warnings.push(...r.warnings);
  if (spread === 0) warnings.push('Spreiding 0: de stemmen vallen precies samen, dus alleen luider en niet voller.');
  warnings.push(`Unison met ${want} stemmen is luider dan één stem; draai zo nodig het volume terug.`);
  return {
    project: r.project, warnings,
    summary: `Unison aan: ${want} stemmen onder één toets, ${Math.round(spread * 10) / 10} ct spreiding (±${Math.round(spread * 5) / 10} ct).`,
  };
}

// ── verplaatsen in het rack ─────────────────────────────────────────────

export type MoveRelation = 'before' | 'after' | 'swap';

/**
 * Verplaats een module in het rack: vóór of na een andere module, of wissel
 * ze om. Werkt op de volgorde in de rij; de rij wordt daarna aaneengesloten
 * gepakt vanaf zijn eerste positie. Leden van een poly-groep verhuizen als
 * kolom: de followers nemen de positie van hun master over.
 */
export function moveModule(project: ModularProject, patchId: string, moduleId: string, relation: MoveRelation, targetId: string): EditResult {
  let p = project;
  if (moduleId === targetId) throw new RecipeError('Module en doel zijn dezelfde.');
  const master = (id: string) => { const g = groupOf(p, id); return g ? (g.group.members[0] as { moduleId: string }).moduleId : id; };
  const a = master(moduleId), b = master(targetId);
  const la = slotOf(p, a), lb = slotOf(p, b);
  if (!la || !lb) throw new RecipeError('Module staat niet in een rack.');
  if (la.rack.id !== lb.rack.id) throw new RecipeError('Verplaatsen kan alleen binnen één rack.');
  const rack = la.rack;
  const width = (id: string) => p.modules.find((m) => m.id === id)?.visual.hpWidth ?? 0;
  const rowOf = (row: number) => rack.slots.filter((s) => s.row === row).sort((x, y) => x.hpOffset - y.hpOffset);

  const newPos = new Map<string, { row: number; hpOffset: number }>();
  const pack = (row: number, order: RackSlot[], start: number) => {
    let off = start;
    for (const s of order) { newPos.set(s.id, { row, hpOffset: off }); off += width(s.moduleId); }
  };
  if (relation === 'swap' && la.slot.row !== lb.slot.row) {
    // Andere rijen: plaatsen uitwisselen, beide rijen opnieuw pakken.
    for (const [row, out, inn] of [[la.slot.row, la.slot, lb.slot], [lb.slot.row, lb.slot, la.slot]] as const) {
      const order = rowOf(row).map((s) => (s.id === out.id ? inn : s));
      pack(row, order, Math.min(...rowOf(row).map((s) => s.hpOffset)));
    }
  } else {
    const row = lb.slot.row;
    const src = rowOf(la.slot.row).filter((s) => s.id !== la.slot.id);
    let order = la.slot.row === row ? src : rowOf(row);
    if (relation === 'swap') {
      order = rowOf(row).map((s) => (s.id === la.slot.id ? lb.slot : s.id === lb.slot.id ? la.slot : s));
    } else {
      const i = order.findIndex((s) => s.id === lb.slot.id);
      order = [...order.slice(0, relation === 'before' ? i : i + 1), la.slot, ...order.slice(relation === 'before' ? i : i + 1)];
    }
    const start = Math.min(...rowOf(row).map((s) => s.hpOffset), la.slot.row === row ? la.slot.hpOffset : Infinity);
    pack(row, order, start);
    if (la.slot.row !== row) pack(la.slot.row, src, Math.min(...rowOf(la.slot.row).map((s) => s.hpOffset)));
  }
  p = withRack(p, rack.id, (r) => {
    let slots = r.slots.map((s) => (newPos.has(s.id) ? { ...s, ...newPos.get(s.id)! } : s));
    // Followers recht onder hun master.
    for (const g of r.polyGroups ?? []) {
      const m0 = g.members[0]; if (!m0 || m0.kind !== 'module') continue;
      const ms = slots.find((s) => s.moduleId === m0.moduleId); if (!ms) continue;
      slots = slots.map((s) => (g.members.slice(1).some((m) => m.kind === 'module' && m.moduleId === s.moduleId) ? { ...s, hpOffset: ms.hpOffset } : s));
    }
    const end = Math.max(r.hpPerRow, ...slots.map((s) => s.hpOffset + width(s.moduleId) + 2));
    return { ...r, slots, hpPerRow: end };
  });
  void patchId;
  const n = (id: string) => shortName(moduleOf(p, id).typeId, p.moduleTypes);
  const word = relation === 'swap' ? 'omgewisseld met' : relation === 'before' ? 'vóór' : 'na';
  return { project: p, warnings: [], summary: `${n(a)} ${word} ${n(b)} in het rack.` };
}

// ── weghalen ────────────────────────────────────────────────────────────

/**
 * Haal een module uit de patch. Zit hij in het audiopad (mono of stereo in
 * én uit), dan worden zijn audiovoeders doorverbonden met zijn afnemers
 * (bypass): VCA eruit = bron gaat rechtstreeks naar wat na de VCA kwam.
 * Cv-kabels van en naar de module vervallen. Een lid van een poly-groep
 * neemt de hele groep mee. De module blijft in het rack staan als andere
 * patches hem gebruiken; anders gaat hij ook uit het rack.
 */
export function removeModule(project: ModularProject, patchId: string, moduleId: string,
                             scope: 'patch' | 'rack' = 'patch'): EditResult {
  // 'rack': deze patch krijgt een eigen kopie van het rack, en daaruit gaat de
  // module weg; de andere patches houden het oude rack met de module erin.
  if (scope === 'rack' && otherPatchesUsing(project, patchId, moduleId).length) {
    const fork = forkRackForPatch(project, patchId, moduleId);
    const r = removeModule(fork.project, patchId, fork.id, 'patch');
    return { ...r, summary: `${r.summary.replace(/\.$/, '')} — in een eigen kopie van het rack.`, warnings: [] };
  }
  let p = project;
  const patch = patchOf(p, patchId);
  const mod = moduleOf(p, moduleId);
  const t = typeOf(p, mod.typeId);
  const g = groupOf(p, moduleId);
  const targets = g ? g.group.members.flatMap((m) => (m.kind === 'module' ? [m.moduleId] : [])) : [moduleId];
  const r = portRoles(t);
  const pairs: [string | undefined, string | undefined][] = [[r.audioIn.mono, r.audioOut.mono], [r.audioIn.left, r.audioOut.left], [r.audioIn.right, r.audioOut.right]];
  const added: PatchConnection[] = [];
  let bypassed = 0;
  for (const id of targets) {
    for (const [inP, outP] of pairs) {
      if (!inP || !outP) continue;
      const feeders = patch.connections.filter((c) => c.to.moduleId === id && c.to.portId === inP);
      const sinks = patch.connections.filter((c) => c.from.moduleId === id && c.from.portId === outP);
      for (const f of feeders) for (const s of sinks) {
        if (targets.includes(s.to.moduleId) || targets.includes(f.from.moduleId)) continue;
        added.push({ id: uid('conn'), from: f.from, to: s.to });
        bypassed++;
      }
    }
  }
  // Modulatie die alleen deze module stuurde (envelope → CvMath → VCA) gaat
  // mee: stroomopwaarts, zolang een module daarna nergens meer heen voedt.
  const orphaned: string[] = [];
  {
    let conns = patch.connections.filter((c) => !targets.includes(c.from.moduleId) && !targets.includes(c.to.moduleId));
    const gone = new Set(targets);
    let queue = patch.connections.filter((c) => targets.includes(c.to.moduleId) && !targets.includes(c.from.moduleId)).map((c) => c.from.moduleId);
    while (queue.length) {
      const id = queue.shift()!;
      if (gone.has(id)) continue;
      const m = p.modules.find((x) => x.id === id);
      const tt = m && p.moduleTypes.find((x) => x.id === m.typeId);
      if (!tt || tt.role === 'event-source' || tt.id === 'tp_mmb_out') continue;
      if (conns.some((c) => c.from.moduleId === id) || added.some((c) => c.from.moduleId === id)) continue;
      const grp = groupOf(p, id);
      const ids = grp ? grp.group.members.flatMap((mm) => (mm.kind === 'module' ? [mm.moduleId] : [])) : [id];
      for (const x of ids) { gone.add(x); orphaned.push(x); }
      queue = [...queue, ...conns.filter((c) => ids.includes(c.to.moduleId)).map((c) => c.from.moduleId)];
      conns = conns.filter((c) => !ids.includes(c.from.moduleId) && !ids.includes(c.to.moduleId));
    }
    targets.push(...orphaned);
  }
  const touches = (c: PatchConnection) => targets.includes(c.from.moduleId) || targets.includes(c.to.moduleId);
  const dup = (c: PatchConnection, list: PatchConnection[]) => list.some((x) => x.from.moduleId === c.from.moduleId && x.from.portId === c.from.portId && x.to.moduleId === c.to.moduleId && x.to.portId === c.to.portId);
  p = withPatch(p, patchId, (x) => {
    const kept = x.connections.filter((c) => !touches(c));
    const cs = { ...x.controlState }; for (const id of targets) delete cs[id];
    const fronts = x.fronts?.map((f) => ({ ...f, items: f.items.filter((it) => it.kind === 'group' || !targets.includes(it.moduleId)) }));
    return { ...x, connections: [...kept, ...added.filter((c) => !dup(c, kept))], controlState: cs, ...(fronts ? { fronts } : {}) };
  });
  // Nog in gebruik door een andere patch? Dan blijft hij in het rack.
  const usedElsewhere = p.patches.some((x) => x.id !== patchId && x.connections.some(touches));
  if (!usedElsewhere) {
    // Gat dichten: de modules rechts van elke weggehaalde module schuiven naar
    // links, met zijn breedte (van rechts naar links, zodat meerdere gaten in
    // één rij goed gaan). Bestaande tussenruimtes elders blijven staan.
    const gone = targets.flatMap((id) => { const loc = slotOf(p, id); return loc ? [{ ...loc, width: moduleOf(p, id).visual.hpWidth }] : []; })
      .sort((x, y) => y.slot.hpOffset - x.slot.hpOffset);
    for (const g of gone) p = shiftRow(p, g.rack.id, g.slot, -g.width);
    p = {
      ...p,
      modules: p.modules.filter((m) => !targets.includes(m.id)),
      racks: p.racks.map((rk) => ({
        ...rk,
        slots: rk.slots.filter((s) => !targets.includes(s.moduleId)),
        polyGroups: (rk.polyGroups ?? []).filter((pg) => !pg.members.some((m) => targets.includes(m.moduleId))),
      })),
    };
  }
  const name = shortName(mod.typeId, p.moduleTypes);
  const alsoTypes = [...new Set(orphaned.map((id) => shortName(project.modules.find((m) => m.id === id)!.typeId, p.moduleTypes)))];
  const own = targets.length - orphaned.length;
  return {
    project: p, warnings: usedElsewhere ? [`${name} blijft in het rack: een andere patch gebruikt hem.`] : [],
    summary: `${name}${own > 1 ? ` (×${own})` : ''} weggehaald${bypassed ? `, audio doorverbonden` : ''}`
      + (alsoTypes.length ? `; ook weg (stuurden alleen deze module): ${alsoTypes.join(', ')}` : '') + '.',
  };
}

// ── setVoices ───────────────────────────────────────────────────────────

/** Is dit een module die stemmen samenvoegt (mixer / poly-to-mono)? */
function isSummingSink(t: ModuleType): boolean {
  if (t.role === 'poly-to-mono') return true;
  if (/^tp_mmb_mixer/.test(t.id)) return true;
  const ins = t.ports.filter((q) => q.direction === 'in' && q.signalType === 'audio');
  return ins.length >= 2 && ins.every((q) => /^in\d+$/.test(q.id));
}

function isEventSource(t: ModuleType): boolean {
  return t.role === 'event-source' || t.ports.some((q) => q.direction === 'out' && q.eventKind === 'voice');
}

/**
 * De stemketen van een mono patch: alles wat vooruit bereikbaar is vanaf de
 * voice-poorten van een event-source, tot aan een sommerende sink (mixer)
 * of OUT. Event-sources, sinks en multi-modules doen niet mee.
 */
export function findVoiceChain(p: ModularProject, patch: Patch): string[] {
  const ids = patchModuleIds(p, patch);
  const byId = new Map(p.modules.map((m) => [m.id, m]));
  const start: string[] = [];
  const seeds: { moduleId: string; portId: string }[] = [];
  for (const id of ids) {
    const m = byId.get(id); if (!m) continue;
    const t = p.moduleTypes.find((x) => x.id === m.typeId); if (!t) continue;
    if (!isEventSource(t)) continue;
    start.push(id);
    for (const q of resolvePorts(m, p.moduleTypes)) {
      if (q.direction === 'out' && q.eventKind === 'voice') seeds.push({ moduleId: id, portId: q.id });
    }
  }
  const visited = new Set<string>();
  const queue: string[] = [];
  for (const c of patch.connections) {
    if (seeds.some((s) => s.moduleId === c.from.moduleId && s.portId === c.from.portId)) queue.push(c.to.moduleId);
  }
  while (queue.length) {
    const id = queue.shift()!;
    if (visited.has(id) || start.includes(id) || !ids.has(id)) continue;
    const m = byId.get(id); if (!m) continue;
    const t = p.moduleTypes.find((x) => x.id === m.typeId); if (!t) continue;
    if (isSummingSink(t) || t.role === 'multi' || t.id === 'tp_mmb_out') continue;
    visited.add(id);
    for (const c of patch.connections) if (c.from.moduleId === id) queue.push(c.to.moduleId);
  }
  return [...visited];
}

export function setVoices(project: ModularProject, patchId: string, voices: number): EditResult {
  const N = Math.max(1, Math.min(16, Math.round(voices)));
  const warnings: string[] = [];
  // Eerst een eigen rack als een andere patch dit rack deelt: anders krijgen
  // alle patches op dit rack de nieuwe stemmen (of verliezen ze er).
  const fork = forkSharedRacks(project, patchId);
  let p = fork.project;
  if (fork.forked) warnings.push('Deze patch deelde zijn rack met een andere patch en heeft nu een eigen kopie; de andere patches blijven zoals ze waren.');
  const patch = patchOf(p, patchId);
  const racks = patchRacks(p, patch);
  const ids = patchModuleIds(p, patch);

  // Bestaande groepen van deze patch: master = members[0].
  const groups = racks.flatMap((r) => (r.polyGroups ?? [])
    .filter((g) => g.members.every((m) => m.kind === 'module' && ids.has(m.moduleId)))
    .map((g) => ({ rackId: r.id, group: g })));
  if (racks.some((r) => (r.polyGroups ?? []).some((g) => g.members.some((m) => m.kind === 'cell')))) {
    throw new RecipeError('Poly-groepen op cellen (multi-modules) kunnen nog niet van stemmental wisselen.');
  }
  const current = groups.length ? groups[0]!.group.voiceCount : 1;
  if (current === N) {
    return { project: p, summary: `De patch is al ${N === 1 ? 'mono' : `${N}-stemmig`}.`, warnings };
  }

  // Stemketen: masters van de groepen, of (mono) de bereikbare keten.
  interface Chain { master: string; followers: string[]; groupId?: string; rackId: string; label: string }
  let chains: Chain[];
  if (groups.length) {
    chains = groups.map(({ rackId, group }) => ({
      master: (group.members[0] as { moduleId: string }).moduleId,
      followers: group.members.slice(1).map((m) => (m as { moduleId: string }).moduleId),
      groupId: group.id, rackId, label: group.label,
    }));
  } else {
    const chain = findVoiceChain(p, patch);
    if (!chain.length) {
      throw new RecipeError('Geen stemketen gevonden: er moet een MIDI-in (of andere event-source) met kabels naar de stem zijn.');
    }
    chains = chain.map((id) => {
      const loc = slotOf(p, id);
      if (!loc) throw new RecipeError(`Module ${id} staat niet in een rack.`);
      return { master: id, followers: [], rackId: loc.rack.id, label: shortName(moduleOf(p, id).typeId, p.moduleTypes) };
    });
  }

  // 1. Followers bijmaken of weghalen.
  const removed = new Set<string>();
  for (const ch of chains) {
    const master = moduleOf(p, ch.master);
    const mloc = slotOf(p, ch.master)!;
    const keep = ch.followers.slice(0, Math.max(0, N - 1));
    for (const id of ch.followers.slice(Math.max(0, N - 1))) removed.add(id);
    const add: string[] = [];
    for (let v = keep.length + 1; v < N; ++v) {
      const clone: ModuleInstance = { ...master, id: uid('mod') };
      const slot: RackSlot = { id: uid('slot'), moduleId: clone.id, row: mloc.slot.row + v, hpOffset: mloc.slot.hpOffset };
      p = withRack({ ...p, modules: [...p.modules, clone] }, ch.rackId, (r) => ({
        ...r, rows: Math.max(r.rows, slot.row + 1), slots: [...r.slots, slot],
      }));
      p = withPatch(p, patchId, (x) => ({
        ...x,
        controlState: { ...x.controlState, [clone.id]: { ...(x.controlState[ch.master] ?? {}) } },
      }));
      add.push(clone.id);
    }
    ch.followers = [...keep, ...add];
  }
  if (removed.size) {
    p = {
      ...p,
      modules: p.modules.filter((m) => !removed.has(m.id)),
      racks: p.racks.map((r) => ({ ...r, slots: r.slots.filter((s) => !removed.has(s.moduleId)) })),
      patches: p.patches.map((x) => ({
        ...x,
        connections: x.connections.filter((c) => !removed.has(c.from.moduleId) && !removed.has(c.to.moduleId)),
        controlState: Object.fromEntries(Object.entries(x.controlState).filter(([id]) => !removed.has(id))),
      })),
    };
  }

  // 2. Groepen herschrijven.
  for (const rack of racks) {
    p = withRack(p, rack.id, (r) => {
      const others = (r.polyGroups ?? []).filter((g) => !chains.some((c) => c.groupId === g.id));
      const mine = N >= 2
        ? chains.filter((c) => c.rackId === r.id).map((c): PolyGroup => ({
            id: c.groupId ?? uid('poly'), label: c.label, voiceCount: N,
            members: [c.master, ...c.followers].map((id) => ({ kind: 'module' as const, moduleId: id })),
          }))
        : [];
      return { ...r, polyGroups: [...others, ...mine] };
    });
  }

  // 3. Mixer groot genoeg? (kanaal-genummerde sink achter een ketenmodule)
  const chainIds = new Set(chains.map((c) => c.master));
  for (const c of patch.connections) {
    if (!chainIds.has(c.from.moduleId)) continue;
    const sink = p.modules.find((m) => m.id === c.to.moduleId); if (!sink) continue;
    const st = p.moduleTypes.find((t) => t.id === sink.typeId); if (!st || !/^tp_mmb_mixer/.test(st.id)) continue;
    const channels = st.ports.filter((q) => q.direction === 'in' && q.signalType === 'audio').length;
    if (channels >= N) {
      p = withPatch(p, patchId, (x) => ({ ...x, controlState: { ...x.controlState,
        [sink.id]: { ...(x.controlState[sink.id] ?? {}), ...volumes(N, channels) } } }));
      continue;
    }
    const bigId = N > 8 ? 'tp_mmb_mixer16' : 'tp_mmb_mixer8';
    p = ensureType(p, bigId);
    const big = freshInstance(p, bigId, sink.id);
    const bigChannels = N > 8 ? 16 : 8;
    const loc = slotOf(p, sink.id);
    p = { ...p, modules: p.modules.map((m) => (m.id === sink.id ? { ...big, name: big.name } : m)) };
    if (loc) p = shiftRow(p, loc.rack.id, loc.slot, big.visual.hpWidth - sink.visual.hpWidth);
    p = withPatch(p, patchId, (x) => ({ ...x, controlState: { ...x.controlState,
      [sink.id]: { ...(x.controlState[sink.id] ?? {}), ...volumes(N, bigChannels) } } }));
    warnings.push(`Mixer vervangen door ${shortName(bigId, p.moduleTypes)} (${bigChannels} kanalen).`);
  }

  // 4. Patch + MIDI-in.
  p = withPatch(p, patchId, (x) => {
    const cs = { ...x.controlState };
    for (const id of ids) {
      const m = p.modules.find((q) => q.id === id);
      const t = m && p.moduleTypes.find((q) => q.id === m.typeId);
      // voiceCount is geen paneelknop maar een firmware-instelling in de
      // controlState (zie seedPolyVoicePatch): altijd meeschrijven.
      if (t && isEventSource(t)) cs[id] = { ...(cs[id] ?? {}), voiceCount: N };
    }
    return { ...x, voiceCount: N, controlState: cs };
  });

  return {
    project: p,
    summary: N === 1
      ? `Terug naar mono: ${chains.length} groepen opgeheven, followers verwijderd.`
      : `${current === 1 ? 'Mono' : `${current}-stemmig`} → ${N}-stemmig: ${chains.length} poly-groepen (${chains.map((c) => c.label).join(', ')}).`,
    warnings,
  };
}

function volumes(n: number, channels: number): Record<string, ControlValue> {
  const out: Record<string, ControlValue> = {};
  for (let ch = 1; ch <= channels; ++ch) { out[`vol${ch}`] = ch <= n ? 0.8 : 0; out[`pan${ch}`] = 0; }
  return out;
}

// ── addBusFx ────────────────────────────────────────────────────────────

export function addBusFx(project: ModularProject, patchId: string, ref: string): EditResult {
  const warnings: string[] = [];
  let p = ensureType(project, resolveOrThrow(ref, seedInternals(project).moduleTypes));
  const typeId = resolveOrThrow(ref, p.moduleTypes);
  const t = typeOf(p, typeId);
  const r = portRoles(t);
  const stereo = !!(r.audioIn.left && r.audioIn.right && r.audioOut.left && r.audioOut.right);
  const mono = !!(r.audioIn.mono && r.audioOut.mono);
  if (!stereo && !mono) throw new RecipeError(`${shortName(typeId, p.moduleTypes)} heeft geen audio in/uit en past niet op de bus.`);

  const patch = patchOf(p, patchId);
  const ids = patchModuleIds(p, patch);
  const out = p.modules.find((m) => ids.has(m.id) && m.typeId === 'tp_mmb_out');
  if (!out) throw new RecipeError('Geen OUT-module in deze patch.');
  const intoL = patch.connections.filter((c) => c.to.moduleId === out.id && c.to.portId === 'l');
  const intoR = patch.connections.filter((c) => c.to.moduleId === out.id && c.to.portId === 'r');
  if (!intoL.length && !intoR.length) throw new RecipeError('Er loopt nog geen kabel naar OUT; eerst iets naar de uitgang patchen.');
  if (intoL.length > 1 || intoR.length > 1) warnings.push('Meerdere kabels naar OUT; ze gaan nu allemaal door het effect.');

  const loc = slotOf(p, out.id)!;
  const left = freshInstance(p, typeId);
  const right = stereo ? null : freshInstance(p, typeId);
  p = placeAtRowEnd(p, loc.rack.id, loc.slot.row, left);
  if (right) p = placeAtRowEnd(p, loc.rack.id, loc.slot.row, right);

  const conn = (from: { moduleId: string; portId: string }, to: { moduleId: string; portId: string }): PatchConnection =>
    ({ id: uid('conn'), from, to });
  const inL  = stereo ? { moduleId: left.id, portId: r.audioIn.left! }  : { moduleId: left.id,   portId: r.audioIn.mono! };
  const inR  = stereo ? { moduleId: left.id, portId: r.audioIn.right! } : { moduleId: right!.id, portId: r.audioIn.mono! };
  const outL = stereo ? { moduleId: left.id, portId: r.audioOut.left! }  : { moduleId: left.id,   portId: r.audioOut.mono! };
  const outR = stereo ? { moduleId: left.id, portId: r.audioOut.right! } : { moduleId: right!.id, portId: r.audioOut.mono! };
  const ctlL = playableControls(t);
  const ctlR = CATALOG[typeId]?.widen ? CATALOG[typeId]!.widen!(ctlL) : { ...ctlL };
  p = withPatch(p, patchId, (x) => ({
    ...x,
    connections: [
      ...x.connections.filter((c) => !(c.to.moduleId === out.id && (c.to.portId === 'l' || c.to.portId === 'r'))),
      ...intoL.map((c) => conn(c.from, inL)),
      ...intoR.map((c) => conn(c.from, inR)),
      conn(outL, { moduleId: out.id, portId: 'l' }),
      conn(outR, { moduleId: out.id, portId: 'r' }),
    ],
    controlState: { ...x.controlState, [left.id]: ctlL, ...(right ? { [right.id]: ctlR } : {}) },
  }));
  return {
    project: p,
    summary: `${shortName(typeId, p.moduleTypes)} op de bus vóór OUT${stereo ? '' : ' (L/R-paar)'}.`,
    warnings,
  };
}

// ── addModulation ───────────────────────────────────────────────────────

export interface ModTarget { moduleId: string; portId: string }

export function addModulation(project: ModularProject, patchId: string, sourceRef: string, target: ModTarget): EditResult {
  const warnings: string[] = [];
  let p = ensureType(project, resolveOrThrow(sourceRef, seedInternals(project).moduleTypes));
  const srcTypeId = resolveOrThrow(sourceRef, p.moduleTypes);
  const srcT = typeOf(p, srcTypeId);
  const srcOut = srcT.ports.find((q) => q.direction === 'out' && q.signalType === 'cv');
  if (!srcOut) throw new RecipeError(`${shortName(srcTypeId, p.moduleTypes)} heeft geen cv-uitgang.`);
  const patch = patchOf(p, patchId);
  const tgt = moduleOf(p, target.moduleId);
  const tport = resolvePorts(tgt, p.moduleTypes).find((q) => q.id === target.portId && q.direction === 'in');
  if (!tport || tport.signalType !== 'cv') throw new RecipeError(`${tgt.name} heeft geen cv-ingang "${target.portId}".`);
  // Bezette ingang? Dan straks via een optel-CvMath (feedCvInput): in de
  // firmware en de sim wint bij twee kabels op één cv-ingang de laatste
  // verandering, ze tellen niet op.
  const occupied = patch.connections.some((c) => c.to.moduleId === tgt.id && c.to.portId === target.portId);
  const loc = slotOf(p, tgt.id);
  if (!loc) throw new RecipeError(`${tgt.name} staat niet in een rack.`);

  // Een bron met een gate-ingang is een envelope: per stem, door MIDI-gate
  // getriggerd. De LFO heeft sinds fw 0.5.109 ook een Gate (voor Run =
  // Gated/OneShot), maar blijft één globale modulator.
  const gateIn = srcTypeId === 'tp_mmb_lfo' ? undefined
    : srcT.ports.find((q) => q.direction === 'in' && q.signalType === 'gate');
  const grp = groupOf(p, tgt.id);
  const perVoice = !!(gateIn && grp && grp.index === 0);
  const conn = (from: { moduleId: string; portId: string }, to: { moduleId: string; portId: string }): PatchConnection =>
    ({ id: uid('conn'), from, to });

  // Bron plaatsen: één globale (LFO) of één per stem (envelope op een master).
  const master = freshInstance(p, srcTypeId);
  const followers: ModuleInstance[] = [];
  p = placeAtRowEnd(p, loc.rack.id, loc.slot.row, master);
  if (perVoice) {
    const mslot = slotOf(p, master.id)!.slot;
    for (let v = 1; v < grp!.group.voiceCount; ++v) {
      const f = freshInstance(p, srcTypeId);
      const slot: RackSlot = { id: uid('slot'), moduleId: f.id, row: mslot.row + v, hpOffset: mslot.hpOffset };
      p = withRack({ ...p, modules: [...p.modules, f] }, loc.rack.id, (r) => ({
        ...r, rows: Math.max(r.rows, slot.row + 1), slots: [...r.slots, slot],
      }));
      followers.push(f);
    }
    p = withRack(p, loc.rack.id, (r) => ({
      ...r,
      polyGroups: [...(r.polyGroups ?? []), {
        id: uid('poly'), label: shortName(srcTypeId, p.moduleTypes), voiceCount: grp!.group.voiceCount,
        members: [master, ...followers].map((m) => ({ kind: 'module' as const, moduleId: m.id })),
      }],
    }));
  }

  // Kabels: bron → doel (of later via de optel-CvMath); bij een gate-bron ook MIDI-gate → bron.
  const extra: PatchConnection[] = occupied ? [] : [conn({ moduleId: master.id, portId: srcOut.id }, { moduleId: tgt.id, portId: target.portId })];
  if (gateIn) {
    const ids = patchModuleIds(p, patch);
    const mi = p.modules.find((m) => ids.has(m.id) && isEventSource(typeOf(p, m.typeId))
      && resolvePorts(m, p.moduleTypes).some((q) => q.id === 'gate' && q.direction === 'out'));
    if (mi) extra.push(conn({ moduleId: mi.id, portId: 'gate' }, { moduleId: master.id, portId: gateIn.id }));
    else warnings.push('Geen MIDI-in met gate gevonden; de envelope heeft nog geen trigger.');
  }
  const ctl = playableControls(srcT);
  if (srcTypeId === 'tp_mmb_lfo') Object.assign(ctl, { rate: 0.5, wave: 0, depth: 0.5, bipolar: true, run: 0 });
  p = withPatch(p, patchId, (x) => ({
    ...x,
    connections: [...x.connections, ...extra],
    controlState: { ...x.controlState,
      ...Object.fromEntries([master, ...followers].map((m) => [m.id, { ...ctl }])) },
  }));
  if (occupied) {
    const r = feedCvInput(p, patchId, { moduleId: master.id, portId: srcOut.id }, target);
    p = r.project; warnings.push(...r.warnings);
  }
  return {
    project: p,
    summary: `${shortName(srcTypeId, p.moduleTypes)} → ${tgt.name}.${target.portId}${perVoice ? ` (×${grp!.group.voiceCount}, per stem)` : ''}${occupied ? ' (opgeteld bij wat er al op zat)' : ''}.`,
    warnings,
  };
}

// ── kabels leggen en weghalen ───────────────────────────────────────────

/** MIDI-In-uitgangen bij hun gewone naam (voor "zet de aftertouch op …"). */
const MIDI_WORDS: Record<string, string> = {
  aftertouch: 'press', 'after touch': 'press', at: 'press', press: 'press', pressure: 'press', druk: 'press',
  'channel pressure': 'press', 'poly pressure': 'press', 'poly aftertouch': 'press',
  modwheel: 'cv_mod', 'mod wheel': 'cv_mod', modulatiewiel: 'cv_mod', mod: 'cv_mod', 'cc1 modwheel': 'cv_mod',
  bend: 'cv_bend', pitchbend: 'cv_bend', 'pitch bend': 'cv_bend',
  velocity: 'vel', vel: 'vel', aanslag: 'vel', aanslagsterkte: 'vel',
  'release velocity': 'rel', rel: 'rel', loslaatsnelheid: 'rel',
  cc1: 'cv_cc1', cc2: 'cv_cc2',
};
export function midiPortForWord(word: string): string | null {
  return MIDI_WORDS[word.trim().toLowerCase()] ?? null;
}

/** De MIDI-In (of andere event-source) van een patch. */
function eventSourceOf(p: ModularProject, patch: Patch): ModuleInstance | null {
  const ids = patchModuleIds(p, patch);
  return p.modules.find((m) => ids.has(m.id) && isEventSource(typeOf(p, m.typeId))) ?? null;
}

/**
 * Leg een kabel van een uitgang naar een ingang. Is het een cv-ingang waar
 * al iets op zit, dan komt er een optel-CvMath tussen (bestaande bron → a,
 * nieuwe → b met `gain`, uit → de ingang), want bij twee kabels op één
 * cv-ingang wint in firmware en sim de laatste verandering. Zit er al een
 * optel-CvMath met een vrije ingang, dan gaat de kabel daarheen. Een
 * poly-master krijgt de CvMath per stem.
 */
export function feedCvInput(project: ModularProject, patchId: string, from: ModTarget, to: ModTarget, gain = 1): EditResult {
  let p = project;
  const warnings: string[] = [];
  const patch = patchOf(p, patchId);
  const src = moduleOf(p, from.moduleId), tgt = moduleOf(p, to.moduleId);
  const sport = resolvePorts(src, p.moduleTypes).find((q) => q.id === from.portId && q.direction === 'out');
  const tport = resolvePorts(tgt, p.moduleTypes).find((q) => q.id === to.portId && q.direction === 'in');
  if (!sport) throw new RecipeError(`${src.name} heeft geen uitgang "${from.portId}".`);
  if (!tport) throw new RecipeError(`${tgt.name} heeft geen ingang "${to.portId}".`);
  if (!canConnect(sport.signalType, tport.signalType)) {
    throw new RecipeError(`${src.name}.${from.portId} (${sport.signalType}) past niet op ${tgt.name}.${to.portId} (${tport.signalType}).`);
  }
  const existing = patch.connections.filter((c) => c.to.moduleId === tgt.id && c.to.portId === to.portId);
  if (existing.some((c) => c.from.moduleId === src.id && c.from.portId === from.portId)) {
    throw new RecipeError(`Die kabel ligt er al (${src.name}.${from.portId} → ${tgt.name}.${to.portId}).`);
  }
  const conn = (a: ModTarget, b: ModTarget): PatchConnection => ({ id: uid('conn'), from: a, to: b });
  const label = (m: ModuleInstance, port: string) => `${shortName(m.typeId, p.moduleTypes)}.${port}`;

  // Vrij of geen cv: gewoon een kabel.
  if (!existing.length || tport.signalType !== 'cv') {
    if (existing.length) warnings.push(`${label(tgt, to.portId)} had al een kabel; bij audio tellen ze op.`);
    p = withPatch(p, patchId, (x) => ({ ...x, connections: [...x.connections, conn(from, to)] }));
    return { project: p, warnings, summary: `Kabel ${label(src, from.portId)} → ${label(tgt, to.portId)}.` };
  }

  // Bestaande optel-CvMath met een vrije ingang hergebruiken.
  if (existing.length === 1) {
    const f = p.modules.find((m) => m.id === existing[0]!.from.moduleId);
    if (f && f.typeId === 'tp_mmb_cvmath' && Number(patch.controlState[f.id]?.mode ?? 0) === 0) {
      const used = new Set(patch.connections.filter((c) => c.to.moduleId === f.id).map((c) => c.to.portId));
      const free = (['a', 'b', 'c'] as const).find((x) => !used.has(x));
      if (free) {
        p = withPatch(p, patchId, (x) => ({ ...x, connections: [...x.connections, conn(from, { moduleId: f.id, portId: free })] }));
        p = setControls(p, patchId, f.id, { [`gain_${free}`]: gain }).project;
        return { project: p, warnings, summary: `${label(src, from.portId)} opgeteld in de bestaande CvMath vóór ${label(tgt, to.portId)} (ingang ${free}).` };
      }
    }
  }
  if (existing.length > 2) throw new RecipeError(`${label(tgt, to.portId)} heeft al ${existing.length} kabels; ruim eerst op.`);

  // Nieuwe optel-CvMath ertussen (per stem als het doel een poly-master is).
  p = ensureType(p, 'tp_mmb_cvmath');
  const loc = slotOf(p, tgt.id);
  if (!loc) throw new RecipeError(`${tgt.name} staat niet in een rack.`);
  const g = groupOf(p, tgt.id);
  const voiceRows = g ? g.group.members.map((m) => slotOf(p, m.moduleId)?.slot.row ?? loc.slot.row) : [loc.slot.row];
  const rack = p.racks.find((r) => r.id === loc.rack.id)!;
  const hpOffset = Math.max(...voiceRows.map((row) => rowEnd(p, rack, row)));
  const cms = voiceRows.map(() => freshInstance(p, 'tp_mmb_cvmath'));
  const slots: RackSlot[] = cms.map((m, i) => ({ id: uid('slot'), moduleId: m.id, row: voiceRows[i]!, hpOffset }));
  p = withRack({ ...p, modules: [...p.modules, ...cms] }, loc.rack.id, (r) => ({
    ...r,
    hpPerRow: Math.max(r.hpPerRow, hpOffset + cms[0]!.visual.hpWidth + 2),
    slots: [...r.slots, ...slots],
    polyGroups: g ? [...(r.polyGroups ?? []), {
      id: uid('poly'), label: 'CvSum', voiceCount: g.group.voiceCount,
      members: cms.map((m) => ({ kind: 'module' as const, moduleId: m.id })),
    }] : r.polyGroups,
  }));
  const cm = cms[0]!;
  const ctl = { mode: 0, gain_a: 1, gain_b: gain, gain_c: 1, offset: 0 };
  const moved = new Set(existing.map((c) => c.id));
  p = withPatch(p, patchId, (x) => ({
    ...x,
    connections: [
      ...x.connections.filter((c) => !moved.has(c.id)),
      ...existing.map((c, i) => ({ ...c, to: { moduleId: cm.id, portId: i === 0 ? 'a' : 'c' } })),
      conn(from, { moduleId: cm.id, portId: 'b' }),
      conn({ moduleId: cm.id, portId: 'out' }, to),
    ],
    controlState: { ...x.controlState, ...Object.fromEntries(cms.map((m) => [m.id, { ...ctl }])) },
  }));
  return {
    project: p, warnings,
    summary: `${label(src, from.portId)} opgeteld bij wat er al op ${label(tgt, to.portId)} zat, via een nieuwe CvMath${g ? ` (×${cms.length}, per stem)` : ''}${gain !== 1 ? `, gain ${gain}` : ''}.`,
  };
}

/** Kabel(s) weghalen tussen twee poorten (of alle kabels naar een ingang als `from` ontbreekt). */
export function disconnectPorts(project: ModularProject, patchId: string, to: ModTarget, from?: ModTarget): EditResult {
  const patch = patchOf(project, patchId);
  const hit = patch.connections.filter((c) => c.to.moduleId === to.moduleId && c.to.portId === to.portId
    && (!from || (c.from.moduleId === from.moduleId && c.from.portId === from.portId)));
  if (!hit.length) throw new RecipeError('Daar ligt geen kabel.');
  const ids = new Set(hit.map((c) => c.id));
  const p = withPatch(project, patchId, (x) => ({ ...x, connections: x.connections.filter((c) => !ids.has(c.id)) }));
  const t = moduleOf(project, to.moduleId);
  return { project: p, warnings: [], summary: `${hit.length} kabel${hit.length === 1 ? '' : 's'} naar ${shortName(t.typeId, project.moduleTypes)}.${to.portId} weggehaald.` };
}

/**
 * Een MIDI-uitgang (aftertouch, modwheel, bend, velocity, …) op een cv-ingang
 * zetten, opgeteld bij wat er al op zit.
 */
export function addMidiModulation(project: ModularProject, patchId: string, word: string, target: ModTarget, gain = 1): EditResult {
  const port = midiPortForWord(word);
  if (!port) throw new RecipeError(`"${word}" is geen MIDI-uitgang (aftertouch, modwheel, bend, velocity, cc1, cc2).`);
  const patch = patchOf(project, patchId);
  const mi = eventSourceOf(project, patch);
  if (!mi) throw new RecipeError('Geen MIDI-In in deze patch.');
  return feedCvInput(project, patchId, { moduleId: mi.id, portId: port }, target, gain);
}

// ── woorden → modules/poorten (voor commandoregel en LLM) ────────────────

const ROLE_WORDS: Record<string, string[]> = {
  source: ['bron', 'osc', 'oscillator', 'oscillator', 'vco', 'source', 'stemkern', 'de osc'],
  filter: ['filter', 'vcf', 'het filter'],
  vca:    ['vca', 'amp'],
  env:    ['envelope', 'env', 'adsr', 'ahdsr'],
  lfo:    ['lfo'],
  fx:     ['effect', 'fx'],
  mixer:  ['mixer', 'mix'],
  out:    ['out', 'output', 'uitgang'],
};

/**
 * Zoek de module in de patch die bij een woord hoort: een rolwoord
 * ("filter", "osc"), een alias van een type ("ladder", "wavetable") of een
 * modulenaam. Masters van poly-groepen gaan voor followers.
 */
export function findModuleByWord(p: ModularProject, patchId: string, word: string): ModuleInstance | null {
  const patch = patchOf(p, patchId);
  const ids = patchModuleIds(p, patch);
  const candidates = p.modules.filter((m) => ids.has(m.id));
  const isMaster = (m: ModuleInstance) => { const g = groupOf(p, m.id); return !g || g.index === 0; };
  const norm = word.trim().toLowerCase();
  const byId = candidates.find((m) => m.id === word.trim());   // LLM mag een module-id noemen
  if (byId) return byId;
  const typeId = resolveTypeId(word, p.moduleTypes);
  if (typeId) {
    const hit = candidates.filter((m) => m.typeId === typeId).sort((a, b) => Number(isMaster(b)) - Number(isMaster(a)))[0];
    if (hit) return hit;
  }
  for (const [kind, words] of Object.entries(ROLE_WORDS)) {
    if (!words.includes(norm)) continue;
    const hit = candidates
      .filter((m) => (CATALOG[m.typeId]?.kind ?? '') === kind)
      .sort((a, b) => Number(isMaster(b)) - Number(isMaster(a)))[0];
    if (hit) return hit;
  }
  return candidates.find((m) => m.name.toLowerCase() === norm) ?? null;
}

const PORT_WORDS: Record<string, string[]> = {
  cv:     ['cutoff', 'cv', 'frequentie', 'frequency', 'freq'],
  tune:   ['tune', 'pitch', 'toonhoogte', 'vibrato', 'stemming'],
  fm:     ['fm'],
  q_cv:   ['q', 'resonance', 'resonantie'],
  rate_cv:['rate', 'snelheid'],
  drive_cv: ['drive'],
  voct:   ['voct', 'v/oct'],
};

/** Zoek een cv-ingang op een module bij een woord ("cutoff" → cv). */
export function findPortByWord(p: ModularProject, m: ModuleInstance, word: string): string | null {
  const ports = resolvePorts(m, p.moduleTypes).filter((q) => q.direction === 'in' && q.signalType === 'cv');
  const norm = word.trim().toLowerCase();
  const direct = ports.find((q) => q.id.toLowerCase() === norm || q.name.toLowerCase() === norm);
  if (direct) return direct.id;
  for (const [id, words] of Object.entries(PORT_WORDS)) {
    if (words.includes(norm) && ports.some((q) => q.id === id)) return id;
  }
  return null;
}
