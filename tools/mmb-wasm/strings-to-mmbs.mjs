// Strijkers en klavecimbel als samplerbank, uit twee vrije (CC0) samplesets van
// Versilian Studios: VSCO 2 Community Edition (sgossner/VSCO-2-CE, de
// strijkers) en VCSL (sgossner/VCSL, het klavecimbel).
//
//   node tools/mmb-wasm/strings-to-mmbs.mjs <bronmap> [uitmap] [--only violins,celli]
//
// <bronmap> heeft per instrument een submap met losse wav-bestanden ('#' in de
// naam staat als 's'):
//   violins/{sus,spic}      Strings/Violin Section/{susVib,Spic}
//   violas/{sus,spic}       Strings/Viola Section/{susvib,spic}
//   celli/{sus,spic}        Strings/Cello Section/{susvib,spic}
//   bass/{sus,susnv,spic}   Strings/Solo Contrabass/{SusVib,SusNV,Spic}
//   solo/{sus,spic}         Strings/Solo Violin/{Arco Vib,spic}
//   harpsi/{low,high}       Chordophones/Zithers/Harpsichord, Flemish/Sustains/{Low,High}
//
// De strijkers, op aanslag: tot 69 zacht gestreken, tot 103 hard gestreken
// (allebei met een lus, dus zo lang als de toets ligt), vanaf 104 een korte
// streek (spiccato) die uitspeelt, met twee opnames die afwisselen. Zo werken
// de blazers ook.
//
// - Inzet: de zachte opnames zwellen in één tot drie seconden aan. De sample
//   begint pas waar hij een derde van zijn sterkte heeft, met een korte
//   infade; anders reageert de toets te traag.
// - Golving: langzaam op- en afzwellen is grotendeels weggeregeld.
// - Lus: twee plekken in de aangehouden noot die op elkaar lijken, met een
//   overgang ertussen die in de sample gerekend is: 0,6 s bij een groep, 0,12 s
//   bij één speler, want twee ongelijke vibrato's door elkaar zweven.
// - Bank 53 is de hele groep in stereo: per toets de instrumenten die die noot
//   hebben, samen gemengd.
// - Klavecimbel (bank 55): een Vlaams instrument. Tot 103 het achtvoetsregister
//   alleen, vanaf 104 met het viervoetsregister (een octaaf hoger) erbij. Het
//   geluid van de loslatende toets zit niet in de bank: de sampler heeft geen
//   loslaatsamples.

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { LOOP, ONE_SHOT, RATE, centsOff, decode, makeBank, rmsOf, root, trim, vsco } from './winds-common.mjs';

const args = process.argv.slice(2);
const at = args.indexOf('--only');
const only = at >= 0 ? args.splice(at, 2)[1].split(',') : null;
const [src, outArg] = args;
if (!src) { console.error('gebruik: strings-to-mmbs.mjs <bronmap> [uitmap] [--only a,b]'); process.exit(1); }
const outDir = outArg ?? join(root, 'editor/public/banks');
if (!existsSync(outDir)) throw new Error(`geen map ${outDir}`);

const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
const cache = new Map();
const read = (m, file) => { const k = `${m} ${file}`; if (!cache.has(k)) cache.set(k, decode(join(src, file), hz(m) / 2)); return cache.get(k); };
const S = (sec) => Math.round(sec * RATE);

/** Sterkte in stukjes van 20 ms. */
const envelope = (x, h = S(0.02)) => Array.from({ length: Math.floor(x.length / h) }, (_, i) => rmsOf(x.subarray(i * h, (i + 1) * h)));
/** Begin waar de noot `part` van zijn aangehouden sterkte heeft, met een infade. */
function head(x, part, fadeSec) {
  const e = envelope(x), sorted = [...e].sort((a, b) => a - b), level = sorted[Math.floor(sorted.length * 0.7)];
  const i = Math.max(0, e.findIndex((v) => v > level * part) - 1);
  const y = x.slice(i * S(0.02)), n = S(fadeSec);
  for (let k = 0; k < n; k++) y[k] *= 0.5 - 0.5 * Math.cos(Math.PI * k / n);
  return y;
}
/**
 * Langzaam op- en afzwellen (over 0,3 s gemeten) voor het grootste deel
 * wegregelen, hooguit 10 dB: in een lus wordt zo'n boog een golfslag. Het
 * vibrato en de eerste 0,1 s blijven zoals ze zijn.
 */
