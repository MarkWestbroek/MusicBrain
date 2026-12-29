// Morph tussen patch A en B (ED-MORPH-1) — zie doc/plans/morph-a-b.md.
//
// Puur: `morphDescriptor(p, a, b)` rekent één keer uit wát er morpht
// (gewogen ingangen volgens de divergentieregel, gemorphte controls met
// hun regel), `morphPatch(p, desc, t)` maakt daar de gefuseerde patch
// M(A, B, t) van. Dezelfde descriptor gaat later naar de firmware
// (MorphModule op cv-rate); de editor en de sim gebruiken hem nu al.
//
// Regels in het kort:
//   • A en B op hetzelfde rack, zelfde stemmental.
//   • Kabels: vereniging. Vanaf OUT terug: de eerste ingang waar de voeders
//     van A en B verschillen krijgt gewichten (A-voeders 1−t, B-voeders t,
//     gemeenschappelijke 1); via gemeenschappelijke voeders loop je door
//     naar boven, via afwijkende niet (daar draait alles vol).
//   • Gate/trigger-ingangen snappen bij 0,5; audio en cv crossfaden.
//   • Knoppen: interpoleren in het taperdomein. Geordende schakelaars:
//     index interpoleren en afronden. Ongeordende schakelaars, toggles:
//     snappen bij 0,5. Knoppen met `step`: afronden.

import type { ModularProject, Patch, PatchConnection, ControlValue, Control } from '../types';
import { resolvePorts, resolveControls } from '../types';
import { decodeProfile, encodeProfile, mixProfiles, preset } from '../cmiProfile';
import { fromTaper, toTaper } from '../taper';
import { RecipeError } from './types';

export type ControlRule = 'taper' | 'ordinal' | 'snap' | 'step';

/** De MORPH-module (firmware `mb::runtime::Morph`). */
export const MORPH_TYPE = 'tp_mmb_morph';
export type MorphCode = NonNullable<PatchConnection['morph']>;

export interface MorphControl {
  moduleId: string;
  controlId: string;
  a: ControlValue;
  b: ControlValue;
  rule: ControlRule;
}

export interface MorphCable {
  /** De kabel zoals hij in de fusie komt (id uit A of B). */
  connection: PatchConnection;
  /** Alleen in A ('a') of alleen in B ('b'). */
  side: 'a' | 'b';
  /** Gate/trigger: snappen in plaats van crossfaden. */
  snap: boolean;
  /**
   * Deze kabel zit in een lus die alleen in de vereniging bestaat (A en B
   * gebruiken dezelfde modules in een andere volgorde). Dan nooit tegelijk:
   * A-kant 1−2t, B-kant 2t−1 (afgekapt op 0), zodat de lusversterking op
   * elke stand 0 is.
   */
  exclusive?: boolean;
}

export interface MorphDescriptor {
  a: string;
  b: string;
  rackIds: string[];
  voiceCount: number;
  /** Kabels die in beide patches liggen (gewicht 1). */
  common: PatchConnection[];
  /** Kabels op een divergerende ingang: krijgen een gewicht. */
  weighted: MorphCable[];
  /** Kabels die maar in één patch liggen maar stroomopwaarts van een
   *  divergentiepunt: draaien vol mee (onhoorbaar in de andere stand). */
  full: PatchConnection[];
  controls: MorphControl[];
  warnings: string[];
}

const keyOf = (c: PatchConnection) => `${c.from.moduleId}.${c.from.portId}>${c.to.moduleId}.${c.to.portId}`;
const sinkOf = (c: PatchConnection) => `${c.to.moduleId}.${c.to.portId}`;
const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

// ── controls ────────────────────────────────────────────────────────────

/** Heuristiek: standen die als getal of verhouding te lezen zijn, zijn geordend. */
export function isOrdinalSwitch(c: Extract<Control, { kind: 'switch' }>): boolean {
  if (c.ordinal !== undefined) return c.ordinal;
  const numeric = c.positions.filter((p) => /^\s*[\d.,]+\s*(:\s*1)?\s*[a-zA-Z%]*\s*$/.test(p)).length;
  return c.positions.length >= 2 && numeric >= c.positions.length - 1;   // "All"/"Auto" als uiterste mag
}

