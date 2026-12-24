import { afterEach, describe, expect, it, vi } from 'vitest';
import { ScreenKeyboardSource, type MidiEvent } from './MidiSource';

// De computertoetsen (A S D F …) moeten blijven spelen als een keuzelijst de
// focus heeft: na het kiezen van een patch of bank blijft die daar staan.

type Handler = (e: unknown) => void;

function setup(): { press: (key: string, target: unknown) => { prevented: boolean }; events: MidiEvent[]; stop: () => void } {
  const handlers: Record<string, Handler> = {};
  vi.stubGlobal('window', {
    addEventListener: (type: string, fn: Handler) => { handlers[type] = fn; },
    removeEventListener: () => {},
  });
  const src = new ScreenKeyboardSource();
  const events: MidiEvent[] = [];
  src.subscribe((e) => events.push(e));
  src.start();
  return {
    events,
    stop: () => src.stop(),
    press: (key, target) => {
      const e = { key, target, repeat: false, ctrlKey: false, metaKey: false, altKey: false, prevented: false, preventDefault() { this.prevented = true; } };
      handlers.keydown(e);
      return e;
    },
  };
}

afterEach(() => vi.unstubAllGlobals());

describe('computertoetsen als noten', () => {
  it('speelt door als een keuzelijst de focus heeft, zonder dat de lijst verspringt', () => {
    const k = setup();
    const e = k.press('a', { tagName: 'SELECT' });
    expect(k.events.map((x) => x.kind)).toEqual(['noteOn']);
    expect(e.prevented).toBe(true);
    expect(k.press('z', { tagName: 'SELECT' }).prevented).toBe(true);
  });

  it('speelt door op een schuif, maar niet in een tekstveld', () => {
    const k = setup();
    k.press('s', { tagName: 'INPUT', type: 'range' });
    expect(k.events.length).toBe(1);
    k.press('d', { tagName: 'INPUT', type: 'text' });
    k.press('d', { tagName: 'INPUT', type: 'number' });
    k.press('d', { tagName: 'TEXTAREA' });
    expect(k.events.length).toBe(1);
  });
});
