// Register van module-editors (ED-ST-1 stap 4): welk moduletype welke editor
// heeft, en één plek om er een te openen. De vensters zelf staan in
// ModuleEditorHost.tsx; de bovenbalk (Klank ▾), het paneel, rechtsklik en het
// front roepen allemaal openModuleEditor() aan.

import { useSyncExternalStore } from 'react';

export type ModuleEditorId = 'page4' | 'dx7' | 'wave' | 'sample' | 'multisample' | 'zang';

export interface ModuleEditorInfo {
  id: ModuleEditorId;
  /** Tekst op een knop of in een menu. */
  label: string;
  /** Kort, voor het knopje op een paneel. */
  short: string;
  title: string;
  /** Ook in de speelmodus boven het front (de speelmodus blijft klein). */
  play?: boolean;
}

export const MODULE_EDITORS: Record<ModuleEditorId, ModuleEditorInfo> = {
  page4: { id: 'page4', label: '📟 Fairlight Page 4 / D', short: 'PAGE 4', play: true,
    title: 'De Fairlight CMI, groen op zwart. Page 4: kies een harmonische en teken hoe hard hij is over de noot. Page D: de golfvorm over de noot, en als bonus het profiel in 3D. Ook UIT SAMPLE en de CMI-bank zitten hier.' },
  dx7: { id: 'dx7', label: '🎛 DX7', short: 'DX7',
    title: 'DX7-patch bewerken: algoritme, operators, envelopes. Je hoort elke wijziging meteen in alle DX7-modules. Hier laad je ook een eigen bank (.syx).' },
  wave: { id: 'wave', label: '🖊 Wave', short: 'WAVE',
    title: 'Teken een single-cycle golfvorm en push die live naar een Draw-VCO, Morph-WT (USER-bank) of CMI-stem' },
  sample: { id: 'sample', label: '🎧 Sample', short: 'SAMPLE',
    title: 'Laad een audiobestand in een slot van de samplebank (SAMPLER-modules in de simulator én, indien verbonden, PSRAM + SD op de Teensy)' },
  multisample: { id: 'multisample', label: '🎹 Multisample', short: 'MULTI',
    title: 'Eén lange opname (C1 zacht/midden/hard, C2 idem, …) ontleden tot een keymap: toonhoogte, velocity-lagen, uitsterving en loop-punten' },
  zang: { id: 'zang', label: '🎤 Zang', short: 'ZANG',
    title: 'Woorden om te zingen: spreek in of kies een wav, typ de lettergrepen, en de module ZANG zingt ze op de noten die je speelt' },
};

/** Moduletype → zijn editors, de eerste is de hoofdeditor. */
const BY_TYPE: Record<string, ModuleEditorId[]> = {
  tp_mmb_cmi: ['page4', 'wave'],
  tp_mmb_dx7: ['dx7'],
  tp_mmb_draw_vco: ['wave'],
  tp_mmb_morph_wt: ['wave'],
  tp_mmb_sampler: ['sample', 'multisample'],
  tp_mmb_tapestrip: ['sample'],
  tp_mmb_percuter: ['sample'],
  tp_mmb_zang: ['zang'],
};

export function editorsFor(typeId: string): ModuleEditorInfo[] {
  return (BY_TYPE[typeId] ?? []).map((id) => MODULE_EDITORS[id]);
}

/** De moduletypes met een editor (voor de test tegen het contract). */
export const MODULE_EDITOR_TYPES: readonly string[] = Object.keys(BY_TYPE);

/** De editors die bij de modules horen, zonder dubbelen, in de volgorde van de modules. */
export function editorsForModules(modules: readonly { id: string; typeId: string }[]): { editor: ModuleEditorInfo; moduleId: string }[] {
  const seen = new Set<ModuleEditorId>();
  const out: { editor: ModuleEditorInfo; moduleId: string }[] = [];
  for (const m of modules) for (const e of editorsFor(m.typeId)) {
    if (seen.has(e.id)) continue;
    seen.add(e.id);
    out.push({ editor: e, moduleId: m.id });
  }
  return out;
}

// ─── Welke editor staat open ────────────────────────────────────────────────

export interface OpenEditor { id: ModuleEditorId; moduleId?: string }

let current: OpenEditor | null = null;
const listeners = new Set<() => void>();
function emit(): void { for (const l of listeners) l(); }

/** Open een editor; met moduleId richt hij zich op die module waar dat kan. */
export function openModuleEditor(id: ModuleEditorId, moduleId?: string): void {
  current = moduleId ? { id, moduleId } : { id };
  emit();
}
export function closeModuleEditor(): void {
  if (!current) return;
  current = null;
  emit();
}
export function getOpenEditor(): OpenEditor | null { return current; }
export function useOpenEditor(): OpenEditor | null {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => { listeners.delete(l); }; },
    () => current, () => null);
}
