// Bounce: een patch + noten offline naar wav, zonder browser.
//
// Dezelfde onderdelen als de simulator van de editor:
//   - de wasm-modules uit editor/public/wasm
//   - de worklet-code zelf (editor/public/wasm/mmb-worklet.js), hier geladen
//     met een kleine namaak van AudioWorkletProcessor: resampling, voorsprong
//     en "laatste cv wint" zijn dus letterlijk dezelfde regels
//   - de graaf-uitvouwer sim/simGraph.ts (poly, stemmen van MIDI-In)
//   - de weg waarlangs de editor een pool-patch binnenhaalt (addPatchSnapshot
//     + patchcontrole), de bankparser, de CMI-tabellen en de .mid-lezer
// Zelf nagebouwd, uit sim/AudioEngine.ts: kabels optellen, één render-quantum
// vertraging op elke wasm→wasm-kabel, de mixers, OUT en master 0,7. Wie daar
// iets verandert, verandert het hier ook (bounce-vergelijk.mts meet het na).
// De afronding volgt Web Audio: 32-bits getallen, elke gain een eigen stap.
//
// Ook nagebouwd: het klavier-gemak (een module zonder gate-kabel speelt mee
// met de toetsen: toetsenstapel, stemkeuze, glide, hertrigger na 5 ms).
//
// De lyricbank van ZANG (.mmbl) en de USER-bank van de DX7 (.syx) staan in de
// browser en niet in de patch: geef ze als bestand mee (--lyric, --dx7-user).
// Niet: AUDIO IN, getekende golven.
//
// Aanroep (vanuit de repo-root), zie ook tools/mmb-wasm/README-bounce.md:
//   node tools/mmb-mcp/node_modules/tsx/dist/cli.mjs tools/mmb-wasm/bounce.mts \
//     --patch <slug | bestand.json | url | catalog:Label> --midi <in.mid> --out <uit.wav>

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { emptyModularProject, migrateProject, resolveControls, type ModularProject, type Patch, type ControlValue } from '../../editor/src/modular-mb/types';
import { planSimGraph, MIDIIN_TYPE } from '../../editor/src/modular-mb/sim/simGraph';
import { NoteStack, notePriorityOf, pickVoiceIndex, stealStrategyOf, type VoiceState } from '../../editor/src/modular-mb/sim/polySim';
import { WasmModule, type WasmZone } from '../../editor/src/modular-mb/runtime/audio/WasmModule';
import { rampLead } from '../../editor/src/modular-mb/sim/audioLatency';
import { tuneVolts, effectiveA4 } from '../../editor/src/modular-mb/sim/tuning';
import { seedInternals } from '../../editor/src/modular-mb/seedModules';
import { addPatchSnapshot } from '../../editor/src/modular-mb/sim/takeLibrary';
import { admitPatch } from '../../editor/src/modular-mb/patchIntake';
import { parseBank } from '../../editor/src/modular-mb/sampleBank';
import { parseLyricBank } from '../../editor/src/modular-mb/lyric/lyricBank';
import { DX7_USER_BANK, parseDx7Bank, dx7VoiceNames } from '../../editor/src/modular-mb/dx7Bank';
import { cmiTables } from '../../editor/src/modular-mb/cmiSync';
import { parseSmf } from '../../editor/src/take-player/smf';
import { PATCH_CATALOG } from '../../editor/src/modular-mb/patchCatalog';
import { contractControl, keyOf, parseAutomation, resolveTarget, type AutomationFile } from '../../editor/src/modular-mb/automation';
import { writePatchControl } from '../../editor/src/modular-mb/setPatchControl';
import { patchFrame } from '../../editor/src/modular-mb/recipe/morphMod';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const PUBLIC = join(ROOT, 'editor/public');
const WASM_DIR = join(PUBLIC, 'wasm');
const QUANTUM = 128;
const ARP_TYPE = 'tp_mmb_arp';
const MASTER = 0.7;
/** Zoveel later begint een glijdende gain (rampLead in sim/audioLatency.ts). */
const LOOKAHEAD_S = rampLead(undefined);
/** Zo lang glijden OUT en de mixerknoppen naar hun nieuwe stand (AudioEngine.updateControl). */
const RAMP_S = 0.02;
const SAMPLER_TYPES = ['tp_mmb_sampler', 'tp_mmb_tapestrip', 'tp_mmb_percuter'];
const DX7_TYPE = 'tp_mmb_dx7';
const ZANG_TYPE = 'tp_mmb_zang';
const POOL_API = 'https://musicbrain.nl/api/patches';

export interface MidiEvent { t: number; status: number; d1: number; d2: number }
/** Een knopbeweging: op `t` seconden komt `value` op deze modules te staan. */
export interface KnobMove { t: number; controlId: string; value: number | boolean; targets: string[] }
export interface BounceOptions {
  sampleRate: number;
  /** Lengte in seconden. Weggelaten: laatste gebeurtenis + `tail`. */
  seconds?: number;
  /** Uitklank na de laatste gebeurtenis (standaard 3 s). */
  tail?: number;
  events: MidiEvent[];
  /** Knopbewegingen (automationMoves). */
  moves?: KnobMove[];
  /** Hele quanta die de noten later komen (voor het vergelijken met de browser). */
  shiftQuanta?: number;
  /** Alleen voor het vergelijken: het klavier-gemak komt zoveel quanta na de MIDI aan. */
  keyShiftQuanta?: number;
  /** Alleen voor het vergelijken: quanta tussen gate-laag en de nieuwe aanslag (standaard 5 ms, naar boven afgerond). */
  retriggerQuanta?: number;
  /** Bankbestand uit editor/public/banks in plaats van wat de patch vraagt. */
  bankFile?: string;
  /** Lyricbanken van ZANG (.mmbl). Zonder `nn`: het banknummer dat de patch vraagt. */
  lyricBanks?: { file: string; nn?: number }[];
  /** De USER-bank van de DX7 (bank 8): een .syx met 32 voices. */
  dx7UserBank?: string;
}
export interface BounceResult { left: Float32Array; right: Float32Array; sampleRate: number; seconds: number; renderMs: number; warnings: string[]; assets: string[] }

// ── de worklet van de editor, zonder browser ──────────────────────────────

interface Proc {
  port: { onmessage: ((e: { data: unknown }) => void) | null; postMessage(m: unknown): void };
  process(inputs: Float32Array[][], outputs: Float32Array[][]): boolean;
}
type ProcCtor = new (o: { processorOptions: { wasm: WebAssembly.Module; inputs: string[]; outputs: string[] } }) => Proc;

/** De worklet-klasse van de editor laden; `sampleRate` is daar een globale. */
function loadProcessor(sampleRate: number, onCrash: (msg: string) => void): ProcCtor {
  const g = globalThis as Record<string, unknown>;
  let ctor: ProcCtor | null = null;
  g.sampleRate = sampleRate;
  g.AudioWorkletProcessor = class {
    port = { onmessage: null, postMessage(m: { t?: string; message?: string }): void { if (m?.t === 'crashed') onCrash(String(m.message)); } };
  };
  g.registerProcessor = (_name: string, c: ProcCtor): void => { ctor = c; };
  new Function(readFileSync(join(WASM_DIR, 'mmb-worklet.js'), 'utf8'))();
  if (!ctor) throw new Error('mmb-worklet.js registreerde geen processor');
  return ctor;
}

