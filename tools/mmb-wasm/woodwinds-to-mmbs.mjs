// Houtblazers, hoorn en tuba als samplerbank (43 tot 48), uit VSCO 2 Community
// Edition (sgossner/VSCO-2-CE, CC0).
//
//   node tools/mmb-wasm/woodwinds-to-mmbs.mjs <bronmap> [uitmap] [--only flute,horn]
//
// <bronmap> heeft per instrument de submappen uit de bron, met '#' in de
// bestandsnamen als 's' (As3 = A#3):
//   flute/{susNV,susvib,stac}  clarinet/{susLong,stac}  oboe/{Sus,Vib,Stacc}
//   bassoon/{sus,stac}  horn/{sus,stac}  tuba/{sus,stac}
//
// Dezelfde opzet als de banken 39 tot 42: tot velocity 103 een aangehouden
// noot in de sterktes van de opname, vanaf 104 een korte stoot (staccato) die
// uitspeelt, met afwisselende opnames. Bij fluit en hobo is zacht zonder en
// hard met vibrato. Niet elke noot is in elke sterkte opgenomen; dan staat in
// die laag de dichtstbijzijnde sterkte van dezelfde noot.
//
// Onder de halve grondtoon gaat een hoogdoorlaat (kamergerommel).

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { NONE, ONE_SHOT, SUS_FADE, SUS_REL, SUS_SEC, decode, makeBank, root, trim, vsco } from './winds-common.mjs';

const args = process.argv.slice(2);
const at = args.indexOf('--only');
const only = at >= 0 ? args.splice(at, 2)[1].split(',') : null;
const [src, outArg] = args;
if (!src) { console.error('gebruik: woodwinds-to-mmbs.mjs <bronmap> [uitmap] [--only a,b]'); process.exit(1); }
const outDir = outArg ?? join(root, 'editor/public/banks');
if (!existsSync(outDir)) throw new Error(`geen map ${outDir}`);

const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
const long = (m, file) => trim(decode(join(src, file), hz(m) / 2), SUS_SEC, SUS_FADE);
const short = (m, file) => trim(decode(join(src, file), hz(m) / 2), 0.9, 0.15);
/** Stoot uit een aangehouden noot, waar geen staccato van is: de inzet. */
const stab = (m, file) => trim(decode(join(src, file), hz(m) / 2), 0.35, 0.12);
/** Stemmen na de inzet: vooral de lage hoornnoten glijden eerst omhoog. */
const hold = (name, lowVel, highVel, level, points) => ({ name, lowVel, highVel, level, loop: NONE, release: SUS_REL, tuneWindow: [0.6, 1], points });
/** De afwisselende stoten van één noot verschillen onderling tot 40 cent: elk apart stemmen. */
const shot = (name, lowVel, highVel, level, points) => ({ name, lowVel, highVel, level, loop: ONE_SHOT, release: 0.05, tuneEach: true, points });
const each = (roots, f) => roots.map((m) => ({ root: m, takes: [f(m)].flat() }));
/** Bestand van noot m in sterkte v, of de sterkte ernaast als die er niet is (`alt`: noot → sterkte). */
const vOf = (m, v, alt) => alt[m] ?? v;

