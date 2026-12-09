// Het "invoelen" van de meespelende drummer: uit de tellen van de tel-volger
// en wat de gitaar rond die tellen deed, kiest dit de slagen.
//
//   - waar de één ligt: de tel met de laagste aanslag (de basnoot; ook in een
//     arpeggio is de één lager dan de drie). Elke maat geeft één stem; de één
//     verhuist pas na een paar maten bewijs, dus niet op één verschoven accent;
//   - kick en snare: kick op de één; heeft de gitaar één duidelijk hoge tel,
//     dan komt daar de snare, anders de gewone maat (snare op 2 en 4);
//   - hoe druk: dat volgt de *kracht* van het spel, niet het aantal noten.
//     Een arpeggio heeft veel noten maar weinig kracht: dan telt alleen de
//     hihat mee, als een zachte metronoom die volgt, met de kick op de één
//     erbij zodra die helder is. Alleen harde, volle slagen krijgen zestienden;
//   - de stilte voor de storm: valt de speler stil, dan tikt de hihat twee
//     maten zacht door en zwijgt dan, maar de drum blijft tellen. Bij de
//     eerste aanslag daarna is hij meteen terug, op de tel en op volle kracht;
//   - onduidelijke puls terwijl er wel gespeeld wordt: niet stoppen, alleen
//     de hihat. Pas na vier maten stilte is het stuk voorbij.
//
// Slagen worden vooruit gepland (een halve tel voor de tel), in seconden op
// de tijdlijn van de inkomende audio. Pure TypeScript, geen audio.

import { ODF_RATE, OnsetDetector, type OnsetFrame } from './onset';
import { BeatTracker, type BeatTrackerOptions } from './beatTracker';

export type DrumName = 'kick' | 'snare' | 'hat';

export interface DrumHit {
  /** Seconden sinds het begin van de inkomende audio. */
  time: number;
  drum: DrumName;
  /** 0..1 */
  accent: number;
}

export interface DrummerState {
  bpm: number;
  confidence: number;
  /** 0 = zwijgt, 1 = telt alleen mee op de hihat, 2 = volle maat. */
  intensity: 0 | 1 | 2;
  /** Tel in de maat (0..3) van de laatst geplande tel. */
  beatInBar: number;
  /** 1, 2 of 4 hihat-slagen per tel. */
  hatsPerBeat: 1 | 2 | 4;
  /** 0..1: kracht van het spel (volle slag hoog, losse noten laag). */
  energy: number;
  playing: boolean;
  /** De één is helder (meerdere maten achter elkaar de laagste tel). */
  oneClear: boolean;
  /** Alleen de hihat telt mee (rustig spel, onduidelijke puls of een leegte). */
  hatOnly: boolean;
}

const KEEP = 12 * ODF_RATE;   // zoveel frames aan kenmerken blijven bewaard
const BEATS_PER_BAR = 4;

export class Drummer {
  readonly detector: OnsetDetector;
  readonly tracker: BeatTracker;
  onHit: ((h: DrumHit) => void) | null = null;
  /** Elke geplande tel, voor meting en weergave. */
  onBeat: ((time: number, beatInBar: number, s: DrummerState) => void) | null = null;