function steady(x) {
  const h = S(0.02), e = envelope(x, h), n = e.length, W = 7;
  const slow = e.map((_, i) => { let s = 0, c = 0; for (let k = Math.max(0, i - W); k <= Math.min(n - 1, i + W); k++) { s += e[k] * e[k]; c++; } return Math.sqrt(s / c); });
  const level = [...slow.slice(0, Math.round(6 / 0.02))].sort((a, b) => a - b)[Math.floor(Math.min(n, 300) / 2)];
  const gain = slow.map((v, i) => Math.min(3.16, Math.max(0.316, Math.pow(level / (v + 1e-9), 0.85 * Math.min(1, Math.max(0, (i - 5) / 15))))));
  const y = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) {
    const t = i / h - 0.5, k = Math.max(0, Math.min(n - 1, Math.floor(t))), f = Math.max(0, Math.min(1, t - k));
    y[i] = x[i] * (gain[k] * (1 - f) + gain[Math.min(n - 1, k + 1)] * f);
  }
  return y;
}
const bowed = (m, file) => steady(head(read(m, file), 0.35, 0.04));
/**
 * Cent naast de noot van een korte streek, uit de eerste zes boventonen (0,06
 * tot 0,5 s): per boventoon de sterkste plek binnen 70 cent, gewogen gemiddeld.
 * centsOff (op herhaling in de golfvorm) zit er op zulke noten tot 25 cent naast.
 */
function centsShort(x, midi) {
  const from = S(0.06), n = Math.min(x.length - from, S(0.44));
  const w = Float32Array.from({ length: n }, (_, i) => x[from + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / n)));
  const power = (f) => { const c = 2 * Math.cos(2 * Math.PI * f / RATE); let a = 0, b = 0; for (let i = 0; i < n; i++) { const t = w[i] + c * a - b; b = a; a = t; } return a * a + b * b - c * a * b; };
  let sum = 0, all = 0;
  for (let k = 1; k <= 6; k++) {
    const f = hz(midi) * k;
    if (f > 15000) break;
    let best = 0, at = 0;
    for (let c = -70; c <= 70; c += 2) { const p = power(f * Math.pow(2, c / 1200)); if (p > best) { best = p; at = c; } }
    if (Math.abs(at) === 70) continue;                             // geen top: de buur wint
    const weight = Math.sqrt(best) * k;
    sum += at * weight; all += weight;
  }
  return all ? sum / all : 0;
}
/** Korte streek: de inzet vanaf 3 % van de piek, hooguit 0,9 s, op piek 0,5. */
function struck(m, file) {
  const x = read(m, file);
  let peak = 0;
  for (const v of x) peak = Math.max(peak, Math.abs(v));
  let i = 0;
  while (Math.abs(x[i]) < peak * 0.03) i++;
  const y = x.slice(Math.max(0, i - S(0.004)));
  for (let k = 0, n = S(0.004); k < n; k++) y[k] *= k / n;
  // De afwisselende opnames even sterk: soms scheelt er één 7 dB.
  return trim(y, 0.9, 0.15).map((v) => v * 0.5 / peak);
}

/**
 * Lus in een aangehouden noot (`ch` kanalen). Zoekt een eind tussen 4 en 6 s
 * en een lengte van 1,8 tot 3,6 s waarbij de stukken vóór eind en begin het
 * meest op elkaar lijken, in golfvorm en in sterkte, en rekent de overgang in.
 */
