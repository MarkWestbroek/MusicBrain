// Elektronisch drumstel: de veertien stemmen van de CR-8000 (tp_mmb_cr8000)
// als samplerbank op de General MIDI-noten.
//
//   node tools/mmb-wasm/cr8000-to-mmbs.mjs [uit.mmbs]
//
// De samples komen uit onze eigen kern (firmware/lib/mmb-dsp/mmb_dsp/cr8000.h,
// hier via editor/public/wasm/tp_mmb_cr8000.wasm): elke stem los aangeslagen,
// één keer zonder en één keer met accent. Dat geeft twee aanslaglagen; het
// accent is op het apparaat +12 dB en drijft de uitgang verder in de
// begrenzer, dus de harde laag klinkt ook anders. Geen samples van derden.
//
// Toms: de CR-8000 heeft er twee; de zes GM-tomnoten zijn die twee, elk ook
// twee halve tonen lager en hoger gestemd. Hi-hats (42, 44, 46) zitten in
// afkapgroep 1: dicht dempt open.

import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const out = process.argv[2] ?? join(root, 'editor/public/banks/cr8000-kit.mmbs');
const VEL_TRACK_DB = 6;
const SPLIT = 96;          // velocity vanaf waar de accentlaag speelt

/** stem → noten: [MIDI-noot, stemming in cents]. `sec` = renderlengte. */
const MAP = [
  { v: 'bd', sec: 1.2, keys: [[35, -100], [36, 0]] },
  { v: 'rs', sec: 0.4, keys: [[37, 0]] },
  { v: 'sd', sec: 0.8, keys: [[38, 0], [40, 150]] },
  { v: 'hcp', sec: 0.8, keys: [[39, 0]] },
  { v: 'lt', sec: 1.5, keys: [[41, -200], [43, 0], [45, 200]] },
  { v: 'ht', sec: 1.5, keys: [[47, -200], [48, 0], [50, 200]] },
  { v: 'hh', sec: 0.6, keys: [[42, 0], [44, 0]], choke: 1 },
  { v: 'ohh', sec: 1.5, keys: [[46, 0]], choke: 1 },
  { v: 'cy', sec: 3.0, keys: [[49, 0], [51, -300], [57, 150]] },
  { v: 'cb', sec: 0.6, keys: [[56, 0]] },
  { v: 'hc', sec: 0.8, keys: [[62, 0]] },
  { v: 'mc', sec: 0.8, keys: [[63, 0]] },
  { v: 'lc', sec: 1.0, keys: [[64, 0]] },
  { v: 'cl', sec: 0.3, keys: [[75, 0]] },
];

const tmp = mkdtempSync(join(tmpdir(), 'mmb-ekit-'));
const { build } = createRequire(join(root, 'editor/package.json'))('esbuild');
await build({
  entryPoints: [join(root, 'editor/src/modular-mb/sampleBank.ts')],
  bundle: true, format: 'esm', platform: 'neutral', outdir: tmp, outExtension: { '.js': '.mjs' }, logLevel: 'silent',
});
const B = await import(pathToFileURL(join(tmp, 'sampleBank.mjs')).href);

const wasm = await WebAssembly.compile(readFileSync(join(root, 'editor/public/wasm/tp_mmb_cr8000.wasm')));

/** Eén losse slag op stem `voice`, met of zonder accent: stereo interleaved. */
async function strike(voice, accent, seconds) {
  const imports = {};
  for (const imp of WebAssembly.Module.imports(wasm)) (imports[imp.module] ??= {})[imp.name] = () => 0;
  const ex = (await WebAssembly.instantiate(wasm, imports)).exports;
  const cstr = (p) => { const m = new Uint8Array(ex.memory.buffer); let s = ''; for (let i = p; m[i]; i++) s += String.fromCharCode(m[i]); return s; };
  ex.mmb_init();
  const names = (n, id) => Array.from({ length: n }, (_, i) => cstr(id(i)));
  const inputs = names(ex.mmb_num_inputs(), ex.mmb_input_id), outputs = names(ex.mmb_num_outputs(), ex.mmb_output_id);
  const controls = names(ex.mmb_num_controls(), ex.mmb_control_id);
  const ctl = (id, v) => ex.mmb_set_control(controls.indexOf(id), v);
  const setIn = (id, v) => { const i = inputs.indexOf(id); new Float32Array(ex.memory.buffer, ex.mmb_input_ptr(i), 256).fill(v); ex.mmb_input_connected(i, 1); };
  ctl('run', 0); ctl('level', 1); ctl('accent', 1);
  for (const g of ['bass', 'snare', 'drums', 'metal', 'perc']) ctl(g, 1);
  const rate = ex.mmb_native_rate(), block = ex.mmb_block();
  const n = Math.round(rate * seconds), x = new Float32Array(2 * n);
  const l = outputs.indexOf('out_l'), r = outputs.indexOf('out_r');
  setIn('acc_in', accent ? 1 : 0);
  for (let t = 0; t < n; t += block) {
    setIn(voice, t < 0.01 * rate ? 1 : 0);          // slag op het eerste blok
    ex.mmb_render(block);
    const bl = new Float32Array(ex.memory.buffer, ex.mmb_output_ptr(l), 256), br = new Float32Array(ex.memory.buffer, ex.mmb_output_ptr(r), 256);
    for (let k = 0; k < block && t + k < n; k++) { x[2 * (t + k)] = bl[k]; x[2 * (t + k) + 1] = br[k]; }
  }
  return { x, rate };
}

