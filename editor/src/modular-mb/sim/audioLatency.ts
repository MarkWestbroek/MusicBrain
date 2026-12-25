// audioLatency: hoe snel de simulator op een toets of knop reageert (ED-SM-1).
//
// Gemeten in Chrome op Windows (2026-12-25): van toets tot uitgang ~45 ms,
// waarvan ~35 ms de geluidsbuffer van de browser. Die is korter te vragen
// (`latencyHint: 0`), maar een buffer die te kort is voor het apparaat geeft
// tikken. Daarom twee standen: "snel", standaard op een computer, en
// "veilig", standaard op een telefoon of tablet. De AudioContext krijgt de
// stand bij het maken, dus een andere keuze geldt na herladen.
//
// Los daarvan: Tone.js wacht met elke glijdende gain (OUT, mixers) standaard
// 100 ms. Dat is voor sequencers die vooruit plannen; wij doen dat niet.

import * as Tone from 'tone';

export type LatencyMode = 'snel' | 'veilig';
const KEY = 'mmb.audio.latency.v1';

/** Puur: de bewaarde keuze, anders naar het apparaat. */
export function latencyModeFrom(stored: string | null, touchFirst: boolean): LatencyMode {
  return stored === 'snel' || stored === 'veilig' ? stored : touchFirst ? 'veilig' : 'snel';
}
export function latencyMode(): LatencyMode {
  let stored: string | null = null;
  try { stored = localStorage.getItem(KEY); } catch { /* geen opslag */ }
  const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  return latencyModeFrom(stored, touch);
}
export function saveLatencyMode(m: LatencyMode): void {
  try { localStorage.setItem(KEY, m); } catch { /* geen opslag */ }
}

/** Puur: de wachttijd voor glijdende gains. Niet nul: `currentTime` loopt tot
 *  een buffer achter, en een glijbeweging die al begonnen is geeft een tik. */
export function rampLead(baseLatency: number | undefined): number {
  return Math.max(0.01, Math.min(0.05, (baseLatency || 0) * 1.2));
}

let active: LatencyMode | null = null;
/** De stand waarmee de AudioContext gemaakt is, of null (nog geen geluid). */
export function activeLatencyMode(): LatencyMode | null { return active; }

/** Eén keer, vóór de eerste audionode: AudioEngine roept dit aan. */
export function ensureAudioContext(): void {
  if (active || typeof AudioContext === 'undefined') return;
  active = latencyMode();
  const ctx = new Tone.Context({ latencyHint: (active === 'snel' ? 0 : 'interactive') as AudioContextLatencyCategory, updateInterval: 0.05, lookAhead: 0.1 });
  ctx.lookAhead = rampLead((ctx.rawContext as unknown as AudioContext).baseLatency);
  ctx.updateInterval = 0.05;
  Tone.setContext(ctx);
}

/** Wat de browser nu aan buffer opgeeft, in ms; null als hij dat niet zegt. */
export function outputLatencyMs(): number | null {
  if (!active) return null;
  const rc = Tone.getContext().rawContext as unknown as AudioContext & { _nativeAudioContext?: AudioContext };
  const v = (rc._nativeAudioContext ?? rc).outputLatency;
  return typeof v === 'number' && v > 0 ? v * 1000 : null;
}
