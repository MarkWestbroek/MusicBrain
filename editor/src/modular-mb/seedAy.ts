// AY ×3: de chip van de ZX Spectrum 128 en de Atari ST als drie-stemmige synth.
// MidiIn → AY (drie kanalen als PolyGroup) → OUT (stereo).

import { seedInternals } from './seedModules';
import { uid } from './store';
import type { ModularProject, ModuleInstance, Patch, PatchConnection, Rack, RackSlot } from './types';

export function seedAyPatch(project: ModularProject): ModularProject {
  // Altijd de interne modules bijwerken: een ouder project kent de AY nog niet.
  const p = seedInternals(project);
  const fresh = (tid: string): ModuleInstance => {
    const proto = p.modules.find((m) => m.typeId === tid)!;
    return { ...proto, id: uid('mod'), internal: false, visual: proto.visual };
  };
  const mi = fresh('tp_mmb_midiin');
  const ay = fresh('tp_mmb_ay');
  const out = fresh('tp_mmb_out');
  const N = 3;

  let offset = 0;
  const slot = (m: ModuleInstance): RackSlot => {
    const s: RackSlot = { id: uid('slot'), moduleId: m.id, row: 0, hpOffset: offset };
    offset += m.visual.hpWidth;
    return s;
  };
  const rack: Rack = {
    id: uid('rack'), name: 'AY ×3',
    description: 'MidiIn → AY (drie kanalen als PolyGroup) → OUT (stereo).',
    rows: 1, hpPerRow: 64,
    slots: [slot(mi), slot(ay), slot(out)],
    kind: 'physical',
    polyGroups: [{
      id: uid('poly'), label: 'AY', voiceCount: N,
      members: Array.from({ length: N }, (_, i) => ({ kind: 'cell' as const, moduleId: ay.id, cellGroupId: 'voice', cellIndex: i })),
    }],
  };
  rack.hpPerRow = Math.max(64, offset + 4);

  const c = (fm: ModuleInstance, fp: string, tm: ModuleInstance, tp: string): PatchConnection => ({
    id: uid('conn'), from: { moduleId: fm.id, portId: fp }, to: { moduleId: tm.id, portId: tp },
  });
  const patch: Patch = {
    id: uid('patch'), name: 'AY ×3 (Spectrum / Atari ST)',
    description: 'De geluidschip AY-3-8910 als drie-stemmige synth: drie blokgolven, over links, midden en rechts verdeeld, met een volume dat na de aanslag in stappen zakt zoals een tracker dat deed (Decay). Speel hoog en hoor dat sommige noten iets vals zijn: de chip kan niet elke frequentie maken, en Clock (ZX, CPC, ST) bepaalt welke. Voor de buzzer-bas van de Atari ST: zet op kanaal A Tone uit en Env aan, en Env op Buzz. Zet Noise aan en Tone uit op een kanaal voor een snaredrum.',
    voiceCount: N,
    rackIds: [rack.id],
    connections: [
      c(mi, 'pitch', ay, 'voct_1'),
      c(mi, 'gate', ay, 'gate_1'),
      c(ay, 'out_l', out, 'l'),
      c(ay, 'out_r', out, 'r'),
    ],
    controlState: {
      [mi.id]: { channel: 0, voiceCount: N, steal: 0 },
      [ay.id]: { clock: 0, level_1: 13, tone_1: 1, noise_1: 0, env_1: 0, level_2: 13, tone_2: 1, noise_2: 0, env_2: 0, level_3: 13, tone_3: 1, noise_3: 0, env_3: 0,
        noise: 8, env_shape: 0, env_rate: 0.5, env_mode: 0, env_oct: 0, decay: 0.45, spread: 0.6, level: 0.8 },
      [out.id]: { level: 0.85 },
    },
    envelopes: [], lfos: [],
  };

  return {
    ...p,
    racks: [...p.racks, rack],
    modules: [...p.modules, mi, ay, out],
    patches: [...p.patches, patch],
    activeRackId: rack.id,
    activePatchId: patch.id,
  };
}
