// songLibrary: een song (≣ Sporen) bewaren in en laden uit de media library
// van musicbrain.nl, met hetzelfde token en dezelfde API als een take
// (mediaLibrary.ts). Een song gaat als losse bestanden in één `group`:
//
//   <group>.song.json        tempo, sporen, MIDI, knopbewegingen, patches
//   <group>.<n>-<naam>.wav   de opname van spoor n (24 bit)
//
// Dat zijn de bestanden van het songbestand (songFile.ts) zonder de zip, en
// zonder de .mid en .auto.json: die staan al in song.json. Laden zoekt op de
// map `opnames/songs`; de wavs moeten publiek leesbaar zijn, net als bij takes.

import { LibraryError, uploadTake, type LibrarySettings, type UploadedAsset } from './mediaLibrary';
import { fetchAsset, type LibraryAsset } from './takeLibrary';
import { songFromParts, songParts } from './songFile';
import type { Song } from './song';

export const SONG_FOLDER = 'opnames/songs';
export const SONG_TAG = 'song';

const safe = (s: string): string => s.trim().toLowerCase().replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
const pad = (n: number): string => String(n).padStart(2, '0');

/** `mmbsong-<naam>-YYYYMMDD-HHMMSS`: uniek per keer bewaren. */
export function songGroup(song: Song, now = new Date()): string {
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `mmbsong-${safe(song.name) || 'song'}-${stamp}`;
}

/** De bestanden die naar de library gaan (los te testen). */
export function songUploadFiles(song: Song, group: string): { name: string; blob: Blob }[] {
  return songParts(song)
    .filter((f) => f.name === 'song.json' || f.name.endsWith('.wav'))
    .map((f) => (f.name === 'song.json'
      ? { name: `${group}.song.json`, blob: new Blob([f.data as Uint8Array<ArrayBuffer>], { type: 'application/json' }) }
      : { name: `${group}.${f.name}`, blob: new Blob([f.data as Uint8Array<ArrayBuffer>], { type: 'audio/wav' }) }));
}

export async function uploadSong(song: Song, s: LibrarySettings, fetchImpl: typeof fetch = fetch, now = new Date()): Promise<{ group: string; assets: UploadedAsset[] }> {
  const group = songGroup(song, now);
  const files = songUploadFiles(song, group);
  const assets = await uploadTake({ group, files }, { ...s, folder: SONG_FOLDER, tags: [SONG_TAG] }, fetchImpl);
  return { group, assets };
}

export interface LibrarySong { group: string; name: string; json: LibraryAsset; wavs: LibraryAsset[] }

const fileName = (a: LibraryAsset): string => a.title ?? decodeURIComponent(a.url.split('/').pop() ?? '');

/** Puur: de songs in een lijst assets, nieuwste eerst. */
export function groupSongs(assets: readonly LibraryAsset[]): LibrarySong[] {
  const by = new Map<string, LibraryAsset[]>();
  for (const a of assets) if (a.group) by.set(a.group, [...(by.get(a.group) ?? []), a]);
  const out: LibrarySong[] = [];
  for (const [group, list] of by) {
    const json = list.find((a) => fileName(a).toLowerCase().endsWith('.song.json'));
    if (!json) continue;
    out.push({ group, name: group.replace(/^mmbsong-/, '').replace(/-\d{8}-\d{6}$/, ''), json, wavs: list.filter((a) => fileName(a).toLowerCase().endsWith('.wav')) });
  }
  return out.sort((x, y) => y.group.slice(-15).localeCompare(x.group.slice(-15)));
}

export async function listSongs(s: LibrarySettings, fetchImpl: typeof fetch = fetch): Promise<LibrarySong[]> {
  if (!s.token.trim()) throw new LibraryError('Geen API-token ingesteld (vinkje "list media" nodig). Stel het in bij Simulatie → Library.');
  let res: Response;
  try {
    res = await fetchImpl(`${s.endpoint}?${new URLSearchParams({ folder: SONG_FOLDER })}`, { headers: { Authorization: `Bearer ${s.token.trim()}` } });
  } catch (err) {
    throw new LibraryError(`Library niet bereikbaar (${err instanceof Error ? err.message : String(err)}).`);
  }
  if (res.status === 401) throw new LibraryError('Token ongeldig, verlopen of ingetrokken.');
  if (res.status === 403) throw new LibraryError('Token mist het vinkje "list media" (scope media:read).');
  if (!res.ok) throw new LibraryError(`Lijst ophalen mislukt: HTTP ${res.status}.`);
  const body = await res.json().catch(() => null) as { assets?: unknown } | null;
  if (!body || !Array.isArray(body.assets)) throw new LibraryError('Onverwacht antwoord van de library (geen assets).');
  return groupSongs(body.assets as LibraryAsset[]);
}

/** De bestanden van één song ophalen en er weer een song van maken. */
export async function fetchSong(ls: LibrarySong, newId: () => string, fetchImpl: typeof fetch = fetch): Promise<Song> {
  const files = new Map<string, Uint8Array>();
  files.set('song.json', await fetchAsset(ls.json, fetchImpl));
  const prefix = `${ls.group}.`.toLowerCase();
  for (const a of ls.wavs) {
    const n = fileName(a);
    const key = n.toLowerCase().startsWith(prefix) ? n.slice(prefix.length) : n;
    const bytes = await fetchAsset(a, fetchImpl);
    files.set(key, bytes);
    files.set(key.toLowerCase(), bytes);   // de library mag namen in kleine letters teruggeven
  }
  return songFromParts(files, newId);
}
