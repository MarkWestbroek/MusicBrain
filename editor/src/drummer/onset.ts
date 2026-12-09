// Aanslagdetectie voor de meespelende drummer: audio erin, per 10 ms één
// getal eruit dat zegt hoeveel er op dat moment "nieuw" bijkwam (spectrale
// flux op een log-spectrum). Pure TypeScript, geen Web Audio: dezelfde code
// draait in een AudioWorklet, in Node op een opname en in de test.

/** Aantal aanslagwaarden per seconde. De hop volgt hieruit (sr / 100). */
export const ODF_RATE = 100;

/** In-place radix-2 FFT (re/im), lengte een macht van twee. */
export function fft(re: Float32Array, im: Float32Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const tr = re[i]!; re[i] = re[j]!; re[j] = tr;
      const ti = im[i]!; im[i] = im[j]!; im[j] = ti;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0, h = len >> 1; k < h; k++) {
        const a = i + k, b = a + h;
        const xr = re[b]! * cr - im[b]! * ci, xi = re[b]! * ci + im[b]! * cr;
        re[b] = re[a]! - xr; im[b] = im[a]! - xi;
        re[a]! += xr; im[a]! += xi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}

export interface OnsetFrame {
  /** Hoeveel er nieuw bijkwam (>= 0, schaalloos). */
  flux: number;
  /** Hoe hard de aanslag was: toename van de amplitude zelf (lineair). De
   *  flux hierboven is log-gecomprimeerd en hoort daardoor zacht en hard
   *  spel bijna even goed; dit getal maakt juist het verschil. */
  force: number;
  /** Idem als flux, alleen onder ~250 Hz: de basnoot of de duim. */
  low: number;
  /** Hoe laag of hoog de aanslag klinkt: zwaartepunt van wat er tot 1,5 kHz
   *  bijkwam, in octaven boven 100 Hz (lage snaren rond 1, hoge rond 2,5). */
  pitch: number;
  /** Niveau van dit stukje in dBFS (rms). */
  db: number;
  /** Toonklasse-energie (12 waarden, C..B) van dit venster; gedeelde buffer,
   *  kopieer hem als je hem wilt bewaren. */
  chroma: Float32Array;
}

export class OnsetDetector {
  readonly hop: number;
  readonly size: number;
  /** Zoveel seconden loopt een aanslagwaarde achter op de audio die hem
   *  veroorzaakte; wie een tel naar audiotijd omrekent trekt dit eraf. */
  readonly latency: number;
  private readonly win: Float32Array;
  private readonly ring: Float32Array;
  private readonly re: Float32Array;
  private readonly im: Float32Array;
  private readonly prev: Float32Array;
  private readonly prevMag: Float32Array;
  private readonly binChroma: Int8Array;
  private readonly rise: Float32Array;

  private readonly chroma = new Float32Array(12);
  private readonly lo: number;
  private readonly hi: number;
  private readonly lowHi: number;
  private readonly pitchHi: number;
  private pos = 0;
  private filled = 0;
  private sinceHop = 0;
  private sumSq = 0;
  private first = true;

  constructor(readonly sampleRate: number) {
    this.hop = Math.round(sampleRate / ODF_RATE);
    this.size = sampleRate > 60000 ? 4096 : 2048;
    const n = this.size;
    // Half venster, min 22 ms: door de log-compressie slaat de flux al uit
    // zodra de aanslag het venster binnenkomt (geijkt in drummer.test.ts).
    this.latency = n / 2 / sampleRate - 0.022;
    this.win = new Float32Array(n);
    for (let i = 0; i < n; i++) this.win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
    this.ring = new Float32Array(n);
    this.re = new Float32Array(n);
    this.im = new Float32Array(n);
    this.prev = new Float32Array(n / 2);
    this.prevMag = new Float32Array(n / 2);
    const hz = sampleRate / n;
    this.lo = Math.max(1, Math.round(60 / hz));
    this.hi = Math.min(n / 2 - 1, Math.round(6000 / hz));
    this.lowHi = Math.round(250 / hz);
    this.pitchHi = Math.round(1500 / hz);
    this.binChroma = new Int8Array(n / 2).fill(-1);
    this.rise = new Float32Array(n / 2);
    for (let k = this.lo; k <= this.hi; k++) {
      const f = k * hz;
      if (f < 65 || f > 2000) continue;
      const midi = 69 + 12 * Math.log2(f / 440);
      this.binChroma[k] = ((Math.round(midi) % 12) + 12) % 12;
    }
  }

  /** Voer audio; `emit` krijgt per volle hop één frame. */
  push(samples: Float32Array, emit: (f: OnsetFrame) => void): void {
    const n = this.size;
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i]!;
      this.ring[this.pos] = s;
      this.pos = (this.pos + 1) % n;
      this.sumSq += s * s;
      if (this.filled < n) this.filled++;
      if (++this.sinceHop < this.hop) continue;
      this.sinceHop = 0;
      const db = 10 * Math.log10(this.sumSq / this.hop + 1e-12);
      this.sumSq = 0;
      emit(this.frame(db));
    }
  }

  private frame(db: number): OnsetFrame {
    const n = this.size, { re, im, win, ring, prev, chroma } = this;
    for (let i = 0; i < n; i++) { re[i] = ring[(this.pos + i) % n]! * win[i]!; im[i] = 0; }
    fft(re, im);
    chroma.fill(0);
    let flux = 0, low = 0, force = 0;
    const rise = this.rise;
    rise.fill(0);
    const scale = 4 / n;   // Hann: volle-schaal sinus geeft ~1
    for (let k = this.lo; k <= this.hi; k++) {
      const mag = Math.hypot(re[k]!, im[k]!) * scale;
      const m = Math.log1p(1000 * mag);
      const d = m - prev[k]!;
      if (d > 0) {
        flux += d;
        if (k <= this.lowHi) low += d;
        if (k <= this.pitchHi) rise[k] = d;
      }
      prev[k] = m;
      if (mag > this.prevMag[k]!) force += mag - this.prevMag[k]!;
      this.prevMag[k] = mag;
      const c = this.binChroma[k]!;
      if (c >= 0) chroma[c]! += mag * mag;
    }
    if (this.first) { this.first = false; flux = 0; low = 0; force = 0; }
    // Toonhoogte: het zwaartepunt (in octaven) van wat er tot 1,5 kHz bijkwam.
    // Geen echte grondtoonmeting: bij een akkoord wijst die de grondtoon van
    // het akkoord aan in plaats van hoe laag de slag klinkt, en een telefoon
    // geeft de laagste deeltonen nauwelijks door. Het zwaartepunt zegt wat
    // nodig is: een slag over de lage snaren ligt lager dan één over de hoge.
    let oct = 0, wgt = 0;
    const hz = this.sampleRate / this.size;
    for (let k = this.lo; k <= this.pitchHi; k++) {
      const d = rise[k]!;
      if (d > 0) { oct += d * Math.log2((k * hz) / 100); wgt += d; }
    }
    const pitch = wgt > 0 ? oct / wgt : 0;
    return { flux, force, low, pitch, db, chroma };
  }
}
