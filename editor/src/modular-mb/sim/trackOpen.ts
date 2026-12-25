// trackOpen: van een spoor in ≣ Sporen terug naar waar het mee gespeeld is.
// Elk spoor bewaart zijn patch (momentopname), zijn MIDI en zijn
// knopbewegingen. `openTrack` maakt die patch actief (als nieuwe patch in het
// project, één keer per spoor) en zet de MIDI met de knopbewegingen in de
// MIDI-speler; de editor gaat naar de Simulatie-tab. Zo kun je een spoor
// nalopen, aanpassen en opnieuw opnemen.

import { useSyncExternalStore } from 'react';
import { trackAutomationFile } from '../automation';
import { admitActivePatch } from '../patchIntake';
import { getProject, uid, updateProject } from '../store';
import { offerLinkMidi, type LinkMidi } from './linkOpen';
import { encodeSmf } from './midiRecorder';
import { songMs, type Song, type SongTrack } from './song';
import { addPatchSnapshot } from './takeLibrary';

const safe = (s: string): string => s.trim().replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'spoor';

/** Kan dit spoor ergens heen? Alleen als er een patch of MIDI in zit. */
export function trackHasSource(t: SongTrack | undefined): boolean {
  return !!t && (t.patch !== null || t.midi.length > 0);
}

/** Puur: de MIDI van het spoor als .mid, met de knopbewegingen erbij. */
export function trackMidiFile(t: SongTrack, song: Song): LinkMidi | null {
  if (t.midi.length === 0) return null;
  const bytes = encodeSmf(t.midi, { lengthMs: songMs(song), name: t.name, bpm: song.bpm, beatsPerBar: song.beatsPerBar });
  const auto = trackAutomationFile(t.patch, t.automation ?? [], songMs(song));
  return { bytes, name: `${safe(t.name)}.mid`, auto: auto ? new TextEncoder().encode(JSON.stringify(auto)) : null };
}

/** Welke patch in het project hoort bij welk spoor (deze sessie), zodat
 *  twee keer klikken geen tweede kopie geeft. */
const opened = new Map<string, string>();

export function openTrack(t: SongTrack, song: Song): { patch: string | null; midi: boolean } {
  let patchName: string | null = null;
  if (t.patch) {
    const have = opened.get(t.id);
    const existing = have ? getProject().patches.find((p) => p.id === have) : undefined;
    if (existing) {
      updateProject((p) => ({ ...p, activePatchId: existing.id }));
      patchName = existing.name;
    } else {
      const snap = t.patch;
      const label = `Spoor ${t.name || '?'}`;
      updateProject((p) => addPatchSnapshot(p, snap, label, uid), { forceCommit: true });
      admitActivePatch('uit een spoor');
      const id = getProject().activePatchId;
      if (id) opened.set(t.id, id);
      patchName = getProject().patches.find((p) => p.id === id)?.name ?? label;
    }
  }
  const midi = trackMidiFile(t, song);
  if (midi) offerLinkMidi(midi);
  requestSimTab();
  return { patch: patchName, midi: midi !== null };
}

// ── de editor: staat hij open (niet de speelmodus), en naar de Simulatie-tab ──
let editorOpen = false;
const openListeners = new Set<() => void>();
export function publishEditorOpen(open: boolean): void {
  if (editorOpen === open) return;
  editorOpen = open;
  for (const l of openListeners) l();
}
export function useEditorOpen(): boolean {
  return useSyncExternalStore((l) => { openListeners.add(l); return () => { openListeners.delete(l); }; }, () => editorOpen, () => false);
}
const tabListeners = new Set<() => void>();
export function onSimTabRequest(fn: () => void): () => void { tabListeners.add(fn); return () => { tabListeners.delete(fn); }; }
export function requestSimTab(): void { for (const fn of tabListeners) fn(); }
