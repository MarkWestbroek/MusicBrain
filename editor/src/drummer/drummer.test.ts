import { describe, expect, it } from 'vitest';
import { Drummer, type DrumHit } from './feel';

const SR = 44100;

/** Gitaarachtige aanslagen: een uitstervend akkoord per tijdstip. */
const LOW = [82, 110, 165], HIGH = [330, 440, 554, 660], 
  // Een volle slag: vijf snaren met elk vier boventonen.
  FULL = [110, 165, 220, 277, 330].flatMap((f) => [f, 2 * f, 3 * f, 4 * f]);
type Strum = number | { t: number; chord?: number[]; gain?: number };
function strums(list: Strum[], seconds: number): Float32Array {
  const x = new Float32Array(Math.round(seconds * SR));
  for (const it of list) {
    const t = typeof it === 'number' ? it : it.t;
    const chord = (typeof it === 'number' ? undefined : it.chord) ?? FULL;
    const gain = (typeof it === 'number' ? undefined : it.gain) ?? 1;
    const s = Math.round(t * SR);
    for (let i = 0; i < SR * 0.4 && s + i < x.length; i++) {
      const env = Math.exp(-i / (SR * 0.12)) * Math.min(1, i / 40);
      let v = 0;
      for (const f of chord) v += Math.sin((2 * Math.PI * f * i) / SR);
      x[s + i] += (v / Math.sqrt(chord.length)) * env * 0.12 * gain;
    }
  }
  for (let i = 0; i < x.length; i++) x[i] += (Math.random() - 0.5) * 0.0005;
  return x;
}

function run(x: Float32Array) {
  const d = new Drummer(SR);
  const beats: { t: number; playing: boolean; bpm: number; hats: number }[] = [];
  const hits: DrumHit[] = [];
  d.onBeat = (t, _bar, s) => beats.push({ t, playing: s.playing, bpm: s.bpm, hats: s.hatsPerBeat });
  d.onHit = (h) => hits.push(h);
  for (let i = 0; i < x.length; i += 128) d.push(x.subarray(i, Math.min(x.length, i + 128)));
  return { d, beats, hits };
}

/** Afstand van t tot de dichtstbijzijnde aanslag, in seconden. */
const nearest = (t: number, times: number[]) => times.reduce((m, s) => (Math.abs(s - t) < Math.abs(m) ? s - t : m), 9);

