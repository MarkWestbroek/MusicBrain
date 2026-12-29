// Modular MB store — useSyncExternalStore pattern (mirrors ES).
// v2 model. `setProject()` migrates v1 inputs on the fly.
// iter-5.7: undo/redo via past/future stacks (Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z).
// Persistentie: het project wordt (debounced) naar localStorage geschreven
// en bij het laden hersteld, zodat een reload werk noch surface-mapping
// kwijtraakt. "Nieuw" of een import overschrijft de bewaarde versie gewoon.

import { useSyncExternalStore } from 'react';
import {
  type ModularProject,
  emptyModularProject,
  migrateProject,
  pruneOrphanGroups,
} from './types';
import { trackSaved } from './recipe/saved';
import { fillMorphTables } from './recipe/morph';

const STORAGE_KEY = 'mmb.project.v1';
// Debounce: knopdrags en surface-CC's muteren de store vele keren per
// seconde; één JSON.stringify per burst is genoeg.
const SAVE_DEBOUNCE_MS = 500;
let saveTimer: ReturnType<typeof setTimeout> | null = null;

function loadPersisted(): ModularProject | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const loaded = migrateProject(JSON.parse(raw));
    return loaded ? fillMorphTables(loaded) : loaded;
  } catch {
    return null;   // corrupt/private mode → schone start
  }
}

function scheduleSave(): void {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
    } catch {
      // Quota vol of private mode: dan geen persistentie — export blijft
      // de betrouwbare route.
    }
  }, SAVE_DEBOUNCE_MS);
}

const persisted = loadPersisted();
/** Eerste keer (niets bewaard): de app zet dan de standaardset neer
 *  (demoSeeds.standardProject), zodat er meteen patches zijn om te kiezen en
 *  te spelen. Niet hier, omdat de seeds `uid` uit deze module gebruiken. */
export const freshStart = persisted === null;
let current: ModularProject = persisted ?? emptyModularProject();
const past: ModularProject[] = [];
const future: ModularProject[] = [];
const HISTORY_MAX = 100;
const COALESCE_MS = 350;
let lastPushAt = 0;

const listeners = new Set<() => void>();

/** Telt elke keer dat het project als geheel vervangen wordt (opstart,
 *  import, Nieuw, preset). De patchcontrole (patchIntake.ts) kijkt hiernaar
 *  en controleert dan alle patches; zij leeft buiten de store omdat ze de
 *  seeds nodig heeft, en die importeren `uid` van hier. */
let replacedCount = 1;
export function projectReplacedCount(): number { return replacedCount; }

function emit(): void {
  scheduleSave();   // elke mutatie loopt via emit() — één bewaarpunt
  for (const l of listeners) l();
}

export function getProject(): ModularProject { return current; }

/** Accepts any unknown input (v1 or v2) and migrates to v2 if recognised.
 *  Reset the undo/redo history (load = nieuw uitgangspunt). */
export function setProject(next: ModularProject | unknown): boolean {
  if (next && typeof next === 'object' && (next as { version?: unknown }).version === 2) {
    current = fillMorphTables(pruneOrphanGroups(next as ModularProject).project);
    past.length = 0; future.length = 0; lastPushAt = 0;
    replacedCount++;
    emit();
    return true;
  }
  const migrated = migrateProject(next);
  if (!migrated) return false;
  current = fillMorphTables(migrated);
  past.length = 0; future.length = 0; lastPushAt = 0;
  replacedCount++;
  emit();
  return true;
}

interface UpdateOptions {
  /** Sla deze edit niet op in de history (b.v. live-engine status). */
  skipHistory?: boolean;
  /** Forceer een nieuwe history-entry, ook als coalescing-window nog open is. */
  forceCommit?: boolean;
}

export function updateProject(
  fn: (p: ModularProject) => ModularProject,
  opts: UpdateOptions = {},
): void {
  const prev = current;
  // Bewaarde versie vastleggen bij de eerste wijziging (recipe/saved.ts).
  const next = trackSaved(prev, fn(prev));
  if (next === prev) return;

  if (!opts.skipHistory) {
    const now = Date.now();
    const coalesce = !opts.forceCommit && (now - lastPushAt) < COALESCE_MS;
    if (!coalesce) {
      past.push(prev);
      if (past.length > HISTORY_MAX) past.shift();
      future.length = 0;
    }
    lastPushAt = now;
  }

  current = next;
  emit();
}

export function undo(): boolean {
  const prev = past.pop();
  if (!prev) return false;
  future.push(current);
  if (future.length > HISTORY_MAX) future.shift();
  current = prev;
  lastPushAt = 0;
  emit();
  return true;
}

export function redo(): boolean {
  const next = future.pop();
  if (!next) return false;
  past.push(current);
  if (past.length > HISTORY_MAX) past.shift();
  current = next;
  lastPushAt = 0;
  emit();
  return true;
}

export function canUndo(): boolean { return past.length > 0; }
export function canRedo(): boolean { return future.length > 0; }

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useModularProject(): ModularProject {
  return useSyncExternalStore(subscribe, getProject, getProject);
}

export function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}
