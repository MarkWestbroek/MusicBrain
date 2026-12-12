// Bus-frames van het wasm-ABI (tools/mmb-wasm/mmb_abi.h, "Bus-frames";
// besluit Mark 2026-12-12). Een module met MMB_BUS draait de kaartdrivers uit
// firmware/lib/mb-bus-cards ongewijzigd tegen de host-HAL (tools/mmb-wasm/hal)
// en levert per render-blok een lijst uitgaande SPI-, I2C- en strobe-frames.
// De testmodule tp_mmb_busprobe (tools/mmb-wasm/test-bin, bouwen met
// `build.sh busprobe`) stuurt een DAC8 op slot 1, een GATE8 op slot 2 en een
// ENC4 op I2C-adres 0x20 aan. De bytes hieronder zijn die uit de datasheets
// van AD5754, 74HCT595 en MCP23017, zoals de drivers ze opbouwen.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

interface Frame { kind: number; bus: number; sel: number; mode: number; bytes: number[] }

function probeBytes(): Uint8Array {
  return new Uint8Array(readFileSync(fileURLToPath(
    new URL('../../../../tools/mmb-wasm/test-bin/tp_mmb_busprobe.wasm', import.meta.url))));
}
function publicWasm(typeId: string): Uint8Array {
  return new Uint8Array(readFileSync(fileURLToPath(new URL(`../../../public/wasm/${typeId}.wasm`, import.meta.url))));
}

/* eslint-disable @typescript-eslint/no-explicit-any */
async function instantiate(bytes: Uint8Array): Promise<any> {
  const mod = await WebAssembly.compile(bytes);
  const imports: Record<string, Record<string, () => number>> = {};
  for (const imp of WebAssembly.Module.imports(mod)) {
    imports[imp.module] ??= {};
    imports[imp.module]![imp.name] = () => 0;
  }
  return (await WebAssembly.instantiate(mod, imports)).exports;
}

/** De lijst na de laatste render, uit de bytestroom gelezen. */
function frames(ex: any): Frame[] {
  const n = ex.mmb_bus_bytes();
  const b = new Uint8Array(ex.memory.buffer, ex.mmb_bus_ptr(), n);
  const out: Frame[] = [];
  for (let i = 0; i + 6 <= n;) {
    const len = b[i + 4]! | (b[i + 5]! << 8);
    out.push({ kind: b[i]!, bus: b[i + 1]!, sel: b[i + 2]!, mode: b[i + 3]!, bytes: [...b.slice(i + 6, i + 6 + len)] });
    i += 6 + len;
  }
  expect(out.length).toBe(ex.mmb_bus_frames());
  return out;
}

const SPI = 0, I2C = 1, STROBE = 2, LDAC = 0;

/** Ingangen zetten en één blok renderen (de probe: 1 kHz, blok 1). */
function render(ex: any, cv: number, gate: number): Frame[] {
  const set = (i: number, v: number) => {
    new Float32Array(ex.memory.buffer, ex.mmb_input_ptr(i), 1)[0] = v;
    ex.mmb_input_connected(i, 1);
  };
  set(0, cv); set(1, gate);
  ex.mmb_render(1);
  return frames(ex);
}