const seams = [];
function looped(x, ch = 1, fadeSec = 0.6) {
  const frames = x.length / ch, F = S(fadeSec), step = 12;
  const mono = ch === 1 ? x : Float32Array.from({ length: frames }, (_, i) => x[i * 2] + x[i * 2 + 1]);
  const low = Float32Array.from({ length: Math.floor(frames / step) }, (_, i) => { let s = 0; for (let k = 0; k < step; k++) s += mono[i * step + k]; return s; });
  const f = Math.floor(F / step), near = Math.floor(S(0.4) / step);
  const match = (a, b, sig, n, inc) => { let ab = 0, aa = 0, bb = 0; for (let i = 0; i < n; i += inc) { const p = sig[a + i], q = sig[b + i]; ab += p * q; aa += p * p; bb += q * q; } return [ab / Math.sqrt(aa * bb + 1e-20), Math.abs(10 * Math.log10((aa + 1e-20) / (bb + 1e-20)))]; };
  let best = null;
  const top = Math.min(6, frames / RATE - 0.3);
  for (let end = Math.min(4, top); end <= top + 1e-6; end += 0.25) {
    const e = Math.floor(S(end) / step);
    for (let lag = Math.floor(S(1.8) / step); lag <= Math.floor(S(Math.min(3.6, end - 1.2)) / step); lag++) {
      const [c] = match(e - f, e - f - lag, low, f, 2);
      if (best && c < best.score) continue;
      const [, db] = match(e - near, e - near - lag, low, near, 4);
      const score = c - db * 0.15;
      if (!best || score > best.score) best = { score, e: e * step, lag: lag * step };
    }
  }
  // Fijn: op de sample nauwkeurig rond het beste paar.
  let fine = null;
  for (let lag = best.lag - step; lag <= best.lag + step; lag++) {
    const [c, db] = match(best.e - F, best.e - F - lag, mono, F, 3);
    if (!fine || c > fine.c) fine = { c, db, lag };
  }
  const { lag } = fine, end = best.e, c = Math.max(0, fine.c), y = x.slice(0, (end + 8) * ch);
  for (let i = 0; i < F; i++) {
    const a = Math.cos(Math.PI / 2 * (i + 1) / F), b = Math.sin(Math.PI / 2 * (i + 1) / F), g = 1 / Math.sqrt(1 + 2 * a * b * c);
    for (let k = 0; k < ch; k++) { const n = (end - F + i) * ch + k; y[n] = (x[n] * a + x[n - lag * ch] * b) * g; }
  }
  for (let i = 0; i < 8 * ch; i++) y[end * ch + i] = x[(end - lag) * ch + i];
  seams.push([fine.c, fine.db, lag / RATE]);
  return { x: y, loop: [end - lag, end] };
}

/** Aangehouden laag: met lus, loslaten in 0,25 s; stemmen na de inzet. */
const hold = (name, lowVel, highVel, rms, points) => ({ name, lowVel, highVel, rms, loop: LOOP, release: 0.25, tuneWindow: [0.6, 3], points });
const shot = (name, lowVel, highVel, level, points) => ({ name, lowVel, highVel, level, loop: ONE_SHOT, release: 0.05, tuneEach: true, points });
const each = (roots, f) => roots.map((m) => ({ root: m, takes: [f(m)].flat() }));
const report = (file) => { const v = seams.splice(0); if (v.length) console.log(`${file}: lussen ${v.length}, gelijkenis ${Math.min(...v.map((s) => s[0])).toFixed(2)}..${Math.max(...v.map((s) => s[0])).toFixed(2)}, grootste sterkteverschil ${Math.max(...v.map((s) => s[1])).toFixed(1)} dB`); };

