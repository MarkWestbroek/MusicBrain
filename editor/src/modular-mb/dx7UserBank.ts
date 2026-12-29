// De USER-bank van de DX7 (bank 8) in de browser (ED-SM-6).
//
// Een 32-voice .syx ging alleen naar de Teensy (TeensyLinkModal). De wasm-DX7
// heeft dezelfde USER-bank (slot 8, dx7Host.setUserBank), dus de simulator
// kan hem ook spelen. Hier: het bestand lezen, de bank in de simulator
// zetten, hem in de browser bewaren (hij staat niet in de patch, net als op
// de Teensy) en de voicenamen leveren voor de displays en keuzelijsten.

import { useSyncExternalStore } from 'react';

import { dx7Host } from './runtime/audio/dx7Host';

import { DX7_BANK_BYTES, DX7_USER_BANK, parseDx7Bank, dx7VoiceNames } from './dx7Bank';
export { DX7_BANK_BYTES, DX7_USER_BANK, parseDx7Bank, dx7VoiceNames };
const KEY = 'mmb.dx7.userBank';

export interface Dx7UserBank { fileName: string; data: Uint8Array; names: string[] }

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
