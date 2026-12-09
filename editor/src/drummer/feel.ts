// Het "invoelen" van de meespelende drummer: uit de tellen van de tel-volger
// en wat de gitaar rond die tellen deed, kiest dit de slagen.
//
//   - waar de één ligt: eerst welk paar tellen 1 en 3 is (zachter en lager)
//     en welk 2 en 4 (het harde, hoge accent: daar hoort de snare); dan
//     binnen het paar de tel met de meeste bas. Elke maat stemt; verhuizen
//     kost een paar maten bewijs, dus niet op één verschoven accent;
//   - kick en snare: kick op 1 en 3, snare op 2 en 4;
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

interface BeatFeature { on: number; off: number; q: number; swing: number; swingForce: number; pitch: number; novelty: number; period: number }

/** Namen van de kenmerken uit `Drummer.features()`, in volgorde. */
export const FEATURE_NAMES = [
  'bpm', 'kracht tel', 'kracht tussentel', 'kracht zestiende', 'tussentel/tel', 'zestiende/tel', 'swing',
  'spreiding accent', 'herhaling 1 tel', 'herhaling 2 tellen', 'herhaling 4 tellen', 'toonhoogte', 'spreiding toonhoogte',
  'akkoordwissel', 'lege tellen',
  ...Array.from({ length: 48 }, (_, j) => `herhaling ${j + 1}/12 tel`),
] as const;