/** De bronnen per instrument: aangehouden en kort, zacht (0) en hard (1). */
const CELLO = [36, 40, 43, 47, 50, 53, 57, 60, 64, 67, 71, 74, 77], BASS = [30, 31, 34, 36, 38, 40, 42, 44, 45, 49, 52, 56, 59];
const SOLO = [55, 57, 60, 64, 67, 69, 72, 76, 79, 81, 84, 88, 91, 93, 96];
const PARTS = {
  violins: {
    roots: [55, 57, 59, 62, 66, 69, 72, 76, 79, 83, 86],
    sus: (m, v) => `violins/sus/VlnEns_susVib_${vsco(m)}_v${v + 1}.wav`,
    spic: (m, v, r) => `violins/spic/VlnEns_Spic_${vsco(m)}_v${v + 1}_rr${r}.wav`,
  },
  violas: {
    roots: [48, 52, 55, 59, 62, 65, 69, 72, 76, 79, 83, 86],
    sus: (m, v) => `violas/sus/ViolaEns_susvib_${vsco(m)}_v${v + 1}_1.wav`,
    spic: (m, v, r) => `violas/spic/Violas_spic_${vsco(m)}_v${v + 1}_rr${r}.wav`,
  },
  celli: {
    roots: CELLO,
    sus: (m, v) => `celli/sus/susvib_${vsco(m)}_v${v ? 3 : 1}_1.wav`,
    spic: (m, v, r) => `celli/spic/spic_${vsco(m)}_v${v + 1}_RR${r}.wav`,
  },
  bass: {
    one: true,
    roots: [28, ...BASS],
    // De korte B2 heeft boventonen die 30 cent te hoog staan: daar reikt de Gs2.
    noSpic: [59],
    // De lage E is alleen zonder vibrato opgenomen.
    sus: (m, v) => (m === 28 ? 'bass/susnv/BKCtbss_SusNV_' : 'bass/sus/BKCtbss_SusVib_') + `${vsco(m)}_v${v ? 3 : 1}_rr1.wav`,
    // Boven E1 (40) is er maar één sterkte van de korte streek.
    spic: (m, v, r) => `bass/spic/BKCtbss_Spic_${vsco(m)}_v${v && m <= 40 ? 3 : 1}_rr${r}.wav`,
  },
  solo: {
    one: true,
    roots: SOLO,
    // De aangehouden noten tellen de octaven anders (C4 = 60), de korte niet.
    sus: (m, v) => `solo/sus/LLVln_ArcoVib_${vsco(m + 12)}_${v ? 'f' : 'p'}.wav`,
    spic: (m, v, r) => `solo/spic/LLVln_spic_${vsco(m)}_v${v + 1}_rr${r}.wav`,
  },
};
function instrument(name, file, title, low, high) {
  const P = PARTS[name];
  const long = (v) => each(P.roots, (m) => looped(bowed(m, P.sus(m, v)), 1, P.one ? 0.12 : 0.6));
  const quick = (v) => each(P.roots.filter((m) => !P.noSpic?.includes(m)), (m) => [1, 2].map((r) => { const x = struck(m, P.spic(m, v, r)); return { x, cents: centsShort(x, m) }; }));
  makeBank(outDir, file, title, low, high, [
    hold('zacht', 0, 69, -22, long(0)), hold('hard', 70, 103, -15, long(1)),
    shot('kort', 104, 115, -5, quick(0)), shot('kort hard', 116, 127, -2, quick(1)),
  ]);
  report(file);
}

/** Opname van noot `from` (+ `cents` afwijking) op noot `to` gebracht (Hermite). */
function repitch(x, from, cents, to) {
  const ratio = Math.pow(2, (to - from - cents / 100) / 12), y = new Float32Array(Math.floor((x.length - 3) / ratio));
  for (let i = 0; i < y.length; i++) {
    const t = i * ratio, k = Math.floor(t), f = t - k;
    const a = x[Math.max(0, k - 1)], b = x[k], c = x[k + 1], d = x[k + 2];
    y[i] = b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
  }
  return y;
}
const nearest = (roots, m) => roots.reduce((a, b) => (Math.abs(b - m) < Math.abs(a - m) ? b : a));

