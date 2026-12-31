// Sampler voor drums (fw 0.5.134): afwisseling (round-robin) en afkapgroepen.
// Beide zitten in het veld `loopMode` van een zone (sample_bank.h): bit 7 is
// afwisseling, bits 4–6 de afkapgroep. Oude banken hebben die bits op 0.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { buildBank, parseBank, zoneChoke, zoneLoop, zoneMode, zoneRoundRobin } from '../sampleBank';

const QUANTUM = 128;
const CTX = 48000;

class FakePort {
  private fn: ((e: { data: unknown }) => void) | null = null;
  postMessage(): void { /* de 'ready' van de host interesseert ons niet */ }
  set onmessage(fn: ((e: { data: unknown }) => void) | null) { this.fn = fn; }
  get onmessage(): ((e: { data: unknown }) => void) | null { return this.fn; }
  send(m: unknown): void { this.fn?.({ data: m }); }
}
interface Proc {
  port: FakePort;
  process(inputs: Float32Array[][], outputs: Float32Array[][], params: unknown): boolean;
}
type ProcCtor = new (o: { processorOptions: unknown }) => Proc;
let Processor: ProcCtor | null = null;

async function loadHost(): Promise<void> {
  vi.stubGlobal('sampleRate', CTX);
  vi.stubGlobal('AudioWorkletProcessor', class { port = new FakePort(); });
  vi.stubGlobal('registerProcessor', (_n: string, cls: ProcCtor) => { Processor = cls; });
  const url = new URL('../../../public/wasm/mmb-worklet.js', import.meta.url).href;
  await import(/* @vite-ignore */ `${url}?drums`);
}

const wasmBytes = (typeId: string): Uint8Array => new Uint8Array(readFileSync(
  fileURLToPath(new URL(`../../../public/wasm/${typeId}.wasm`, import.meta.url))));

async function portsOf(bytes: Uint8Array): Promise<{ inputs: string[]; outputs: string[] }> {
  const mod = await WebAssembly.compile(bytes);
  const imports: Record<string, Record<string, () => number>> = {};
  for (const imp of WebAssembly.Module.imports(mod)) {
    imports[imp.module] ??= {};
    imports[imp.module]![imp.name] = () => 0;
  }
  const ex = (await WebAssembly.instantiate(mod, imports)).exports as Record<string, never> & { memory: WebAssembly.Memory };
  const call = (n: string, ...a: number[]): number => (ex as unknown as Record<string, (...x: number[]) => number>)[n]!(...a);
  const cstr = (p: number): string => {
    const m = new Uint8Array(ex.memory.buffer);
    let s = '';
    for (let i = p; m[i]; i++) s += String.fromCharCode(m[i]!);
    return s;
  };
  const inputs: string[] = [], outputs: string[] = [];
  for (let i = 0; i < call('mmb_num_inputs'); i++) inputs.push(cstr(call('mmb_input_id', i)));
  for (let i = 0; i < call('mmb_num_outputs'); i++) outputs.push(cstr(call('mmb_output_id', i)));
  return { inputs, outputs };
}

/** Zaagtand op `hz`, één seconde. */
function saw(hz: number, frames = 44100): Int16Array {
  const data = new Int16Array(frames);
  let ph = 0;
  for (let i = 0; i < frames; i++) { data[i] = Math.round(11000 * (2 * (ph % 1) - 1)); ph += hz / 44100; }
  return data;
}
const fundamental = (x: Float32Array): number => {
  let n = 0;
  for (let i = 1; i < x.length; i++) if (x[i - 1]! < 0 && x[i]! >= 0) n++;
  return n * CTX / x.length;
};
const rms = (x: Float32Array): number => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);

const zone = (slot: number, key: number, loopMode: number) => ({
  slot, lowKey: key, highKey: key, lowVel: 1, highVel: 127, root: key, tuneCents: 0,
  gain: 1, pan: 0, loopMode, loopStart: 0, loopEnd: 0, decay: 0, release: 0.02, velTrack: 0, attack: 0,
});

interface Rig { p: Proc; step(seconds: number): Float32Array; hit(cell: number, key: number): void; lift(cell: number): void }
async function rig(samples: Int16Array[], zones: ReturnType<typeof zone>[]): Promise<Rig> {
  const bytes = wasmBytes('tp_mmb_sampler');
  const { inputs, outputs } = await portsOf(bytes);
  const p = new Processor!({ processorOptions: { wasm: bytes, inputs, outputs } });
  samples.forEach((data, slot) => p.port.send({ t: 'blob', slot, rate: 44100, channels: 1, data }));
  p.port.send({ t: 'zones', zones });
  for (const [id, v] of Object.entries({ filter: 0, level: 0.8, limit: 0 })) p.port.send({ t: 'ctl', id, v });
  const inBuf = inputs.map(() => [new Float32Array(QUANTUM)]);
  const outBuf = outputs.map(() => [new Float32Array(QUANTUM)]);
  const outCh = outBuf[outputs.indexOf('out_l')]![0]!;
  const step = (seconds: number): Float32Array => {
    const blocks = Math.max(1, Math.round(CTX * seconds / QUANTUM));
    const rec = new Float32Array(blocks * QUANTUM);
    for (let b = 0; b < blocks; b++) { p.process(inBuf, outBuf, {}); rec.set(outCh, b * QUANTUM); }
    return rec;
  };
  const hit = (cell: number, key: number): void => {
    p.port.send({ t: 'in', id: `voct_${cell}`, v: (key - 60) / 12 });
    p.port.send({ t: 'in', id: `vel_${cell}`, v: 0.9 });
    p.port.send({ t: 'in', id: `gate_${cell}`, v: 1 });
  };
  const lift = (cell: number): void => { p.port.send({ t: 'in', id: `gate_${cell}`, v: 0 }); };
  step(0.05);
  return { p, step, hit, lift };
}

