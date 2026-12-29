// De 32-voice bank van de DX7 als bytes: lezen en de namen eruit. Zonder
// browser of simulator, zodat ook de bounce (tools/mmb-wasm) dit gebruikt.

export const DX7_BANK_BYTES = 4096;
export const DX7_USER_BANK = 8;

/** Een 32-voice bank uit een bestand: 4104 bytes met SysEx-kop
 *  (F0 43 0n 09 20 00 … som F7) of 4096 bytes kaal. Gooit met een uitleg. */
export function parseDx7Bank(bytes: Uint8Array): Uint8Array {
  if (bytes.length === DX7_BANK_BYTES) return Uint8Array.from(bytes);
  if (bytes.length === DX7_BANK_BYTES + 8 && bytes[0] === 0xF0 && bytes[1] === 0x43 && bytes[3] === 0x09)
    return bytes.slice(6, 6 + DX7_BANK_BYTES);
  if (bytes.length === 163 && bytes[0] === 0xF0 && bytes[1] === 0x43)
    throw new Error('Dit is één losse DX7-voice (163 bytes). Een bank heeft 32 voices (4104 bytes); één voice open je in de DX7-editor.');
  throw new Error(`Geen DX7-bank: verwacht 4104 bytes (.syx met 32 voices) of 4096 kaal, kreeg ${bytes.length}.`);
}

/** De 32 voicenamen (10 tekens, vanaf byte 118 van elke 128-byte voice). */
export function dx7VoiceNames(bank: Uint8Array): string[] {
  return Array.from({ length: 32 }, (_, v) => {
    let s = '';
    for (let i = 0; i < 10; i++) {
      const c = bank[v * 128 + 118 + i]! & 0x7F;
      s += c >= 32 && c < 127 ? String.fromCharCode(c) : ' ';
    }
    return s;
  });
}
