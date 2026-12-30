// Het lint (Trautonium-draad) als invoer: rekenlaag en vingerlogica.

import { describe, expect, it, vi } from 'vitest';

import { emptyModularProject } from '../types';
import { seedCs80BrassPatch } from '../seedBrass';
import { getProject, updateProject } from '../store';
import { seedInternals, seedSoloVoicePatch } from '../seedModules';
import {
  RIBBON_H, RIBBON_SEMI, RibbonPlayer, bendFor, needsNewAnchor, pitchAt, pressureAt, ribbonReady, ribbonWidth, thumbLevel,
} from './ribbonLayout';
import { ribbonMidiIn, restoreBendRange } from './ribbonSetup';

const xOf = (semis: number): number => (semis + 0.5) * RIBBON_SEMI;   // midden van vak `semis`

describe('lint: rekenlaag', () => {
  it('plek → toonhoogte, traploos of aangetrokken', () => {
    expect(pitchAt(xOf(0), 60, 2)).toBeCloseTo(60, 6);
    expect(pitchAt(xOf(7), 60, 2)).toBeCloseTo(67, 6);
    expect(pitchAt(xOf(7) + RIBBON_SEMI * 0.3, 60, 2)).toBeCloseTo(67.3, 6);       // tussen de halve tonen
    expect(pitchAt(xOf(7) + RIBBON_SEMI * 0.3, 60, 2, 1)).toBeCloseTo(67, 6);      // aantrekken 1 = vast
    expect(pitchAt(xOf(7) + RIBBON_SEMI * 0.3, 60, 2, 0.5)).toBeCloseTo(67.15, 6);
    expect(pitchAt(-50, 60, 2)).toBe(60);                                          // buiten het lint: de rand
    expect(pitchAt(ribbonWidth(2) + 50, 60, 2)).toBe(84);
  });
  it('druk: laag op het lint is hard; echte druk van een pen gaat voor', () => {
    expect(pressureAt(0, RIBBON_H)).toBe(0);
    expect(pressureAt(RIBBON_H, RIBBON_H)).toBe(127);
    expect(pressureAt(RIBBON_H, RIBBON_H, 0.5)).toBe(127);       // 0,5 = muis/touch zonder druk: hoogte telt
    expect(pressureAt(RIBBON_H, RIBBON_H, 0.2)).toBe(25);        // pen
  });
  it('bend t.o.v. het anker, en wanneer het anker mee moet', () => {
    expect(bendFor(60, 60, 24)).toBe(8192);
    expect(bendFor(72, 60, 24)).toBe(12288);
    expect(bendFor(48, 60, 24)).toBe(4096);
    expect(needsNewAnchor(83, 60, 24)).toBe(false);
    expect(needsNewAnchor(83.6, 60, 24)).toBe(true);
  });
  it('MIDI-IN klaar: B→P aan en hetzelfde bereik', () => {
    expect(ribbonReady(1, 24, 24)).toBe(true);
    expect(ribbonReady(0, 24, 24)).toBe(false);
    expect(ribbonReady(1, 2, 24)).toBe(false);
    expect(ribbonReady(true, 12, 12)).toBe(true);
  });
});