describe('bus-frames: tp_mmb_busprobe rechtstreeks', () => {
  it('kondigt het formaat aan; modules zonder MMB_BUS hebben geen bus-exports', async () => {
    const ex = await instantiate(probeBytes());
    expect(ex.mmb_bus_version()).toBe(1);
    const vcf = await instantiate(publicWasm('tp_mmb_vcf'));
    expect(vcf.mmb_bus_version).toBeUndefined();
    expect(vcf.mmb_bus_bytes).toBeUndefined();
  });

  it('het eerste blok bevat de begin()-frames van de kaarten, dan de eerste CV en gate', async () => {
    const ex = await instantiate(probeBytes());
    ex.mmb_init();
    expect(ex.mmb_bus_bytes()).toBe(0);                    // pas na een render zichtbaar
    const f = render(ex, 0, 0);

    // DAC8.begin(): power-up en bereik, op beide AD5754's tegelijk (48 bits,
    // SPI-modus 1, CS-lijn 1 = slot 1). Controlebyte = (reg << 3) | adres.
    expect(f[0]).toEqual({ kind: SPI, bus: 0, sel: 1, mode: 1, bytes: [0x10, 0x00, 0x0F, 0x10, 0x00, 0x0F] });
    expect(f[1]).toEqual({ kind: SPI, bus: 0, sel: 1, mode: 1, bytes: [0x0C, 0x00, 0x04, 0x0C, 0x00, 0x04] });
    // ENC4.begin(): zes registerschrijfacties naar de MCP23017, dan het
    // GPIO-register met repeated start (er volgt een read).
    const i2c = f.filter((x) => x.kind === I2C);
    expect(i2c.map((x) => x.bytes)).toEqual([
      [0x00, 0xFF], [0x01, 0xFF], [0x0C, 0xFF], [0x0D, 0xFF], [0x0A, 0x40], [0x04, 0xFF], [0x05, 0xFF], [0x12],
    ]);
    expect(i2c.every((x) => x.sel === 0x20)).toBe(true);
    expect(i2c.map((x) => x.mode)).toEqual([0, 0, 0, 0, 0, 0, 0, 1]);
    // Eerste CV-tick: 0 V = 0x8000 op CV1 (U1 kanaal B; U2 krijgt een NOP en
    // wordt als eerste geklokt), dan LDAC; gate laag naar de 74HCT595.
    const tail = f.slice(-3);
    expect(tail[0]).toEqual({ kind: SPI, bus: 0, sel: 1, mode: 1, bytes: [0x18, 0x00, 0x00, 0x01, 0x80, 0x00] });
    expect(tail[1]).toEqual({ kind: STROBE, bus: 0, sel: LDAC, mode: 0, bytes: [] });
    expect(tail[2]).toEqual({ kind: SPI, bus: 0, sel: 2, mode: 0, bytes: [0x00] });
    expect(ex.mmb_bus_dropped()).toBe(0);
  });

  it('daarna alleen wat verandert, per blok', async () => {
    const ex = await instantiate(probeBytes());
    ex.mmb_init();
    render(ex, 0, 0);
    expect(render(ex, 0, 0)).toEqual([]);                  // niets veranderd: lege lijst
    const f = render(ex, 5, 1);                            // +5 V = 0xBFFF, gate hoog
    expect(f).toEqual([
      { kind: SPI, bus: 0, sel: 1, mode: 1, bytes: [0x18, 0x00, 0x00, 0x01, 0xBF, 0xFF] },
      { kind: STROBE, bus: 0, sel: LDAC, mode: 0, bytes: [] },
      { kind: SPI, bus: 0, sel: 2, mode: 0, bytes: [0x01] },
    ]);
    expect(render(ex, 5, 0)).toEqual([{ kind: SPI, bus: 0, sel: 2, mode: 0, bytes: [0x00] }]);
  });

  it('wat tussen twee blokken geschreven wordt (een control), komt in de lijst van het volgende', async () => {
    const ex = await instantiate(probeBytes());
    ex.mmb_init();
    const before = render(ex, 0, 0);
    ex.mmb_set_control(0, 0xA5);                          // control `gates`: meteen naar de GATE8
    expect(frames(ex)).toEqual(before);                   // zichtbaar blijft de lijst van het vorige blok
    const f = render(ex, 0, 0);
    expect(f).toEqual([{ kind: SPI, bus: 0, sel: 2, mode: 0, bytes: [0xA5] }]);
    expect(render(ex, 0, 0)).toEqual([]);                 // en maar één keer
  });
});

// ── via de worklet-host ──────────────────────────────────────────────