  private readonly flux = new Float32Array(KEEP);
  private readonly low = new Float32Array(KEEP);
  private readonly db = new Float32Array(KEEP);
  private readonly force = new Float32Array(KEEP);
  private readonly pitch = new Float32Array(KEEP);
  private readonly chroma = new Float32Array(KEEP * 12);
  private beatCount = 0;
  private lastBeat = -1;
  private prevBeat = -1;
  private prevChroma: Float32Array | null = null;
  /** Stemmen per tel (absolute telling): laagste van de maat, hoogste van de maat. */
  readonly votesLow = new Float32Array(BEATS_PER_BAR);
  readonly votesHigh = new Float32Array(BEATS_PER_BAR);
  private readonly slotNovelty = new Float32Array(BEATS_PER_BAR);
  private oneClear = false;
  private barSet = false;
  private snareSlot = -1;
  private barOffset = 0;
  private offbeat = 0;      // sterkte van de tussentel t.o.v. de tel, gladgestreken
  private sixteenth = 0;
  private topFlux = 1e-6;   // sterkste aanslag van de laatste minuten
  private energy = 0;
  /** Per tel van de lopende maat (absolute telling): toonhoogte en sterkte van de aanslag. */
  readonly slotPitch = new Float32Array(BEATS_PER_BAR);
  readonly slotStrength = new Float32Array(BEATS_PER_BAR);
  /** Hoe vaak de één verlegd is (voor meting). */
  barMoves = 0;
  private floorDb = -60;
  private levelDb = -60;
  private loudDb = -30;
  private intensity: 0 | 1 | 2 = 0;
  private goodBeats = 0;
  private badBeats = 0;
  private silentBeats = 0;
  private missed = 0;
  private lastPeriod = 0;
  private state_: DrummerState = { bpm: 0, confidence: 0, intensity: 0, beatInBar: 0, hatsPerBeat: 2, energy: 0, playing: false, oneClear: false, hatOnly: true };

  constructor(sampleRate: number, opt: BeatTrackerOptions = {}) {
    this.detector = new OnsetDetector(sampleRate);
    this.tracker = new BeatTracker(opt);
    this.tracker.onPredict = (frame, period) => this.plan(frame, period);
  }

  get state(): DrummerState { return this.state_; }
  /** Welke tel (absolute telling) nu als de één geldt. */
  get barOffsetNow(): number { return this.barOffset; }

  /** De speler wijst de één zelf aan: de tel die het dichtst bij `time`
   *  (seconden op de tijdlijn van de inkomende audio) ligt wordt de één. */
  setOne(time: number): void {
    const f = (time + this.detector.latency) * ODF_RATE;
    // beatCount is de tel die hierna gepland wordt; lastBeat is tel beatCount - 1.
    const back = this.lastBeat >= 0 ? Math.round((this.lastBeat - f) / this.tracker.period) : 0;
    const abs = this.beatCount - 1 - back;
    this.barOffset = ((abs % BEATS_PER_BAR) + BEATS_PER_BAR) % BEATS_PER_BAR;
    this.votesLow.fill(0); this.votesLow[this.barOffset] = 6;
    this.barSet = true; this.oneClear = true;
  }

  /** Voer inkomende audio (mono). */
  push(samples: Float32Array): void {
    this.detector.push(samples, (f) => this.frame(f));
  }

  private frame(f: OnsetFrame): void {
    const i = this.tracker.frame % KEEP;
    this.flux[i] = f.flux; this.force[i] = f.force; this.low[i] = f.low; this.db[i] = f.db; this.pitch[i] = f.pitch;
    this.chroma.set(f.chroma, i * 12);
    // Ruisvloer: zakt snel mee, stijgt traag. Niveau: omgekeerd.
    this.floorDb = f.db < this.floorDb ? f.db : this.floorDb + 0.002;
    this.levelDb += (f.db - this.levelDb) * (f.db > this.levelDb ? 0.2 : 0.01);
    this.loudDb = this.levelDb > this.loudDb ? this.levelDb : this.loudDb - 0.001;
    this.tracker.push(f.flux);
  }

  /** Hoogste waarde van `buf` in [from, to] (absolute frames), binnen wat bewaard is. */
  private peak(buf: Float32Array, from: number, to: number): number {
    const now = this.tracker.frame;
    let m = 0;
    for (let k = Math.max(from, now - KEEP + 1, 0); k <= Math.min(to, now - 1); k++) {
      const v = buf[k % KEEP]!; if (v > m) m = v;
    }
    return m;
  }