describe('lint: vingers → MIDI', () => {
  type Ev = [string, ...number[]];
  const make = (bendRange = 24, snap = 0): { p: RibbonPlayer; ev: Ev[] } => {
    const ev: Ev[] = [];
    const cb = {
      onNoteOn: (m: number, v: number) => ev.push(['on', m, Math.round(v * 100) / 100]),
      onNoteOff: (m: number) => ev.push(['off', m]),
      onBend: (b: number) => ev.push(['bend', b]),
      onAftertouch: (m: number, v: number) => ev.push(['at', m, v]),
    };
    return { p: new RibbonPlayer(() => cb, () => ({ startMidi: 48, octaves: 4, h: RIBBON_H, bendRange, snap })), ev };
  };

  it('aanraken = bend vóór de ankernoot; glijden = alleen bend; loslaten = noot uit en bend terug', () => {
    const { p, ev } = make();
    p.down(1, xOf(12) + RIBBON_SEMI * 0.25, RIBBON_H * 0.5);     // C4 + een kwart halve toon
    expect(ev[0]![0]).toBe('bend');
    expect(ev[1]).toEqual(['on', 60, 0.5]);
    ev.length = 0;
    p.move(1, xOf(17), RIBBON_H * 0.5);                          // naar F4: binnen ±24
    expect(ev.filter((e) => e[0] === 'on' || e[0] === 'off')).toEqual([]);
    expect(ev.at(-1)).toEqual(['bend', bendFor(65, 60, 24)]);
    ev.length = 0;
    p.up(1);
    expect(ev.map((e) => e[0])).toEqual(['at', 'off', 'bend']);
    expect(ev.at(-1)).toEqual(['bend', 8192]);
  });

  it('voorbij het bereik schuift het anker legato mee: eerst de nieuwe noot, dan de oude los', () => {
    const { p, ev } = make(12);
    p.down(1, xOf(0), RIBBON_H * 0.6);                           // C3
    ev.length = 0;
    p.move(1, xOf(14), RIBBON_H * 0.6);                          // D4: 14 > 12 − 0,5
    const notes = ev.filter((e) => e[0] === 'on' || e[0] === 'off');
    expect(notes).toEqual([['on', 62, 0.6], ['off', 48]]);
    // De bend gaat vóór de nieuwe noot, zodat die meteen op de goede hoogte begint.
    const iOn = ev.findIndex((e) => e[0] === 'on');
    expect(ev[iOn - 1]).toEqual(['bend', bendFor(62, 62, 12)]);
  });

  it('druk volgt de hoogte als aftertouch op de ankernoot', () => {
    const { p, ev } = make();
    p.down(1, xOf(12), RIBBON_H * 0.2);
    ev.length = 0;
    p.move(1, xOf(12), RIBBON_H * 0.9);
    expect(ev).toContainEqual(['at', 60, 114]);
  });

  it('tweede vinger neemt het over, en bij opstaan de eerste weer — één noot tegelijk', () => {
    const { p, ev } = make();
    p.down(1, xOf(12), RIBBON_H * 0.5);
    p.down(2, xOf(19), RIBBON_H * 0.5);                          // G4: binnen het bereik → alleen bend
    expect(ev.filter((e) => e[0] === 'on')).toEqual([['on', 60, 0.5]]);
    expect(ev.at(-1)).toEqual(['bend', bendFor(67, 60, 24)]);
    p.up(2);
    expect(ev.at(-1)).toEqual(['bend', 8192]);                   // terug op de eerste vinger (C4)
    expect(ev.filter((e) => e[0] === 'off')).toEqual([]);
    p.up(1);
    expect(ev.filter((e) => e[0] === 'off')).toEqual([['off', 60]]);
  });

  it('release laat alles los (wisselen naar het klavier, paniek)', () => {
    const { p, ev } = make();
    p.down(1, xOf(5), RIBBON_H * 0.5);
    p.down(2, xOf(9), RIBBON_H * 0.5);
    p.release();
    expect(ev.filter((e) => e[0] === 'off')).toEqual([['off', 53]]);
    expect(p.marker()).toBeNull();
  });
});

describe('lint: volumeduim (Martenot)', () => {
  type Ev = [string, ...number[]];
  const make = (): { p: RibbonPlayer; ev: Ev[] } => {
    const ev: Ev[] = [];
    const cb = {
      onNoteOn: (m: number, v: number) => ev.push(['on', m, Math.round(v * 100)]),
      onNoteOff: (m: number) => ev.push(['off', m]),
      onBend: (v: number) => ev.push(['bend', v]),
      onAftertouch: (m: number, v: number) => ev.push(['at', m, v]),
    };
    return { p: new RibbonPlayer(() => cb, () => ({ startMidi: 48, octaves: 4, h: RIBBON_H, bendRange: 24, snap: 0, thumb: true })), ev };
  };
  const notes = (ev: Ev[]): Ev[] => ev.filter((e) => e[0] === 'on' || e[0] === 'off');

  it('de strook: boven is hard, onder zacht maar niet stil', () => {
    expect(thumbLevel(0, 100)).toBe(127);
    expect(thumbLevel(50, 100)).toBe(64);
    expect(thumbLevel(100, 100)).toBe(1);
    expect(thumbLevel(-20, 100)).toBe(127);
    expect(thumbLevel(140, 100)).toBe(1);
  });

  it('een vinger op het lint zonder duim is stil, maar de plek wordt onthouden', () => {
    const { p, ev } = make();
    p.down(1, xOf(12), 10);
    p.move(1, xOf(14), 10);
    expect(ev).toEqual([]);
    expect(p.marker()).toEqual({ x: xOf(14), press: 0, silent: true });
  });

  it('de duim laat de toon klinken op de plek van de vinger, met de druk van de duim', () => {
    const { p, ev } = make();
    p.down(1, xOf(12), 10);
    p.thumbDown(9, 100);
    expect(notes(ev)).toEqual([['on', 60, 79]]);                 // 100/127
    expect(ev).toContainEqual(['at', 60, 100]);
    p.thumbMove(9, 40);
    expect(ev.at(-1)).toEqual(['at', 60, 40]);
    // De hoogte van de vinger op het lint doet er niet meer toe.
    const n = ev.length;
    p.move(1, xOf(12), RIBBON_H);
    expect(ev.slice(n).filter((e) => e[0] === 'at')).toEqual([]);
  });

  it('glijden met de vinger buigt de toon terwijl de duim blijft liggen', () => {
    const { p, ev } = make();
    p.down(1, xOf(12), 10);
    p.thumbDown(9, 90);
    p.move(1, xOf(19), 10);
    expect(ev.at(-1)).toEqual(['bend', bendFor(67, 60, 24)]);
    expect(notes(ev)).toEqual([['on', 60, 71]]);                 // geen nieuwe aanslag
  });

  it('duim los is stil; duim weer neer speelt de plek waar de vinger nu is', () => {
    const { p, ev } = make();
    p.down(1, xOf(12), 10);
    p.thumbDown(9, 90);
    p.thumbUp(9);
    expect(notes(ev)).toEqual([['on', 60, 71], ['off', 60]]);
    expect(ev).toContainEqual(['at', 60, 0]);
    p.move(1, xOf(16), 10);                                      // stil verschuiven
    expect(notes(ev).length).toBe(2);
    p.thumbDown(9, 127);
    expect(notes(ev).at(-1)).toEqual(['on', 64, 100]);
  });

  it('de vinger loslaten houdt de toon vast, zoals de ring blijft staan', () => {
    const { p, ev } = make();
    p.down(1, xOf(12), 10);
    p.thumbDown(9, 90);
    p.up(1);
    expect(notes(ev)).toEqual([['on', 60, 71]]);
    p.thumbMove(9, 30);                                          // de duim blijft de druk bepalen
    expect(ev.at(-1)).toEqual(['at', 60, 30]);
    p.thumbUp(9);
    expect(notes(ev).at(-1)).toEqual(['off', 60]);
    // De duim alleen, later: dezelfde toon opnieuw.
    p.thumbDown(9, 90);
    expect(notes(ev).at(-1)).toEqual(['on', 60, 71]);
  });

  it('de duim zonder dat het lint ooit is aangeraakt doet niets', () => {
    const { p, ev } = make();
    p.thumbDown(9, 90);
    p.thumbUp(9);
    expect(ev).toEqual([]);
  });

  it('release laat alles los en vergeet de plek', () => {
    const { p, ev } = make();
    p.down(1, xOf(12), 10);
    p.thumbDown(9, 90);
    p.release();
    expect(notes(ev).at(-1)).toEqual(['off', 60]);
    expect(p.marker()).toBeNull();
    expect(p.thumb()).toBeNull();
  });
});

