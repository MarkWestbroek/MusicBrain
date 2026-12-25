// songLoading: laadt ≣ Sporen nu een song uit een link (`?song=`)? Zo'n
// bestand is tientallen MB's; op een telefoon duurt dat even, en zonder
// melding leek het lege vierspoorsraster de song zelf.

import { useSyncExternalStore } from 'react';

export interface SongLoading { phase: 'ophalen' | 'uitpakken'; got: number; total: number | null }
let now: SongLoading | null = null;
const listeners = new Set<() => void>();

export function getSongLoading(): SongLoading | null { return now; }
export function setSongLoading(next: SongLoading | null): void {
  now = next;
  for (const l of listeners) l();
}
export function useSongLoading(): SongLoading | null {
  return useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => now, () => null);
}
