// Tel-volger voor de meespelende drummer: aanslagwaarden erin (100 per
// seconde, zie onset.ts), tempo en de *voorspelde* volgende tel eruit.
//
// De drummer reageert niet op een aanslag maar voorspelt de volgende tel;
// daardoor mag de microfoon gerust tientallen milliseconden achterlopen.
// Opzet naar de gepubliceerde methode van Stark, Davies en Plumbley (2009):
//   1. tempo  — autocorrelatie van de laatste seconden, door een kam
//               (periode, 2x, 3x, 4x), gewogen naar een voorkeurstempo en
//               in de tijd gladgestreken zodat het niet tussen octaven springt;
//   2. tel    — een oplopende score die elke aanslag beloont als hij één
//               periode na een eerdere sterke plek valt;
//   3. vooruit — halverwege een tel wordt die score zonder nieuwe aanslagen
//               doorgerekend; de top is de volgende tel.
// Pure TypeScript, geen audio.

import { ODF_RATE } from './onset';

export interface BeatTrackerOptions {
  /** Laagste en hoogste tempo dat als tel geldt. */
  minBpm?: number;
  maxBpm?: number;
  /** Voorkeurstempo: bij twijfel tussen half en dubbel wint wat hier dichtbij ligt. */
  preferBpm?: number;
  /** Hoe sterk de voorkeur trekt, in octaven (kleiner = sterker). */
  preferWidth?: number;
  /** Hoe strak de tel aan het tempo hangt (hoger = stugger). */
  tightness?: number;
}

export interface BeatEvent {
  /** Frame (1/100 s) waarop de tel valt, al teruggerekend naar het moment
   *  in de audio is de taak van de aanroeper (OnsetDetector.latency). */
  frame: number;
  /** Tel-periode in frames op dat moment. */
  period: number;
}

const HISTORY = 8 * ODF_RATE;       // zoveel aanslagwaarden kijkt het tempo terug
const TEMPO_EVERY = ODF_RATE / 2;   // tempo twee keer per seconde bijwerken
const ALPHA = 0.9;
/** Gewichten van de kam naast de tel zelf: halve tel, twee tellen, vier tellen. */
export const COMB = { half: 1, two: 2, four: 2, window: 4 };                  // gewicht van het verleden in de score

export class BeatTracker {
  /** Tel-periode in frames (met fractie). */
  period: number;
  /** 0..1: hoe duidelijk er een regelmatige puls in de laatste seconden zit. */
  confidence = 0;
  /** Frame waarop de volgende tel verwacht wordt (absoluut). */
  nextBeat: number;
  /** Aantal verwerkte frames. */
  frame = 0;
  /** Geroepen zodra de volgende tel voorspeld is: ruim een halve tel vooruit,
   *  genoeg om de slag op tijd in te plannen. */
  onPredict: ((beatFrame: number, period: number) => void) | null = null;

  private readonly odf = new Float32Array(HISTORY);
  private readonly score = new Float32Array(HISTORY);
  private readonly pMin: number;
  private readonly pMax: number;
  private readonly prior: Float32Array;
  private delta: Float32Array;
  private readonly tight: number;
  private nextPredict: number;
  private readonly acf: Float32Array;
  private readonly tmp = new Float32Array(HISTORY);
  private mean = 0;
  /** Sterkste tempo van dit moment, los van het verleden (voor de herkansing). */
  rawPeriod = 0;
  private rawRun = 0;

