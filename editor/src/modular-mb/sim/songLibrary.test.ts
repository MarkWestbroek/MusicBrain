import { describe, expect, it } from 'vitest';
import { emptyTrack, newSong, withTrack, type Song } from './song';
import { fetchSong, groupSongs, listSongs, songGroup, songUploadFiles, uploadSong } from './songLibrary';
import { songFromFile, songToFile } from './songFile';
import { DEFAULT_LIBRARY } from './mediaLibrary';
import type { LibraryAsset } from './takeLibrary';

const audio = (v: number): { channels: Float32Array[]; sampleRate: number } =>
  ({ channels: [new Float32Array(4800).fill(v), new Float32Array(4800).fill(v)], sampleRate: 48000 });
function demo(): Song {
  let s: Song = { ...newSong(100), name: 'Kerst Dorp' };
  s = withTrack(s, 0, { ...emptyTrack('Fluit'), audio: audio(0.25) });
  s = withTrack(s, 5, { ...emptyTrack('Harp'), audio: audio(-0.5), gain: 0.4 });
  return s;
}
const when = new Date(2026, 11, 25, 9, 5, 7);
const settings = { ...DEFAULT_LIBRARY, token: 't' };

describe('songLibrary', () => {
  it('maakt een group met naam en tijd, en stuurt song.json plus een wav per opgenomen spoor', () => {
    const g = songGroup(demo(), when);
    expect(g).toBe('mmbsong-kerst-dorp-20261225-090507');
    expect(songUploadFiles(demo(), g).map((f) => f.name)).toEqual([`${g}.song.json`, `${g}.1-Fluit.wav`, `${g}.6-Harp.wav`]);
  });

  it('uploadt in de map opnames/songs met het token, en leest de song terug uit de lijst', async () => {
    const store = new Map<string, Blob>();
    let form: FormData | null = null;
    const post = (async (_u: string, init: RequestInit) => {
      form = init.body as FormData;
      expect((init.headers as Record<string, string>).Authorization).toBe('Bearer t');
      const assets = (form.getAll('file[]') as File[]).map((f) => { store.set(f.name, f); return { slug: f.name, kind: 'data', url: `https://x/${f.name.toLowerCase()}`, group: form!.get('group') }; });
      return new Response(JSON.stringify({ assets }));
    }) as unknown as typeof fetch;
    const up = await uploadSong(demo(), settings, post, when);
    expect(form!.get('folder')).toBe('opnames/songs');
    expect(up.assets).toHaveLength(3);

    // De library geeft de namen hier in kleine letters terug, zonder titel.
    const assets: LibraryAsset[] = [...store.keys()].map((n) => ({ slug: n, kind: 'data', url: `https://x/${n.toLowerCase()}`, group: up.group }));
    const get = (async (u: string) => {
      if (u.includes('/api/media')) return new Response(JSON.stringify({ assets: [...assets, { slug: 'los', kind: 'audio', url: 'https://x/los.wav' }] }));
      const hit = [...store.entries()].find(([n]) => u.endsWith(n.toLowerCase()));
      return hit ? new Response(await hit[1].arrayBuffer()) : new Response('', { status: 404 });
    }) as unknown as typeof fetch;
    const list = await listSongs(settings, get);
    expect(list.map((l) => [l.name, l.wavs.length])).toEqual([['kerst-dorp', 2]]);
    const back = await fetchSong(list[0]!, () => 'nieuw', get);
    expect(back.id).toBe('nieuw');
    expect(back.bpm).toBe(100);
    expect(back.tracks.map((t) => t.name)).toEqual(['Fluit', '', '', '', '', 'Harp']);
    expect(back.tracks[5]!.gain).toBe(0.4);
    expect(back.tracks[5]!.audio!.channels[0]![100]).toBeCloseTo(-0.5, 4);
    expect(back.slots).toBe(8);
  });

  it('zonder token of met een geweigerd token komt er een duidelijke melding', async () => {
    await expect(listSongs({ ...settings, token: '' })).rejects.toThrow(/token/i);
    const no = (async () => new Response('', { status: 403 })) as unknown as typeof fetch;
    await expect(listSongs(settings, no)).rejects.toThrow(/list media/);
  });

  it('nieuwste song eerst; een group zonder song.json telt niet mee', () => {
    const a = (group: string, file: string): LibraryAsset => ({ slug: file, kind: 'data', url: `https://x/${file}`, group });
    const l = groupSongs([a('mmbsong-a-20261224-100000', 'a.song.json'), a('mmbsong-b-20261225-100000', 'b.song.json'), a('mmb-take-20261225-110000', 't.wav')]);
    expect(l.map((x) => x.name)).toEqual(['b', 'a']);
  });

  it('het songbestand op schijf houdt acht sporen', async () => {
    const back = await songFromFile(songToFile(demo()), () => 'n');
    expect(back.tracks).toHaveLength(6);
    expect(back.slots).toBe(8);
  });
});
