// De USER-bank van de DX7 (bank 8) in de browser (ED-SM-6).
//
// Een 32-voice .syx ging alleen naar de Teensy (TeensyLinkModal). De wasm-DX7
// heeft dezelfde USER-bank (slot 8, dx7Host.setUserBank), dus de simulator
// kan hem ook spelen. Hier: het bestand lezen, de bank in de simulator
// zetten, hem in de browser bewaren (hij staat niet in de patch, net als op
// de Teensy) en de voicenamen leveren voor de displays en keuzelijsten.

import { useSyncExternalStore } from 'react';

import { dx7Host } from './runtime/audio/dx7Host';

export const DX7_BANK_BYTES = 4096;
export const DX7_USER_BANK = 8;
const KEY = 'mmb.dx7.userBank';

export interface Dx7UserBank { fileName: string; data: Uint8Array; names: string[] }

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

let current: Dx7UserBank | null = null;
const subs = new Set<() => void>();

function persist(b: Dx7UserBank | null): void {
  try {
    if (!b) { localStorage.removeItem(KEY); return; }
    let bin = '';
    for (const x of b.data) bin += String.fromCharCode(x);
    localStorage.setItem(KEY, JSON.stringify({ fileName: b.fileName, b64: btoa(bin) }));
  } catch { /* geen opslag: de bank geldt tot herladen */ }
}

/** Een bank in de simulator zetten en bewaren. Geeft de bank met zijn namen terug. */
export function setDx7UserBank(bytes: Uint8Array, fileName: string): Dx7UserBank {
  const data = parseDx7Bank(bytes);
  current = { fileName, data, names: dx7VoiceNames(data) };
  dx7Host.setUserBank(data);
  persist(current);
  for (const f of subs) f();
  return current;
}

export function getDx7UserBank(): Dx7UserBank | null { return current; }
export function useDx7UserBank(): Dx7UserBank | null {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, getDx7UserBank, getDx7UserBank);
}

/** De namen voor rij `row` van een naamdisplay: die van de geladen USER-bank
 *  als dit de USER-rij van de DX7 is, anders null (dan geldt de lookup).
 *  De USER-rij herken je aan zijn plaatshouders ("USER 0" …), zo werkt het
 *  ook voor projecten met het moduletype van vóór deze wijziging. */
export function dx7UserRow(lookup: readonly (readonly string[])[] | undefined, row: number): string[] | null {
  if (!current || row !== DX7_USER_BANK || lookup?.[row]?.[0] !== 'USER 0') return null;
  return current.names;
}

// Bij het laden van de editor: de bewaarde bank terug in de simulator.
(function restore(): void {
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY);
    if (!raw) return;
    const { fileName, b64 } = JSON.parse(raw) as { fileName: string; b64: string };
    const bin = atob(b64);
    const data = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
    if (data.length !== DX7_BANK_BYTES) return;
    current = { fileName, data, names: dx7VoiceNames(data) };
    dx7Host.setUserBank(data);
  } catch { /* kapotte opslag: geen bank */ }
})();
