// linkOpen: wat een link naar de editor naast `?patch=<slug>` mag vragen.
//
//   &midi=<url>                  een .mid die klaarstaat in de MIDI-speler
//   &auto=<url>                  de .auto.json (knopbewegingen) van die .mid
//   &set=module.control=waarde   een knop anders dan in de patch (herhaalbaar)
//   &bank=NN=bestand.mmbs        een andere samplebank op bank-knop NN
//   &bank=bestand.mmbs           idem, op de bank-knop van de sampler(s) in de patch
//   ?song=<url>                  een songbestand (.mmbsong.zip) dat klaarstaat in ≣ Sporen
//
// `set` en `bank` schrijven zoals --set en --bank van de bounce
// (tools/mmb-wasm/bounce.mts): `module` is een module-id, een typeId, een
// typeId zonder `tp_mmb_`, of de naam van de module. Ze gelden alleen samen
// met `patch=`: een link verandert nooit de patch die je zelf open had.
// Afspelen start niet vanzelf: een browser laat pas geluid toe na een klik.

import { resolveControls, type ControlValue, type ModularProject, type Patch } from '../types';

export interface LinkRequest { midi: string | null; auto: string | null; sets: string[]; banks: string[]; song?: string | null }

export function parseLink(search: string): LinkRequest {
  const q = new URLSearchParams(search);
  return { midi: q.get('midi'), auto: q.get('auto'), sets: q.getAll('set'), banks: q.getAll('bank'), song: q.get('song') };
}
export const LINK_PARAMS = ['midi', 'auto', 'set', 'bank', 'song'] as const;
export function linkAsksSomething(l: LinkRequest): boolean {
  return Boolean(l.midi) || Boolean(l.song) || l.sets.length > 0 || l.banks.length > 0;
}

/** Types met een samplebank op hun `bank`-knop (delen één bank in de sim). */
const BANK_TYPES = ['tp_mmb_sampler', 'tp_mmb_tapestrip', 'tp_mmb_percuter'];

function modulesOf(project: ModularProject, patch: Patch): ModularProject['modules'] {
  const inRack = new Set(project.racks.filter((r) => patch.rackIds.includes(r.id)).flatMap((r) => r.slots.map((s) => s.moduleId)));
  return project.modules.filter((m) => inRack.has(m.id));
}

export interface LinkWrite { moduleId: string; controlId: string; value: ControlValue }
export interface LinkPlan { writes: LinkWrite[]; simBanks: Record<string, string>; errors: string[] }

/** Puur: wat `set` en `bank` in deze patch gaan schrijven, en wat niet lukt. */
export function planLink(project: ModularProject, patch: Patch, l: LinkRequest, bankFiles?: readonly string[]): LinkPlan {
  const mods = modulesOf(project, patch);
  const plan: LinkPlan = { writes: [], simBanks: {}, errors: [] };
  for (const s of l.sets) {
    const m = /^([^.=]+)\.([^.=]+)=(.+)$/.exec(s.trim());
    if (!m) { plan.errors.push(`set "${s}": verwacht module.control=waarde`); continue; }
    const [, who, ctl, raw] = m as unknown as [string, string, string, string];
    if (raw !== 'true' && raw !== 'false' && !Number.isFinite(Number(raw))) { plan.errors.push(`set "${s}": "${raw}" is geen getal, true of false`); continue; }
    const value: ControlValue = raw === 'true' ? true : raw === 'false' ? false : Number(raw);
    const hits = mods.filter((x) => x.id === who || x.typeId === who || x.typeId === `tp_mmb_${who}` || x.name === who);
    if (!hits.length) { plan.errors.push(`set "${s}": geen module "${who}" in de patch`); continue; }
    const known = hits.filter((h) => resolveControls(h, project.moduleTypes).some((c) => c.id === ctl));
    if (!known.length) { plan.errors.push(`set "${s}": "${who}" heeft geen knop "${ctl}"`); continue; }
    for (const h of known) plan.writes.push({ moduleId: h.id, controlId: ctl, value });
  }
  for (const b of l.banks) {
    const m = /^(?:(\d{1,2})=)?([^=\/\\]+)$/.exec(b.trim());
    if (!m) { plan.errors.push(`bank "${b}": verwacht NN=bestand of bestand`); continue; }
    const file = m[2] as string;
    if (bankFiles && !bankFiles.includes(file)) { plan.errors.push(`bank "${b}": ${file} staat niet op de server`); continue; }
    const after = (id: string): ControlValue | undefined => [...plan.writes].reverse().find((w) => w.moduleId === id && w.controlId === 'bank')?.value
      ?? patch.controlState[id]?.bank;
    const nns = m[1] !== undefined ? [Number(m[1])]
      : [...new Set(mods.filter((x) => BANK_TYPES.includes(x.typeId)).map((x) => Math.round(Number(after(x.id) ?? 0))))];
    if (!nns.length) { plan.errors.push(`bank "${b}": geen sampler in de patch`); continue; }
    for (const nn of nns) plan.simBanks[String(nn)] = file;
  }
  return plan;
}