  /** De tel-volger heeft de volgende tel voorspeld: weeg de vorige tel en plan de slagen. */
  private plan(beatFrame: number, period: number): void {
    const tr = this.tracker;
    const w = Math.max(2, Math.round(period / 8));
    // --- Kenmerken van de tel die net voorbij is (lastBeat). ---
    if (this.lastBeat >= 0 && this.prevBeat >= 0) {
      const b = this.lastBeat, half = b - (b - this.prevBeat) / 2;
      const on = this.peak(this.flux, b - w, b + w);
      const off = this.peak(this.flux, Math.round(half) - w, Math.round(half) + w);
      const q1 = this.peak(this.flux, Math.round(b - (b - this.prevBeat) * 0.75) - w + 1, Math.round(b - (b - this.prevBeat) * 0.75) + w - 1);
      const q3 = this.peak(this.flux, Math.round(b - (b - this.prevBeat) * 0.25) - w + 1, Math.round(b - (b - this.prevBeat) * 0.25) + w - 1);
      const ref = Math.max(on, 1e-6);
      this.offbeat += (Math.min(1.5, off / ref) - this.offbeat) * 0.15;
      this.sixteenth += (Math.min(1.5, Math.min(q1, q3) / ref) - this.sixteenth) * 0.15;

      // Akkoordwissel: toonklassen kort na de tel tegen die van de tel ervoor.
      const c = new Float32Array(12);
      const now = tr.frame;
      for (let k = Math.max(b + 2, now - KEEP + 1); k < Math.min(now, b + Math.round(period / 2)); k++)
        for (let j = 0; j < 12; j++) c[j]! += this.chroma[(k % KEEP) * 12 + j]!;
      let novelty = 0;
      if (this.prevChroma) {
        let ab = 0, aa = 0, bb = 0;
        for (let j = 0; j < 12; j++) { ab += c[j]! * this.prevChroma[j]!; aa += c[j]! * c[j]!; bb += this.prevChroma[j]! ** 2; }
        novelty = aa > 0 && bb > 0 ? 1 - ab / Math.sqrt(aa * bb) : 0;
      }
      this.prevChroma = c;
      // Toonhoogte van de aanslag op deze tel: op het frame waar hij piekt.
      let pk = 0, pkAt = b;
      for (let k = Math.max(b - w, now - KEEP + 1, 0); k <= Math.min(b + w, now - 1); k++) if (this.flux[k % KEEP]! > pk) { pk = this.flux[k % KEEP]!; pkAt = k; }
      const pitch = this.pitch[pkAt % KEEP]!;
      // Zakt traag (halveert in ruim een minuut): een lang rustig stuk blijft rustig.
      const hard = this.peak(this.force, b - w, b + w);
      this.topFlux = Math.max(hard, this.topFlux * 0.995);
      // Wortel: een aanslag op een kwart van de amplitude telt als half zo hard.
      const rel = Math.sqrt(hard / this.topFlux);
      // Omhoog snel (de storm na de stilte), omlaag traag.
      this.energy += (rel - this.energy) * (rel > this.energy ? 0.5 : 0.2);
      const slot = (this.beatCount - 1 + BEATS_PER_BAR * 1000) % BEATS_PER_BAR;
      this.slotPitch[slot] = pitch;
      this.slotStrength[slot] = rel;
      this.slotNovelty[slot] = novelty;
      // Twee tellen zonder aanslag: de speler laat een gat vallen.
      this.missed = rel < 0.1 ? this.missed + 1 : 0;
      // Aan het eind van elke vier tellen: één stem voor de laagste tel (de
      // één), één voor de hoogste (waar de snare hoort). Stemmen slijten per
      // maat, zodat de drum de vorm van het stuk volgt maar niet omklapt op
      // één verschoven accent: de één verhuist pas na een paar maten bewijs.
      if (slot === BEATS_PER_BAR - 1) this.vote();
    }

    // --- Is er iets te volgen? ---
    const sounding = this.levelDb > this.floorDb + 12;
    // Regelmatig genoeg, en het tempo staat stil (niet nog aan het zoeken).
    const drift = this.lastPeriod > 0 ? Math.abs(Math.log2(period / this.lastPeriod)) : 1;
    this.lastPeriod = period;
    const steady = tr.confidence > 0.15 && drift < 0.06;
    if (sounding && steady) { this.goodBeats++; this.badBeats = 0; } else if (sounding) this.badBeats++;
    this.silentBeats = sounding ? 0 : this.silentBeats + 1;
    // Tempowissel: terug naar alleen meetellen, en de maat opnieuw zoeken.
    if (drift > 0.15 && tr.frame > 4 * ODF_RATE) {
      this.intensity = Math.min(this.intensity, 1) as 0 | 1; this.goodBeats = 0;
      this.votesLow.fill(0); this.votesHigh.fill(0); this.barSet = false;
    }
    // Vier maten stilte: de speler is gestopt. Korter is een leegte, en dan
    // telt de drum door (zie hieronder).
    if (this.silentBeats >= 16) { this.intensity = 0; this.goodBeats = 0; }
    // Onduidelijke puls terwijl er wel gespeeld wordt: niet stoppen, maar
    // terug naar alleen de hihat.
    else if (this.badBeats >= 6) this.intensity = Math.min(this.intensity, 1) as 0 | 1;
    else if (this.goodBeats >= 8) this.intensity = 2;
    else if (this.goodBeats >= 4 && this.intensity < 1) this.intensity = 1;

    const beatInBar = ((this.beatCount - this.barOffset) % BEATS_PER_BAR + BEATS_PER_BAR) % BEATS_PER_BAR;
    const e = this.energy;
    const gap = this.silentBeats > 0 || this.missed >= 2;
    // Alleen meetellen (hihat op de tel) als het spel rustig is, de puls
    // onduidelijk, of de speler even stilvalt.
    const hatOnly = e < 0.42 || this.intensity === 1 || gap;
    // Drukte volgt de kracht van het spel: achtsten als de gitaar de
    // tussentel speelt, zestienden alleen bij hard en vol spel.
    const hats: 1 | 2 | 4 = hatOnly ? 1 : e > 0.7 && this.sixteenth > 0.6 ? 4 : this.offbeat > 0.3 ? 2 : 1;
    this.state_ = { bpm: tr.bpm, confidence: tr.confidence, intensity: this.intensity, beatInBar, hatsPerBeat: hats, energy: e, playing: this.intensity > 0, oneClear: this.oneClear, hatOnly };

    // --- Slagen voor deze tel. ---
    const t0 = beatFrame / ODF_RATE - this.detector.latency;
    const beatSec = period / ODF_RATE;
    this.onBeat?.(t0, beatInBar, this.state_);
    // De stilte voor de storm: in een leegte tikt alleen de hihat zacht door,
    // twee maten lang; daarna is het stil, maar de drum telt nog twee maten
    // mee en valt bij de eerste aanslag weer op de tel in.
    if (this.intensity > 0 && this.onHit && this.silentBeats < 8) {
      // Hoe hard: het niveau van de gitaar tussen vloer en zijn hardste spel.
      const span = Math.max(6, this.loudDb - (this.floorDb + 12));
      const dyn = Math.max(0, Math.min(1, (this.levelDb - (this.floorDb + 12)) / span));
      const acc = 0.45 + 0.55 * dyn;
      if (hatOnly) {
        // Is de één helder, dan mag de kick er zacht bij; anders alleen hihat.
        if (beatInBar === 0 && this.oneClear && !gap && this.intensity === 2) this.onHit({ time: t0, drum: 'kick', accent: acc * 0.7 });
      } else if (beatInBar === 0) this.onHit({ time: t0, drum: 'kick', accent: acc });
      else if (this.snareSlot >= 0) {
        // De gitaar heeft één duidelijk hoge tel: daar de snare, verder niets.
        const abs = (this.beatCount % BEATS_PER_BAR + BEATS_PER_BAR) % BEATS_PER_BAR;
        if (abs === this.snareSlot) this.onHit({ time: t0, drum: 'snare', accent: acc });
      } else {
        // Geen duidelijk hoge tel: de gewone maat.
        this.onHit({ time: t0, drum: beatInBar === 2 ? 'kick' : 'snare', accent: beatInBar === 2 ? acc * 0.85 : acc });
      }
      for (let h = 0; h < hats; h++) {
        const onBeat = h === 0, mid = hats === 4 && h === 2;
        this.onHit({ time: t0 + (h * beatSec) / hats, drum: 'hat', accent: gap ? 0.3 : acc * (hatOnly ? 0.5 : onBeat ? 0.8 : mid ? 0.6 : 0.45) });
      }
    }
    this.prevBeat = this.lastBeat;
    this.lastBeat = beatFrame;
    this.beatCount++;
  }

