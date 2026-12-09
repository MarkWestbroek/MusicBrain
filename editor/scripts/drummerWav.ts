// Wav lezen voor de drummer-scripts: 16/24-bit pcm of 32-bit float, naar mono.
import { readFileSync } from 'node:fs';

export function readWav(path: string): { x: Float32Array; sr: number } {
  const b = readFileSync(path);
  let o = 12, sr = 44100, ch = 1, bits = 16, fmt = 1, data: Buffer | null = null;
  while (o < b.length - 8) {
    const id = b.toString('ascii', o, o + 4), len = b.readUInt32LE(o + 4);
    if (id === 'fmt ') {
      fmt = b.readUInt16LE(o + 8); ch = b.readUInt16LE(o + 10); sr = b.readUInt32LE(o + 12); bits = b.readUInt16LE(o + 22);
      if (fmt === 0xfffe && len >= 26) fmt = b.readUInt16LE(o + 32);   // WAVE_FORMAT_EXTENSIBLE
    }
    if (id === 'data') { data = b.subarray(o + 8, Math.min(b.length, o + 8 + len)); break; }
    o += 8 + len + (len & 1);
  }
  if (!data) throw new Error(`${path}: geen data-blok`);
  const bytes = bits / 8, n = Math.floor(data.length / bytes / ch), x = new Float32Array(n);
  const at = (p: number): number => {
    if (fmt === 3 && bits === 32) return data!.readFloatLE(p);
    if (fmt === 1 && bits === 16) return data!.readInt16LE(p) / 32768;
    if (fmt === 1 && bits === 24) return data!.readIntLE(p, 3) / 8388608;
    if (fmt === 1 && bits === 32) return data!.readInt32LE(p) / 2147483648;
    throw new Error(`${path}: wav-formaat ${fmt}/${bits} bit niet ondersteund`);
  };
  for (let i = 0; i < n; i++) { let s = 0; for (let c = 0; c < ch; c++) s += at((i * ch + c) * bytes); x[i] = s / ch; }
  return { x, sr };
}
