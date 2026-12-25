// trackAudio: de opname van een spoor uit een songbestand, wav of FLAC.
//
// De editor schrijft zelf wav; FLAC komt uit tools/mmb-wasm/song-pack.mts en
// scheelt bij een link (`?song=`) veel laadtijd. De browser decodeert het.
// Bewust geen mp3 of AAC: die kunnen stilte aan het begin toevoegen, en de
// sporen van een song moeten precies gelijk beginnen.

import { parseWav } from './takeEdit';

export interface DecodedAudio { sampleRate: number; channels: Float32Array[] }

export function isFlac(b: Uint8Array): boolean {
  return b.length > 42 && b[0] === 0x66 && b[1] === 0x4C && b[2] === 0x61 && b[3] === 0x43;   // "fLaC"
}
/** Samplerate en lengte uit het verplichte eerste blok (STREAMINFO). */
export function flacInfo(b: Uint8Array): { sampleRate: number; frames: number } {
  const sampleRate = (b[18]! << 12) | (b[19]! << 4) | (b[20]! >> 4);
  const frames = (b[21]! & 0x0F) * 2 ** 32 + (((b[22]! << 24) | (b[23]! << 16) | (b[24]! << 8) | b[25]!) >>> 0);
  return { sampleRate, frames };
}

export async function decodeTrackAudio(b: Uint8Array): Promise<DecodedAudio> {
  if (!isFlac(b)) return parseWav(b);
  const { sampleRate, frames } = flacInfo(b);
  if (typeof OfflineAudioContext === 'undefined') throw new Error('FLAC kan hier niet gelezen worden.');
  // Een context op de samplerate van het bestand: anders rekent de browser
  // de opname om naar die van de geluidskaart.
  const ctx = new OfflineAudioContext(1, 1, sampleRate);
  let buf: AudioBuffer;
  try { buf = await ctx.decodeAudioData(b.slice().buffer as ArrayBuffer); }
  catch { throw new Error('Deze browser kan het FLAC-bestand niet lezen.'); }
  if (frames > 0 && buf.length !== frames) throw new Error(`FLAC onvolledig gelezen (${buf.length} van ${frames} monsters).`);
  return { sampleRate: buf.sampleRate, channels: Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i)) };
}
