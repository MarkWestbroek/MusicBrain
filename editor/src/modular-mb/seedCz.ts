// CZ ×N: de Casio CZ-101 had vier stemmen met twee lijnen (of acht met één).
// MidiIn → [CZ]×N (PolyGroup) → MIXER → OUT, de stemmen iets uitgewaaierd
// over links en rechts.

import { seedInternals } from './seedModules';
import { uid } from './store';
import type { ControlValue, ModularProject, ModuleInstance, Patch, PatchConnection, PolyGroup, Rack, RackSlot } from './types';

export function seedCzPolyPatch(project: ModularProject, voiceCount = 4): ModularProject {
  const N = Math.max(2, Math.min(8, Math.round(voiceCount)));
  const mixerTypeId = N > 4 ? 'tp_mmb_mixer8' : 'tp_mmb_mixer';
  const needed = ['tp_mmb_midiin', 'tp_mmb_cz', mixerTypeId, 'tp_mmb_out'];
  const missing = needed.some((tid) => !project.moduleTypes.some((t) => t.id === tid));
  const p = missing ? seedInternals(project) : project;

  const fresh = (tid: string): ModuleInstance => {
    const proto = p.modules.find((m) => m.typeId === tid)!;
    return { ...proto, id: uid('mod'), internal: false, visual: proto.visual };
  };
  const mi     = fresh('tp_mmb_midiin');
  const voices = Array.from({ length: N }, () => fresh('tp_mmb_cz'));
  const master = voices[0]!;
  const mixer  = fresh(mixerTypeId);
  const out    = fresh('tp_mmb_out');

  const voiceOffset = mi.visual.hpWidth;
  const mixerOffset = voiceOffset + master.visual.hpWidth;
  const outOffset   = mixerOffset + mixer.visual.hpWidth;
  const slots: RackSlot[] = [
    { id: uid('slot'), moduleId: mi.id,    row: 0, hpOffset: 0 },
    ...voices.map((d, vi) => ({ id: uid('slot'), moduleId: d.id, row: vi, hpOffset: voiceOffset })),
    { id: uid('slot'), moduleId: mixer.id, row: 0, hpOffset: mixerOffset },
    { id: uid('slot'), moduleId: out.id,   row: 0, hpOffset: outOffset },
  ];
  const polyGroups: PolyGroup[] = [{
    id: uid('poly'), label: 'CZ', voiceCount: N,
    members: voices.map((d) => ({ kind: 'module' as const, moduleId: d.id })),
  }];
  const rack: Rack = {
    id: uid('rack'), name: `CZ ×${N}`,
    description: `MidiIn → [CZ]×${N} (PolyGroup) → ${N > 4 ? 'MIXER-8' : 'MIXER'} → OUT.`,
    rows: N, hpPerRow: Math.max(64, outOffset + out.visual.hpWidth + 4),
    slots,
    kind: 'physical',
    polyGroups,
  };

  const c = (fm: ModuleInstance, fp: string, tm: ModuleInstance, tp: string): PatchConnection => ({
    id: uid('conn'),
    from: { moduleId: fm.id, portId: fp },
    to:   { moduleId: tm.id, portId: tp },
  });
  const patch: Patch = {
    id: uid('patch'), name: `CZ ×${N}`,
    description: `${N} stemmen met phase distortion, naar de Casio CZ-101. Er zit geen filter in: de knop DCW maakt de fase van een sinus scheef, en hoe schever, hoe feller. Draai aan DCW en Env (hoeveel de envelope de klank opent), kies met Wave 1 en Wave 2 de golfvorm van elke lijn (Reso 1 tot 3 klinken als een filter met resonantie) en probeer Ring. Het modwiel opent de klank verder.`,
    voiceCount: N,
    rackIds: [rack.id],
    connections: [
      c(mi, 'pitch',  master, 'voct'),
      c(mi, 'gate',   master, 'gate'),
      c(mi, 'cv_mod', master, 'dcw'),
      c(master, 'out', mixer, 'in1'),
      c(mixer, 'out_l', out, 'l'),
      c(mixer, 'out_r', out, 'r'),
    ],
    controlState: {
      [mi.id]:     { channel: 0, voiceCount: N, steal: 0, bendPitch: 1 },
      [master.id]: { wave1: 0, wave2: 1, dcw: 0.1, envamt: 0.75, wattack: 0, wdecay: 0.5, wsustain: 0.2, wrelease: 0.45,
        attack: 0, decay: 0.55, sustain: 0.75, release: 0.45, interval: 0, fine: 0.14, mix: 0.5, ring: 0, keyfollow: 0.3, level: 0.8 },
      [mixer.id]:  Object.fromEntries(Array.from({ length: N }, (_, i) => [[`vol${i + 1}`, 0.5], [`pan${i + 1}`, N > 1 ? -0.4 + 0.8 * i / (N - 1) : 0]]).flat()) as Record<string, ControlValue>,
      [out.id]:    { level: 0.8 },
    },
    envelopes: [], lfos: [],
  };

  return {
    ...p,
    racks:        [...p.racks, rack],
    modules:      [...p.modules, mi, ...voices, mixer, out],
    patches:      [...p.patches, patch],
    activeRackId:  rack.id,
    activePatchId: patch.id,
  };
}
