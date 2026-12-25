import { afterEach, describe, expect, it, vi } from 'vitest';
import { decodeTrackAudio, flacInfo, isFlac } from './trackAudio';
import { encodeWav } from './wavRecorder';

/** De kop van een FLAC: 44100 Hz, stereo, 16 bit, `frames` monsters. */
function flacHead(frames: number): Uint8Array {
  const b = new Uint8Array(60);
  b.set([0x66, 0x4C, 0x61, 0x43, 0x80, 0, 0, 34], 0);
  b.set([0x0A, 0xC4, 0x42, 0xF0 | Math.floor(frames / 2 ** 32), (frames >>> 24) & 255, (frames >>> 16) & 255, (frames >>> 8) & 255, frames & 255], 18);
  return b;
}
function browser(length: number): { rates: number[] } {
  const rates: number[] = [];
  vi.stubGlobal('OfflineAudioContext', class {
    constructor(_c: number, _l: number, rate: number) { rates.push(rate); }
    async decodeAudioData(): Promise<unknown> { return { length, sampleRate: rates.at(-1), numberOfChannels: 2, getChannelData: (i: number) => new Float32Array(length).fill(i + 1) }; }
  });
  return { rates };
}

describe('trackAudio', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('leest samplerate en lengte uit de kop, en decodeert op die samplerate', async () => {
    const b = flacHead(1_300_000);
    expect(isFlac(b)).toBe(true);
    expect(flacInfo(b)).toEqual({ sampleRate: 44100, frames: 1_300_000 });
    const w = browser(1_300_000);
    const d = await decodeTrackAudio(b);
    expect(w.rates).toEqual([44100]);
    expect([d.sampleRate, d.channels.length, d.channels[1]![5]]).toEqual([44100, 2, 2]);
  });

  it('een opname die korter terugkomt is een fout', async () => {
    browser(1000);
    await expect(decodeTrackAudio(flacHead(2000))).rejects.toThrow(/onvolledig/);
  });

  it('wav blijft werken', async () => {
    const wav = new Uint8Array(encodeWav([new Float32Array(10).fill(0.5), new Float32Array(10).fill(-0.5)], 48000, 'i24'));
    const d = await decodeTrackAudio(wav);
    expect(d.sampleRate).toBe(48000);
    expect(d.channels[1]![3]).toBeCloseTo(-0.5, 5);
  });
});
