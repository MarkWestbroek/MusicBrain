// Staat het sporenpaneel (≣ Sporen) open? Eén stand voor de knop bij het
// toetsenbord en die in de transportbalk rechtsboven (ED-ST-1 stap 2), per
// browser onthouden.

import { useSyncExternalStore } from 'react';

const KEY = 'mb.front.tracks';
let open: boolean | null = null;
const listeners = new Set<() => void>();

function read(): boolean {
  if (open === null) {
    try { open = localStorage.getItem(KEY) === '1'; } catch { open = false; }
  }
  return open;
}

export function getTracksOpen(): boolean { return read(); }

export function setTracksOpen(next: boolean): void {
  if (read() === next) return;
  open = next;
  try { localStorage.setItem(KEY, next ? '1' : '0'); } catch { /* geen opslag */ }
  for (const l of listeners) l();
}

export function useTracksOpen(): boolean {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => { listeners.delete(l); }; },
    read, () => false);
}