/** Standaardwaarde van een control (zoals het paneel hem toont als hij niet
 *  in de controlState staat), of undefined als hij er geen heeft. */
function defaultOf(c: Control): ControlValue | undefined {
  if ('defaultValue' in c && c.defaultValue !== undefined) return c.defaultValue as ControlValue;
  if (c.kind === 'switch') return c.defaultIndex ?? 0;
  return undefined;
}

export function ruleFor(c: Control): ControlRule | null {
  switch (c.kind) {
    case 'knob': case 'slider': return 'step' in c && c.step ? 'step' : 'taper';
    case 'exotic': return 'taper';
    case 'switch': return isOrdinalSwitch(c) ? 'ordinal' : 'snap';
    case 'toggle': case 'button': return 'snap';
    default: return null;   // display, led, joystick
  }
}

/** Waarde van één gemorpht control op stand t. */
export function morphControlValue(c: Control, entry: MorphControl, t: number): ControlValue {
  const u = Math.max(0, Math.min(1, t));
  const a = entry.a, b = entry.b;
  // Op de uiteinden exact A of B (de taper-heen-en-terugweg laat anders een
  // afrondingsrestje achter, en dan lijkt een onaangeraakte knop gedraaid).
  if (u <= 0) return a;
  if (u >= 1) return b;
  switch (entry.rule) {
    case 'snap': return u < 0.5 ? a : b;
    case 'ordinal': case 'step': {
      const na = Number(a), nb = Number(b);
      return Math.round(na + (nb - na) * u);
    }
    case 'taper': {
      const na = Number(a), nb = Number(b);
      if (c.kind !== 'knob' && c.kind !== 'slider') return na + (nb - na) * u;
      const r = { id: c.id, unit: 'unit' in c ? c.unit : undefined, min: c.min, max: c.max, taper: 'taper' in c ? c.taper : undefined };
      const pa = toTaper(na, r), pb = toTaper(nb, r);
      return fromTaper(pa + (pb - pa) * u, r);
    }
  }
}

// ── descriptor ──────────────────────────────────────────────────────────