/** Instelbaar voor metingen (scripts/drummerEval.ts). */
export const TUNE = { bass: 0 };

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
  /** Stemmen per tel (absolute telling) voor de één: bas en akkoordwissel. */
  readonly votesLow = new Float32Array(BEATS_PER_BAR);
  private readonly slotNovelty = new Float32Array(BEATS_PER_BAR);
  private readonly slotLow = new Float32Array(BEATS_PER_BAR);
  /** Stemmen voor het paar: positief = de oneven tellen (absolute telling) zijn 2 en 4. */
  parity = 0;
  private oneClear = false;
  private barSet = false;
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
  private readonly beatLog: BeatFeature[] = [];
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
    this.parity = this.barOffset % 2 === 0 ? 6 : -6;
    this.barSet = true; this.oneClear = true;
  }

  /** Kenmerken van het spel over de laatste `beats` tellen, voor de
   *  stijlherkenning (volgorde: FEATURE_NAMES). Bewust onafhankelijk van waar
   *  de één ligt: alleen verhoudingen en herhaling. `null` als er te weinig is gehoord. */
  features(beats = 32): number[] | null {
    const log = this.beatLog.slice(-beats);
    if (log.length < 12) return null;
    const mean = (v: number[]): number => v.reduce((a, b) => a + b, 0) / (v.length || 1);
    const sd = (v: number[]): number => { const m = mean(v); return Math.sqrt(mean(v.map((x) => (x - m) ** 2))); };
    const on = log.map((x) => x.on), off = log.map((x) => x.off), q = log.map((x) => x.q);
    const mOn = mean(on), mOff = mean(off), mQ = mean(q);
    // Herhaling van het accentpatroon na 1, 2 en 4 tellen (autocorrelatie).
    const rep = (lag: number): number => {
      const m = mOn; let num = 0, den = 0;
      for (let i = 0; i < on.length; i++) { den += (on[i]! - m) ** 2; if (i >= lag) num += (on[i]! - m) * (on[i - lag]! - m); }
      return den > 1e-9 ? num / den : 0;
    };
    const sw = log.filter((x) => x.swingForce > 0.15).map((x) => x.swing);
    const heard = log.filter((x) => x.on > 0.15).map((x) => x.pitch);
    return [
      (60 * ODF_RATE) / mean(log.map((x) => x.period)), mOn, mOff, mQ, mOff / (mOn + 1e-6), mQ / (mOn + 1e-6),
      sw.length >= 4 ? mean(sw) : 0.5, sd(on), rep(1), rep(2), rep(4),
      mean(heard), sd(heard), mean(log.map((x) => x.novelty)), log.filter((x) => x.on < 0.1).length / log.length,
      ...this.rhythmSpectrum(),
    ];
  }

  /** Het ritme zelf, los van tempo en van waar de één ligt: hoe sterk de
   *  aanslagen van de laatste twaalf seconden zich herhalen na 1/12, 2/12 …
   *  4 tellen (48 waarden). Twaalfden, zodat zowel zestienden (3/12) als
   *  triolen (4/12) op het raster vallen: swing, 3-3-2 en rechte achtsten
   *  geven elk een eigen vorm. */
  private rhythmSpectrum(): number[] {
    const now = this.tracker.frame, n = Math.min(KEEP - 1, now), T = this.tracker.period;
    const x = new Float32Array(n);
    let m = 0;
    for (let i = 0; i < n; i++) { x[i] = Math.sqrt(this.force[(now - n + i) % KEEP]!); m += x[i]! / n; }
    let e0 = 0;
    for (let i = 0; i < n; i++) { x[i]! -= m; e0 += x[i]! * x[i]!; }
    const out: number[] = [];
    for (let j = 1; j <= 48; j++) {
      const lag = (j * T) / 12, l0 = Math.floor(lag), fr = lag - l0;
      let a = 0, b = 0;
      if (l0 + 1 < n && e0 > 1e-12) {
        for (let i = l0 + 1; i < n; i++) { a += x[i]! * x[i - l0]!; b += x[i]! * x[i - l0 - 1]!; }
        out.push(((a * (1 - fr) + b * fr) / e0) * (n / (n - lag)));
      } else out.push(0);
    }
    return out;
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
    // Bas extra zwaar meewegen (TUNE.bass 3) helpt op een studio-opname
    // (GuitarSet: tel-F-maat 59 → 66 %), maar op een telefoonopname, die
    // onder 250 Hz weinig doorgeeft, klapt de tel er juist door om. Staat uit.
    this.tracker.push(f.flux + TUNE.bass * f.low);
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
      // Gemiddeld over een paar tellen; alleen een grote sprong omhoog (de
      // storm na de stilte) telt meteen.
      this.energy = rel > this.energy + 0.3 ? rel : this.energy + (rel - this.energy) * 0.2;
      const slot = (this.beatCount - 1 + BEATS_PER_BAR * 1000) % BEATS_PER_BAR;
      this.slotPitch[slot] = pitch;
      this.slotStrength[slot] = rel;
      this.slotNovelty[slot] = novelty;
      this.slotLow[slot] = this.peak(this.low, b - w, b + w);
      // Voor de stijlherkenning: wat er deze tel gebeurde, op kracht (lineair).
      {
        const iv = b - this.prevBeat, top = this.topFlux;
        const f = (c: number, half: number): number => Math.sqrt(this.peak(this.force, Math.round(c) - half, Math.round(c) + half) / top);
        // Waar de tussenslag valt: 0,5 is recht, rond 0,62–0,67 is swing.
        let sw = 0, swAt = 0.5;
        for (let k = Math.round(this.prevBeat + 0.35 * iv); k <= Math.round(this.prevBeat + 0.8 * iv); k++) {
          const v = k >= 0 && k > now - KEEP && k < now ? this.force[k % KEEP]! : 0;
          if (v > sw) { sw = v; swAt = (k - this.prevBeat) / iv; }
        }
        this.beatLog.push({ on: rel, off: f(half, w), q: (f(b - iv * 0.75, w - 1) + f(b - iv * 0.25, w - 1)) / 2, swing: swAt, swingForce: Math.sqrt(sw / top), pitch, novelty, period: iv });
        if (this.beatLog.length > 64) this.beatLog.shift();
      }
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
      this.votesLow.fill(0); this.parity = 0; this.barSet = false;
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
      else this.onHit({ time: t0, drum: beatInBar === 2 ? 'kick' : 'snare', accent: beatInBar === 2 ? acc * 0.85 : acc });
      for (let h = 0; h < hats; h++) {
        const onBeat = h === 0, mid = hats === 4 && h === 2;
        this.onHit({ time: t0 + (h * beatSec) / hats, drum: 'hat', accent: gap ? 0.3 : acc * (hatOnly ? 0.5 : onBeat ? 0.8 : mid ? 0.6 : 0.45) });
      }
    }
    this.prevBeat = this.lastBeat;
    this.lastBeat = beatFrame;
    this.beatCount++;
  }

  /** Eén maat (vier tellen, absolute telling) is voorbij: tel de stemmen.
   *
   *  Gemeten op GuitarSet (180 fragmenten begeleidend spel met genoteerde
   *  maten): het hardste accent ligt meestal op de 2 of de 4 (rock 89 %,
   *  jazz en bossa nova 81 %), niet op de 1; de 1 en de 3 klinken lager; en
   *  de meeste bas komt op de 1. Daarom in twee stappen:
   *    1. welk paar is 1/3 en welk 2/4: het paar dat zachter en lager klinkt
   *       is 1/3. Dit is wat je hoort als het fout zit (kick en snare om);
   *    2. binnen dat paar: de tel met de meeste bas, of waar het akkoord
   *       wisselt, is de 1. */
  private vote(): void {
    const n = BEATS_PER_BAR, p = this.slotPitch, st = this.slotStrength, lo = this.slotLow;
    this.parity *= 0.9;
    for (let j = 0; j < n; j++) this.votesLow[j]! *= 0.9;
    const heard = st[0]! + st[1]! + st[2]! + st[3]! > 0.4;
    if (heard) {
      // Positief: tellen 1 en 3 (absolute telling) zijn het harde, hoge paar.
      const force = st[1]! + st[3]! - st[0]! - st[2]!, pitch = p[1]! + p[3]! - p[0]! - p[2]!;
      if (Math.abs(force) > 0.08) this.parity += Math.sign(force);
      if (Math.abs(pitch) > 0.15) this.parity += 0.5 * Math.sign(pitch);
      // Bas: de tel met duidelijk de meeste lage aanslag.
      let b = 0, rest = 0;
      for (let j = 1; j < n; j++) if (lo[j]! > lo[b]!) b = j;
      for (let j = 0; j < n; j++) if (j !== b) rest = Math.max(rest, lo[j]!);
      if (lo[b]! > 0 && lo[b]! > rest * 1.1) this.votesLow[b]! += 1;
    }
    // Een akkoordwissel valt meestal op de één: een halve stem.
    let nv = 0;
    for (let j = 1; j < n; j++) if (this.slotNovelty[j]! > this.slotNovelty[nv]!) nv = j;
    if (this.slotNovelty[nv]! > 0.3) this.votesLow[nv]! += 0.5;

    // In een rustig stuk verhuist er niets: daar telt de drum gewoon door.
    if (!(this.barSet && this.energy < 0.42)) {
      // Stap 1: het paar. Verhuizen kost vijf stemmen (de eerste keer één).
      // De bas stemt mee: het paar waar de bas valt is eerder 1/3.
      const v = this.votesLow, total = this.parity + 0.5 * (v[0]! + v[2]! - v[1]! - v[3]!);
      const kickEven = total >= 0;   // 1/3 op de even tellen (0, 2)
      const nowEven = this.barOffset % 2 === 0;
      if (kickEven !== nowEven && Math.abs(total) >= (this.barSet ? 5 : 1)) {
        this.barOffset = (this.barOffset + 1) % n;
        if (this.barSet) this.barMoves++;
      }
      // Stap 2: binnen het paar. Verhuizen kost zes stemmen voorsprong (de
      // eerste keer één): een accent dat een paar maten verschuift is te weinig.
      const other = (this.barOffset + 2) % n;
      if (this.votesLow[other]! > this.votesLow[this.barOffset]! + (this.barSet ? 6 : 1)) {
        this.barOffset = other;
        if (this.barSet) this.barMoves++;
      }
    }
    if (Math.abs(this.parity) >= 1.5) this.barSet = true;
    // Helder: het paar staat vast. Dan mag de kick erbij, ook in een rustig stuk.
    this.oneClear = Math.abs(this.parity) >= 1.5 && (this.parity >= 0) === (this.barOffset % 2 === 0);
  }
}
