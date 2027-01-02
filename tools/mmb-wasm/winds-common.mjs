// Gedeeld door winds-, woodwinds- en strings-to-mmbs.mjs: opnames inlezen,
// knippen, stemmen en als samplerbank wegschrijven. ffmpeg moet op het pad staan.

import { writeFileSync, readFileSync, mkdtempSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const RATE = 44100, NONE = 0, ONE_SHOT = 1, LOOP = 2;
/** Aangehouden noot: langste duur, uitloop en loslaten (s). */
export const SUS_SEC = 5, SUS_FADE = 0.5, SUS_REL = 0.12;
const VEL_TRACK_DB = 6;
const PC = ['C', 'Cs', 'D', 'Ds', 'E', 'F', 'Fs', 'G', 'Gs', 'A', 'As', 'B'];
/** Nootnaam zoals VSCO hem schrijft (C3 = 60). */
export const vsco = (midi) => `${PC[midi % 12]}${Math.floor(midi / 12) - 2}`;

const tmp = mkdtempSync(join(tmpdir(), 'mmb-blazers-'));
const { build } = createRequire(join(root, 'editor/package.json'))('esbuild');
await build({
  entryPoints: [join(root, 'editor/src/modular-mb/sampleBank.ts')],
  bundle: true, format: 'esm', platform: 'neutral', outdir: tmp, outExtension: { '.js': '.mjs' }, logLevel: 'silent',
});
const B = await import(pathToFileURL(join(tmp, 'sampleBank.mjs')).href);

/** Mono op 44,1 kHz. `highpass` (Hz): kamergerommel onder de noot weg. */
export function decode(path, highpass = 0) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', path, ...(highpass ? ['-af', `highpass=f=${highpass.toFixed(1)}`] : []), '-f', 'f32le', '-ac', '1', '-ar', String(RATE), '-'], { maxBuffer: 1 << 30 });
  if (r.status !== 0) throw new Error(`ffmpeg: ${path}: ${r.stderr}`);
  return new Float32Array(r.stdout.buffer.slice(r.stdout.byteOffset, r.stdout.byteOffset + r.stdout.byteLength));
}
/** Stilte ervoor weg, staart onder -60 dB weg (hooguit maxSec), uitloop van fadeSec. */
export function trim(x, maxSec, fadeSec) {
  let peak = 0;
  for (const v of x) peak = Math.max(peak, Math.abs(v));
  let first = 0, last = x.length - 1;
  while (first < x.length && Math.abs(x[first]) < peak * 0.003) first++;
  first = Math.max(0, first - 32);
  while (last > first && Math.abs(x[last]) < peak * 0.001) last--;
  const end = Math.min(x.length, last + Math.round(0.03 * RATE), first + Math.round(maxSec * RATE));
  const y = x.slice(first, end), fade = Math.min(y.length, Math.round(fadeSec * RATE));
  for (let i = 0; i < fade; i++) y[y.length - 1 - i] *= 0.5 - 0.5 * Math.cos(Math.PI * (i + 1) / fade);
  return y;
}
/** Cent naast de noot (+ = te hoog), standaard 0,05 tot 0,6 s na de inzet; zie guitar-to-mmbs.mjs. */
export function centsOff(x, midi, fromSec = 0.05, spanSec = 0.55) {
  const period = RATE / (440 * Math.pow(2, (midi - 69) / 12));
  const from = Math.min(Math.round(fromSec * RATE), Math.floor(x.length / 4));
  const n = Math.min(Math.round(spanSec * RATE), x.length - from - Math.ceil(period * 1.07) - 2);
  if (n < period * 8) return 0;
  const lo = Math.floor(period / 1.06), hi = Math.ceil(period * 1.06);
  const r = (lag) => { let a = 0; for (let i = 0; i < n; i++) a += x[from + i] * x[from + i + lag]; return a; };
  let best = lo, bestV = -Infinity;
  const vals = new Map();
  for (let lag = lo; lag <= hi; lag++) { const v = r(lag); vals.set(lag, v); if (v > bestV) { bestV = v; best = lag; } }
  if (best === lo || best === hi) return 0;
  const a = vals.get(best - 1), b = vals.get(best), c = vals.get(best + 1);
  return 1200 * Math.log2(period / (best + 0.5 * (a - c) / (a - 2 * b + c)));
}
const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
export const peakOf = (x) => { let p = 0; for (const v of x) p = Math.max(p, Math.abs(v)); return p; };
export const rmsOf = (x) => { let s = 0; for (const v of x) s += v * v; return Math.sqrt(s / x.length); };