export function morphDescriptor(p: ModularProject, aId: string, bId: string): MorphDescriptor {
  const A = p.patches.find((x) => x.id === aId), B = p.patches.find((x) => x.id === bId);
  if (!A || !B) throw new RecipeError('Patch A of B bestaat niet.');
  if (A.id === B.id) throw new RecipeError('A en B zijn dezelfde patch.');
  if (!sameSet(A.rackIds, B.rackIds)) throw new RecipeError('A en B moeten op hetzelfde rack liggen (eerst racks samenvoegen via Optimaliseer).');
  if (A.voiceCount !== B.voiceCount) throw new RecipeError(`A en B hebben een ander stemmental (${A.voiceCount} ↔ ${B.voiceCount}).`);
  const warnings: string[] = [];
  const mods = new Map(p.modules.map((m) => [m.id, m]));
  const types = p.moduleTypes;

  // 1. Kabels: vereniging, per sink-ingang de voeders van A en B.
  const byKey = new Map<string, { conn: PatchConnection; inA: boolean; inB: boolean }>();
  for (const c of A.connections) byKey.set(keyOf(c), { conn: c, inA: true, inB: false });
  for (const c of B.connections) {
    const e = byKey.get(keyOf(c));
    if (e) e.inB = true; else byKey.set(keyOf(c), { conn: c, inA: false, inB: true });
  }
  const feeders = new Map<string, { a: string[]; b: string[]; all: PatchConnection[] }>();   // sink → voeders (from-keys)
  for (const { conn, inA, inB } of byKey.values()) {
    const s = sinkOf(conn);
    if (!feeders.has(s)) feeders.set(s, { a: [], b: [], all: [] });
    const f = feeders.get(s)!;
    const from = `${conn.from.moduleId}.${conn.from.portId}`;
    if (inA) f.a.push(from);
    if (inB) f.b.push(from);
    f.all.push(conn);
  }
  const inputsOf = (moduleId: string) => [...feeders.keys()].filter((s) => s.startsWith(moduleId + '.'));

  // 2. Vanaf de sinks terug. Start: OUT-modules; zonder OUT elke module
  //    zonder uitgaande kabel.
  const outgoing = new Set([...byKey.values()].map((e) => e.conn.from.moduleId));
  const rackModuleIds = new Set(p.racks.filter((r) => A.rackIds.includes(r.id)).flatMap((r) => r.slots.map((s) => s.moduleId)));
  let starts = [...rackModuleIds].filter((id) => mods.get(id)?.typeId === 'tp_mmb_out');
  if (!starts.length) starts = [...rackModuleIds].filter((id) => !outgoing.has(id) && inputsOf(id).length > 0);
  const visited = new Set<string>();
  const queue = [...starts];
  const weightedSinks = new Set<string>();
  while (queue.length) {
    const id = queue.shift()!;
    if (visited.has(id)) continue;
    visited.add(id);
    for (const sink of inputsOf(id)) {
      const f = feeders.get(sink)!;
      const diverges = !sameSet(f.a, f.b);
      if (diverges) weightedSinks.add(sink);
      for (const c of f.all) {
        const inA = f.a.includes(`${c.from.moduleId}.${c.from.portId}`);
        const inB = f.b.includes(`${c.from.moduleId}.${c.from.portId}`);
        // Door gemeenschappelijke voeders naar boven; door afwijkende niet.
        if (inA && inB) queue.push(c.from.moduleId);
      }
    }
  }

  // Hoorbaar per patch: modules waarvan een pad (in díe patch) naar een
  // sink loopt. Een kabel die maar in één patch ligt mag alleen vol
  // draaien als zijn doelmodule in de andere patch niet hoorbaar is; anders
  // verandert hij de klank van een module die de andere kant ook gebruikt
  // (en bij een andere volgorde ontstaat een lus).
  const audible = (P: Patch): Set<string> => {
    const seen = new Set<string>(starts);
    const q = [...starts];
    while (q.length) {
      const id = q.shift()!;
      for (const c of P.connections) if (c.to.moduleId === id && !seen.has(c.from.moduleId)) { seen.add(c.from.moduleId); q.push(c.from.moduleId); }
    }
    return seen;
  };
  const audA = audible(A), audB = audible(B);

  const common: PatchConnection[] = [], weighted: MorphCable[] = [], full: PatchConnection[] = [];
  const snapOf = (conn: PatchConnection) => {
    const port = resolvePorts(mods.get(conn.to.moduleId)!, types).find((q) => q.id === conn.to.portId);
    return port?.signalType === 'gate' || port?.signalType === 'trigger';
  };
  for (const { conn, inA, inB } of byKey.values()) {
    if (inA && inB) { common.push(conn); continue; }
    const other = inA ? audB : audA;
    if (weightedSinks.has(sinkOf(conn)) || other.has(conn.to.moduleId)) {
      weighted.push({ connection: conn, side: inA ? 'a' : 'b', snap: snapOf(conn) });
    } else {
      full.push(conn);
    }
  }

  // Lussen die alleen in de vereniging bestaan (zelfde modules, andere
  // volgorde): sterk samenhangende componenten van de verenigingsgraaf die
  // in A alleen en in B alleen geen lus zijn. Hun eenzijdige kabels worden
  // exclusief gewogen.
  const edgesOf = (conns: PatchConnection[]) => conns.map((c) => [c.from.moduleId, c.to.moduleId] as const);
  const unionEdges = edgesOf([...byKey.values()].map((e) => e.conn));
  const sccA = cyclicNodes(edgesOf(A.connections)), sccB = cyclicNodes(edgesOf(B.connections));
  const comp = sccIndex(unionEdges);
  let loops = 0;
  for (const w of weighted) {
    const { from, to } = w.connection;
    const ci = comp.get(from.moduleId);
    if (ci === undefined || ci !== comp.get(to.moduleId)) continue;
    if (sccA.has(from.moduleId) && sccA.has(to.moduleId) && w.side === 'a') continue;   // lus bestond al in A
    if (sccB.has(from.moduleId) && sccB.has(to.moduleId) && w.side === 'b') continue;
    w.exclusive = true; loops++;
  }
  if (loops) warnings.push(`A en B gebruiken dezelfde modules in een andere volgorde: ${loops} kabel${loops === 1 ? '' : 's'} wisselen exclusief (geen lus, midden = overgang).`);
  if (!weighted.length && !full.length) warnings.push('A en B hebben dezelfde kabels; alleen knopstanden morphen.');

  // 3. Controls die verschillen.
  const controls: MorphControl[] = [];
  for (const id of rackModuleIds) {
    const m = mods.get(id); if (!m) continue;
    if (m.typeId === MORPH_TYPE) continue;   // de schuif zelf morpht niet mee
    const ca = A.controlState[id] ?? {}, cb = B.controlState[id] ?? {};
    for (const c of resolveControls(m, types)) {
      // Niet opgeslagen = de standaardwaarde. Anders slaat de morph een knop
      // over die maar in één patch is aangeraakt, en blijft hij op elke stand
      // de waarde van A houden — ook op 100 %.
      const va = ca[c.id] ?? defaultOf(c), vb = cb[c.id] ?? defaultOf(c);
      if (va === undefined || vb === undefined || JSON.stringify(va) === JSON.stringify(vb)) continue;
      const rule = ruleFor(c);
      if (!rule) continue;
      controls.push({ moduleId: id, controlId: c.id, a: va, b: vb, rule });
    }
  }
  return { a: A.id, b: B.id, rackIds: A.rackIds, voiceCount: A.voiceCount, common, weighted, full, controls, warnings };
}