// ── wat een patch aan materiaal nodig heeft ───────────────────────────────

interface Blob { slot: number; data: Int16Array; rate: number; channels: number }
interface Assets { typeBlobs: Map<string, Blob[]>; zones: Map<string, WasmZone[]>; instanceBlobs: Map<string, Blob[]>; notes: string[]; warnings: string[] }

function loadAssets(project: ModularProject, patch: Patch, inRack: Set<string>, opts: Pick<BounceOptions, 'bankFile' | 'lyricBanks' | 'dx7UserBank'> = {}): Assets {
  const bankFile = opts.bankFile;
  const a: Assets = { typeBlobs: new Map(), zones: new Map(), instanceBlobs: new Map(), notes: [], warnings: [] };
  const types = new Set(project.modules.filter((m) => inRack.has(m.id)).map((m) => m.typeId));

  // Samplebank: dezelfde keuze als de simulator (sim/SamplerBankBar.tsx en
  // bankAutoLoad.resolveBank), zonder Teensy en zonder keuze in de browser.
  const sampler = project.modules.find((m) => SAMPLER_TYPES.includes(m.typeId)
    && patch.connections.some((c) => c.from.moduleId === m.id || c.to.moduleId === m.id));
  if (sampler) {
    const nn = Math.round(Number(patch.controlState[sampler.id]?.bank ?? 0));
    const index = JSON.parse(readFileSync(join(PUBLIC, 'banks/index.json'), 'utf8')) as { files: { file: string }[]; defaults: Record<string, string> };
    const hint = patch.simBanks?.[String(nn)];
    const has = (f: string | undefined): f is string => !!f && index.files.some((x) => x.file === f);
    const file = bankFile ?? (has(hint) ? hint : index.defaults[String(nn)]);
    const path = file ? join(PUBLIC, 'banks', file) : '';
    if (!file || !existsSync(path)) a.warnings.push(`samplebank ${nn}: ${file ?? 'geen bestand in banks/index.json'} niet gevonden; de sampler zwijgt`);
    else {
      const buf = readFileSync(path);
      const { slots, zones } = parseBank(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer);
      const blobs = slots.map((s, i) => ({ slot: i, data: s.data, rate: s.rate, channels: s.channels }));
      for (const t of SAMPLER_TYPES) { a.typeBlobs.set(t, blobs); a.zones.set(t, zones); }
      a.notes.push(`bank ${nn}: ${file} (${slots.length} samples, ${zones.length} zones)`);
    }
  }
  if (types.has(DX7_TYPE)) {
    const path = join(PUBLIC, 'dx7/roms.bin');
    if (!existsSync(path)) a.warnings.push('dx7/roms.bin ontbreekt (staat niet in git); de DX7 speelt zijn ingebouwde klank');
    else {
      const data = new Uint8Array(readFileSync(path));
      const blobs: Blob[] = [];
      for (let b = 0; b < 8; b++) {
        const out = new Int16Array(2048);
        new Uint8Array(out.buffer).set(data.subarray(b * 4096, (b + 1) * 4096));
        blobs.push({ slot: b, data: out, rate: 44100, channels: 1 });
      }
      a.typeBlobs.set(DX7_TYPE, blobs);
      a.notes.push('DX7: fabrieksbanken (roms.bin)');
    }
  }
  for (const c of cmiTables(project, patch)) a.instanceBlobs.set(c.id, [{ slot: 0, data: c.table, rate: 44100, channels: 1 }]);
  if (a.instanceBlobs.size) a.notes.push(`CMI: ${a.instanceBlobs.size} golftabel(len) uit het profiel in de patch`);
  // De USER-bank van de DX7: naast de fabrieksbanken, in slot 8.
  const dx7s = project.modules.filter((m) => m.typeId === DX7_TYPE && inRack.has(m.id));
  const wantsUser = dx7s.some((m) => Math.round(Number(patch.controlState[m.id]?.bank ?? 0)) === DX7_USER_BANK);
  if (opts.dx7UserBank) {
    if (!dx7s.length) a.warnings.push('--dx7-user: deze patch heeft geen DX7; de bank is niet gebruikt');
    else {
      const bank = parseDx7Bank(new Uint8Array(readFileSync(opts.dx7UserBank)));
      const out = new Int16Array(2048);
      new Uint8Array(out.buffer).set(bank);
      a.typeBlobs.set(DX7_TYPE, [...(a.typeBlobs.get(DX7_TYPE) ?? []), { slot: DX7_USER_BANK, data: out, rate: 44100, channels: 1 }]);
      a.notes.push(`DX7 USER-bank: ${basename(opts.dx7UserBank)} (${dx7VoiceNames(bank).slice(0, 4).map((n) => n.trim()).join(', ')}, …)`);
      if (!wantsUser) a.warnings.push(`de DX7 staat niet op de USER-bank (bank ${DX7_USER_BANK}); zet hem met --set dx7.bank=${DX7_USER_BANK}`);
    }
  } else if (wantsUser) a.warnings.push('DX7: de patch vraagt de USER-bank, maar die staat in de browser; geef hem mee met --dx7-user bestand.syx');

  // De lyricbanken van ZANG: per banknummer één blok, voor alle ZANG-modules.
  const zangs = project.modules.filter((m) => m.typeId === ZANG_TYPE && inRack.has(m.id));
  if (zangs.length || opts.lyricBanks?.length) {
    const asked = [...new Set(zangs.map((m) => clamp(Math.round(Number(patch.controlState[m.id]?.bank ?? 0)), 0, 15)))];
    const given = new Set<number>();
    const blobs: Blob[] = [];
    for (const lb of opts.lyricBanks ?? []) {
      if (!zangs.length) { a.warnings.push('--lyric: deze patch heeft geen ZANG; de bank is niet gebruikt'); break; }
      const buf = readFileSync(lb.file);
      let ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
      const parsed = parseLyricBank(ab);                       // gooit met uitleg bij een kapot bestand
      if (ab.byteLength & 1) ab = ab.slice(0, ab.byteLength - 1);
      const nn = clamp(Math.round(lb.nn ?? asked[0] ?? 0), 0, 15);
      given.add(nn);
      blobs.push({ slot: nn, data: new Int16Array(ab), rate: 22050, channels: 1 });
      a.notes.push(`lyricbank ${nn}: ${basename(lb.file)} ("${parsed.name}", ${parsed.syllables.length} lettergrepen: ${parsed.syllables.slice(0, 8).map((s) => s.text).join(' ')}${parsed.syllables.length > 8 ? ' …' : ''})`);
    }
    if (blobs.length) a.typeBlobs.set(ZANG_TYPE, blobs);
    const missing = asked.filter((nn) => !given.has(nn));
    if (missing.length) a.warnings.push(`ZANG: lyricbank ${missing.join(', ')} staat in de browser en zit niet in de patch; geef hem mee met --lyric bestand.mmbl (ZANG zwijgt nu)`);
  }
  return a;
}

// ── de graaf ──────────────────────────────────────────────────────────────

/** `delayed`: kabel tussen twee wasm-modules; de editor zet er een DelayNode
 *  van één quantum tussen (AudioEngine.wire). */
