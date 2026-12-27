// Staat de MIDI-IN van de actieve patch klaar voor het lint? Het lint speelt
// een ankernoot plus pitch bend; dat klinkt alleen traploos als de MIDI-IN
// de bend in de toonhoogte vouwt (`bendPitch` aan) met hetzelfde bereik als
// het lint (`bendRange`), of als de patch `cv_bend` zelf bekabelt (dan níet
// ook nog vouwen, anders buigt hij dubbel). Klaarzetten gaat vanzelf bij de
// eerste aanraking en loopt via het ene schrijfpad (setPatchControl):
// poly-fan-out, Teensy-poke en opslag in de patch. Terug op het klavier
// krijgt de patch zijn eigen bereik terug, anders buigt het wiel ±24.

import { setPatchControl } from '../setPatchControl';
import { getProject } from '../store';
import { defaultValueOf, resolveControls, type ModularProject, type Patch } from '../types';
import { ribbonReady } from './ribbonLayout';

export interface RibbonMidiIn {
  /** Er is een MIDI-IN in de patch. */
  present: boolean;
  /** Bendbereik van de MIDI-IN nu, in halve tonen. */
  range: number;
  ready: (range: number) => boolean;
  /** Laat de bend klinken en zet `bendRange` op `range` (het lint). */
  fix: (range: number) => void;
  /** Laat de bend klinken met het bereik van de patch (buigen op de toetsen,
   *  pitchwiel). Doet niets als de patch al buigt. */
  enableBend: () => void;
}

// Het bereik dat het lint verving; in localStorage, zodat een herladen
// pagina de patch niet met het lintbereik laat zitten.
const PREV_KEY = 'mb.ribbon.prevRange';
interface PrevRange { patchId: string; moduleId: string; range: number; set: number }
function readPrev(): PrevRange | null {
  try { const v = JSON.parse(localStorage.getItem(PREV_KEY) ?? 'null') as PrevRange | null; return v && typeof v.range === 'number' ? v : null; } catch { return null; }
}
function writePrev(v: PrevRange | null): void {
  try { if (v) localStorage.setItem(PREV_KEY, JSON.stringify(v)); else localStorage.removeItem(PREV_KEY); } catch { /* geen opslag */ }
}
/** Van het lint af: zet het bereik van de patch terug, tenzij iemand er
 *  intussen zelf aan draaide. */
export function restoreBendRange(): void {
  const prev = readPrev();
  if (!prev) return;
  writePrev(null);
  const now = getProject().patches.find((p) => p.id === prev.patchId)?.controlState[prev.moduleId]?.bendRange;
  if (now === prev.set) setPatchControl(prev.patchId, prev.moduleId, 'bendRange', prev.range);
}

export function ribbonMidiIn(patch: Patch | undefined, project: ModularProject): RibbonMidiIn {
  const none: RibbonMidiIn = { present: false, range: 2, ready: () => true, fix: () => { /* niets te doen */ }, enableBend: () => { /* idem */ } };
  if (!patch) return none;
  const inPatch = new Set([
    ...patch.connections.flatMap((c) => [c.from.moduleId, c.to.moduleId]),
    ...project.racks.filter((r) => patch.rackIds.includes(r.id)).flatMap((r) => r.slots.map((s) => s.moduleId)),
  ]);
  const midi = project.modules.find((m) => m.typeId === 'tp_mmb_midiin' && inPatch.has(m.id));
  if (!midi) return none;
  const controls = resolveControls(midi, project.moduleTypes);
  const value = (id: string): unknown => {
    const c = controls.find((x) => x.id === id);
    return patch.controlState[midi.id]?.[id] ?? (c ? defaultValueOf(c) : undefined);
  };
  const cabled = patch.connections.some((c) => c.from.moduleId === midi.id && c.from.portId === 'cv_bend');
  const bends = (): boolean => cabled || Number(value('bendPitch') ?? 0) >= 0.5;
  const enableBend = (): void => { if (!bends()) setPatchControl(patch.id, midi.id, 'bendPitch', 1); };
  return {
    present: true,
    range: Number(value('bendRange') ?? 2),
    ready: (range) => ribbonReady(bends(), value('bendRange'), range),
    enableBend,
    fix: (range) => {
      enableBend();
      const old = Number(value('bendRange') ?? 2);
      if (old === range) return;
      const prev = readPrev();
      const same = prev && prev.patchId === patch.id && prev.moduleId === midi.id && prev.set === old;
      if (!same) restoreBendRange();                       // een vorige patch eerst terug
      writePrev({ patchId: patch.id, moduleId: midi.id, range: same ? prev.range : old, set: range });
      setPatchControl(patch.id, midi.id, 'bendRange', range);
    },
  };
}
