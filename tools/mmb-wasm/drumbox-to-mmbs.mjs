// CR-78 en VL-1 als samplerbank op de General MIDI-noten.
//
//   node tools/mmb-wasm/drumbox-to-mmbs.mjs [uitmap]
//
// De samples komen uit onze eigen modules (editor/public/wasm):
//   cr78-kit.mmbs  tp_mmb_cr78: de twaalf klanken van de CR-78, elk los
//                  aangeslagen zonder en met accent (accentlaag vanaf
//                  velocity 96). Een paar noten zijn dezelfde klank met een
//                  andere stand van Tone, Decay of V/Oct (open hihat, lage
//                  conga, lange guiro).
//   vl1-kit.mmbs   tp_mmb_vlrhythm: Po, Pi en Sha van de Casio VL-1. De chip
//                  kent geen accent: één laag, de aanslag regelt het volume.
// Geen samples van derden. Zie ook cr8000-to-mmbs.mjs (bank 32).

import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const outDir = process.argv[2] ?? join(root, 'editor/public/banks');
const SPLIT = 96;          // velocity vanaf waar de accentlaag speelt

const tmp = mkdtempSync(join(tmpdir(), 'mmb-box-'));
const { build } = createRequire(join(root, 'editor/package.json'))('esbuild');
await build({
  entryPoints: [join(root, 'editor/src/modular-mb/sampleBank.ts')],
  bundle: true, format: 'esm', platform: 'neutral', outdir: tmp, outExtension: { '.js': '.mjs' }, logLevel: 'silent',
});
const B = await import(pathToFileURL(join(tmp, 'sampleBank.mjs')).href);

const compiled = new Map();
/** Eén losse slag: `ctl` zet de knoppen, `ins` de vaste ingangen, `trig` krijgt de puls. Mono. */
async function strike(typeId, { ctl = {}, ins = {}, trig, seconds }) {
  if (!compiled.has(typeId)) compiled.set(typeId, await WebAssembly.compile(readFileSync(join(root, `editor/public/wasm/${typeId}.wasm`))));
  const wasm = compiled.get(typeId);
  const imports = {};
  for (const imp of WebAssembly.Module.imports(wasm)) (imports[imp.module] ??= {})[imp.name] = () => 0;
  const ex = (await WebAssembly.instantiate(wasm, imports)).exports;
  const cstr = (p) => { const m = new Uint8Array(ex.memory.buffer); let s = ''; for (let i = p; m[i]; i++) s += String.fromCharCode(m[i]); return s; };
  ex.mmb_init();
  const names = (n, id) => Array.from({ length: n }, (_, i) => cstr(id(i)));
  const inputs = names(ex.mmb_num_inputs(), ex.mmb_input_id), outputs = names(ex.mmb_num_outputs(), ex.mmb_output_id);
  const controls = names(ex.mmb_num_controls(), ex.mmb_control_id);
  const need = (list, id, what) => { const i = list.indexOf(id); if (i < 0) throw new Error(`${typeId}: geen ${what} ${id}`); return i; };
  for (const [id, v] of Object.entries(ctl)) ex.mmb_set_control(need(controls, id, 'knop'), v);
  const setIn = (id, v) => { const i = need(inputs, id, 'ingang'); new Float32Array(ex.memory.buffer, ex.mmb_input_ptr(i), 256).fill(v); ex.mmb_input_connected(i, 1); };
  const rate = ex.mmb_native_rate(), block = ex.mmb_block();
  const n = Math.round(rate * seconds), x = new Float32Array(n), o = need(outputs, 'out', 'uitgang');
  for (const [id, v] of Object.entries(ins)) setIn(id, v);
  setIn(trig, 0);
  for (let i = 0; i < 4; i++) ex.mmb_render(block);          // knoppen en V/Oct laten landen
  for (let t = 0; t < n; t += block) {
    setIn(trig, t < 0.01 * rate ? 1 : 0);
    ex.mmb_render(block);
    const b = new Float32Array(ex.memory.buffer, ex.mmb_output_ptr(o), 256);
    for (let k = 0; k < block && t + k < n; k++) x[t + k] = b[k];
  }
  return { x, rate };
}

/** Stilte ervoor en de staart onder -72 dB weg; korte uitloop. */
function trim({ x, rate }) {
  let peak = 0;
  for (let i = 0; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]));
  if (!(peak > 0)) throw new Error('een slag bleef stil');
  let first = 0, last = x.length - 1;
  while (first < x.length && Math.abs(x[first]) < peak * 1e-4) first++;
  while (last > first && Math.abs(x[last]) < peak * 10 ** (-72 / 20)) last--;
  const end = Math.min(x.length, last + Math.round(0.02 * rate));
  const y = x.slice(first, end), fade = Math.min(y.length, Math.round(0.02 * rate));
  for (let i = 0; i < fade; i++) y[y.length - 1 - i] *= 0.5 - 0.5 * Math.cos(Math.PI * (i + 1) / fade);
  return { x: y, rate, peak, cut: end < x.length };
}