// ── fusie op stand t ────────────────────────────────────────────────────

/** Gewicht van een gewogen kabel op stand t. */
export function cableWeight(c: MorphCable, t: number): number {
  const u = Math.max(0, Math.min(1, t));
  if (c.snap) return (u < 0.5) === (c.side === 'a') ? 1 : 0;
  if (c.exclusive) return c.side === 'a' ? Math.max(0, 1 - 2 * u) : Math.max(0, 2 * u - 1);
  return c.side === 'a' ? 1 - u : u;
}

/** Gewicht van een kabel uit zijn code alleen (zonder descriptor). */
export function codeWeight(code: MorphCode, t: number): number {
  const u = Math.max(0, Math.min(1, t));
  const a = code[0] === 'a';
  if (code[1] === 's') return (u < 0.5) === a ? 1 : 0;
  if (code[1] === 'x') return a ? Math.max(0, 1 - 2 * u) : Math.max(0, 2 * u - 1);
  return a ? 1 - u : u;
}

/** Waarde van een knop uit zijn tabel op stand t; gelijk aan `tableLerp` en
 *  `tableStep` in de firmware (mb/runtime/Morph.h). */
export function tableValue(e: MorphTableEntry, t: number): ControlValue {
  const n = e.v.length, u = Math.max(0, Math.min(1, t));
  if (n === 0) return 0;
  if (n === 1) return e.v[0]!;
  if (e.s) return e.v[Math.max(0, Math.min(n - 1, Math.floor(u * (n - 1) + 0.5)))]!;
  const x = u * (n - 1), i = Math.floor(x);
  if (i >= n - 1) return e.v[n - 1]!;
  const a = Number(e.v[i]), b = Number(e.v[i + 1]);
  return a + (b - a) * (x - i);
}

/** De code waarmee een gewogen kabel de firmware in gaat (zelfde regels als
 *  `cableWeight`; in de kern: `mb::runtime::morph::weight`). */
export function morphCode(c: MorphCable): MorphCode {
  return `${c.side}${c.snap ? 's' : c.exclusive ? 'x' : ''}` as MorphCode;
}

/**
 * Wat bij de morph-patch zelf hoort en dus een schuifbeweging overleeft: de
 * MORPH-module, de kabels van en naar die module, en de keten die zijn
 * cv-ingang voedt (een LFO, een CvMath) voor zover A en B die modules niet
 * gebruiken. Een kabel die ook in A of B ligt hoort bij de fusie, niet hier.
 */
