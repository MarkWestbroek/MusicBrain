// Samplebank vanzelf in de simulator (ED-SIM-BANK) — de bank die een
// SAMPLER-module met zijn Bank-knop (NN, 0–63) aanwijst wordt van de server
// gehaald (public/banks/, zie banks/index.json) en in de sampler-wasm gezet.
// Niemand hoeft meer via 🎹 Multisample een bestand van schijf te kiezen.
//
// Welk bestand hoort bij NN? In deze volgorde:
//   1. Teensy verbonden en de SD-kaart meldt een naam voor NN
//      (status.sdBankNames[NN]) → de serverbank met dezelfde naam;
//   2. een keuze die je in de simulatie maakte (onthouden per NN);
//   3. wat de patch zelf vraagt (`patch.simBanks[NN]`, bv. een Mellotron-seed);
//   4. de standaardindeling in banks/index.json.
// Een patch die via een link is geopend slaat 2 over (`fromLink`): wie zo'n
// link volgt hoort de bank van de patch, niet een keuze van eerder. Kies je
// daarna in die patch zelf een bank, dan telt je keuze weer.
// De sampler-wasm heeft één bank voor alle instanties (WasmModule.setBlob
// per type), dus de laatst gevraagde bank wint.

import { WasmModule } from '../runtime';
import { parseBank } from '../sampleBank';

const TYPE_ID = 'tp_mmb_sampler';
const PICK_KEY = 'mmb.sim.bankPick.v1';
const LINK_KEY = 'mmb.sim.bankFromLink.v1';

/** name = de naam in de kop (daarop koppelen aan de SD-kaart); title = nette weergavenaam als die afwijkt. */
export interface BankIndexEntry { file: string; name: string; title?: string; size: number }
/** Naam om te tonen: de titel uit index.json, anders de kop. */
export const bankLabel = (f: BankIndexEntry): string => f.title ?? f.name;
export interface BankIndex { files: BankIndexEntry[]; defaults: Record<string, string> }

const base = (): string => ((import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/').replace(/\/?$/, '/');

/** URL van een bankbestand op de server (ook voor Page 4: UIT SAMPLE). */
export function bankFileUrl(file: string): string { return `${base()}banks/${encodeURIComponent(file)}`; }

let indexP: Promise<BankIndex> | null = null;
let indexCache: BankIndex | null = null;
export function loadBankIndex(): Promise<BankIndex> {
  indexP ??= fetch(`${base()}banks/index.json`, { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() as Promise<BankIndex> : { files: [], defaults: {} }))
    .catch(() => ({ files: [], defaults: {} }))
    .then((ix) => { indexCache = ix; emit(); return ix; });
  return indexP;
}

// ── wie luistert (paneel-display) ────────────────────────────────────────
const listeners = new Set<() => void>();
let version = 0;
function emit(): void { version++; for (const l of listeners) l(); }
/** Voor useSyncExternalStore: verandert als de index of de geladen bank verandert. */
export function subscribeBanks(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; }
export function banksVersion(): number { return version; }

// ── in een plugin: de bank die de plugin zelf laadde (plugin-ui/main.tsx) ──
/** Wat de plugin meldt (MmbPluginBase.h, bankVar): daar is geen Teensy en geen server. */
/** note: de bank wijkt af van het nummer (bewaard bestand, of dat ontbreekt); MmbPluginBase.h. */
export interface HostBank { name: string; error: string; own: boolean; knob: number; note?: string; loading?: boolean }
let host: HostBank | null = null;
export function setHostBank(b: HostBank | null): void { host = b; emit(); }
export function hostBank(): HostBank | null { return host; }
/** De banken met naam volgens de plugin zelf (bankmap + index.json), voor de bankkiezer. */
let hostList: { n: number; name: string }[] | null = null;
export function setHostBankList(list: { n: number; name: string }[] | null): void { hostList = list; emit(); }
export function hostBankList(): { n: number; name: string }[] | null { return hostList; }

/** Naam van de serverbank die de sim voor bank-knop NN gebruikt (of zou gebruiken). */
export function simBankName(nn: number): string | null {
  if (loaded && loaded.nn === nn) return loaded.name;
  if (!indexCache) { void loadBankIndex(); return null; }
  const r = resolveBank(indexCache, nn, undefined, lastAsk?.nn === nn ? lastAsk.hint : undefined, lastAsk?.usePick ?? true);
  const f = r ? indexCache.files.find((x) => x.file === r.file) : undefined;
  return r ? (f ? bankLabel(f) : r.file) : null;
}

export function userPicks(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(PICK_KEY) ?? '{}') as Record<string, string>; } catch { return {}; }
}
export function setUserPick(nn: number, file: string | null): void {
  const m = userPicks();
  if (file) m[String(nn)] = file; else delete m[String(nn)];
  try { localStorage.setItem(PICK_KEY, JSON.stringify(m)); } catch { /* geen opslag */ }
  emit();
}