export interface LinkMidi { bytes: Uint8Array; name: string; auto: Uint8Array | null }
const MAX_BYTES = 4 * 1024 * 1024;

function httpUrl(raw: string, what: string): URL {
  let u: URL;
  try { u = new URL(raw, typeof location !== 'undefined' ? location.href : undefined); } catch { throw new Error(`${what}: geen geldig adres`); }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error(`${what}: alleen http(s)`);
  return u;
}
/** De inhoud van een antwoord, met voortgang. Is de lengte bekend, dan gaat
 *  alles in één keer op zijn plek; anders zou het bestand twee keer in het
 *  geheugen staan, en dat telt op een telefoon. */
async function readBody(r: Response, max: number, onProgress?: (got: number, total: number | null) => void): Promise<Uint8Array | null> {
  const len = Number(r.headers.get('Content-Length') ?? 0) || null;
  if (len !== null && len > max) return null;
  if (!onProgress || !r.body) { const all = new Uint8Array(await r.arrayBuffer()); return all.length > max ? null : all; }
  onProgress(0, len);
  let buf = new Uint8Array(len ?? 1024 * 1024), got = 0;
  const reader = r.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (got + value.length > max) { void reader.cancel(); return null; }
    if (got + value.length > buf.length) { const big = new Uint8Array(Math.max(buf.length * 2, got + value.length)); big.set(buf.subarray(0, got)); buf = big; }
    buf.set(value, got); got += value.length;
    onProgress(got, len !== null && got <= len ? len : null);
  }
  return buf.subarray(0, got);
}
async function getBytes(u: URL, what: string, fetchImpl: typeof fetch, max = MAX_BYTES, onProgress?: (got: number, total: number | null) => void): Promise<Uint8Array> {
  let r: Response;
  try { r = await fetchImpl(u.toString(), { credentials: 'omit' }); }
  catch { throw new Error(`${what}: ${u.host} gaf geen antwoord of staat de editor niet toe (CORS)`); }
  if (!r.ok) throw new Error(`${what}: ${u.host} antwoordt ${r.status}`);
  let bytes: Uint8Array | null;
  try { bytes = await readBody(r, max, onProgress); }
  catch { throw new Error(`${what}: de verbinding met ${u.host} viel weg; herlaad de pagina om het opnieuw te proberen`); }
  if (!bytes) throw new Error(`${what}: groter dan ${Math.round(max / 1048576)} MB`);
  return bytes;
}

/** De .mid (en de .auto.json als de link die noemt) ophalen. */
export async function fetchLinkMidi(l: LinkRequest, fetchImpl: typeof fetch = fetch): Promise<LinkMidi | null> {
  if (!l.midi) return null;
  const u = httpUrl(l.midi, 'midi');
  const bytes = await getBytes(u, 'midi', fetchImpl);
  if (!(bytes[0] === 0x4D && bytes[1] === 0x54 && bytes[2] === 0x68 && bytes[3] === 0x64)) throw new Error('midi: dit is geen .mid-bestand');
  const name = decodeURIComponent(u.pathname.split('/').pop() || 'link.mid');
  const auto = l.auto ? await getBytes(httpUrl(l.auto, 'auto'), 'auto', fetchImpl) : null;
  return { bytes, name, auto };
}

/** Het songbestand uit de link ophalen (een .mmbsong.zip, hooguit 200 MB). */
export async function fetchLinkSong(l: LinkRequest, fetchImpl: typeof fetch = fetch, onProgress?: (got: number, total: number | null) => void): Promise<{ bytes: Uint8Array; name: string } | null> {
  if (!l.song) return null;
  const u = httpUrl(l.song, 'song');
  const bytes = await getBytes(u, 'song', fetchImpl, 200 * 1024 * 1024, onProgress);
  if (!(bytes[0] === 0x50 && bytes[1] === 0x4B)) throw new Error('song: dit is geen songbestand (.mmbsong.zip)');
  return { bytes, name: decodeURIComponent(u.pathname.split('/').pop() || 'song.mmbsong.zip') };
}

// Overdracht naar de MIDI-speler (SimulationPanel is altijd gemount, maar
// mag later luisteren dan de link binnenkomt).
let pending: LinkMidi | null = null;
const listeners = new Set<(m: LinkMidi) => void>();
export function offerLinkMidi(m: LinkMidi): void {
  if (listeners.size) for (const fn of listeners) fn(m); else pending = m;
}
export function onLinkMidi(fn: (m: LinkMidi) => void): () => void {
  listeners.add(fn);
  if (pending) { const m = pending; pending = null; fn(m); }
  return () => { listeners.delete(fn); };
}