  constructor(opt: BeatTrackerOptions = {}) {
    const minBpm = opt.minBpm ?? 50, maxBpm = opt.maxBpm ?? 170, prefer = opt.preferBpm ?? 110;
    this.tight = opt.tightness ?? 5;
    this.pMin = Math.floor((60 * ODF_RATE) / maxBpm);
    this.pMax = Math.ceil((60 * ODF_RATE) / minBpm);
    const n = this.pMax - this.pMin + 1;
    this.prior = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const oct = Math.log2((60 * ODF_RATE) / (this.pMin + i) / prefer);
      this.prior[i] = Math.exp(-0.5 * (oct / (opt.preferWidth ?? 0.6)) ** 2);
    }
    this.delta = new Float32Array(n).fill(1 / n);
    this.acf = new Float32Array(4 * this.pMax + 8);
    this.period = (60 * ODF_RATE) / prefer;
    this.nextBeat = Math.round(this.period);
    this.nextPredict = Math.round(this.period / 2);
  }

  get bpm(): number { return (60 * ODF_RATE) / this.period; }

  /** Eén aanslagwaarde; geeft een BeatEvent terug als op dit frame de tel valt. */
  push(flux: number): BeatEvent | null {
    // Trage gemiddelde aftrekken: een aanhoudend akkoord of ruis telt niet mee.
    this.mean += (flux - this.mean) * 0.02;
    const v = Math.max(0, flux - this.mean);

    const T = this.period;
    const from = Math.round(2 * T), to = Math.round(T / 2);
    let best = 0;
    for (let k = to; k <= from && k <= HISTORY; k++) {
      const w = Math.exp(-0.5 * (this.tight * Math.log(k / T)) ** 2);
      const s = this.score[HISTORY - k]! * w;
      if (s > best) best = s;
    }
    this.odf.copyWithin(0, 1); this.odf[HISTORY - 1] = v;
    this.score.copyWithin(0, 1); this.score[HISTORY - 1] = (1 - ALPHA) * v + ALPHA * best;
    this.frame++;

    if (this.frame % TEMPO_EVERY === 0 && this.frame >= 2 * ODF_RATE) this.updateTempo();
    // De eerste seconden is er te weinig gehoord om op te vertrouwen.
    if (this.frame < 4 * ODF_RATE) this.confidence = 0;
    if (this.frame >= this.nextPredict) this.predict();
    if (this.frame === this.nextBeat) return { frame: this.frame, period: this.period };
    return null;
  }

  /** Halverwege de tel: reken de score vooruit en kies de volgende tel. */
  private predict(): void {
    const T = this.period, span = Math.round(T);
    const fut = this.tmp;
    const hist = this.score;
    const at = (i: number): number => (i < 0 ? hist[HISTORY + i]! : fut[i]!);
    const from = Math.round(2 * T), to = Math.round(T / 2);
    let bestIdx = Math.round(T / 2), bestVal = -1;
    for (let i = 0; i < span; i++) {
      let m = 0;
      for (let k = to; k <= from; k++) {
        if (HISTORY + i - k < 0) break;
        const w = Math.exp(-0.5 * (this.tight * Math.log(k / T)) ** 2);
        const s = at(i - k) * w;
        if (s > m) m = s;
      }
      fut[i] = m;
      // Verwacht: een halve periode vooruit; ver daarvandaan weegt minder.
      const g = Math.exp(-0.5 * ((i - T / 2) / (T / COMB.window)) ** 2);
      if (m * g > bestVal) { bestVal = m * g; bestIdx = i; }
    }
    // Nooit korter dan een kwart tel vooruit: de slag moet nog ingepland
    // kunnen worden vóór hij klinkt (vertraging van microfoon en uitgang).
    this.nextBeat = this.frame + Math.max(Math.round(T / 4), bestIdx);
    this.nextPredict = this.nextBeat + Math.round(T / 2);
    this.onPredict?.(this.nextBeat, T);
  }

  private updateTempo(): void {
    const x = this.odf, n = HISTORY, acf = this.acf;
    let e0 = 0;
    for (let i = 0; i < n; i++) e0 += x[i]! * x[i]!;
    if (e0 < 1e-9) { this.confidence = 0; return; }
    for (let lag = 1; lag < acf.length; lag++) {
      let s = 0;
      for (let i = lag; i < n; i++) s += x[i]! * x[i - lag]!;
      acf[lag] = s / (n - lag) / (e0 / n);
    }
    const m = this.prior.length, obs = new Float32Array(m);
    let sum = 0;
    for (let i = 0; i < m; i++) {
      const p = this.pMin + i;
      // Tweedelige kam: een tel herhaalt zich na 1, 2 en 4 tellen (de maat)
      // en heeft een tussentel op de helft. Drie tellen doet bewust niet mee:
      // gelijkmatige achtsten herhalen zich óók na drie achtsten, en met een
      // kam op 1-2-3-4 koos de volger daardoor vaak twee derde van het tempo
      // (gemeten op GuitarSet: 35 % van de fragmenten, bossa nova 81 %).
      const at = (lag: number, spread: number): number => {
        let part = 0;
        const c = Math.round(lag);
        for (let b = -spread; b <= spread; b++) part += acf[c + b] ?? 0;
        return part / (2 * spread + 1);
      };
      const s = COMB.half * at(p / 2, 0) + at(p, 0) + COMB.two * at(2 * p, 1) + COMB.four * at(4 * p, 2);
      obs[i] = Math.max(0, s) * this.prior[i]! + 1e-6;
      sum += obs[i]!;
    }
    // Herkansing: wijst de waarneming een paar keer achter elkaar hetzelfde
    // andere tempo aan, en duidelijk sterker dan het gevolgde, dan is de
    // speler van tempo gewisseld. Dan telt het verleden niet meer.
    let raw = 0;
    for (let i = 1; i < m; i++) if (obs[i]! > obs[raw]!) raw = i;
    const rawP = this.pMin + raw, cur = Math.round(this.period) - this.pMin;
    const same = this.rawPeriod > 0 && Math.abs(Math.log2(rawP / this.rawPeriod)) < 0.06;
    // Half, dubbel, anderhalf: dat is hetzelfde spel anders geteld, geen wissel.
    const ratio = rawP / this.period;
    const kin = [2, 0.5, 1.5, 2 / 3, 3, 1 / 3].some((r) => Math.abs(Math.log2(ratio / r)) < 0.08);
    const away = Math.abs(Math.log2(ratio)) > 0.12 && !kin;
    const curObs = obs[Math.max(0, Math.min(m - 1, cur))]!;
    this.rawRun = same && away && obs[raw]! > 1.5 * curObs ? this.rawRun + 1 : 0;
    this.rawPeriod = rawP;
    if (this.rawRun >= 5) {
      for (let i = 0; i < m; i++) this.delta[i] = obs[i]! / sum;
      this.rawRun = 0;
    }
    // Gladstrijken in de tijd: een tempo dat dicht bij het vorige ligt wint
    // van een even sterk tempo dat ver weg ligt.
    const next = new Float32Array(m);
    let tot = 0, arg = 0;
    for (let j = 0; j < m; j++) {
      let mx = 0;
      const pj = this.pMin + j;
      for (let i = 0; i < m; i++) {
        const d = Math.log2((this.pMin + i) / pj);
        const g = Math.exp(-0.5 * (d / 0.08) ** 2);
        const val = this.delta[i]! * g;
        if (val > mx) mx = val;
      }
      // Een klein deel van de waarneming telt los van het verleden, zodat een
      // echte tempowissel na een paar seconden toch doorkomt.
      next[j] = (mx + 0.02 / m) * (obs[j]! / sum);
      tot += next[j]!;
      if (next[j]! > next[arg]!) arg = j;
    }
    for (let j = 0; j < m; j++) next[j]! /= tot;
    this.delta = next;
    // Parabolisch verfijnen tussen de buren.
    let p = this.pMin + arg;
    if (arg > 0 && arg < m - 1) {
      const a = obs[arg - 1]!, b = obs[arg]!, c = obs[arg + 1]!, den = a - 2 * b + c;
      if (den < 0) p += (0.5 * (a - c)) / den;
    }
    const r = Math.round(p);
    let conf = (acf[r]! + acf[2 * r]!) / 2;
    // Wendbaar: het lange venster (8 s) zegt wélk tempo, maar loopt bij
    // vertragen seconden achter. Binnen 12 % daaromheen bepaalt daarom een
    // kort venster (de laatste 4 s) de precieze periode.
    const S = 4 * ODF_RATE, x0 = n - S;
    let es = 0;
    for (let i = x0; i < n; i++) es += x[i]! * x[i]!;
    if (es > 1e-9) {
      const lo = Math.max(2, Math.floor(p * 0.88)), hi = Math.ceil(p * 1.12);
      const sh = (lag: number): number => {
        let s = 0;
        for (let i = x0 + lag; i < n; i++) s += x[i]! * x[i - lag]!;
        return s / (S - lag) / (es / S);
      };
      const val: number[] = [];
      let bi = 0;
      for (let l = lo; l <= hi; l++) {
        val.push(sh(l) + 0.5 * sh(2 * l));
        if (val[val.length - 1]! > val[bi]!) bi = val.length - 1;
      }
      if (val[bi]! > 0.15) {
        let ps = lo + bi;
        if (bi > 0 && bi < val.length - 1) {
          const a = val[bi - 1]!, b = val[bi]!, c = val[bi + 1]!, den = a - 2 * b + c;
          if (den < 0) ps += (0.5 * (a - c)) / den;
        }
        p = ps;
        conf = Math.max(conf, val[bi]! / 1.5);
      }
    }
    this.period = Math.max(this.pMin, Math.min(this.pMax, p));
    this.confidence = Math.max(0, Math.min(1, conf));
  }
}