export function morphOwn(base: Partial<Patch> | undefined, A: Patch, B: Patch): { cables: PatchConnection[]; modules: Set<string> } {
  const moduleId = base?.morph?.module;
  const own: PatchConnection[] = [];
  const modules = new Set<string>();
  if (!moduleId || !base?.connections) return { cables: own, modules };
  const fused = new Set([...A.connections, ...B.connections].map(keyOf));
  const used = new Set([...A.connections, ...B.connections].flatMap((c) => [c.from.moduleId, c.to.moduleId]));
  modules.add(moduleId);
  const rest = base.connections.filter((c) => !fused.has(keyOf(c)));
  let grew = true;
  const taken = new Set<string>();
  while (grew) {
    grew = false;
    for (const c of rest) {
      if (taken.has(c.id)) continue;
      // Naar een eigen module (stroomopwaarts van de MORPH), of uit de MORPH zelf.
      if (!modules.has(c.to.moduleId) && c.from.moduleId !== moduleId) continue;
      taken.add(c.id); own.push(c); grew = true;
      if (modules.has(c.to.moduleId) && !used.has(c.from.moduleId)) modules.add(c.from.moduleId);
    }
  }
  return { cables: own.map((c) => { const { attenuation: _a, morph: _m, ...r } = c; void _a; void _m; return r as PatchConnection; }), modules };
}

/**
 * Loopt de sturing van de morph rond? De cv van de MORPH-module mag niet
 * afhangen van iets dat zelf mee morpht (een gewogen ingang of een gemorphte
 * knop): dan stuurt de morph zijn eigen bron. MIDI-IN telt niet mee; zijn
 * poorten (mod wheel, druk, bend) hangen niet van de patch af. Geeft de
 * modules terug die het probleem zijn (leeg = in orde).
 */
export function morphCycle(p: ModularProject, desc: MorphDescriptor, patch: Patch): string[] {
  const moduleId = patch.morph?.module;
  if (!moduleId) return [];
  const typeOf = new Map(p.modules.map((m) => [m.id, m.typeId]));
  const morphs = new Set<string>([...desc.controls.map((c) => c.moduleId), ...desc.weighted.map((w) => w.connection.to.moduleId)]);
  const bad: string[] = [];
  const seen = new Set<string>([moduleId]);
  const queue = [moduleId];
  while (queue.length) {
    const id = queue.shift()!;
    for (const c of patch.connections) {
      if (c.to.moduleId !== id || seen.has(c.from.moduleId)) continue;
      const from = c.from.moduleId;
      seen.add(from);
      if (typeOf.get(from) === 'tp_mmb_midiin') continue;
      if (morphs.has(from)) { bad.push(from); continue; }
      queue.push(from);
    }
  }
  return bad;
}

/**
 * De knoppen van de morph als tabellen voor de firmware (FW-MORPH-2): per
 * knop zijn waarden gelijk verdeeld over t = 0..1. Schakelaars, toggles en
 * knoppen met vaste stappen krijgen `step` (de dichtstbijzijnde waarde);
 * de rest interpoleert de firmware lineair tussen de punten. De taper zit
 * dus in de tabel en niet in de firmware. Knoppen met dezelfde tabel (de
 * stemmen van een poly-module) delen één regel.
 */
export type MorphTableEntry = NonNullable<NonNullable<Patch['morph']>['controls']>[number];
export const MORPH_TABLE_POINTS = 17;
export function morphTable(p: ModularProject, desc: MorphDescriptor): MorphTableEntry[] {
  const mods = new Map(p.modules.map((m) => [m.id, m]));
  const byKey = new Map<string, MorphTableEntry>();
  for (const e of desc.controls) {
    const m = mods.get(e.moduleId); if (!m) continue;
    const c = resolveControls(m, p.moduleTypes).find((x) => x.id === e.controlId); if (!c) continue;
    let v: ControlValue[];
    const step = e.rule !== 'taper';
    if (e.rule === 'snap') v = [e.a, e.b];
    else if (e.rule === 'taper') {
      v = Array.from({ length: MORPH_TABLE_POINTS }, (_, i) => {
        const x = morphControlValue(c, e, i / (MORPH_TABLE_POINTS - 1));
        return typeof x === 'number' ? Number(x.toPrecision(6)) : x;
      });
    } else {
      // Gehele stappen van A naar B: op elke stap precies één tabelwaarde,
      // dan is "de dichtstbijzijnde" hetzelfde als afronden in de editor.
      const na = Math.round(Number(e.a)), nb = Math.round(Number(e.b));
      const n = Math.min(Math.abs(nb - na), 128);
      v = Array.from({ length: n + 1 }, (_, i) => (n === 0 ? na : Math.round(na + (nb - na) * (i / n))));
    }
    if (!v.every((x) => typeof x === 'number' || typeof x === 'boolean')) continue;
    const key = JSON.stringify([e.controlId, step, v]);
    const hit = byKey.get(key);
    if (hit) hit.m.push(e.moduleId);
    else byKey.set(key, { m: [e.moduleId], c: e.controlId, v, ...(step ? { s: 1 as const } : {}) });
  }
  return [...byKey.values()];
}