describe('lint: MIDI-IN van de patch', () => {
  it('een Solo-patch staat niet klaar; klaarzetten zet B→P en het bereik', () => {
    const project = seedSoloVoicePatch(seedInternals(emptyModularProject()), 'tp_mmb_vco', 'VCO', 'out', 'out', { level: 0.5 });
    const patch = project.patches.find((x) => x.id === project.activePatchId)!;
    const r = ribbonMidiIn(patch, project);
    expect(r.present).toBe(true);
    expect(r.ready(24)).toBe(false);
    const midi = project.modules.find((m) => m.typeId === 'tp_mmb_midiin' && patch.connections.some((c) => c.from.moduleId === m.id))!;
    const set = { ...patch, controlState: { ...patch.controlState, [midi.id]: { ...(patch.controlState[midi.id] ?? {}), bendPitch: 1, bendRange: 24 } } };
    expect(ribbonMidiIn(set, project).ready(24)).toBe(true);
    expect(ribbonMidiIn(set, project).ready(12)).toBe(false);
  });
  it('klaarzetten schrijft de patch, en terug op het klavier komt het eigen bereik terug', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); } });
    const project = seedSoloVoicePatch(seedInternals(emptyModularProject()), 'tp_mmb_vco', 'VCO', 'out', 'out', { level: 0.5 });
    updateProject(() => project);
    const patch = () => getProject().patches.find((x) => x.id === project.activePatchId)!;
    const r = () => ribbonMidiIn(patch(), getProject());
    const midi = project.modules.find((m) => m.typeId === 'tp_mmb_midiin' && patch().connections.some((c) => c.from.moduleId === m.id))!;
    r().enableBend();
    expect(patch().controlState[midi.id]).toMatchObject({ bendPitch: 1 });
    r().fix(24); r().fix(12);
    expect(r().ready(12)).toBe(true);
    restoreBendRange();
    expect(r().ready(2)).toBe(true);
    vi.unstubAllGlobals();
  });
  it('een patch met een cv_bend-kabel wordt niet óók nog gevouwen', () => {
    const project = seedCs80BrassPatch(seedInternals(emptyModularProject()), 4);
    updateProject(() => project);
    const patch = () => getProject().patches.find((x) => x.id === project.activePatchId)!;
    const midiId = patch().connections.find((c) => c.from.portId === 'cv_bend')!.from.moduleId;
    ribbonMidiIn(patch(), getProject()).fix(24);
    expect(patch().controlState[midiId]?.bendPitch ?? 0).toBe(0);
    expect(patch().controlState[midiId]?.bendRange).toBe(24);
  });
  it('zonder patch of MIDI-IN: geen melding', () => {
    expect(ribbonMidiIn(undefined, emptyModularProject()).present).toBe(false);
  });
});
