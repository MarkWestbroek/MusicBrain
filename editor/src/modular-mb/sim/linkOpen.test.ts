import { describe, expect, it } from 'vitest';
import { fetchLinkMidi, fetchLinkSong, offerLinkMidi, onLinkMidi, parseLink, planLink } from './linkOpen';
import { PATCH_CATALOG } from '../patchCatalog';
import { emptyModularProject } from '../types';
import { seedInternals } from '../seedModules';
import type { ModularProject, Patch } from '../types';

function sampler(): { project: ModularProject; patch: Patch } {
  const entry = PATCH_CATALOG.find((e) => e.label.includes('Sampler ×8 (cellen)'));
  if (!entry) throw new Error('geen sampler-seed in de catalogus');
  const project = entry.build(seedInternals(emptyModularProject()));
  const patch = project.patches.find((p) => p.id === project.activePatchId) as Patch;
  return { project, patch };
}

describe('linkOpen', () => {
  it('leest midi, auto, set en bank uit de link', () => {
    const l = parseLink('?patch=x&midi=https%3A%2F%2Fa.nl%2Fb.mid&set=sampler.bank=27&set=vibe.rate=0.26&bank=24=gu-pizz.mmbs');
    expect(l.midi).toBe('https://a.nl/b.mid');
    expect(l.sets).toEqual(['sampler.bank=27', 'vibe.rate=0.26']);
    expect(l.banks).toEqual(['24=gu-pizz.mmbs']);
  });

  it('set schrijft op elke sampler in de patch, bank volgt de nieuwe bank-knop', () => {
    const { project, patch } = sampler();
    const plan = planLink(project, patch, { midi: null, auto: null, sets: ['sampler.bank=27'], banks: ['x.mmbs'] }, ['x.mmbs']);
    expect(plan.errors).toEqual([]);
    expect(plan.writes.length).toBeGreaterThan(0);
    expect(plan.writes.every((w) => w.controlId === 'bank' && w.value === 27)).toBe(true);
    expect(plan.simBanks).toEqual({ 27: 'x.mmbs' });
  });

  it('meldt wat niet kan en schrijft dat niet', () => {
    const { project, patch } = sampler();
    const plan = planLink(project, patch, { midi: null, auto: null,
      sets: ['bestaatniet.x=1', 'sampler.bestaatniet=1', 'sampler.bank=hoog', 'rommel'], banks: ['weg.mmbs', '../x'] }, ['x.mmbs']);
    expect(plan.writes).toEqual([]);
    expect(plan.simBanks).toEqual({});
    expect(plan.errors).toHaveLength(6);
  });

  it('haalt de .mid op en weigert wat geen .mid is', async () => {
    const mid = new Uint8Array([0x4D, 0x54, 0x68, 0x64, 0, 0, 0, 6]);
    const ok = (async () => new Response(mid)) as unknown as typeof fetch;
    const m = await fetchLinkMidi({ midi: 'https://a.nl/kerst/harp%201.mid', auto: null, sets: [], banks: [] }, ok);
    expect(m?.name).toBe('harp 1.mid');
    expect(m?.bytes.length).toBe(8);
    const html = (async () => new Response('<html>')) as unknown as typeof fetch;
    await expect(fetchLinkMidi({ midi: 'https://a.nl/b.mid', auto: null, sets: [], banks: [] }, html)).rejects.toThrow(/geen .mid/);
    await expect(fetchLinkMidi({ midi: 'javascript:alert(1)', auto: null, sets: [], banks: [] }, ok)).rejects.toThrow(/http/);
    const gone = (async () => new Response('', { status: 404 })) as unknown as typeof fetch;
    await expect(fetchLinkMidi({ midi: 'https://a.nl/b.mid', auto: null, sets: [], banks: [] }, gone)).rejects.toThrow(/404/);
  });

  it('haalt een songbestand op en weigert wat geen zip is', async () => {
    const l = parseLink('?song=https%3A%2F%2Fa.nl%2Fkerst%2Fdorp.mmbsong.zip');
    const zip = (async () => new Response(new Uint8Array([0x50, 0x4B, 3, 4]))) as unknown as typeof fetch;
    expect((await fetchLinkSong(l, zip))?.name).toBe('dorp.mmbsong.zip');
    const html = (async () => new Response('<html>')) as unknown as typeof fetch;
    await expect(fetchLinkSong(l, html)).rejects.toThrow(/geen songbestand/);
    expect(await fetchLinkSong(parseLink('?patch=x'), zip)).toBeNull();
  });

  it('meldt de voortgang van een song, met en zonder bekende lengte, en stopt boven de grens', async () => {
    const l = parseLink('?song=https%3A%2F%2Fa.nl%2Fdorp.mmbsong.zip');
    const parts = [new Uint8Array([0x50, 0x4B, 3, 4]), new Uint8Array(1500).fill(7), new Uint8Array(1_200_000).fill(9)];
    const size = parts.reduce((n, x) => n + x.length, 0);
    const answer = (headers: Record<string, string>) => (async () => new Response(new ReadableStream({
      start(c) { for (const x of parts) c.enqueue(x); c.close(); } }), { headers })) as unknown as typeof fetch;
    for (const known of [true, false]) {
      const seen: [number, number | null][] = [];
      const f = await fetchLinkSong(l, answer(known ? { 'Content-Length': String(size) } : {}), (g, t) => seen.push([g, t]));
      expect(f!.bytes.length).toBe(size);
      expect([f!.bytes[3], f!.bytes[4], f!.bytes[size - 1]]).toEqual([4, 7, 9]);
      expect(seen[0]).toEqual([0, known ? size : null]);
      expect(seen.at(-1)).toEqual([size, known ? size : null]);
    }
    await expect(fetchLinkSong(l, answer({ 'Content-Length': String(300 * 1024 * 1024) }), () => {})).rejects.toThrow(/200 MB/);
  });

  it('bewaart de .mid tot de speler luistert', () => {
    const got: string[] = [];
    offerLinkMidi({ bytes: new Uint8Array(1), name: 'a.mid', auto: null });
    const off = onLinkMidi((m) => got.push(m.name));
    offerLinkMidi({ bytes: new Uint8Array(1), name: 'b.mid', auto: null });
    off();
    expect(got).toEqual(['a.mid', 'b.mid']);
  });
});