/** Knip de stilte ervoor en de staart onder -72 dB weg; korte uitloop. */
function trim({ x, rate }) {
  let peak = 0;
  for (let i = 0; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]));
  const n = x.length / 2, floor = peak * 10 ** (-72 / 20);
  let first = 0, last = n - 1;
  while (first < n && Math.abs(x[2 * first]) < peak * 1e-4 && Math.abs(x[2 * first + 1]) < peak * 1e-4) first++;
  while (last > first && Math.abs(x[2 * last]) < floor && Math.abs(x[2 * last + 1]) < floor) last--;
  const end = Math.min(n, last + Math.round(0.02 * rate));
  const y = x.slice(2 * first, 2 * end), frames = y.length / 2, fade = Math.min(frames, Math.round(0.02 * rate));
  for (let i = 0; i < fade; i++) {
    const g = 0.5 - 0.5 * Math.cos(Math.PI * (i + 1) / fade), f = frames - 1 - i;
    y[2 * f] *= g; y[2 * f + 1] *= g;
  }
  return { x: y, rate, peak, frames, cut: end < n };
}

const rendered = [];
for (const m of MAP) rendered.push({ m, soft: trim(await strike(m.v, false, m.sec)), hard: trim(await strike(m.v, true, m.sec)) });
const norm = 0.89 / Math.max(...rendered.map((r) => r.hard.peak));     // -1 dBFS voor de hardste klap

const slots = [], zones = [];
for (const { m, soft, hard } of rendered) {
  const first = slots.length;
  for (const [l, tag] of [[soft, 'zacht'], [hard, 'accent']]) {
    const data = new Int16Array(l.x.length);
    for (let i = 0; i < l.x.length; i++) data[i] = Math.max(-32768, Math.min(32767, Math.round(l.x[i] * norm * 32767)));
    slots.push({ data, channels: 2, rate: l.rate, name: `CR-8000 ${m.v.toUpperCase()} ${tag}` });
  }
  for (const [key, cents] of m.keys) {
    for (let i = 0; i < 2; i++) {
      zones.push({
        slot: first + i, lowKey: key, highKey: key,
        lowVel: i === 0 ? 0 : SPLIT, highVel: i === 0 ? SPLIT - 1 : 127,
        root: key, tuneCents: cents, gain: 1, pan: 0,
        loopMode: B.zoneMode(1, { roundRobin: false, choke: m.choke ?? 0 }), loopStart: 0, loopEnd: 0,
        decay: 0, release: m.choke ? 0.03 : 0.05, velTrack: VEL_TRACK_DB, attack: 0,
      });
    }
  }
  const dB = (p) => (20 * Math.log10(p * norm)).toFixed(1);
  console.log(`${m.v.padEnd(4)} noot ${m.keys.map((k) => k[0]).join('/').padEnd(9)} zacht ${dB(soft.peak)} dB ${(soft.frames / soft.rate).toFixed(2)} s, ` +
    `accent ${dB(hard.peak)} dB ${(hard.frames / hard.rate).toFixed(2)} s${soft.cut && hard.cut ? '' : '  ⚠ staart loopt tot het eind van de render'}`);
}

writeFileSync(out, Buffer.from(B.buildBank('CR-8000 drums', slots, zones)));
const back = readFileSync(out);
const p = B.parseBank(back.buffer.slice(back.byteOffset, back.byteOffset + back.byteLength));
console.log(`\n${B.bankSummary(slots, zones)}`);
console.log(`geschreven: ${out} (${(back.length / 1048576).toFixed(2)} MB), teruggelezen "${p.name}": ` +
  `${p.slots.length} slots, ${p.zones.length} zones${p.slots.length === slots.length && p.zones.length === zones.length ? ' ✓' : ' ✗'}`);