/** Patches die via een link zijn geopend (blijft bewaard: na herladen geldt het nog). */
function linkPatches(): string[] {
  try { const v: unknown = JSON.parse(localStorage.getItem(LINK_KEY) ?? '[]'); return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []; } catch { return []; }
}
export function isFromLink(patchId: string): boolean { return linkPatches().includes(patchId); }
export function setFromLink(patchId: string, on: boolean): void {
  const rest = linkPatches().filter((x) => x !== patchId);
  try { localStorage.setItem(LINK_KEY, JSON.stringify((on ? [...rest, patchId] : rest).slice(-200))); } catch { /* geen opslag */ }
  emit();
}

export type BankSource = 'teensy' | 'keuze' | 'patch' | 'standaard';

/** Welk serverbestand hoort bij bank NN (zonder te laden). `hint` is wat de
 *  patch zelf vraagt (`patch.simBanks[NN]`); `usePick` false = de onthouden
 *  keuze overslaan. */
export function resolveBank(index: BankIndex, nn: number, sdNames?: (string | undefined)[], hint?: string, usePick = true): { file: string; source: BankSource } | null {
  const sd = sdNames?.[nn]?.trim();
  if (sd) {
    // Meerdere serverbanken met dezelfde naam (beide vleugels heten
    // "Grand Piano")? Dan wint de bank die in de vaste nummering op NN staat.
    const hits = index.files.filter((f) => f.name.trim().toLowerCase() === sd.toLowerCase());
    const hit = hits.find((f) => f.file === index.defaults[String(nn)]) ?? hits[0];
    if (hit) return { file: hit.file, source: 'teensy' };
  }
  const pick = usePick ? userPicks()[String(nn)] : undefined;
  if (pick && index.files.some((f) => f.file === pick)) return { file: pick, source: 'keuze' };
  if (hint && index.files.some((f) => f.file === hint)) return { file: hint, source: 'patch' };
  const def = index.defaults[String(nn)];
  return def ? { file: def, source: 'standaard' } : null;
}

export interface LoadedBank { nn: number; file: string; name: string; source: BankSource; summary: string }
let loaded: LoadedBank | null = null;
let inflight: Promise<LoadedBank | null> | null = null;
let inflightKey = '';
let loadSeq = 0;
/** Wat het laatst gevraagd is, zodat het paneel dezelfde bank noemt. */
let lastAsk: { nn: number; hint?: string; usePick: boolean } | null = null;
export function currentBank(): LoadedBank | null { return loaded; }
/** Wordt bank NN nu van de server gehaald? Dan klinkt nog de vorige (paneel: "laden…"). */
export function simBankLoading(nn: number): boolean { return inflight !== null && inflightKey.startsWith(`${nn}:`); }

/** Zorg dat bank NN in de sampler-wasm staat; doet niets als hij er al staat. */
export async function ensureSamplerBank(nn: number, sdNames?: (string | undefined)[], force = false, hint?: string, usePick = true): Promise<LoadedBank | null> {
  const ask = { nn, hint, usePick };
  lastAsk = ask;
  const index = await loadBankIndex();
  // Intussen iets anders gevraagd? Dan is dat de bank die moet klinken.
  if (lastAsk !== ask) return inflight ?? loaded;
  const r = resolveBank(index, nn, sdNames, hint, usePick);
  if (!r) return null;
  const key = `${nn}:${r.file}`;
  if (!force && loaded && `${loaded.nn}:${loaded.file}` === key) { loadSeq++; inflight = null; inflightKey = ''; return loaded; }
  if (inflight && inflightKey === key) return inflight;
  inflightKey = key;
  const seq = ++loadSeq;
  inflight = (async () => {
    const res = await fetch(`${base()}banks/${encodeURIComponent(r.file)}`);
    if (!res.ok) throw new Error(`${r.file} niet op de server (${res.status})`);
    const { name, slots, zones } = parseBank(await res.arrayBuffer());
    // Een trage oudere bank mag de nieuwere niet overschrijven.
    if (seq !== loadSeq) return inflight ?? loaded;
    slots.forEach((s, i) => WasmModule.setBlob(TYPE_ID, i, s.data, s.rate, s.name ?? '', s.channels));
    WasmModule.setZones(TYPE_ID, zones);
    const entry = indexCache?.files.find((x) => x.file === r.file);
    loaded = { nn, file: r.file, name: entry?.title ?? (name || r.file), source: r.source, summary: `${slots.length} samples, ${zones.length} zones` };
    return loaded;
  })().finally(() => { if (seq === loadSeq) { inflight = null; inflightKey = ''; } emit(); });
  emit();
  return inflight;
}