describe('sampler voor drums: afwisseling en afkappen', () => {
  beforeAll(async () => { await loadHost(); });
  afterAll(() => { vi.unstubAllGlobals(); });

  it('het veld loopMode draagt lusstand, afkapgroep en afwisseling, ook door een bank heen', () => {
    const mode = zoneMode(1, { roundRobin: true, choke: 3 });
    expect([zoneLoop(mode), zoneChoke(mode), zoneRoundRobin(mode)]).toEqual([1, 3, true]);
    expect(zoneMode(3)).toBe(3);
    const back = parseBank(buildBank('t', [{ data: saw(110, 64), channels: 1, rate: 44100 }], [zone(0, 60, mode)]));
    expect(back.zones[0]!.loopMode).toBe(mode);
  });

  it('zones met de afwisselvlag op dezelfde noot klinken om de beurt', async () => {
    const rr = zoneMode(1, { roundRobin: true });
    const r = await rig([saw(110), saw(220), saw(440)], [zone(0, 60, rr), zone(1, 60, rr), zone(2, 60, rr)]);
    const heard: number[] = [];
    for (let i = 0; i < 6; i++) {
      r.hit(1 + (i % 2), 60);
      heard.push(Math.round(fundamental(r.step(0.2).subarray(QUANTUM * 4)) / 110));
      r.lift(1 + (i % 2));
      r.step(1.0);                      // one-shot: laat de seconde uitklinken
    }
    expect(heard).toEqual([1, 2, 4, 1, 2, 4]);
  });

  it('zonder de vlag klinkt altijd de eerste passende zone (oude banken)', async () => {
    const r = await rig([saw(110), saw(220)], [zone(0, 60, 1), zone(1, 60, 1)]);
    const heard: number[] = [];
    for (let i = 0; i < 3; i++) {
      r.hit(1, 60);
      heard.push(Math.round(fundamental(r.step(0.2).subarray(QUANTUM * 4)) / 110));
      r.lift(1);
      r.step(1.0);
    }
    expect(heard).toEqual([1, 1, 1]);
  });

  it('een aanslag in een afkapgroep dempt de andere stem in die groep', async () => {
    const silent = new Int16Array(4410);
    const open = zoneMode(1, { choke: 1 }), closed = zoneMode(1, { choke: 1 });
    const r = await rig([saw(110), silent], [zone(0, 46, open), zone(1, 42, closed)]);
    r.hit(1, 46);
    const before = rms(r.step(0.2));
    r.hit(2, 42);                        // dichte hihat op een andere stem
    r.step(0.1);
    const after = rms(r.step(0.2));
    expect(before).toBeGreaterThan(0.05);
    expect(after).toBeLessThan(before * 0.02);
  });

  it('een sprong in V/Oct die met de gate meekomt kiest de nieuwe noot, niet een tussenwaarde', async () => {
    // Een kabel wordt lineair geresampled: de sprong is op het eerste sample van
    // het blok nog onderweg. Hier nagebootst met een korte glijtijd (10 samples).
    const r = await rig([saw(110), saw(440)], [zone(0, 48, 1), zone(1, 60, 1)]);
    r.hit(1, 48);
    r.step(0.1);
    r.lift(1);
    r.step(1.2);
    r.p.port.send({ t: 'in', id: 'voct_1', v: 0, slew: 4410 });
    r.p.port.send({ t: 'in', id: 'vel_1', v: 0.9 });
    r.p.port.send({ t: 'in', id: 'gate_1', v: 1 });
    expect(Math.round(fundamental(r.step(0.2).subarray(QUANTUM * 4)) / 110)).toBe(4);
  });

  it('zonder afkapgroep klinkt de eerste stem door', async () => {
    const silent = new Int16Array(4410);
    const r = await rig([saw(110), silent], [zone(0, 46, 1), zone(1, 42, 1)]);
    r.hit(1, 46);
    const before = rms(r.step(0.2));
    r.hit(2, 42);
    r.step(0.1);
    const after = rms(r.step(0.2));
    expect(after).toBeGreaterThan(before * 0.8);
  });
});