const BANKS = {
  flute() {
    const all = [60, 64, 69, 72, 76, 81, 84, 88, 93, 96], stac = [69, 72, 76, 81, 84, 88, 93, 96];
    const soft = { 60: 3, 64: 3 };                                 // v1 is daar bijna alleen ruis
    const S = (v, alt) => [
      // Onder A3 geen staccato in de bron: de inzet van de aangehouden noot.
      ...each([60, 64], (m) => stab(m, `flute/susNV/LDFlute_susNV_${vsco(m)}_v3_1.wav`)),
      ...each(stac, (m) => [1, 2].map((r) => short(m, `flute/stac/LDFlute_stac_${vsco(m)}_v${vOf(m, v, alt)}_rr${r}.wav`))),
    ];
    makeBank(outDir, 'flute.mmbs', 'Fluit', 59, 98, [
      hold('zacht', 0, 69, -10, each(all, (m) => long(m, `flute/susNV/LDFlute_susNV_${vsco(m)}_v${vOf(m, 1, soft)}_1.wav`))),
      hold('hard, vibrato', 70, 103, -4, each(all, (m) => long(m, `flute/susvib/LDFlute_susvib_${vsco(m)}_v1_1.wav`))),
      shot('stoot', 104, 115, -5, S(2, {})),
      shot('stoot hard', 116, 127, -2, S(3, { 96: 2 })),
    ]);
  },
  clarinet() {
    const all = [50, 53, 58, 62, 65, 70, 74, 77, 82, 86, 89];
    // De bron noemt de hoogste aangehouden noot Fs5, maar hij klinkt als F5.
    const S = (v) => each(all, (m) => long(m, `clarinet/susLong/DCClar_susLong_${m === 89 ? 'Fs5' : vsco(m)}_v${v}_rr1_sum.wav`));
    const T = (v) => each(all, (m) => [1, 2].map((r) => short(m, `clarinet/stac/DCClar_stac_${vsco(m)}_v${v}_rr${r}_sum.wav`)));
    makeBank(outDir, 'clarinet.mmbs', 'Klarinet', 48, 91, [
      hold('zacht', 0, 49, -12, S(1)), hold('midden', 50, 84, -7, S(2)), hold('hard', 85, 103, -3, S(3)),
      shot('stoot', 104, 115, -5, T(2)), shot('stoot hard', 116, 127, -2, T(3)),
    ]);
  },
  oboe() {
    const all = [58, 62, 65, 70, 74, 77, 82, 86, 89];
    // De sterktes van de staccato's liggen dicht bij elkaar; v2 klinkt het hardst, v1 het zachtst.
    const T = (v) => each(all, (m) => (m === 86 && v === 2 ? [1] : [1, 2]).map((r) => short(m, `oboe/Stacc/Oboe_Stacc_${vsco(m)}_v${m === 86 && v === 2 ? 3 : v}_rr${r}_Main.wav`)));
    makeBank(outDir, 'oboe.mmbs', 'Hobo', 57, 91, [
      hold('zacht', 0, 69, -10, each(all, (m) => long(m, `oboe/Sus/Oboe_Sus_${vsco(m)}_v1_Main.wav`))),
      hold('hard, vibrato', 70, 103, -4, each(all, (m) => long(m, `oboe/Vib/Oboe_Vib_${vsco(m)}_v3_Main.wav`))),
      shot('stoot', 104, 115, -5, T(1)), shot('stoot hard', 116, 127, -2, T(2)),
    ]);
  },
  bassoon() {
    const soft = [34, 37, 41, 45, 46, 48, 55, 60, 63, 68, 69, 72], stac = [34, 38, 41, 45, 48, 51, 52, 55, 57, 60, 64, 67, 72];
    const T = (v, alt) => each(stac, (m) => [1, 2].map((r) => short(m, `bassoon/stac/PSBassoon_${vsco(m)}_v${vOf(m, v, alt)}_rr${r}.wav`)));
    makeBank(outDir, 'bassoon.mmbs', 'Fagot', 33, 76, [
      hold('zacht', 0, 69, -10, each(soft, (m) => long(m, `bassoon/sus/PSBassoon_${vsco(m)}_v1_1.wav`))),
      hold('hard', 70, 103, -3, each([...soft, 75], (m) => long(m, `bassoon/sus/PSBassoon_${vsco(m)}_v2_1.wav`))),
      shot('stoot', 104, 115, -5, T(1, { 34: 2, 38: 2, 51: 2 })), shot('stoot hard', 116, 127, -2, T(2, {})),
    ]);
  },
  horn() {
    // Tussen C3 (60) en D4 (74) is de hoorn in de bron alleen gedempt opgenomen: daar reikt een opname tot zeven halve tonen.
    const all = [33, 36, 39, 43, 46, 50, 53, 57, 60, 74, 77];
    // De aangehouden G1 (43) begint in elke sterkte ruim een halve toon te laag: weggelaten.
    const held = all.filter((m) => m !== 43);
    const one = { 33: 1, 74: 1, 77: 1 };
    const S = (v, alt) => each(held, (m) => long(m, `horn/sus/MOHorn_sus_${vsco(m)}_v${vOf(m, v, { ...one, ...alt })}_1.wav`));
    const T = (v, alt, single = {}) => each(all, (m) => (single[m] ? [1] : [1, 2]).map((r) => short(m, `horn/stac/MOHorn_stac_${vsco(m)}_v${vOf(m, v, alt)}_rr${r}.wav`)));
    makeBank(outDir, 'french-horn.mmbs', 'Hoorn', 31, 79, [
      hold('zacht', 0, 49, -12, S(1, { 50: 2 })), hold('midden', 50, 84, -7, S(2, { 50: 3, 60: 3 })), hold('hard', 85, 103, -3, S(3, { 50: 4, 60: 4 })),
      shot('stoot', 104, 115, -5, T(2, { 33: 1 })),
      shot('stoot hard', 116, 127, -2, T(3, { 33: 1, 36: 2, 39: 2, 43: 2 }, { 77: true })),
    ]);
  },
  tuba() {
    const all = [34, 39, 41, 46, 50, 53, 58, 62];
    const S = (v) => each([29, ...all], (m) => long(m, `tuba/sus/Tuba3_sus_${vsco(m)}_v${vOf(m, v, { 29: 1, 62: 1 })}_rr1_Mid.wav`));
    // Twee stoten zitten zelf te ver naast de toon (55 en 73 cent te laag).
    const off = (m, v, r) => (m === 41 && v === 1 && r === 1) || (m === 34 && v === 2 && r === 3);
    const T = (v) => each(all, (m) => [1, 2, 3, 4].filter((r) => !off(m, v, r)).map((r) => short(m, `tuba/stac/Tuba3_stac_${vsco(m)}_v${v}_rr${r}_Sum.wav`)));
    makeBank(outDir, 'tuba.mmbs', 'Tuba', 28, 64, [
      hold('zacht', 0, 69, -10, S(2)), hold('hard', 70, 103, -3, S(3)),
      shot('stoot', 104, 115, -5, T(1)), shot('stoot hard', 116, 127, -2, T(2)),
    ]);
  },
};

for (const name of only ?? Object.keys(BANKS)) {
  if (!BANKS[name]) throw new Error(`onbekend instrument: ${name}`);
  BANKS[name]();
}
