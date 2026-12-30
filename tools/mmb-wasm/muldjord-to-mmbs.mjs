#!/usr/bin/env node
// MuldjordKit (FreePats-versie, stereomix) -> een samplerbank (.mmbs) op de
// General MIDI-drumnoten, met aanslaglagen.
//
//   node tools/mmb-wasm/muldjord-to-mmbs.mjs <map met de uitgepakte kit> [uit.mmbs]
//
// De kit: https://freepats.zenvoid.org/Percussion/acoustic-drum-kit.html
// (MuldjordKit-SFZ+FLAC). Opgenomen door Lars Muldjord, voor FreePats
// samengesteld door roberto@zenvoid.org; Creative Commons Attribution 4.0.
// De bank is een afgeleid werk onder dezelfde licentie; noem de makers.
//
// Wat het script doet: per trommel kiest het uit de op sterkte gesorteerde
// samples een aantal lagen (zacht -> hard), knipt de staart op een vaste lengte
// met een uitloop, en zet elke laag als one-shot-zone op de GM-noot. De sterkte
// zit in de samples zelf; velTrack maakt het verloop binnen een laag vloeiend.
// Per laag staan er waar de kit het toelaat twee of drie samples die om de
// beurt klinken (round-robin), en de dichte hihat kapt de open af (fw 0.5.134).
// ffmpeg moet op het pad staan (leest de FLAC-bestanden).

import { readdirSync, writeFileSync, readFileSync, mkdtempSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const [kitArg, outArg] = process.argv.slice(2);
if (!kitArg) { console.error('gebruik: node tools/mmb-wasm/muldjord-to-mmbs.mjs <kitmap> [uit.mmbs]'); process.exit(1); }
const samplesDir = existsSync(join(kitArg, 'samples')) ? join(kitArg, 'samples') : kitArg;
const out = outArg ?? join(root, 'editor/public/banks/muldjord-kit.mmbs');

const RATE = 44100;
const VEL_TRACK_DB = 6;
/** dir: map in de kit; keys: GM-noten; layers: aanslaglagen; rr: afwisselende samples
 *  per laag (round-robin); sec: lengte na knippen; gain: zoneversterking (de hihat en de
 *  ride staan in de stereomix ver onder de trommels); keyGain: afwijking per noot;
 *  choke: afkapgroep (dicht kapt open af). */
const MAP = [
  { dir: 'KdrumR', keys: [35], layers: 5, rr: 2, sec: 0.8 },
  { dir: 'KdrumL', keys: [36], layers: 5, rr: 2, sec: 0.8 },
  { dir: 'SnareRest1', keys: [37], layers: 4, rr: 1, sec: 1.0 },
  { dir: 'Snare1', keys: [38], layers: 6, rr: 3, sec: 1.2 },
  { dir: 'Snare2', keys: [40], layers: 6, rr: 2, sec: 1.2 },
  { dir: 'Tom4', keys: [41, 43], layers: 4, rr: 2, sec: 2.2 },
  { dir: 'Tom3', keys: [45, 47], layers: 4, rr: 2, sec: 2.2 },
  { dir: 'Tom2', keys: [48], layers: 4, rr: 2, sec: 2.2 },
  { dir: 'Tom1', keys: [50], layers: 4, rr: 2, sec: 2.2 },
  { dir: 'HihatClosed', keys: [42, 44], layers: 6, rr: 3, sec: 0.55, gain: 2, keyGain: { 44: 1.2 }, choke: 1 },
  { dir: 'HihatOpen', keys: [46], layers: 5, rr: 2, sec: 1.2, gain: 1.6, choke: 1 },
  { dir: 'CrashL', keys: [49], layers: 3, rr: 1, sec: 4.5 },
  { dir: 'CrashR', keys: [57], layers: 3, rr: 1, sec: 4.5 },
  { dir: 'China', keys: [52], layers: 3, rr: 1, sec: 3.0 },
  { dir: 'RideL', keys: [51], layers: 3, rr: 2, sec: 5.0, gain: 1.6 },
  { dir: 'RideR', keys: [59], layers: 3, rr: 1, sec: 5.0, gain: 1.6 },
  { dir: 'RideRBell', keys: [53], layers: 3, rr: 1, sec: 3.5 },
];

const tmp = mkdtempSync(join(tmpdir(), 'mmb-kit-'));
const { build } = createRequire(join(root, 'editor/package.json'))('esbuild');
await build({
  entryPoints: [join(root, 'editor/src/modular-mb/sampleBank.ts')],
  bundle: true, format: 'esm', platform: 'neutral', outdir: tmp, outExtension: { '.js': '.mjs' }, logLevel: 'silent',
});
const B = await import(pathToFileURL(join(tmp, 'sampleBank.mjs')).href);

function decode(file) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-f', 'f32le', '-ac', '2', '-ar', String(RATE), '-'], { maxBuffer: 1 << 30 });
  if (r.status !== 0) throw new Error(`ffmpeg: ${file}: ${r.stderr}`);
  return new Float32Array(r.stdout.buffer, r.stdout.byteOffset, r.stdout.byteLength >> 2).slice();
}
const peakOf = (x) => { let p = 0; for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > p) p = a; } return p; };