/**
 * @param layers [{ name, lowVel, highVel, level (piek in dB), loop, release, lowKey?, highKey?, fixed?,
 *                  points: [{ root, takes: Float32Array[] }] }]
 * Elke laag verdeelt zijn eigen opnamepunten over [lowKey, highKey] (grens
 * halverwege twee punten). `fixed`: niet stemmen (falls). `tuneWindow`: [begin,
 * duur] in s van het stuk waarop gestemd wordt. `tuneEach`: elke opname apart
 * stemmen in plaats van op het gemiddelde van de afwisselende opnames.
 * Een opname mag ook { x, loop: [begin, eind] } zijn (frames): een lus tot
 * loslaten; met `cents` erbij is de afwijking al gemeten. `rms`: gelijk maken op gemiddelde sterkte (dB) in plaats van op
 * piek. `velTrack`: dB aanslaggevoeligheid binnen de laag.
 */
export function makeBank(outDir, file, title, lowKey, highKey, layers, channels = 1) {
  const slots = [], zones = [];
  let sec = 0;
  for (const L of layers) {
    const plain = (t) => t.x ?? t, loopOf = (t) => t.loop ?? [0, 0];
    const pts = [...L.points].sort((a, b) => a.root - b.root);
    const lo = L.lowKey ?? lowKey, hi = L.highKey ?? highKey, tunes = [];
    pts.forEach((p, i) => {
      const from = i === 0 ? lo : Math.floor((pts[i - 1].root + p.root) / 2) + 1;
      const to = i === pts.length - 1 ? hi : Math.floor((p.root + pts[i + 1].root) / 2);
      const each = p.takes.map((t) => (L.fixed ? 0 : -(t.cents ?? centsOff(plain(t), p.root, ...(L.tuneWindow ?? [])))));
      const tune = L.fixed ? 0 : mean(each);
      tunes.push(tune);
      p.tune = tune;
      const peak = Math.max(...p.takes.map((t) => peakOf(plain(t))));
      const norm = L.rms === undefined ? Math.pow(10, L.level / 20) / peak
        : Math.min(0.97 / peak, Math.pow(10, L.rms / 20) / mean(p.takes.map((t) => rmsOf(plain(t)))));
      p.norm = norm;
      const loopMode = B.zoneMode(L.loop, { roundRobin: p.takes.length > 1, choke: 0 });
      for (const [r, t] of p.takes.entries()) {
        const x = plain(t), [loopStart, loopEnd] = loopOf(t);
        const data = new Int16Array(x.length);
        for (let k = 0; k < x.length; k++) data[k] = Math.max(-32768, Math.min(32767, Math.round(x[k] * norm * 32767)));
        zones.push({
          slot: slots.length, lowKey: from, highKey: to, lowVel: L.lowVel, highVel: L.highVel,
          root: p.root, tuneCents: L.tuneEach ? each[r] : tune, gain: 1, pan: 0, loopMode, loopStart, loopEnd, decay: 0,
          release: L.release, velTrack: L.velTrack ?? VEL_TRACK_DB, attack: 0,
        });
        slots.push({ data, channels, rate: RATE, name: `${p.root} ${L.name}` });
        sec += x.length / channels / RATE;
      }
    });
    console.log(`${file}: ${L.name} (${L.lowVel}-${L.highVel}), ${pts.length} punten ${pts[0].root}..${pts[pts.length - 1].root}; opnames cent te hoog: ${tunes.map((t) => (-t).toFixed(0)).join(' ')}`);
  }
  if (slots.length > 256 || zones.length > 512) throw new Error(`${file}: ${slots.length} samples / ${zones.length} zones: boven de grens (256 / 512)`);
  const out = join(outDir, file);
  writeFileSync(out, Buffer.from(B.buildBank(title, slots, zones)));
  const back = readFileSync(out);
  const p = B.parseBank(back.buffer.slice(back.byteOffset, back.byteOffset + back.byteLength));
  console.log(`${file}: ${slots.length} samples, ${zones.length} zones, ${sec.toFixed(0)} s, ${(back.length / 1048576).toFixed(1)} MB; teruggelezen "${p.name}": ${p.slots.length} / ${p.zones.length}`);
}