// ── graafhulpjes ────────────────────────────────────────────────────────

/** Tarjan: knoop → index van zijn sterk samenhangende component. */
function sccIndex(edges: readonly (readonly [string, string])[]): Map<string, number> {
  const adj = new Map<string, string[]>();
  for (const [a, b] of edges) { if (!adj.has(a)) adj.set(a, []); adj.get(a)!.push(b); if (!adj.has(b)) adj.set(b, []); }
  const index = new Map<string, number>(), low = new Map<string, number>(), comp = new Map<string, number>();
  const stack: string[] = [], on = new Set<string>();
  let i = 0, c = 0;
  const visit = (v: string): void => {
    index.set(v, i); low.set(v, i); i++; stack.push(v); on.add(v);
    for (const w of adj.get(v)!) {
      if (!index.has(w)) { visit(w); low.set(v, Math.min(low.get(v)!, low.get(w)!)); }
      else if (on.has(w)) low.set(v, Math.min(low.get(v)!, index.get(w)!));
    }
    if (low.get(v) === index.get(v)) {
      let w: string;
      do { w = stack.pop()!; on.delete(w); comp.set(w, c); } while (w !== v);
      c++;
    }
  };
  for (const v of adj.keys()) if (!index.has(v)) visit(v);
  return comp;
}

/** Knopen die op een lus liggen (component > 1 knoop, of een eigen lus). */
function cyclicNodes(edges: readonly (readonly [string, string])[]): Set<string> {
  const comp = sccIndex(edges);
  const size = new Map<number, number>();
  for (const c of comp.values()) size.set(c, (size.get(c) ?? 0) + 1);
  const out = new Set<string>();
  for (const [v, c] of comp) if ((size.get(c) ?? 0) > 1) out.add(v);
  for (const [a, b] of edges) if (a === b) out.add(a);
  return out;
}

/**
 * M(A, B, t): kabels = gemeenschappelijk + vol + gewogen (met `attenuation`),
 * controls = A met de gemorphte waarden erover. `base` levert id, naam, map
 * en morph-veld; standaard een nieuwe morph-patch.
 */
