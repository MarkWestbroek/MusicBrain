// De getekende golf van een Draw-VCO, bewaard in de patch.
//
// De tekening (één cyclus van 256 samples) staat als base64 van int16
// little-endian in `patch.moduleData[moduleId].wave` (~700 tekens), onder de
// module; bij een PolyGroup onder de master. Zo gaat hij mee in bewaren,
// export en de pool. De simulator en de Teensy krijgen hem via cmiSync.ts,
// op dezelfde weg als de golfvormen van een CMI-stem.
//
// Daarnaast: de tekening als los .wav-bestand (één cyclus van 2048 samples,
// het formaat dat de knop ".wav wavetable" en andere wavetable-synths lezen).

import { encodeWav } from './sim/wavRecorder';

export const DRAW_TYPE = 'tp_mmb_draw_vco';
export const WAVE_SAMPLES = 256;
/** Lengte van één cyclus in het .wav-bestand (Serum-stijl). */
export const WAV_CYCLE = 2048;

/** 256 samples int16 → base64 voor in de patch. */
export function encodeWave(data: Int16Array): string {
  const bytes = new Uint8Array(WAVE_SAMPLES * 2);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < WAVE_SAMPLES; i++) view.setInt16(i * 2, data[i] ?? 0, true);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

/** Base64 uit de patch → 256 samples; `null` als het geen geldige golf is. */
export function decodeWave(text: string | undefined): Int16Array | null {
  if (!text) return null;
  let bin: string;
  try { bin = atob(text); } catch { return null; }
  if (bin.length !== WAVE_SAMPLES * 2) return null;
  const out = new Int16Array(WAVE_SAMPLES);
  for (let i = 0; i < WAVE_SAMPLES; i++) {
    const v = bin.charCodeAt(i * 2) | (bin.charCodeAt(i * 2 + 1) << 8);
    out[i] = v >= 0x8000 ? v - 0x10000 : v;
  }
  return out;
}

/** De tekening (-1..1, 256 punten) als mono .wav: één cyclus van 2048 samples, 16 bit. */
export function waveToWav(wave: ArrayLike<number>): ArrayBuffer {
  const n = wave.length;
  const cycle = new Float32Array(WAV_CYCLE);
  for (let i = 0; i < WAV_CYCLE; i++) {
    const p = (i / WAV_CYCLE) * n, i0 = Math.floor(p), f = p - i0;
    cycle[i] = Math.max(-1, Math.min(1, wave[i0 % n]! * (1 - f) + wave[(i0 + 1) % n]! * f));
  }
  return encodeWav([cycle], 44100, 'i16');
}
