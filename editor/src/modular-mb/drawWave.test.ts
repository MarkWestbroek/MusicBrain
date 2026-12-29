// De getekende golf van een Draw-VCO: bewaard in de patch, via cmiSync naar
// simulator en Teensy, en los als .wav.

import { describe, expect, it } from 'vitest';

import { cmiTables, cmiTeensyFrames, drawTables, waveFor } from './cmiSync';
import { DRAW_TYPE, WAV_CYCLE, decodeWave, encodeWave, waveToWav } from './drawWave';
import { patchPluginConfig } from './patchPluginConfig';
import { morphModuleData } from './recipe/morph';
import { patchSnapshot } from './sim/midiRecorder';
import { parseWav } from './sim/takeEdit';
import { seedInternals } from './seedModules';
import { uid } from './store';
import { emptyModularProject, type ModularProject, type Patch } from './types';

const saw = Int16Array.from({ length: 256 }, (_, i) => Math.round((i / 128 - 1) * 32000));

/** Twee Draw-VCO's als poly-groep in één rack; de tekening staat onder de master. */
function project(wave?: string): { p: ModularProject; patch: Patch; ids: string[] } {
  const base = seedInternals(emptyModularProject());
  const proto = base.modules.find((m) => m.typeId === DRAW_TYPE)!;
  const mods = [0, 1].map(() => ({ ...proto, id: uid('mod'), internal: false }));
  const rack = {
    id: uid('rack'), name: 'r', description: '', rows: 2, hpPerRow: 84, kind: 'physical' as const,
    slots: mods.map((m, row) => ({ id: uid('slot'), moduleId: m.id, row, hpOffset: 0 })),
    polyGroups: [{ id: uid('poly'), label: 'vco', voiceCount: 2, members: mods.map((m) => ({ kind: 'module' as const, moduleId: m.id })) }],
  };
  const patch: Patch = {
    id: uid('patch'), name: 'Getekend', voiceCount: 2, rackIds: [rack.id], connections: [], controlState: {}, envelopes: [], lfos: [],
    ...(wave ? { moduleData: { [mods[0]!.id]: { wave } } } : {}),
  };
  const p = { ...base, racks: [...base.racks, rack], modules: [...base.modules, ...mods], patches: [...base.patches, patch], activePatchId: patch.id, activeRackId: rack.id };
  return { p, patch, ids: mods.map((m) => m.id) };
}

describe('getekende golf in de patch', () => {
  it('heen en terug: 256 samples blijven bit-gelijk, ook de uitersten', () => {
    const w = Int16Array.from(saw); w[0] = -32768; w[1] = 32767; w[2] = -1; w[3] = 0;
    expect(Array.from(decodeWave(encodeWave(w))!)).toEqual(Array.from(w));
  });

  it('iets anders dan 256 samples is geen golf', () => {
    expect(decodeWave(undefined)).toBeNull();
    expect(decodeWave('geen base64!')).toBeNull();
    expect(decodeWave(btoa('kort'))).toBeNull();
  });

  it('zonder bewaarde tekening krijgt de Draw-VCO niets (hij speelt zijn eigen golf)', () => {
    const { p, patch } = project();
    expect(drawTables(p, patch)).toEqual([]);
    expect(cmiTables(p, patch)).toEqual([]);
  });

  it('elke stem van de groep krijgt de tekening van de master, naar simulator en Teensy', () => {
    const { p, patch, ids } = project(encodeWave(saw));
    const tables = cmiTables(p, patch);
    expect(tables.map((t) => t.id).sort()).toEqual([...ids].sort());
    for (const t of tables) expect(Array.from(t.table)).toEqual(Array.from(saw));
    // Dezelfde tabel bij elke aanroep: de simulator vergelijkt op identiteit.
    expect(cmiTables(p, patch)[0]!.table).toBe(tables[0]!.table);
    expect(waveFor(patch, ids[0]!)).toBe(tables[0]!.table);
    const frames = cmiTeensyFrames(p, patch);
    expect(frames).toHaveLength(2);
    expect(frames[0]!.data).toEqual(Array.from(saw));
  });

  it('gaat mee in de momentopname van de patch (export en pool) en in de plugin-config', () => {
    const { p, patch, ids } = project(encodeWave(saw));
    const snap = patchSnapshot(p, patch);
    const sp = snap.patches.find((x) => x.id === patch.id)!;
    expect(sp.moduleData?.[ids[0]!]?.wave).toBe(encodeWave(saw));
    expect(cmiTables(snap, sp)).toHaveLength(2);
    const blobs = (JSON.parse(patchPluginConfig(p, patch).json) as { blobs?: { modules: string[]; slot: number }[] }).blobs ?? [];
    expect(blobs).toHaveLength(1);
    expect([...blobs[0]!.modules].sort()).toEqual([...ids].sort());
    expect(blobs[0]!.slot).toBe(0);
  });

  it('een morph houdt de tekening: tot halverwege die van A, daarna die van B', () => {
    const tri = Int16Array.from({ length: 256 }, (_, i) => Math.round((1 - Math.abs(i / 64 - 2)) * 30000));
    const A = { moduleData: { m: { wave: encodeWave(saw) } } } as unknown as Patch;
    const B = { moduleData: { m: { wave: encodeWave(tri) } } } as unknown as Patch;
    expect(morphModuleData(A, B, 0.2)?.m?.wave).toBe(encodeWave(saw));
    expect(morphModuleData(A, B, 0.8)?.m?.wave).toBe(encodeWave(tri));
  });
});

describe('getekende golf als .wav', () => {
  it('één cyclus van 2048 samples, mono, 16 bit; elk achtste sample is een punt van de tekening', () => {
    const wave = Float32Array.from(saw, (v) => v / 32767);
    const wav = parseWav(new Uint8Array(waveToWav(wave)));
    expect(wav.channels).toHaveLength(1);
    expect(wav.channels[0]!).toHaveLength(WAV_CYCLE);
    for (const i of [0, 1, 17, 128, 255]) expect(wav.channels[0]![i * 8]!).toBeCloseTo(wave[i]!, 3);
  });
});