describe('meespelende drummer', () => {
  it('vindt het tempo van achtsten op 92 bpm en zet de tel op de aanslag', () => {
    const beat = 60 / 92, times: number[] = [];
    for (let t = 0.5; t < 30; t += beat / 2) times.push(t);
    const { d, beats } = run(strums(times, 30));
    expect(d.state.bpm).toBeGreaterThan(90);
    expect(d.state.bpm).toBeLessThan(94);
    const late = beats.filter((b) => b.t > 15);
    const offs = late.map((b) => nearest(b.t, times));
    const mean = offs.reduce((a, b) => a + b, 0) / offs.length;
    expect(Math.max(...offs.map(Math.abs))).toBeLessThan(0.04);
    // Geen vaste voor- of achterstand: de drum moet óp de gitaar vallen.
    expect(Math.abs(mean)).toBeLessThan(0.02);
  });

  it('valt binnen tien seconden in; na het stoppen tikt de hihat nog even door en zwijgt dan', () => {
    const beat = 60 / 100, times: number[] = [];
    for (let t = 0.5; t < 20; t += beat) times.push(t);
    const { beats, hits } = run(strums(times, 34));
    const first = beats.find((b) => b.playing);
    expect(first).toBeDefined();
    expect(first!.t).toBeLessThan(10);
    // Kick en snare stoppen met de gitaar; alleen de hihat telt twee maten door.
    expect(hits.filter((h) => h.time > 23 && h.drum !== 'hat').length).toBe(0);
    expect(hits.filter((h) => h.time > 29).length).toBe(0);
  });

  it('volgt een gitarist die geleidelijk vertraagt', () => {
    // 110 → 85 bpm over 30 s, daarna 10 s op 85.
    const times: number[] = [];
    let t = 0.5;
    while (t < 40) { times.push(t); const bpm = t < 30 ? 110 - (25 * t) / 30 : 85; t += 60 / bpm; }
    const { d, beats } = run(strums(times, 40));
    expect(d.state.bpm).toBeGreaterThan(82);
    expect(d.state.bpm).toBeLessThan(88);
    // De tel blijft bij de speler, maar valt tijdens het vertragen iets te
    // vroeg (de tempometing loopt een paar seconden achter): binnen 90 ms.
    const mid = beats.filter((b) => b.t > 12 && b.t < 38);
    const ok = mid.filter((b) => Math.abs(nearest(b.t, times)) < 0.09).length;
    expect(ok / mid.length).toBeGreaterThan(0.9);
  });

  it('plant elke slag vooruit: nooit in het verleden van de audio', () => {
    const beat = 60 / 120, times: number[] = [];
    for (let t = 0.5; t < 20; t += beat) times.push(t);
    const x = strums(times, 20);
    const d = new Drummer(SR);
    let now = 0, worst = 9;
    d.onHit = (h) => { worst = Math.min(worst, h.time - now); };
    for (let i = 0; i < x.length; i += 128) { now = (i + 128) / SR; d.push(x.subarray(i, i + 128)); }
    // Minstens 100 ms vooruit: ruimte voor de vertraging van microfoon en uitgang.
    expect(worst).toBeGreaterThan(0.1);
  });

  it('speelt door als de gitaar een maat stilvalt en zit daarna nog op de tel', () => {
    const beat = 60 / 100, times: number[] = [];
    // 16 s spelen, één maat (4 tellen) leeg, dan verder op hetzelfde raster.
    for (let k = 0; k * beat + 0.5 < 30; k++) { const t = 0.5 + k * beat; if (t < 16 || t >= 16 + 4 * beat - 0.01) times.push(t); }
    const { beats, hits } = run(strums(times, 30));
    const gapEnd = 16 + 4 * beat;
    expect(hits.filter((h) => h.time > 16.2 && h.time < gapEnd - 0.2).length).toBeGreaterThan(2);
    const after = beats.filter((b) => b.t > gapEnd + 1 && b.t < 29);
    expect(after.every((b) => b.playing)).toBe(true);
    expect(Math.max(...after.map((b) => Math.abs(nearest(b.t, times))))).toBeLessThan(0.05);
    // De stilte voor de storm: in de leegte geen kick of snare, en binnen
    // een maat na de terugkeer zijn ze er weer.
    expect(hits.filter((h) => h.time > 17.2 && h.time < gapEnd - 0.1 && h.drum !== 'hat').length).toBe(0);
    expect(hits.filter((h) => h.time > gapEnd && h.time < gapEnd + 4 * beat && h.drum !== 'hat').length).toBeGreaterThan(0);
  });

  it('houdt de één vast als het accent een paar maten verschuift', () => {
    // Laag en hard op de 1; van 20 tot 26 s ligt het harde accent op de 3.
    const beat = 60 / 100, list: Strum[] = [], ones: number[] = [];
    for (let k = 0; 0.5 + k * beat < 40; k++) {
      const t = 0.5 + k * beat, shifted = t > 20 && t < 26;
      if (k % 4 === 0) { list.push({ t, chord: LOW, gain: shifted ? 0.5 : 1 }); ones.push(t); }
      else list.push({ t, gain: k % 4 === 2 && shifted ? 1 : 0.4 });
    }
    const d = new Drummer(SR);
    const downbeats: number[] = [];
    d.onBeat = (t, bar) => { if (bar === 0 && t > 15) downbeats.push(t); };
    const x = strums(list, 40);
    for (let i = 0; i < x.length; i += 128) d.push(x.subarray(i, Math.min(x.length, i + 128)));
    expect(d.barMoves).toBe(0);
    expect(downbeats.every((t) => Math.abs(nearest(t, ones)) < 0.06)).toBe(true);
  });

  it('laat de speler de één aanwijzen', () => {
    const beat = 60 / 100, times: number[] = [];
    for (let t = 0.5; t < 24; t += beat) times.push(t);
    const d = new Drummer(SR);
    const downbeats: number[] = [];
    d.onBeat = (t, bar) => { if (bar === 0) downbeats.push(t); };
    const x = strums(times, 24);
    const tap = times[22]!;   // deze aanslag is de één
    let tapped = false;
    for (let i = 0; i < x.length; i += 128) {
      d.push(x.subarray(i, Math.min(x.length, i + 128)));
      if (!tapped && i / SR > tap + 0.05) { d.setOne(tap); tapped = true; }
    }
    const want = times.filter((_, k) => (k - 22) % 4 === 0);
    const later = downbeats.filter((t) => t > tap + 2 * beat);
    expect(later.length).toBeGreaterThan(3);
    expect(later.every((t) => Math.abs(nearest(t, want)) < 0.06)).toBe(true);
  });

  it('wordt kaler, niet drukker, als volle slagen overgaan in een zacht arpeggio', () => {
    const beat = 60 / 90, list: Strum[] = [];
    const notes = [110, 165, 220, 277];
    for (let k = 0; 0.5 + k * beat / 4 < 40; k++) {
      const t = 0.5 + (k * beat) / 4;
      if (t < 20) { if (k % 2 === 0) list.push({ t, gain: k % 4 === 0 ? 1 : 0.6 }); }   // achtsten, volle akkoorden
      else list.push({ t, chord: [notes[k % 4]!], gain: 0.35 });                         // zestienden, losse noten
    }
    const { beats } = run(strums(list, 40));
    const strumming = beats.filter((b) => b.t > 12 && b.t < 19);
    const arpeggio = beats.filter((b) => b.t > 28 && b.t < 39);
    expect(strumming.every((b) => b.playing && b.hats === 2)).toBe(true);
    expect(arpeggio.every((b) => b.hats === 1)).toBe(true);
    expect(arpeggio.filter((b) => b.playing).length).toBeGreaterThan(arpeggio.length * 0.8);
  });

  it('spiegelt de gitaar: lage aanslag wordt kick, hoge aanslag snare', () => {
    // Per maat: laag op 1, niets op 2, hoog op 3, niets op 4; achtsten zacht ertussen.
    const beat = 60 / 96, list: Strum[] = [], lows: number[] = [], highs: number[] = [];
    for (let k = 0; 0.5 + k * beat < 40; k++) {
      const t = 0.5 + k * beat;
      if (k % 4 === 0) { list.push({ t, chord: LOW }); lows.push(t); }
      else if (k % 4 === 2) { list.push({ t, chord: HIGH }); highs.push(t); }
      else list.push({ t, chord: [165, 220, 330], gain: 0.15 });
      list.push({ t: t + beat / 2, chord: [165, 220, 330], gain: 0.1 });
    }
    const { hits } = run(strums(list, 40));
    const late = hits.filter((h) => h.time > 25);
    const kicks = late.filter((h) => h.drum === 'kick'), snares = late.filter((h) => h.drum === 'snare');
    expect(kicks.length).toBeGreaterThan(4);
    expect(snares.length).toBeGreaterThan(4);
    expect(kicks.every((h) => Math.abs(nearest(h.time, lows)) < 0.06)).toBe(true);
    expect(snares.every((h) => Math.abs(nearest(h.time, highs)) < 0.06)).toBe(true);
  });
});
