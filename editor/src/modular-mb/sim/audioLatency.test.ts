import { describe, expect, it } from 'vitest';
import { ensureAudioContext, activeLatencyMode, latencyModeFrom, rampLead } from './audioLatency';

describe('audioLatency', () => {
  it('computer snel, telefoon veilig, en een eigen keuze wint', () => {
    expect(latencyModeFrom(null, false)).toBe('snel');
    expect(latencyModeFrom(null, true)).toBe('veilig');
    expect(latencyModeFrom('veilig', false)).toBe('veilig');
    expect(latencyModeFrom('snel', true)).toBe('snel');
    expect(latencyModeFrom('onzin', false)).toBe('snel');
  });
  it('de wachttijd voor knoppen is minstens 10 ms, ruimer dan de buffer, en begrensd', () => {
    expect(rampLead(undefined)).toBe(0.01);
    expect(rampLead(0.003)).toBe(0.01);
    expect(rampLead(0.02)).toBeCloseTo(0.024);
    expect(rampLead(0.5)).toBe(0.05);
  });
  it('zonder AudioContext (tests, Node) gebeurt er niets', () => {
    ensureAudioContext();
    expect(activeLatencyMode()).toBeNull();
  });
});
