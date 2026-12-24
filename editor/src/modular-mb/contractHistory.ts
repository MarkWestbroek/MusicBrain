// De geschiedenis van het firmwarecontract (ED-ST-1 stap 6): welke poorten en
// knoppen hernoemd of verdwenen zijn, en welke knoppen iets anders zijn gaan
// betekenen. De firmware legt het vast (`// contract-rename:` en verwanten in
// de module-headers), tools/contract_dump.py zet het in module-types.json, en
// editor/contract-history.json is daar de kopie van voor de editor zelf.
// De patchcontrole (patchCheck.ts) volgt dit pad bij elke binnenkomst.

import raw from '../../contract-history.json';

export interface ContractRemap {
  /** De knop die iets anders is gaan betekenen; of `port`, nooit allebei. */
  control?: string;
  /** Een poort die iets anders is gaan doen: alleen gemeld als er een kabel op zit. */
  port?: string;
  /** Firmwareversie waarin de nieuwe betekenis inging. */
  since: string;
  /** Oude waarde → nieuwe waarde (sleutels zijn tekst). Ontbreekt = niet om te rekenen. */
  map?: Record<string, number>;
  /** Eén zin voor de gebruiker, zonder module- of knopnaam vooraan. */
  note?: string;
}
export interface TypeHistory {
  renames?: { ports?: Record<string, string>; controls?: Record<string, string> };
  /** Naam → firmwareversie waarin hij verdween ("" = onbekend). */
  removed?: { ports?: Record<string, string>; controls?: Record<string, string> };
  remaps?: ContractRemap[];
}
export interface ContractHistory {
  firmwareVersion: string;
  modules: Record<string, TypeHistory>;
}

export const CONTRACT_HISTORY = raw as unknown as ContractHistory;
/** Het contract waar deze editor mee gebouwd is. */
export const CONTRACT_VERSION: string = CONTRACT_HISTORY.firmwareVersion;

/** a < b voor versies als "0.5.122" (per deel als getal). */
export function versionBefore(a: string, b: string): boolean {
  const pa = a.split('.').map(Number), pb = b.split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] ?? 0, y = pb[i] ?? 0;
    if (Number.isNaN(x) || Number.isNaN(y)) return false;
    if (x !== y) return x < y;
  }
  return false;
}
