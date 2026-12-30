// Drumstel: een akoestisch drumstel als samplerbank op de General MIDI-noten.
// MidiIn → SAMPLER (acht stem-cellen als PolyGroup, bank 31) → OUT (stereo).
//
// De bank is de MuldjordKit (Lars Muldjord, FreePats-versie, CC BY 4.0),
// omgezet met tools/mmb-wasm/muldjord-to-mmbs.mjs: aanslaglagen per trommel,
// elke klap speelt helemaal uit (one-shot).

import { seedInternals } from './seedModules';
import { uid } from './store';
import type { ModularProject, ModuleInstance, Patch, PatchConnection, Rack, RackSlot } from './types';

/** Bank-knop van de sampler voor het drumstel (editor/scripts/bank-index.mjs). */
export const DRUMKIT_BANK = 31;

export function seedDrumKitPatch(project: ModularProject): ModularProject {
  const p = seedInternals(project);
  const fresh = (tid: string): ModuleInstance => {
    const proto = p.modules.find((m) => m.typeId === tid)!;
    return { ...proto, id: uid('mod'), internal: false, visual: proto.visual };
  };
  const mi = fresh('tp_mmb_midiin');
  const smp = fresh('tp_mmb_sampler');
  const out = fresh('tp_mmb_out');
  const N = 8;

  let offset = 0;
  const slot = (m: ModuleInstance): RackSlot => {
    const s: RackSlot = { id: uid('slot'), moduleId: m.id, row: 0, hpOffset: offset };
    offset += m.visual.hpWidth;
    return s;
  };
  const rack: Rack = {
    id: uid('rack'), name: 'Drumstel',
    description: 'MidiIn → SAMPLER (acht stem-cellen als PolyGroup, bank 31) → OUT (stereo).',
    rows: 1, hpPerRow: 64,
    slots: [slot(mi), slot(smp), slot(out)],
    kind: 'physical',
    polyGroups: [{
      id: uid('poly'), label: 'SAMPLER', voiceCount: N,
      members: Array.from({ length: N }, (_, i) => ({ kind: 'cell' as const, moduleId: smp.id, cellGroupId: 'voice', cellIndex: i })),
    }],
  };
  rack.hpPerRow = Math.max(64, offset + 4);

  const c = (fm: ModuleInstance, fp: string, tm: ModuleInstance, tp: string): PatchConnection => ({
    id: uid('conn'), from: { moduleId: fm.id, portId: fp }, to: { moduleId: tm.id, portId: tp },
  });
  const patch: Patch = {
    id: uid('patch'), name: 'Drumstel (MuldjordKit)',
    description: 'Een akoestisch drumstel op de General MIDI-noten: basdrum 35/36, snare 38/40 (37 = gedempte slag), hihat 42 dicht, 44 pedaal, 46 open, toms 41/43, 45/47, 48 en 50, crash 49/57, china 52, ride 51/59 en de bel op 53. '
      + 'Elke trommel heeft drie tot acht aanslaglagen: zacht spelen geeft een ander sample, niet alleen een zachter. Acht klappen tegelijk; een nieuwe klap neemt de oudste stem. '
      + 'Samples: MuldjordKit van Lars Muldjord (FreePats-versie), CC BY 4.0.',
    voiceCount: N,
    rackIds: [rack.id],
    connections: [
      c(mi, 'pitch', smp, 'voct_1'),
      c(mi, 'gate', smp, 'gate_1'),
      c(mi, 'vel', smp, 'vel_1'),
      c(smp, 'out_l', out, 'l'),
      c(smp, 'out_r', out, 'r'),
    ],
    controlState: {
      [mi.id]: { channel: 0, voiceCount: N, steal: 0 },
      [smp.id]: { bank: DRUMKIT_BANK, level: 0.8 },
      [out.id]: { level: 0.85 },
    },
    envelopes: [], lfos: [],
  };

  return {
    ...p,
    racks: [...p.racks, rack],
    modules: [...p.modules, mi, smp, out],
    patches: [...p.patches, patch],
    activeRackId: rack.id,
    activePatchId: patch.id,
  };
}