class FakePort {
  sent: Array<Record<string, any>> = [];
  private fn: ((e: { data: unknown }) => void) | null = null;
  postMessage(m: unknown): void { this.sent.push(m as Record<string, any>); }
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

describe('bus-frames: via mmb-worklet.js', () => {
  const CTX = 48000, QUANTUM = 128;
  beforeAll(async () => {
    vi.stubGlobal('sampleRate', CTX);
    vi.stubGlobal('AudioWorkletProcessor', class { port = new FakePort(); });
    vi.stubGlobal('registerProcessor', (_n: string, cls: ProcCtor) => { Processor = cls; });
    const url = new URL('../../../public/wasm/mmb-worklet.js', import.meta.url).href;
    await import(/* @vite-ignore */ `${url}?bus`);
  });
  afterAll(() => { vi.unstubAllGlobals(); });

  /** De probe in de host, met cv/gate op de twee ingangen. */
  function run(p: Proc, quanta: number, cv: number, gate: number): Array<Record<string, any>> {
    const ins = [[new Float32Array(QUANTUM).fill(cv)], [new Float32Array(QUANTUM).fill(gate)]];
    const outs = [[new Float32Array(QUANTUM)]];
    const from = p.port.sent.length;
    for (let q = 0; q < quanta; q++) p.process(ins, outs, {});
    return p.port.sent.slice(from).filter((m) => m.t === 'bus');
  }

  it('stuurt de frames als bericht {t:"bus"}, met de tik van het blok', () => {
    const p = new Processor!({ processorOptions: { wasm: probeBytes(), inputs: ['cv', 'gate'], outputs: ['thru'] } });
    p.port.send({ t: 'cabled', id: 'cv', on: true });
    p.port.send({ t: 'cabled', id: 'gate', on: true });
    const first = run(p, 20, 0, 0).flatMap((m) => m.frames);
    expect(first.length).toBeGreaterThan(10);
    expect(first[0]).toMatchObject({ kind: 'spi', bus: 0, sel: 1, mode: 1, at: 0 });
    expect([...first[0].bytes]).toEqual([0x10, 0x00, 0x0F, 0x10, 0x00, 0x0F]);
    expect(first.some((f: any) => f.kind === 'i2c' && f.sel === 0x20)).toBe(true);

    // Gate hoog: één 74HCT595-frame, op een latere tik.
    const later = run(p, 20, 0, 1).flatMap((m) => m.frames);
    expect(later).toHaveLength(1);
    expect(later[0]).toMatchObject({ kind: 'spi', sel: 2, mode: 0 });
    expect([...later[0].bytes]).toEqual([0x01]);
    expect(later[0].at).toBeGreaterThan(0);
    // Stil als er niets verandert: geen berichten.
    expect(run(p, 20, 0, 1)).toEqual([]);
  });

  it('na parkeren en reset komen de begin()-frames opnieuw (verse kaart)', () => {
    const p = new Processor!({ processorOptions: { wasm: probeBytes(), inputs: ['cv', 'gate'], outputs: ['thru'] } });
    run(p, 20, 0, 0);
    p.port.send({ t: 'park' });
    p.port.send({ t: 'reset' });
    p.port.send({ t: 'cabled', id: 'cv', on: true });
    const again = run(p, 20, 0, 0).flatMap((m) => m.frames);
    expect([...again[0].bytes]).toEqual([0x10, 0x00, 0x0F, 0x10, 0x00, 0x0F]);
    expect(again[0].at).toBe(0);
  });

  it('een module zonder MMB_BUS stuurt geen bus-berichten', () => {
    const p = new Processor!({ processorOptions: { wasm: publicWasm('tp_mmb_vcf'), inputs: ['in', 'cv', 'q_cv'], outputs: ['out'] } });
    const ins = [0, 1, 2].map(() => [new Float32Array(QUANTUM)]);
    const outs = [[new Float32Array(QUANTUM)]];
    for (let q = 0; q < 20; q++) p.process(ins, outs, {});
    expect(p.port.sent.filter((m) => m.t === 'bus')).toEqual([]);
  });
});