interface Feed { src: SimNode; out: number; gain: number; delayed: boolean }
interface WasmSim {
  kind: 'wasm'; id: string; typeId: string; proc: Proc; inputIds: string[]; outputIds: string[];
  feeds: Feed[][]; consts: number[]; cur: Float32Array[]; prev: Float32Array[]; inBufs: Float32Array[];
  inArg: Float32Array[][]; curArg: Float32Array[][]; prevArg: Float32Array[][]; cabled: Set<string>; channel: number; gateDriven: boolean;
}
interface MixerSim { kind: 'mixer'; id: string; feeds: Feed[][]; vol: Glide[]; pan: Glide[]; cur: Float32Array[] }
/** Een gain of pan die naar een nieuwe stand glijdt (Tone's rampTo). */
interface Glide {
  value: number;
  /** Geplande standen, en de glijbeweging die nu loopt. */
  ramps: { at: number; to: number }[]; now: { at: number; from: number; to: number } | null;
}
const glideOf = (value: number): Glide => ({ value, ramps: [], now: null });
const gliding = (g: Glide): boolean => g.ramps.length > 0 || g.now !== null;
interface OutSim { kind: 'out'; id: string; feeds: Feed[][]; level: Glide; normal: boolean; cur: Float32Array[] }
/** De stand op tijd `t`: recht van de stand van dat moment naar de nieuwe,
 *  in RAMP_S; een volgende beweging breekt de vorige af. */
function glideAt(g: Glide, t: number): number {
  const during = (at: number): number => {
    if (!g.now) return g.value;
    const x = (at - g.now.at) / RAMP_S;
    return x >= 1 ? g.now.to : g.now.from + (g.now.to - g.now.from) * Math.max(0, x);
  };
  while (g.ramps.length && g.ramps[0]!.at <= t) {
    const r = g.ramps.shift()!;
    g.now = { at: r.at, from: during(r.at), to: r.to };
  }
  const v = during(t);
  if (g.now && t >= g.now.at + RAMP_S) { g.value = g.now.to; g.now = null; }
  return v;
}
// Tone.Panner = StereoPannerNode met mono-ingang: equal power. Zo rondt
// Chrome af (nagemeten): de pan is een 32-bits getal, en de twee gains ook.
const panX = (pan: number): number => (Math.fround(pan) * 0.5 + 0.5) * (Math.PI / 2);
const panL = (pan: number): number => Math.fround(Math.cos(panX(pan)));
const panR = (pan: number): number => Math.fround(Math.sin(panX(pan)));
type SimNode = WasmSim | MixerSim | OutSim;

function knob(c: Record<string, ControlValue>, id: string, def: number): number {
  const v = c[id];
  return typeof v === 'number' ? v : typeof v === 'boolean' ? (v ? 1 : 0) : def;
}
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