// Eerst alles kiezen en knippen, dan één versterking voor de hele kit, zodat
// de onderlinge verhouding van de trommels blijft zoals hij is opgenomen.
const picked = [];
for (const m of MAP) {
  const files = readdirSync(join(samplesDir, m.dir)).filter((f) => f.endsWith('.flac'))
    .sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
  const all = files.map((f) => { const x = decode(join(samplesDir, m.dir, f)); return { f, x, peak: peakOf(x) }; })
    .sort((a, b) => a.peak - b.peak);          // de nummering loopt niet overal strikt op in sterkte
  // De allerzachtste opnames zijn uitschieters (tot 10 dB onder de volgende):
  // die vallen af. De rest gaat in L aaneengesloten groepen van zacht naar hard;
  // uit elke groep komen `rr` buren in sterkte, die dicht bij elkaar liggen.
  const usable = all.slice(Math.round(0.12 * (all.length - 1)));
  const L = Math.min(m.layers, usable.length);
  const layers = [];
  for (let i = 0; i < L; i++) {
    const lo = Math.round(i * usable.length / L), hi = Math.round((i + 1) * usable.length / L);
    const group = usable.slice(lo, hi);
    const n = Math.min(m.rr ?? 1, group.length);
    // De zachtste laag neemt de zachtste samples van zijn groep (spooknoten),
    // de andere de hardste.
    const variants = (i === 0 && L > 1 ? group.slice(0, n) : group.slice(-n)).map((s) => {
      const frames = Math.min(s.x.length >> 1, Math.round(m.sec * RATE));
      const x = s.x.slice(0, frames * 2);
      // Uitloop: het laatste derde bij een geknipte staart, anders 10 ms.
      const fade = frames < (s.x.length >> 1) ? Math.round(frames / 3) : Math.min(frames, 441);
      for (let k = 0; k < fade; k++) {
        const g = 0.5 * (1 + Math.cos(Math.PI * (k + 1) / fade));
        const at = (frames - fade + k) * 2;
        x[at] *= g; x[at + 1] *= g;
      }
      return { file: s.f, x, peak: s.peak, frames };
    });
    layers.push(variants);
  }
  picked.push({ m, layers });
}
const top = Math.max(...picked.flatMap((p) => p.layers.flat().map((l) => l.peak)));
const norm = 0.89 / top;                         // -1 dBFS voor de hardste klap

const slots = [], zones = [];
for (const { m, layers } of picked) {
  const L = layers.length;
  const firstOf = [];
  for (const variants of layers) {
    firstOf.push(slots.length);
    for (const l of variants) {
      const data = new Int16Array(l.x.length);
      for (let i = 0; i < l.x.length; i++) data[i] = Math.max(-32768, Math.min(32767, Math.round(l.x[i] * norm * 32767)));
      slots.push({ data, channels: 2, rate: RATE, name: `${m.dir} ${l.file}` });
    }
  }
  for (const key of m.keys) {
    for (let i = 0; i < L; i++) {
      const variants = layers[i];
      // One-shot; met meer dan één sample per laag wisselen ze af.
      const loopMode = B.zoneMode(1, { roundRobin: variants.length > 1, choke: m.choke ?? 0 });
      for (let v = 0; v < variants.length; v++) {
        zones.push({
          slot: firstOf[i] + v, lowKey: key, highKey: key,
          lowVel: i === 0 ? 0 : Math.floor(i * 127 / L) + 1, highVel: i === L - 1 ? 127 : Math.floor((i + 1) * 127 / L),
          root: key, tuneCents: 0, gain: m.keyGain?.[key] ?? m.gain ?? 1, pan: 0,
          loopMode, loopStart: 0, loopEnd: 0, decay: 0, release: m.choke ? 0.03 : 0.05, velTrack: VEL_TRACK_DB, attack: 0,
        });
      }
    }
  }
  const all = layers.flat();
  const sec = all.reduce((n, l) => n + l.frames, 0) / RATE;
  console.log(`${m.dir.padEnd(12)} noot ${m.keys.join('/').padEnd(6)} ${L} lagen x ${layers.map((v) => v.length).join('/')}, ${sec.toFixed(1)} s, ` +
    `piek ${layers.map((v) => (20 * Math.log10(v[v.length - 1].peak * norm)).toFixed(0)).join(' ')} dB`);
}
if (slots.length > 256 || zones.length > 512) console.log(`⚠ ${slots.length} slots / ${zones.length} zones: boven de grens van de firmware (256 / 512)`);

writeFileSync(out, Buffer.from(B.buildBank('MuldjordKit drums', slots, zones)));
const back = readFileSync(out);
const p = B.parseBank(back.buffer.slice(back.byteOffset, back.byteOffset + back.byteLength));
console.log(`\n${B.bankSummary(slots, zones)}`);
console.log(`geschreven: ${out} (${(back.length / 1048576).toFixed(1)} MB), teruggelezen "${p.name}": ` +
  `${p.slots.length} slots, ${p.zones.length} zones${p.slots.length === slots.length && p.zones.length === zones.length ? ' ✓' : ' ✗'}`);