/** map: [{ name, keys, choke?, layers: [strike-opties per laag, zacht → hard] }] */
async function makeBank(file, title, typeId, map, velTrack) {
  const done = [];
  for (const m of map) done.push({ m, layers: await Promise.all(m.layers.map(async (o) => trim(await strike(typeId, o)))) });
  const norm = 0.89 / Math.max(...done.flatMap((d) => d.layers.map((l) => l.peak)));     // -1 dBFS voor de hardste klap
  const slots = [], zones = [];
  for (const { m, layers } of done) {
    const first = slots.length, L = layers.length;
    layers.forEach((l, i) => {
      const data = new Int16Array(l.x.length);
      for (let k = 0; k < l.x.length; k++) data[k] = Math.max(-32768, Math.min(32767, Math.round(l.x[k] * norm * 32767)));
      slots.push({ data, channels: 1, rate: l.rate, name: `${m.name}${L > 1 ? (i ? ' accent' : ' zacht') : ''}` });
    });
    for (const key of m.keys) {
      for (let i = 0; i < L; i++) {
        zones.push({
          slot: first + i, lowKey: key, highKey: key,
          lowVel: i === 0 ? 0 : SPLIT, highVel: i === L - 1 ? 127 : SPLIT - 1,
          root: key, tuneCents: 0, gain: 1, pan: 0,
          loopMode: B.zoneMode(1, { roundRobin: false, choke: m.choke ?? 0 }), loopStart: 0, loopEnd: 0,
          decay: 0, release: m.choke ? 0.03 : 0.05, velTrack, attack: 0,
        });
      }
    }
    console.log(`  ${m.keys.join('/').padEnd(9)} ${m.name.padEnd(22)} ${layers.map((l) => `${(20 * Math.log10(l.peak * norm)).toFixed(1)} dB ${(l.x.length / l.rate).toFixed(2)} s`).join(', ')}` +
      (layers.every((l) => l.cut) ? '' : '  ⚠ staart loopt tot het eind van de render'));
  }
  const out = join(outDir, file);
  writeFileSync(out, Buffer.from(B.buildBank(title, slots, zones)));
  const back = readFileSync(out);
  const p = B.parseBank(back.buffer.slice(back.byteOffset, back.byteOffset + back.byteLength));
  console.log(`${B.bankSummary(slots, zones)}\ngeschreven: ${out} (${(back.length / 1048576).toFixed(2)} MB), teruggelezen "${p.name}": ${p.slots.length} samples, ${p.zones.length} zones\n`);
}

// ── CR-78 ── knop Drum: 0 kick, 1 snare, 2 rim, 3 claves, 4 cowbell, 5 hihat,
// 6 cymbal, 7 maracas, 8 guiro, 9 bongo, 10 conga, 11 tamboerijn.
const cr78 = (name, keys, drum, o = {}) => ({
  name, keys, choke: o.choke,
  layers: [0, 1].map((accent) => ({
    ctl: { drum, tone: o.tone ?? 0.5, decay: o.decay ?? 0.5, bend: 0.5, level: 1 },
    ins: { accent_cv: accent, voct: o.voct ?? 0 }, trig: 'gate', seconds: o.sec ?? 1.5,
  })),
});
console.log('Bank 35: CR-78');
await makeBank('cr78-kit.mmbs', 'CR-78 drums', 'tp_mmb_cr78', [
  cr78('Basdrum', [35, 36], 0, { sec: 4 }),
  cr78('Rimshot', [37], 2, { sec: 0.5 }),
  cr78('Snare', [38], 1),
  cr78('Snare helder', [40], 1, { tone: 0.8 }),
  cr78('Hihat', [42, 44], 5, { choke: 1, sec: 0.6 }),
  cr78('Hihat open', [46], 5, { decay: 1, choke: 1 }),
  cr78('Bekken', [49, 57], 6, { sec: 6 }),
  cr78('Bekken kort', [51], 6, { decay: 0.2, tone: 0.7, sec: 3 }),
  cr78('Tamboerijn', [54], 11),
  cr78('Koebel', [56], 4),
  cr78('Bongo hoog', [60], 9, { voct: 0.25 }),
  cr78('Bongo laag', [61], 9),
  cr78('Conga hoog gedempt', [62], 10, { voct: 0.25, decay: 0.15 }),
  cr78('Conga hoog', [63], 10, { voct: 0.25 }),
  cr78('Conga laag', [64], 10),
  cr78('Maracas', [70], 7, { sec: 0.6 }),
  cr78('Guiro kort', [73], 8, { decay: 0.25 }),
  cr78('Guiro lang', [74], 8, { decay: 0.9, sec: 3 }),
  cr78('Claves', [75], 3, { sec: 0.5 }),
], 6);

// ── VL-1 ── drie klanken, geen accent.
const vl = (name, keys, trig, sec, choke) => ({ name, keys, choke, layers: [{ ctl: { run: 0, level: 1 }, trig, seconds: sec }] });
console.log('Bank 36: VL-1');
await makeBank('vl1-kit.mmbs', 'VL-1 drums', 'tp_mmb_vlrhythm', [
  vl('Po', [35, 36], 'po', 0.3),
  vl('Sha', [38, 40], 'sha', 0.5),
  vl('Pi', [37, 42, 44, 46], 'pi', 0.3),
], 12);