export function bouncePatch(project: ModularProject, patch: Patch, opts: BounceOptions): BounceResult {
  const warnings: string[] = [];
  const Processor = loadProcessor(opts.sampleRate, (msg) => { if (warnings.length < 20) warnings.push(`wasm-crash (hersteld): ${msg}`); });
  const plan = planSimGraph(project, patch);
  const assets = loadAssets(project, patch, plan.inRack, opts);
  warnings.push(...assets.warnings);
  const compiled = new Map<string, WebAssembly.Module>();
  const nodes = new Map<string, SimNode>();
  const sigOf = new Map<string, string>();
  const buf = (): Float32Array => new Float32Array(QUANTUM);

  // 1. Een node per module (AudioEngine.build stap 2, makeNode).
  const miMod = project.modules.find((m) => m.typeId === MIDIIN_TYPE && plan.inRack.has(m.id));
  const a4 = knob((miMod ? patch.controlState[miMod.id] : undefined) ?? {}, 'a4', 440);
  const tuneV = tuneVolts(effectiveA4(null, a4));
  const pendingCtl: { n: WasmSim; ctrl: Record<string, ControlValue> }[] = [];
  for (const m of project.modules) {
    if (!plan.inRack.has(m.id)) continue;
    const t = project.moduleTypes.find((x) => x.id === m.typeId);
    if (!t) continue;
    for (const p of t.ports) sigOf.set(`${m.id}:${p.id}`, p.signalType);
    let ctrl = (patch.controlState[m.id] ?? {}) as Record<string, ControlValue>;
    const master = plan.followerOf.get(m.id);
    if (master) ctrl = { ...(patch.controlState[master] ?? {}), ...ctrl };
    if (t.simulatedBy) { warnings.push(`${t.id}: simulatedBy overgeslagen`); continue; }
    if (t.id === 'tp_mmb_mixer' || t.id === 'tp_mmb_mixer8' || t.id === 'tp_mmb_mixer16') {
      const ch = t.id === 'tp_mmb_mixer16' ? 16 : t.id === 'tp_mmb_mixer8' ? 8 : 4;
      const vol: Glide[] = [], pan: Glide[] = [];
      for (let i = 1; i <= ch; i++) {
        vol.push(glideOf(clamp(knob(ctrl, `vol${i}`, 0.8), 0, 1)));
        pan.push(glideOf(clamp(knob(ctrl, `pan${i}`, 0), -1, 1)));
      }
      nodes.set(m.id, { kind: 'mixer', id: m.id, feeds: vol.map(() => []), vol, pan, cur: [buf(), buf()] });
      continue;
    }
    if (t.id === 'tp_mmb_out') {
      nodes.set(m.id, { kind: 'out', id: m.id, feeds: [[], []], level: glideOf(clamp(knob(ctrl, 'level', 0.8), 0, 1)), normal: false, cur: [buf(), buf()] });
      continue;
    }
    if (!WasmModule.supports(t.id)) { warnings.push(`${t.id}: speelt niet in de simulator`); continue; }
    if (!existsSync(join(WASM_DIR, `${t.id}.wasm`))) { warnings.push(`${t.id}.wasm ontbreekt`); continue; }
    if (t.id === MIDIIN_TYPE) ctrl = { ...ctrl, voiceCount: plan.midiVoices };
    const inputIds = t.ports.filter((p) => p.direction === 'in').map((p) => p.id);
    const outputIds = t.ports.filter((p) => p.direction === 'out').map((p) => p.id);
    if (t.id === MIDIIN_TYPE) {
      const voicePorts = t.ports.filter((p) => p.direction === 'out' && p.eventKind === 'voice').map((p) => p.id);
      for (let k = 1; k <= plan.midiOuts; k++) for (const id of voicePorts) { outputIds.push(`${id}${k}`); sigOf.set(`${m.id}:${id}${k}`, sigOf.get(`${m.id}:${id}`) ?? 'cv'); }
    }
    const n: WasmSim = {
      kind: 'wasm', id: m.id, typeId: t.id, proc: null as unknown as Proc, inputIds, outputIds,
      feeds: inputIds.map(() => []), consts: inputIds.map(() => 0), cur: [], prev: [], inBufs: [], inArg: [], curArg: [], prevArg: [],
      cabled: new Set(), channel: clamp(Math.round(knob(ctrl, 'channel', 0)) || 1, 1, 16), gateDriven: false,
    };
    nodes.set(m.id, n);
    pendingCtl.push({ n, ctrl });
  }

  // 2. Kabels (AudioEngine.wire).
  const outIndex = (n: SimNode, port: string): number => {
    if (n.kind === 'wasm') { let i = n.outputIds.indexOf(port); if (i < 0) i = n.outputIds.indexOf(port === 'out' ? 'out_l' : 'out'); return i; }
    if (n.kind === 'mixer') return port === 'out_r' ? 1 : 0;
    return -1;
  };
  // Morph-patch: een ingang met een gewogen kabel telt zijn voeders op
  // (AudioEngine.wire, CvGraph::Sum), en de gewichten volgen de MORPH-module.
  const weightedSinks = new Set(plan.conns.filter((c) => c.attenuation !== undefined).map((c) => `${c.to.moduleId}:${c.to.portId}`));
  const morphFeeds = new Map<string, Feed[]>();   // kabel-id in de patch → zijn voeding(en), per stem
  for (const c of plan.conns) {
    const src = nodes.get(c.from.moduleId), dst = nodes.get(c.to.moduleId);
    if (!src || !dst) continue;
    if (!sigOf.has(`${c.from.moduleId}:${c.from.portId}`) || !sigOf.has(`${c.to.moduleId}:${c.to.portId}`)) continue;
    const out = outIndex(src, c.from.portId);
    if (out < 0) continue;
    let inp = -1;
    if (dst.kind === 'wasm') {
      const port = c.to.portId;
      if (sigOf.get(`${c.to.moduleId}:${port}`) !== 'audio' && dst.cabled.has(port) && !weightedSinks.has(`${c.to.moduleId}:${port}`)) {
        // Tweede kabel op een cv/gate-ingang: eigen worklet-ingang (addFeeder).
        let k = 2; while (dst.inputIds.includes(`${port}@${k}`)) k++;
        dst.inputIds.push(`${port}@${k}`); dst.feeds.push([]); dst.consts.push(0);
        inp = dst.inputIds.length - 1;
      } else {
        inp = dst.inputIds.indexOf(port);
        if (inp < 0) inp = dst.inputIds.indexOf(port === 'in' ? 'in_l' : 'in');
      }
      if (inp < 0) continue;
      dst.cabled.add(port);
      if (/^(gate|trig)(_\d+)?$/.test(port)) dst.gateDriven = true;
      if (src.kind === 'wasm' && src.typeId === MIDIIN_TYPE && /^pitch\d*$/.test(c.from.portId)) dst.consts[inp] += tuneV;
    } else if (dst.kind === 'out') {
      inp = c.to.portId === 'r' ? 1 : 0;
    } else {
      inp = /^in\d+$/.test(c.to.portId) ? Number(c.to.portId.slice(2)) - 1 : 0;
      if (!dst.feeds[inp]) inp = 0;
    }
    const gain = c.attenuation !== undefined ? clamp(c.attenuation, 0, 1) : 1;
    const feed: Feed = { src, out, gain, delayed: src.kind === 'wasm' && dst.kind === 'wasm' };
    dst.feeds[inp]!.push(feed);
    if (c.morph) { const base = c.id.replace(/#v\d+$/, ''); morphFeeds.set(base, [...(morphFeeds.get(base) ?? []), feed]); }
  }
  for (const n of nodes.values()) if (n.kind === 'out') n.normal = n.feeds[0]!.length > 0 && n.feeds[1]!.length === 0;

  // 3. De worklets aanmaken en hun beginstand sturen (WasmModule.syncState).
  for (const { n, ctrl } of pendingCtl) {
    if (!compiled.has(n.typeId)) compiled.set(n.typeId, new WebAssembly.Module(readFileSync(join(WASM_DIR, `${n.typeId}.wasm`))));
    n.proc = new Processor({ processorOptions: { wasm: compiled.get(n.typeId)!, inputs: n.inputIds, outputs: n.outputIds } });
    n.cur = n.outputIds.map(buf); n.prev = n.outputIds.map(buf); n.inBufs = n.inputIds.map(buf);
    n.inArg = n.inBufs.map((b) => [b]); n.curArg = n.cur.map((b) => [b]); n.prevArg = n.prev.map((b) => [b]);
    const post = (m: unknown): void => n.proc.port.onmessage?.({ data: m });
    for (const [id, v] of Object.entries(ctrl)) if (typeof v === 'number' || typeof v === 'boolean') post({ t: 'ctl', id, v: Number(v) });
    for (const id of n.cabled) post({ t: 'cabled', id, on: true });
    for (const b of assets.typeBlobs.get(n.typeId) ?? []) post({ t: 'blob', slot: b.slot, rate: b.rate, channels: b.channels, data: b.data });
    for (const b of assets.instanceBlobs.get(n.id) ?? []) post({ t: 'blob', slot: b.slot, rate: b.rate, channels: b.channels, data: b.data });
    const zones = assets.zones.get(n.typeId);
    if (zones) post({ t: 'zones', zones });
  }

  // 3b. Morph: de MORPH-module meldt zijn stand (mmb_telemetry), en daarmee
  // gaan per quantum de kabelgewichten en de gemorphte knoppen mee, uit wat
  // de patch zelf draagt (patchFrame). Zo doet de editor het ook, alleen
  // daar om de 25 ms en met een gain die in 20 ms glijdt.
  const morphNode = patch.morph?.module ? nodes.get(patch.morph.module) : undefined;
  let morphStand: number | null = null, morphApplied: number | null = null;
  const morphLive = Boolean(morphNode && morphNode.kind === 'wasm' && patchFrame(patch, 0));
  if (morphNode?.kind === 'wasm' && morphLive) {
    const port = morphNode.proc.port, pass = port.postMessage.bind(port);
    port.postMessage = (m: unknown): void => {
      const x = m as { t?: string; v?: number };
      if (x?.t === 'tele') morphStand = Number(x.v); else pass(m);
    };
  } else if (patch.morph && plan.conns.some((c) => c.to.moduleId === patch.morph!.module && c.to.portId === 'cv')) {
    warnings.push('morph: de patch draagt geen knoptabellen (bewaard vóór 2026-12-28); gerenderd op de stand van de schuif, zonder de sturing');
  }
  const applyMorph = (): void => {
    if (morphStand === null || morphStand === morphApplied) return;
    const t = clamp(morphStand, 0, 1), first = morphApplied === null;
    const prev = first ? patchFrame(patch, patch.morph!.t)! : patchFrame(patch, morphApplied!)!;
    const next = patchFrame(patch, t)!;
    morphApplied = morphStand;
    for (const [id, w] of next.weights) {
      if (prev.weights.get(id) === w) continue;
      for (const f of morphFeeds.get(id) ?? []) f.gain = w;
    }
    for (const [k, c] of next.controls) {
      if (JSON.stringify(prev.controls.get(k)?.value) === JSON.stringify(c.value)) continue;
      const n = nodes.get(c.moduleId);
      if (n?.kind === 'wasm') n.proc.port.onmessage?.({ data: { t: 'ctl', id: c.controlId, v: Number(c.value) } });
    }
  };

  // 4. Rekenvolgorde: kabels zonder vertraging bepalen wie eerst moet.
  const order: SimNode[] = [];
  const state = new Map<SimNode, number>();
  const visit = (n: SimNode): void => {
    const s = state.get(n) ?? 0;
    if (s === 2) return;
    if (s === 1) throw new Error('lus zonder vertraging (via een mixer): Web Audio dempt die; niet ondersteund');
    state.set(n, 1);
    for (const fs of n.feeds) for (const f of fs) if (!f.delayed) visit(f.src);
    state.set(n, 2);
    order.push(n);
  };
  for (const n of nodes.values()) visit(n);

  // 5. Renderen, per render-quantum van 128 frames.
  const events = [...opts.events].sort((a, b) => a.t - b.t);
  const moves = [...(opts.moves ?? [])].sort((a, b) => a.t - b.t);
  const lastT = Math.max(events.length ? events[events.length - 1]!.t : 0, moves.length ? moves[moves.length - 1]!.t : 0);
  const seconds = opts.seconds ?? lastT + (opts.tail ?? 3);
  const total = Math.ceil(seconds * opts.sampleRate / QUANTUM);
  const left = new Float32Array(total * QUANTUM), right = new Float32Array(total * QUANTUM);
  const shift = opts.shiftQuanta ?? 0;
  let ev = 0;
  const sum = (fs: Feed[], konst: number, into: Float32Array): void => {
    into.fill(konst);
    for (const f of fs) {
      const s = f.src.kind === 'wasm' && f.delayed ? f.src.prev[f.out]! : f.src.cur[f.out]!;
      // Web Audio rekent in 32-bits getallen: eerst de gain, dan optellen.
      // Een Float32Array rondt bij elke toekenning af, dus dat gaat hier
      // vanzelf zolang elke stap apart wordt weggeschreven.
      if (f.gain === 1) for (let k = 0; k < QUANTUM; k++) into[k]! += s[k]!;
      else { const g = Math.fround(f.gain); for (let k = 0; k < QUANTUM; k++) into[k]! += Math.fround(s[k]! * g); }
    }
  };
  const tmp = buf();
  const outs = [...nodes.values()].filter((n): n is OutSim => n.kind === 'out');
  const wasmNodes = [...nodes.values()].filter((n): n is WasmSim => n.kind === 'wasm');
  const midiTargets = [...nodes.values()].filter((n): n is WasmSim => n.kind === 'wasm' && (n.typeId === MIDIIN_TYPE || n.typeId === ARP_TYPE));
  if (events.length && !midiTargets.length) warnings.push('geen MIDI-In of ARP in de patch: de noten doen niets');

  // Het klavier-gemak van de editor (AudioEngine.noteOn/noteOff, wasmNoteOn):
  // een module zonder gate-kabel volgt de toetsen zelf.
  let miCtl: Record<string, ControlValue> = { ...((miMod ? patch.controlState[miMod.id] : undefined) ?? {}) };
  let steal = stealStrategyOf(0), glideMs = 0, priority = notePriorityOf(0), legato = false;
  const readMidiIn = (): void => {
    steal = stealStrategyOf(knob(miCtl, 'steal', 0));
    glideMs = Math.max(0, knob(miCtl, 'glide', 0));
    priority = notePriorityOf(knob(miCtl, 'priority', 0));
    legato = knob(miCtl, 'legato', 0) >= 0.5;
  };
  readMidiIn();
  const noteStack = new NoteStack();
  const voiceOf = new Map<string, VoiceState>();
  const glidePrimed = new Set<string>();
  const timers: { t: number; fn: () => void }[] = [];
  const quantumS = QUANTUM / opts.sampleRate;
  const keyShift = opts.keyShiftQuanta ?? 0;
  const retriggerS = opts.retriggerQuanta !== undefined ? opts.retriggerQuanta * quantumS - 1e-9 : 0.005;
  let age = 0;
  const setInput = (n: WasmSim, id: string, v: number, slew = 0): void => {
    if (!n.inputIds.includes(id)) return;
    n.proc.port.onmessage?.({ data: slew > 0 ? { t: 'in', id, v, slew } : { t: 'in', id, v } });
  };
  const gatePort = (n: WasmSim, sfx: string): string | null => (n.inputIds.includes(`gate${sfx}`) ? `gate${sfx}` : n.inputIds.includes(`trig${sfx}`) ? `trig${sfx}` : null);
  const velPort = (n: WasmSim, sfx: string): string | null => {
    for (const p of ['vel', 'velocity', 'strength', 'accent_cv', 'accent']) if (n.inputIds.includes(p + sfx)) return p + sfx;
    return null;
  };
  const free = [...nodes.values()].filter((n): n is WasmSim => n.kind === 'wasm' && !n.gateDriven && !plan.followerOf.has(n.id));
  const membersOf = (id: string): { master: string; members: string[] } => {
    if (!id.includes('#')) id = plan.cellMasterOf.get(id) ?? id;
    const master = plan.followerOf.get(id) ?? id;
    return { master, members: plan.groups.get(master) ?? [master] };
  };
  const driveOn = (midi: number, velocity: number, retrigger: boolean, now: number): void => {
    const done = new Set<string>();
    for (const f of free) {
      const { master, members } = membersOf(f.id);
      if (done.has(master)) continue;
      done.add(master);
      const states = members.map((m) => voiceOf.get(m) ?? { note: null, age: 0 });
      let idx = pickVoiceIndex(states, midi, steal);
      if (!retrigger) { const sounding = states.findIndex((st) => st.note !== null); if (sounding >= 0) idx = sounding; }
      const voice = idx >= 0 ? members[idx] : undefined;
      const n = voice ? nodes.get(voice.split('#')[0]!) : undefined;
      if (!voice || !n || n.kind !== 'wasm') continue;
      const busy = retrigger && (voiceOf.get(voice)?.note ?? null) !== null;
      const stamp = ++age;
      voiceOf.set(voice, { note: midi, age: stamp });
      const cell = voice.split('#')[1];
      const sfx = cell ? `_${cell}` : '';
      const gp = gatePort(n, sfx);
      const attack = (): void => {
        const st = voiceOf.get(voice);
        if (!st || st.age !== stamp || st.note !== midi) return;
        const voct = `voct${sfx}`;
        if (n.inputIds.includes(voct) && !n.cabled.has(voct)) {
          const primed = glidePrimed.has(voice);
          glidePrimed.add(voice);
          setInput(n, voct, (midi - 60) / 12 + tuneV, primed && glideMs > 0 ? 1000 / glideMs : 0);
        }
        const vp = velPort(n, sfx);
        if (vp && !n.cabled.has(vp)) setInput(n, vp, clamp(velocity, 0, 1));
        if (gp && retrigger && !n.cabled.has(gp)) setInput(n, gp, 1);
      };
      if (busy && gp) { setInput(n, gp, 0); timers.push({ t: now + retriggerS, fn: attack }); } else attack();
    }
  };
  const driveOff = (midi: number): void => {
    for (const f of free) {
      for (const m of membersOf(f.id).members) {
        const st = voiceOf.get(m);
        if (st?.note !== midi) continue;
        const n = nodes.get(m.split('#')[0]!);
        const cell = m.split('#')[1];
        if (n?.kind === 'wasm') { const gp = gatePort(n, cell ? `_${cell}` : ''); if (gp) setInput(n, gp, 0); }
        st.note = null;
      }
    }
  };
  const keyOn = (midi: number, velocity: number, now: number): void => {
    noteStack.press(midi, velocity);
    if (plan.groups.size === 0) {
      if (noteStack.winner(priority) !== midi) return;
      driveOn(midi, velocity, !(legato && noteStack.size > 1), now);
      return;
    }
    driveOn(midi, velocity, true, now);
  };
  const keyOff = (midi: number, now: number): void => {
    if (plan.groups.size === 0) {
      const before = noteStack.winner(priority);
      noteStack.release(midi);
      const after = noteStack.winner(priority);
      if (after === null) { driveOff(before ?? midi); return; }
      if (after !== before) driveOn(after, noteStack.velocityOf(after), !legato, now);
      return;
    }
    noteStack.release(midi);
    driveOff(midi);
  };

  // Een knopbeweging zoals AudioEngine.updateControl hem doorgeeft: een
  // wasm-module (en zijn poly-volgers) krijgt een bericht, OUT en mixers glijden.
  const still = new Set<string>();
  const applyMove = (m: KnobMove): void => {
    const v = Number(m.value);
    for (const id of m.targets) {
      const n = nodes.get(id);
      if (!n) continue;
      if (n.kind === 'mixer') {
        const x = /^(vol|pan)(\d+)$/.exec(m.controlId), pan = x?.[1] === 'pan';
        const g = x ? (pan ? n.pan : n.vol)[Number(x[2]) - 1] : undefined;
        if (g) g.ramps.push({ at: m.t + LOOKAHEAD_S, to: clamp(v, pan ? -1 : 0, 1) });
        continue;
      }
      if (n.kind === 'out') { if (m.controlId === 'level') n.level.ramps.push({ at: m.t + LOOKAHEAD_S, to: clamp(v, 0, 1) }); continue; }
      if (n.typeId === MIDIIN_TYPE) {
        if (m.controlId === 'voiceCount' || m.controlId === 'a4') { still.add(`MIDI-In ${m.controlId}`); continue; }
        if (m.controlId === 'channel') n.channel = clamp(Math.round(v) || 1, 1, 16);
        miCtl = { ...miCtl, [m.controlId]: m.value }; readMidiIn();
      }
      for (const fid of new Set([id, ...(plan.groups.get(id) ?? [])])) {
        const f = nodes.get(fid);
        if (f?.kind === 'wasm') f.proc.port.onmessage?.({ data: { t: 'ctl', id: m.controlId, v } });
      }
    }
  };
  let mv = 0;

  const t0 = performance.now();
  for (let q = 0; q < total; q++) {
    // MIDI komt in de browser als bericht binnen en geldt vanaf het
    // eerstvolgende quantum; hier dus ook op de quantumgrens.
    const now = (q - shift) * QUANTUM / opts.sampleRate;
    while (ev < events.length && events[ev]!.t <= now) {
      const e = events[ev++]!;
      for (const n of midiTargets) n.proc.port.onmessage?.({ data: { t: 'midi', s: (e.status & 0xF0) | (n.channel - 1), d1: e.d1 & 0x7F, d2: e.d2 & 0x7F } });
      const kind = e.status & 0xF0;
      if (kind === 0x90 || kind === 0x80) {
        const run = (at: number): void => { if (kind === 0x90) keyOn(e.d1, e.d2 / 127, at); else keyOff(e.d1, at); };
        if (keyShift > 0) timers.push({ t: now + keyShift * quantumS - 1e-9, fn: () => run(now + keyShift * quantumS) }); else run(now);
      }
    }
    // De MIDI-speler verstuurt op hetzelfde moment eerst de noten, dan de knoppen.
    while (mv < moves.length && moves[mv]!.t <= now) applyMove(moves[mv++]!);
    for (let i = 0; i < timers.length;) { if (timers[i]!.t <= now) timers.splice(i, 1)[0]!.fn(); else i++; }
    if (morphLive) applyMorph();
    // Eerst alle uitgangen van het vorige quantum opzij: een kabel tussen
    // twee modules is precies één quantum vertraagd, wie van de twee er ook
    // het eerst gerekend wordt.
    for (const n of wasmNodes) {
      const sw = n.prev; n.prev = n.cur; n.cur = sw;
      const sa = n.prevArg; n.prevArg = n.curArg; n.curArg = sa;
    }
    for (const n of order) {
      if (n.kind === 'wasm') {
        for (let i = 0; i < n.inBufs.length; i++) sum(n.feeds[i]!, n.consts[i]!, n.inBufs[i]!);
        for (const o of n.cur) o.fill(0);
        n.proc.process(n.inArg, n.curArg);
      } else if (n.kind === 'mixer') {
        n.cur[0]!.fill(0); n.cur[1]!.fill(0);
        for (let i = 0; i < n.feeds.length; i++) {
          if (!n.feeds[i]!.length) continue;
          sum(n.feeds[i]!, 0, tmp);
          // Gain (volume) en daarna de panner, elk een eigen 32-bits stap.
          const vol = n.vol[i]!, pan = n.pan[i]!, move = gliding(vol) || gliding(pan);
          let v = Math.fround(vol.value), l = panL(pan.value), r = panR(pan.value);
          for (let k = 0; k < QUANTUM; k++) {
            if (move) { const t = now + k / opts.sampleRate; v = Math.fround(glideAt(vol, t)); const p = glideAt(pan, t); l = panL(p); r = panR(p); }
            const x = Math.fround(tmp[k]! * v);
            n.cur[0]![k]! += Math.fround(x * l); n.cur[1]![k]! += Math.fround(x * r);
          }
        }
      } else {
        sum(n.feeds[0]!, 0, n.cur[0]!);
        sum(n.feeds[1]!, 0, n.cur[1]!);
        if (n.normal) n.cur[1]!.set(n.cur[0]!);
        // OUT-knop en daarna het mastervolume: twee gains na elkaar.
        const ms = Math.fround(MASTER);
        const move = gliding(n.level);
        let lv = Math.fround(n.level.value);
        for (let k = 0; k < QUANTUM; k++) {
          if (move) lv = Math.fround(glideAt(n.level, now + k / opts.sampleRate));
          n.cur[0]![k] = Math.fround(Math.fround(n.cur[0]![k]! * lv) * ms);
          n.cur[1]![k] = Math.fround(Math.fround(n.cur[1]![k]! * lv) * ms);
        }
      }
    }
    for (const o of outs) for (let k = 0; k < QUANTUM; k++) { left[q * QUANTUM + k]! += o.cur[0]![k]!; right[q * QUANTUM + k]! += o.cur[1]![k]!; }
  }
  if (still.size) warnings.push(`knopbeweging zonder effect, net als in de MIDI-speler: ${[...still].join(', ')}`);
  return { left, right, sampleRate: opts.sampleRate, seconds: total * QUANTUM / opts.sampleRate, renderMs: performance.now() - t0, warnings, assets: assets.notes };
}

// ── invoer: patch en noten ────────────────────────────────────────────────

export interface LoadedPatch { project: ModularProject; patch: Patch; source: string; findings: string[] }

/** Een project-JSON (export, pool-bestand, patch.json van een take) laden
 *  zoals de editor het doet: als nieuwe patch in een vers project met de
 *  moduletypes van deze editor, en dan door de patchcontrole. */
export function loadPatchJson(json: string, source: string): LoadedPatch {
  const snap = migrateProject(JSON.parse(json));
  if (!snap) throw new Error(`${source}: geen MMB-project`);
  let k = 0;
  const name = (snap.patches.find((p) => p.id === snap.activePatchId) ?? snap.patches[0])?.name ?? source;
  const added = addPatchSnapshot(seedInternals(emptyModularProject()), snap, name, (prefix) => `${prefix}_b${++k}`);
  const { project, report } = admitPatch(added, added.activePatchId ?? '', source);
  const patch = project.patches.find((p) => p.id === project.activePatchId);
  if (!patch) throw new Error(`${source}: geen patch in het bestand`);
  const findings = report.patches.flatMap((p) => p.findings.map((f) => f.message));
  return { project, patch, source, findings };
}

/** Patch uit: `catalog:<label>`, een bestand, een url of een slug uit de pool. */
export async function loadPatch(ref: string): Promise<LoadedPatch> {
  if (ref.startsWith('catalog:')) {
    const label = ref.slice(8);
    const entry = PATCH_CATALOG.find((e) => e.label.includes(label));
    if (!entry) throw new Error(`geen voorbeeld met "${label}" in de catalogus`);
    const project = entry.build(seedInternals(emptyModularProject()));
    const patch = project.patches.find((p) => p.id === project.activePatchId)!;
    return { project, patch, source: `catalogus: ${entry.label}`, findings: [] };
  }
  if (existsSync(ref)) return loadPatchJson(readFileSync(ref, 'utf8'), ref);
  let url = ref;
  if (!/^https?:\/\//.test(ref)) {
    const res = await fetch(`${POOL_API}?slug=${encodeURIComponent(ref)}`);
    if (!res.ok) throw new Error(`pool: ${res.status} bij het zoeken naar "${ref}"`);
    const list = (await res.json() as { patches?: { slug: string; fileUrl?: string }[] }).patches ?? [];
    const item = list.find((p) => p.slug === ref);
    if (!item?.fileUrl) throw new Error(`"${ref}" is geen bestand en staat niet in de publieke pool`);
    url = item.fileUrl;
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return loadPatchJson(await res.text(), ref);
}

/** Knoppen overschrijven vóór het renderen: `module.control=waarde`, waarbij
 *  module een module-id, een typeId (`tp_mmb_dx7` of kort `dx7`) of de naam
 *  van de module is. Geldt voor elke module die past. */
export function applyOverrides(lp: LoadedPatch, sets: string[]): string[] {
  const done: string[] = [];
  const state = { ...lp.patch.controlState };
  const racks = lp.project.racks.filter((r) => lp.patch.rackIds.includes(r.id));
  const inRack = new Set(racks.flatMap((r) => r.slots.map((s) => s.moduleId)));
  for (const s of sets) {
    const m = /^([^.=]+)\.([^.=]+)=(.+)$/.exec(s.trim());
    if (!m) throw new Error(`--set "${s}": verwacht module.control=waarde`);
    const [, who, ctl, raw] = m as unknown as [string, string, string, string];
    const value: ControlValue = raw === 'true' ? true : raw === 'false' ? false : Number.isFinite(Number(raw)) ? Number(raw) : raw;
    const hits = lp.project.modules.filter((x) => inRack.has(x.id)
      && (x.id === who || x.typeId === who || x.typeId === `tp_mmb_${who}` || x.name === who));
    if (!hits.length) throw new Error(`--set "${s}": geen module "${who}" in de patch`);
    for (const h of hits) state[h.id] = { ...(state[h.id] ?? {}), [ctl]: value };
    done.push(`${who}.${ctl} = ${String(value)} (${hits.length} module${hits.length > 1 ? 's' : ''})`);
  }
  lp.patch = { ...lp.patch, controlState: state };
  lp.project = { ...lp.project, patches: lp.project.patches.map((p) => (p.id === lp.patch.id ? lp.patch : p)) };
  return done;
}

/** Een .auto.json naar knopbewegingen op deze patch: modules teruggevonden
 *  op id of op type en volgnummer, hernoemde knoppen op hun nieuwe naam,
 *  uitgewaaierd over de stemmen (automation.ts, automationSink). */
export function automationMoves(file: AutomationFile, project: ModularProject, patch: Patch): { moves: KnobMove[]; labels: string[]; missing: string[] } {
  const where = new Map<string, { controlId: string; targets: string[] } | null>();
  const moves: KnobMove[] = [];
  const labels = new Map<string, number>(), missing = new Set<string>();
  for (const e of file.events) {
    const key = keyOf(e.moduleId, e.controlId), wk = `${key}|${e.twins ? 1 : 0}`;
    const label = file.controls[key]?.label ?? key;
    if (!where.has(wk)) {
      const mod = resolveTarget(file, project, patch, e.moduleId);
      const controlId = contractControl(file, e.moduleId, e.controlId);
      const inst = project.modules.find((m) => m.id === mod);
      const known = !!inst && resolveControls(inst, project.moduleTypes).some((c) => c.id === controlId);
      const targets = mod && controlId !== null && known ? writePatchControl(project, patch.id, mod, controlId, e.value, { twins: Boolean(e.twins) }).targets : [];
      where.set(wk, targets.length && controlId !== null ? { controlId, targets } : null);
    }
    const w = where.get(wk);
    if (!w) { missing.add(label); continue; }
    labels.set(label, (labels.get(label) ?? 0) + 1);
    moves.push({ t: e.t / 1000, controlId: w.controlId, value: e.value, targets: w.targets });
  }
  return { moves, labels: [...labels].map(([l, n]) => `${l} (${n})`), missing: [...missing] };
}

/** De .auto.json die bij een .mid van een take hoort, of undefined. */
export function autoFileOf(midi: string): string | undefined {
  const p = midi.replace(/\.midi?$/i, '.auto.json');
  return p !== midi && existsSync(p) ? p : undefined;
}

/** Een .mid naar de berichten die MIDI-In krijgt (zelfde regels als
 *  midiFilePlayer.toMidiEvent + AudioEngine): alle kanalen samen, program
 *  change niet, noot met velocity 0 = loslaten. `skipCc`: CC-lanes die
 *  dezelfde beweging dragen als de automation; die slaat de speler over. */
export function midiEvents(bytes: Uint8Array, skipCc: readonly { ch: number; cc: number }[] = []): { events: MidiEvent[]; seconds: number; name?: string } {
  const smf = parseSmf(bytes);
  const events: MidiEvent[] = [];
  for (const e of smf.events) {
    const s = (e.bytes[0] ?? 0) & 0xF0, d1 = e.bytes[1] ?? 0, d2 = e.bytes[2] ?? 0;
    const t = e.t / 1000;
    if (s === 0xB0 && skipCc.some((l) => l.cc === d1 && l.ch === ((e.bytes[0] ?? 0) & 0x0F) + 1)) continue;
    if (s === 0x90 && d2 > 0) events.push({ t, status: 0x90, d1, d2 });
    else if (s === 0x80 || s === 0x90) events.push({ t, status: 0x80, d1, d2: s === 0x80 ? d2 : 0 });
    else if (s === 0xD0) events.push({ t, status: 0xD0, d1, d2: 0 });
    else if (s === 0xA0 || s === 0xB0 || s === 0xE0) events.push({ t, status: s, d1, d2 });
  }
  return { events, seconds: smf.durationMs / 1000, name: smf.name };
}

// ── uitvoer ───────────────────────────────────────────────────────────────

export type WavFormat = 'f32' | 'i24' | 'i16';
/** Stereo wav. f32 = zonder afronding of clipping; i24/i16 klemmen op ±1. */
export function writeWav(path: string, left: Float32Array, right: Float32Array, sampleRate: number, format: WavFormat = 'f32'): void {
  const bytes = format === 'f32' ? 4 : format === 'i24' ? 3 : 2;
  const n = left.length, b = Buffer.alloc(44 + n * 2 * bytes);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2 * bytes, 4); b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(format === 'f32' ? 3 : 1, 20); b.writeUInt16LE(2, 22);
  b.writeUInt32LE(sampleRate, 24); b.writeUInt32LE(sampleRate * 2 * bytes, 28); b.writeUInt16LE(2 * bytes, 32); b.writeUInt16LE(bytes * 8, 34);
  b.write('data', 36); b.writeUInt32LE(n * 2 * bytes, 40);
  let o = 44;
  for (let i = 0; i < n; i++) for (const v of [left[i]!, right[i]!]) {
    if (format === 'f32') b.writeFloatLE(v, o);
    else if (format === 'i24') b.writeIntLE(Math.round(clamp(v, -1, 1) * 8388607), o, 3);
    else b.writeInt16LE(Math.round(clamp(v, -1, 1) * 32767), o);
    o += bytes;
  }
  writeFileSync(path, b);
}

/** Een noot voor wie geen .mid heeft: begin en duur in seconden. */
export interface NoteSpec { t: number; note: number; dur: number; vel?: number }
export interface RenderRequest {
  /** Slug, bestand, url of `catalog:Label`. Weggelaten: `loaded` is verplicht. */
  patch?: string;
  /** Een patch die al geladen is (de MCP-server: het werkproject). */
  loaded?: LoadedPatch;
  /** Knopbewegingen (.auto.json). Weggelaten: het bestand naast de .mid, als
   *  dat er is. 'none': geen. */
  auto?: string;
  midi?: string; events?: MidiEvent[]; notes?: NoteSpec[]; out: string;
  sampleRate?: number; tail?: number; seconds?: number; set?: string[]; bank?: string; format?: WavFormat;
  /** Lyricbanken van ZANG: `bestand.mmbl` of `3=bestand.mmbl` (banknummer 3). */
  lyric?: string[];
  /** De USER-bank van de DX7 (.syx met 32 voices). */
  dx7User?: string;
}
export interface RenderReport {
  patch: string; bron: string; uit: string; seconden: number; sampleRate: number; formaat: WavFormat;
  renderMs: number; keerRealtime: number; piek: number; piekDb: number | null; rms: number;
  noten: number; materiaal: string[]; knoppen: string[];
  /** Bestand en per knop het aantal standen; null = geen automation. */
  automation: { bestand: string; knoppen: string[] } | null;
  patchcontrole: string[]; waarschuwingen: string[];
}

/** `bestand.mmbl` of `3=bestand.mmbl`. */
function lyricArg(s: string): { file: string; nn?: number } {
  const m = /^(\d{1,2})=(.+)$/.exec(s);
  return m ? { nn: Number(m[1]), file: m[2]! } : { file: s };
}

/** Alles in één: patch laden, noten lezen, renderen, wav schrijven. */
export async function renderPatch(req: RenderRequest): Promise<RenderReport> {
  if (!req.loaded && !req.patch) throw new Error('geen patch opgegeven');
  const lp = req.loaded ? { ...req.loaded } : await loadPatch(req.patch!);
  const knoppen = applyOverrides(lp, req.set ?? []);
  let events = [...(req.events ?? [])];
  for (const n of req.notes ?? []) {
    const vel = clamp(Math.round(n.vel ?? 100), 1, 127);
    events.push({ t: n.t, status: 0x90, d1: n.note, d2: vel }, { t: n.t + n.dur, status: 0x80, d1: n.note, d2: 0 });
  }
  const autoPath = req.auto === 'none' ? undefined : req.auto ?? (req.midi ? autoFileOf(req.midi) : undefined);
  const autoFile = autoPath ? parseAutomation(new Uint8Array(readFileSync(autoPath))) : null;
  const auto = autoFile ? automationMoves(autoFile, lp.project, lp.patch) : null;
  if (req.midi) events = [...midiEvents(new Uint8Array(readFileSync(req.midi)), autoFile?.cc).events, ...events];
  const format = req.format ?? 'f32';
  const r = bouncePatch(lp.project, lp.patch, { sampleRate: req.sampleRate ?? 48000, seconds: req.seconds, tail: req.tail, events, moves: auto?.moves, bankFile: req.bank, lyricBanks: (req.lyric ?? []).map(lyricArg), dx7UserBank: req.dx7User });
  writeWav(req.out, r.left, r.right, r.sampleRate, format);
  let peak = 0, sq = 0;
  for (let i = 0; i < r.left.length; i++) {
    const a = Math.abs(r.left[i]!), c = Math.abs(r.right[i]!);
    if (a > peak) peak = a; if (c > peak) peak = c;
    sq += r.left[i]! * r.left[i]! + r.right[i]! * r.right[i]!;
  }
  const warnings = [...r.warnings];
  if (auto?.missing.length) warnings.push(`knopbewegingen zonder plek op deze patch: ${auto.missing.join(', ')}`);
  if (peak > 1 && format !== 'f32') warnings.push(`piek ${peak.toFixed(2)} > 1: ${format} is geklemd; gebruik f32 of zet OUT lager`);
  if (peak === 0) warnings.push('de uitvoer is stil');
  return {
    patch: lp.patch.name, bron: lp.source, uit: req.out, seconden: +r.seconds.toFixed(3), sampleRate: r.sampleRate, formaat: format,
    renderMs: Math.round(r.renderMs), keerRealtime: +(r.seconds * 1000 / Math.max(1, r.renderMs)).toFixed(1),
    piek: +peak.toFixed(4), piekDb: peak > 0 ? +(20 * Math.log10(peak)).toFixed(1) : null, rms: +Math.sqrt(sq / (2 * r.left.length || 1)).toFixed(4),
    noten: events.filter((e) => (e.status & 0xF0) === 0x90).length, materiaal: r.assets, knoppen,
    automation: auto && autoPath ? { bestand: basename(autoPath), knoppen: auto.labels } : null, patchcontrole: lp.findings, waarschuwingen: warnings,
  };
}

// ── opdrachtregel ─────────────────────────────────────────────────────────

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const one = (k: string): string | undefined => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : undefined; };
  const many = (k: string): string[] => args.flatMap((a, i) => (a === `--${k}` && args[i + 1] ? [args[i + 1]!] : []));
  const patch = one('patch'), out = one('out');
  if (!patch || !out) {
    console.error('gebruik: bounce.mts --patch <slug|bestand.json|url|catalog:Label> --out <uit.wav> [--midi in.mid] [--auto take.auto.json|none] [--sr 48000] [--tail 3] [--seconds N] [--set module.control=waarde]… [--bank bestand.mmbs] [--lyric [nn=]bestand.mmbl]… [--dx7-user bank.syx] [--format f32|i24|i16]');
    process.exit(2);
  }
  const num = (k: string): number | undefined => (one(k) === undefined ? undefined : Number(one(k)));
  const report = await renderPatch({ patch, out, midi: one('midi'), auto: one('auto'), sampleRate: num('sr'), tail: num('tail'), seconds: num('seconds'), set: many('set'), bank: one('bank'), lyric: many('lyric'), dx7User: one('dx7-user'), format: one('format') as WavFormat | undefined });
  console.log(JSON.stringify(report, null, 1));
}