export function morphPatch(p: ModularProject, desc: MorphDescriptor, t: number, base?: Partial<Patch>): Patch {
  const A = p.patches.find((x) => x.id === desc.a)!;
  const B = p.patches.find((x) => x.id === desc.b)!;
  const mods = new Map(p.modules.map((m) => [m.id, m]));
  const u = Math.max(0, Math.min(1, t));
  const plain = (c: PatchConnection): PatchConnection => { const { attenuation: _a, morph: _m, ...rest } = c; void _a; void _m; return rest as PatchConnection; };
  // Wat van de morph-patch zelf is (de MORPH-module en wat hem voedt) blijft.
  const own = morphOwn(base, A, B);
  const moduleId = base?.morph?.module;
  const connections: PatchConnection[] = [
    ...desc.common.map(plain),
    ...desc.full.map(plain),
    ...desc.weighted.map((w) => ({ ...plain(w.connection), attenuation: cableWeight(w, u), morph: morphCode(w) })),
    ...own.cables,
  ];
  const controlState: Patch['controlState'] = {};
  for (const [id, v] of Object.entries(A.controlState)) controlState[id] = { ...v };
  for (const [id, v] of Object.entries(B.controlState)) if (!controlState[id]) controlState[id] = { ...v };
  for (const e of desc.controls) {
    const m = mods.get(e.moduleId); if (!m) continue;
    const c = resolveControls(m, p.moduleTypes).find((x) => x.id === e.controlId); if (!c) continue;
    controlState[e.moduleId] = { ...(controlState[e.moduleId] ?? {}), [e.controlId]: morphControlValue(c, e, u) };
  }
  // Eigen modules houden hun knoppen; de knop van de MORPH-module is de schuif.
  for (const id of own.modules) if (base?.controlState?.[id]) controlState[id] = { ...base.controlState[id] };
  if (moduleId) controlState[moduleId] = { ...(controlState[moduleId] ?? {}), t0: u };
  // Data van modules (het Page 4-profiel van een CMI-stem) morpht mee;
  // zonder dit speelde de morph de ingebouwde klank (Marks melding).
  const moduleData = morphModuleData(A, B, u);
  return {
    ...(moduleData ? { moduleData } : {}),
    id: base?.id ?? `morph_${desc.a}_${desc.b}`,
    name: base?.name ?? `${A.name} ⇄ ${B.name}`,
    folder: base?.folder ?? A.folder,
    voiceCount: desc.voiceCount,
    rackIds: [...desc.rackIds],
    connections, controlState,
    envelopes: [], lfos: [],
    morph: { a: desc.a, b: desc.b, t: u, ...(moduleId ? { module: moduleId } : {}), controls: morphTable(p, desc), ...(base?.morph?.mod ? { mod: base.morph.mod } : {}) },
    ...(base?.programNumber !== undefined ? { programNumber: base.programNumber } : {}),
  };
}

/** CMI-profielen van A en B op stand t; een kant zonder profiel telt als
 *  de ingebouwde klank (koper), zoals de stem die dan ook speelt. */
export function morphModuleData(A: Patch, B: Patch, t: number): Patch['moduleData'] {
  const ids = new Set([...Object.keys(A.moduleData ?? {}), ...Object.keys(B.moduleData ?? {})]);
  if (ids.size === 0) return undefined;
  const out: NonNullable<Patch['moduleData']> = {};
  for (const id of ids) {
    // Een getekende golf (Draw-VCO) mengt niet: tot halverwege die van A, daarna die van B.
    const wave = (t < 0.5 ? A : B).moduleData?.[id]?.wave ?? A.moduleData?.[id]?.wave ?? B.moduleData?.[id]?.wave;
    const sa = A.moduleData?.[id]?.cmi, sb = B.moduleData?.[id]?.cmi;
    if (!sa && !sb) { if (wave) out[id] = { wave }; continue; }
    // De randen zijn precies A en B; een kant zonder profiel is de koperklank.
    if (sa === sb) { out[id] = { cmi: sa! }; continue; }
    if (t <= 0) { if (sa) out[id] = { cmi: sa }; continue; }
    if (t >= 1) { if (sb) out[id] = { cmi: sb }; continue; }
    const pa = decodeProfile(sa) ?? preset('brass'), pb = decodeProfile(sb) ?? preset('brass');
    out[id] = { cmi: encodeProfile(mixProfiles(pa, pb, t)) };
  }
  return out;
}

/**
 * A en B van een morph-patch, als ze er zijn en op hetzelfde rack liggen als
 * de morph zelf. Anders `null`: de morph is dan los (geëxporteerd, uit de
 * pool) en speelt uit wat hij zelf draagt.
 */
export function morphParents(p: ModularProject, patch: Patch): { A: Patch; B: Patch } | null {
  const A = p.patches.find((x) => x.id === patch.morph?.a), B = p.patches.find((x) => x.id === patch.morph?.b);
  if (!A || !B || !sameSet(A.rackIds, patch.rackIds) || !sameSet(B.rackIds, patch.rackIds)) return null;
  return { A, B };
}