const BANKS = {
  violins: () => instrument('violins', 'violins.mmbs', 'Violen', 54, 91),
  violas: () => instrument('violas', 'violas.mmbs', 'Altviolen', 47, 89),
  celli: () => instrument('celli', 'celli.mmbs', "Celli", 35, 81),
  bass: () => instrument('bass', 'double-bass.mmbs', 'Contrabas', 27, 63),
  section() {
    // [instrument, laagste en hoogste noot, plaats, sterkte]; de randen lopen over een paar tonen in en uit.
    const GROUP = [['bass', 28, 43, 0.3, 0.9], ['celli', 36, 69, 0.4, 1], ['violas', 50, 79, 0.1, 0.85], ['violins', 57, 91, -0.45, 1]];
    const weight = (m, lo, hi) => Math.min(1, lo <= 28 ? 1 : (m - lo + 2) / 5, hi >= 91 ? 1 : (hi - m + 2) / 7);
    const mix = (m, make) => {
      const voices = GROUP.flatMap(([name, lo, hi, pan, gain]) => { const w = weight(m, lo, hi); return w > 0 ? [{ x: make(name, m), pan, gain: gain * w }] : []; });
      const len = Math.min(...voices.map((v) => v.x.length)), long = Math.max(...voices.map((v) => v.x.length));
      const out = new Float32Array((len > RATE * 2 ? len : long) * 2);
      for (const { x, pan, gain } of voices) {
        const a = (pan + 1) * Math.PI / 4, l = Math.cos(a) * gain, r = Math.sin(a) * gain;
        for (let i = 0; i < x.length && i * 2 < out.length; i++) { out[i * 2] += x[i] * l; out[i * 2 + 1] += x[i] * r; }
      }
      return out;
    };
    const scaled = (x, k) => x.map((v) => v * k);
    const long = (v) => (name, m) => {
      const P = PARTS[name], from = nearest(P.roots, m), x = bowed(from, P.sus(from, v)).subarray(0, S(9));
      return scaled(repitch(x, from, centsOff(x, from, 0.6, 3), m), 0.1 / rmsOf(x));
    };
    const quick = (r) => (name, m) => {
      const P = PARTS[name], from = nearest(P.roots, m), x = struck(from, P.spic(from, 1, r));
      return repitch(x, from, centsShort(x, from), m);
    };
    const roots = []; for (let m = 29; m <= 89; m += 4) roots.push(m);
    const held = (v) => each(roots, (m) => looped(mix(m, long(v)), 2));
    makeBank(outDir, 'string-section.mmbs', 'Strijkersgroep', 27, 91, [
      { ...hold('zacht', 0, 69, -22, held(0)), fixed: true }, { ...hold('hard', 70, 103, -15, held(1)), fixed: true },
      { ...shot('kort', 104, 127, -2, each(roots, (m) => [1, 2].map((r) => mix(m, quick(r))))), fixed: true },
    ], 2);
    report('string-section.mmbs');
  },
  solo: () => instrument('solo', 'solo-violin.mmbs', 'Soloviool', 54, 99),
  harpsichord() {
    const roots = []; for (let m = 30; m <= 84; m += 2) roots.push(m);
    const pluck = (m, file) => read(m, file);
    const eight = (m) => pluck(m, `harpsi/low/HarpsiRH_Low_Far_${vsco(m)}_rr1.wav`);
    // Het viervoetsregister is genoemd naar de noot die klinkt: een octaaf boven de toets. Drie noten ontbreken.
    const have = [42, 44, 46, 49, 52, 54, 56, 58, 61, 64, 66, 68, 69, 73, 74, 76, 78, 80, 82, 84, 86, 88, 90, 92, 94, 96];
    const both = (m) => {
      const a = eight(m), from = nearest(have, m + 12), b0 = pluck(from, `harpsi/high/HarpsiRH_High_Far_${vsco(from)}_rr${from === 69 ? 2 : 1}.wav`);
      const b = repitch(b0, from, 0, m + 12), y = a.slice();
      for (let i = 0; i < Math.min(a.length, b.length); i++) y[i] += b[i] * 0.9;
      return y;
    };
    makeBank(outDir, 'harpsichord.mmbs', 'Klavecimbel', 28, 88, [
      { name: "8 voet", lowVel: 0, highVel: 103, level: -6, loop: 0, release: 0.09, velTrack: 2, tuneWindow: [0.1, 1], points: each(roots, (m) => trim(eight(m), 6, 1)) },
      { name: "8 + 4 voet", lowVel: 104, highVel: 127, level: -3, loop: 0, release: 0.09, velTrack: 2, tuneWindow: [0.1, 1], points: each(roots, (m) => trim(both(m), 5, 1)) },
    ]);
  },
};

for (const name of only ?? Object.keys(BANKS)) {
  if (!BANKS[name]) throw new Error(`onbekend: ${name}`);
  BANKS[name]();
  cache.clear();
}