  /** Eén maat (vier tellen, absolute telling) is voorbij: tel de stemmen. */
  private vote(): void {
    const n = BEATS_PER_BAR, p = this.slotPitch, st = this.slotStrength;
    for (let j = 0; j < n; j++) { this.votesLow[j]! *= 0.9; this.votesHigh[j]! *= 0.9; }
    // Alleen tellen met een hoorbare aanslag zeggen iets over toonhoogte.
    const heard: number[] = [];
    for (let j = 0; j < n; j++) if (st[j]! > 0.12) heard.push(j);
    if (heard.length >= 3) {
      const sorted = heard.map((j) => p[j]!).sort((a, b) => a - b), med = sorted[sorted.length >> 1]!;
      let lo = heard[0]!, hi = heard[0]!;
      for (const j of heard) { if (p[j]! < p[lo]!) lo = j; if (p[j]! > p[hi]!) hi = j; }
      // Een kwart octaaf (drie halve tonen) onder of boven de rest telt als duidelijk.
      if (med - p[lo]! > 0.25) this.votesLow[lo]! += 1;
      if (p[hi]! - med > 0.25) this.votesHigh[hi]! += 1;
    }
    // Een akkoordwissel valt meestal op de één: een halve stem.
    let nv = 0;
    for (let j = 1; j < n; j++) if (this.slotNovelty[j]! > this.slotNovelty[nv]!) nv = j;
    if (this.slotNovelty[nv]! > 0.3) this.votesLow[nv]! += 0.5;
    // Het zwaarste accent ook een halve stem, als het er duidelijk uitspringt.
    let sg = 0, rest = 0;
    for (let j = 1; j < n; j++) if (st[j]! > st[sg]!) sg = j;
    for (let j = 0; j < n; j++) if (j !== sg) rest = Math.max(rest, st[j]!);
    if (st[sg]! > 0.3 && st[sg]! > rest * 1.15) this.votesLow[sg]! += 0.5;

    let best = 0, second = -1;
    for (let j = 1; j < n; j++) if (this.votesLow[j]! > this.votesLow[best]!) best = j;
    for (let j = 0; j < n; j++) if (j !== this.barOffset && (second < 0 || this.votesLow[j]! > this.votesLow[second]!)) second = j;
    // De eerste keer kiezen kost anderhalve stem voorsprong; daarna verhuist
    // de één pas bij drie stemmen (een paar maten achter elkaar), en nooit
    // in een rustig stuk: daar telt de drum gewoon door.
    const need = this.barSet ? 3 : 1.5;
    if (best !== this.barOffset && !(this.barSet && this.energy < 0.42) && this.votesLow[best]! > this.votesLow[this.barOffset]! + need) {
      this.barOffset = best; if (this.barSet) this.barMoves++;
      second = -1;
      for (let j = 0; j < n; j++) if (j !== best && (second < 0 || this.votesLow[j]! > this.votesLow[second]!)) second = j;
    }
    if (this.votesLow[this.barOffset]! >= 1.5) this.barSet = true;
    this.oneClear = this.votesLow[this.barOffset]! - this.votesLow[second]! >= 1;
    // De snare-tel: de hoogste, als die duidelijk is en niet de één.
    let sn = -1, other = 0;
    for (let j = 0; j < n; j++) {
      if (j === this.barOffset) continue;
      if (sn < 0 || this.votesHigh[j]! > this.votesHigh[sn]!) { if (sn >= 0) other = Math.max(other, this.votesHigh[sn]!); sn = j; }
      else other = Math.max(other, this.votesHigh[j]!);
    }
    const v = this.votesHigh[sn]!;
    // De snare-tel komt bij 3 stemmen en gaat pas weg onder 1,5.
    if (this.snareSlot >= 0 && this.votesHigh[this.snareSlot]! < 1.5) this.snareSlot = -1;
    if (v >= 3 && v > other + 1.5) this.snareSlot = sn;
    if (this.snareSlot === this.barOffset) this.snareSlot = -1;
  }
}