/** Maak of ververs de morph-patch in het project op stand t. */
export function upsertMorph(p: ModularProject, aId: string, bId: string, t: number, patchId?: string): ModularProject {
  const desc = morphDescriptor(p, aId, bId);
  const existing = patchId ? p.patches.find((x) => x.id === patchId) : p.patches.find((x) => x.morph?.a === aId && x.morph?.b === bId);
  // Een bestaande morph op een ander rack dan A en B is niet opnieuw te
  // mengen: de fusie zou zijn kabels vervangen door die van een ander rack.
  if (existing && !sameSet(existing.rackIds, desc.rackIds)) throw new RecipeError('Deze morph staat op een ander rack dan A en B.');
  const next = morphPatch(p, desc, t, existing);
  return {
    ...p,
    patches: existing ? p.patches.map((x) => (x.id === existing.id ? next : x)) : [...p.patches, next],
  };
}

/** Korte samenvatting voor de UI. */
export function describeMorph(p: ModularProject, desc: MorphDescriptor): string {
  const n = (id: string) => p.patches.find((x) => x.id === id)?.name ?? id;
  return `${n(desc.a)} ⇄ ${n(desc.b)}: ${desc.weighted.length} gewogen kabel${desc.weighted.length === 1 ? '' : 's'}, ` +
    `${desc.full.length} vol, ${desc.controls.length} knop${desc.controls.length === 1 ? '' : 'pen'}`;
}

/**
 * Dezelfde vraag als `morphCycle`, maar uit wat de morph-patch zelf draagt
 * (zijn tabellen en de codes op zijn kabels), zodat het ook zonder A en B
 * werkt. Met `extra` erbij: zou deze kabel een lus maken?
 */
export function morphLoop(p: ModularProject, patch: Patch, extra?: PatchConnection): string[] {
  const moduleId = patch.morph?.module;
  if (!moduleId) return [];
  const typeOf = new Map(p.modules.map((m) => [m.id, m.typeId]));
  const base = (id: string): string => id.replace(/#v\d+$/, '');
  const morphs = new Set<string>();
  for (const e of patch.morph?.controls ?? []) for (const id of e.m) morphs.add(base(id));
  for (const c of patch.connections) if (c.morph) morphs.add(c.to.moduleId);
  const cables = extra ? [...patch.connections, extra] : patch.connections;
  const bad: string[] = [];
  const seen = new Set<string>([moduleId]);
  const queue = [moduleId];
  while (queue.length) {
    const id = queue.shift()!;
    for (const c of cables) {
      if (c.to.moduleId !== id || seen.has(c.from.moduleId)) continue;
      const from = c.from.moduleId;
      seen.add(from);
      if (typeOf.get(from) === 'tp_mmb_midiin') continue;
      if (morphs.has(from)) { bad.push(from); continue; }
      queue.push(from);
    }
  }
  return bad;
}

/**
 * Mag deze kabel erbij in een morph-patch? Geeft de reden terug als hij de
 * morph zijn eigen bron laat sturen (een lus), anders `null`. Een lus die er
 * al lag wordt niet opnieuw geweigerd; alleen wat deze kabel toevoegt.
 */
export function morphCableRefusal(p: ModularProject, patch: Patch, conn: PatchConnection): string | null {
  if (!patch.morph?.module) return null;
  const before = new Set(morphLoop(p, patch));
  const added = morphLoop(p, patch, conn).filter((id) => !before.has(id));
  if (added.length === 0) return null;
  const names = added.map((id) => p.modules.find((m) => m.id === id)?.name ?? id).join(', ');
  return `Deze kabel maakt een lus: ${names} morpht zelf mee en kan de morph dus niet sturen. Kies een bron die buiten de morph blijft (MIDI-IN, een eigen LFO of envelope).`;
}

/**
 * Een morph die bewaard is voordat hij zijn tabellen droeg (voor 2026-12-28)
 * krijgt ze bij het laden, als A en B er nog zijn. Zo is hij meteen
 * zelfstandig: exporteren of voorstellen werkt zonder eerst te schuiven.
 */
export function fillMorphTables(p: ModularProject): ModularProject {
  let out = p;
  for (const patch of p.patches) {
    if (!patch.morph || patch.morph.controls) continue;
    if (!morphParents(out, patch)) continue;
    try { out = upsertMorph(out, patch.morph.a, patch.morph.b, patch.morph.t, patch.id); } catch { /* laat hem zoals hij is */ }
  }
  return out;
}
