// Wereldpercussie: twee samplerbanken uit vier vrije (CC0) samplesets.
//
//   node tools/mmb-wasm/world-to-mmbs.mjs <bronmap> [uitmap]
//
// <bronmap> heeft vier submappen (zie editor/public/banks/README.md):
//   vcsl/      Versilian Community Sample Library (github.com/sgossner/VCSL), CC0
//   gogodze/   Karoryfer Gogodze Phu Vol I (sfzinstruments/karoryfer.gogodze-phu-vol-i), CC0
//   freepats/  FreePats World Percussion 2020-09-05 (uitgepakt), CC0
//   sonicpi/   de tabla_*.flac uit Sonic Pi (etc/samples), CC0
//
// Bank 33 "percussie": conga's, bongo's, koebellen, agogo, shakers, maracas,
// guiro, claves, houtblok, tamboerijn, castagnetten: op de General MIDI-noten
// waar die bestaan, de rest vanaf noot 86.
// Bank 34 "handtrommels": darbuka, lijsttrommels, cajon, bobobo (Ghana),
// spleettrommel en tabla, noten 36 tot 83.
//
// Per noot: aanslaglagen (zacht → hard) en per laag een of meer opnames die
// afwisselen (round-robin). Eén bank kan 256 samples aan, vandaar twee.
// ffmpeg moet op het pad staan.

import { readdirSync, writeFileSync, readFileSync, mkdtempSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const [src, outArg] = process.argv.slice(2);
if (!src) { console.error('gebruik: world-to-mmbs.mjs <bronmap> [uitmap]'); process.exit(1); }
const outDir = outArg ?? join(root, 'editor/public/banks');
const RATE = 44100, VEL_TRACK_DB = 6, MAX_SEC = 3.5;
// De zachtste laag is in de opnames tot 27 dB zachter dan de hardste. Op een
// klavier is dat te veel (de aanslag doet er nog 6 dB bij): de afstand tussen
// de lagen wordt gehalveerd, in dB.
const LAYER_RANGE = 0.5;

const V = (sub) => join(src, 'vcsl', sub);
const MEM = 'Membranophones/Struck Membranophones', IDI = 'Idiophones/Struck Idiophones';
const FP = (sub) => join(src, 'freepats', readdirSync(join(src, 'freepats')).find((d) => d.startsWith('WorldPercussion')), 'samples', sub);

/** Lagen uit bestandsnamen: per laag de bestanden die op het patroon passen. */
function layers(dir, patterns) {
  const files = readdirSync(dir).sort();
  return patterns.map((re) => {
    const hit = files.filter((f) => re.test(f)).map((f) => join(dir, f));
    if (!hit.length) throw new Error(`geen bestand voor ${re} in ${dir}`);
    return hit;
  });
}
const vl = (dir, stem, vs, tail = '') => layers(dir, vs.map((v) => new RegExp(`^${stem}_${v}_rr\\d${tail}\\.wav$`)));
const one = (dir, re) => layers(dir, [re]);
/** Elke n-de opname uit een rij (FreePats heeft er tot zestien per klank). */
const some = (dir, re, max) => { const all = one(dir, re)[0]; const step = Math.max(1, Math.floor(all.length / max)); return [all.filter((_, i) => i % step === 0).slice(0, max)]; };

const conga = V(`${MEM}/Conga`), bongo = V(`${MEM}/Bongos`), cowbell = V(`${IDI}/Cowbells`), shS = V(`${IDI}/Shaker, Small`), shL = V(`${IDI}/Shaker, Large`);
const PERC = [
  { key: 39, name: 'Handklap', L: layers(V(`${IDI}/Claps`), [/^SoloClap_vl1/, /^SoloClap_vl2/, /^SoloClap_vl3/, /^SoloClap_vl4/]) },
  { key: 54, name: 'Tamboerijn', L: layers(V(`${IDI}/Tambourine 1`), [/^Tamb1_Hit_v1/, /^Tamb1_Hit_v2/]) },
  { key: 56, name: 'Koebel', L: layers(cowbell, [/^Cowbell1_Hit_v2/, /^Cowbell1_Hit_v3/, /^Cowbell1_Hit_v4/]) },
  { key: 58, name: 'Vibraslap', L: one(V(`${IDI}/Vibraslap/Legacy`), /^vibraslap_rr/) },
  { key: 60, name: 'Bongo hoog', L: vl(bongo, 'BongoH_Hit1', ['v1', 'v2', 'v3'], '_Mid') },
  { key: 61, name: 'Bongo laag', L: vl(bongo, 'BongoL_Hit1', ['v1', 'v2', 'v3'], '_Mid') },
  { key: 62, name: 'Quinto gedempt', L: vl(conga, 'Quinto_HitFM1', ['v1', 'v2'], '_Sum') },
  { key: 63, name: 'Quinto open', L: vl(conga, 'Quinto_HitN', ['v1', 'v2', 'v3'], '_Sum') },
  { key: 64, name: 'Tumba open', L: vl(conga, 'Tumba_HitN', ['v1', 'v2', 'v3', 'v4'], '_Sum') },
  { key: 67, name: 'Agogo hoog', L: layers(V(`${IDI}/Agogo Bells`), [/^Agogo_High_v1/, /^Agogo_High_v2/, /^Agogo_High_v3/]) },
  { key: 68, name: 'Agogo laag', L: layers(V(`${IDI}/Agogo Bells`), [/^Agogo_Low_v1/, /^Agogo_Low_v2/]) },
  { key: 69, name: 'Cabasa', L: one(V(`${IDI}/Cabasa`), /^Cabasa1_Hit_rr/) },
  { key: 70, name: 'Maracas heen', L: some(FP('Maracas'), /^01_\d+\.flac$/, 8) },
  { key: 73, name: 'Guiro kort', L: one(V(`${IDI}/Guiro`), /^Guiro_Hit_rr/) },
  { key: 74, name: 'Guiro lang', L: one(V(`${IDI}/Guiro`), /^Guiro_Slow/) },
  { key: 75, name: 'Claves', L: layers(V(`${IDI}/Claves`), [/^Claves1_Hit_v1/, /^Claves1_Hit_v2/, /^Claves1_Hit_v3/]) },
  { key: 76, name: 'Houtblok hoog', L: layers(V(`${IDI}/Woodblock`), [/^wood_click_pp_rr/, /^wood_click_mp/, /^wood_click_f_rr/, /^wood_click_ff/]) },
  { key: 77, name: 'Houtblok laag', L: layers(V(`${IDI}/Woodblock`), [/^wood_click3_vl1/, /^wood_click3_vl2/]) },
  { key: 82, name: 'Shaker', L: one(shS, /^Mid_ShakerHighFaster_(Down|Up)_rr/) },
  { key: 85, name: 'Castagnetten', L: some(FP('Castanets'), /\.flac$/, 12) },
  // Buiten de GM-indeling.
  { key: 86, name: 'Conga open', L: vl(conga, 'Conga_HitN', ['v1', 'v2', 'v3'], '_Sum') },
  { key: 87, name: 'Conga gedempt', L: vl(conga, 'Conga_HitFM', ['v1', 'v2'], '_Sum') },
  { key: 88, name: 'Tumba gedempt', L: vl(conga, 'Tumba_HitFM', ['v2', 'v3', 'v4'], '_Sum') },
  { key: 89, name: 'Bongo hoog gedempt', L: vl(bongo, 'BongoH_HitMuted1', ['v1', 'v2', 'v3'], '_Mid') },
  { key: 90, name: 'Bongo laag gedempt', L: vl(bongo, 'BongoL_HitMuted2', ['v1', 'v2', 'v3'], '_Mid') },
  { key: 91, name: 'Koebel gedempt', L: layers(cowbell, [/^Cowbell1_Muted_v2/, /^Cowbell1_Muted_v3/]) },
  { key: 92, name: 'Koebel 2', L: layers(cowbell, [/^Cowbell2_Normal_v2/, /^Cowbell2_Normal_v3/]) },
  { key: 93, name: 'Koebel 2 gedempt', L: layers(cowbell, [/^Cowbell2_Muted_v2/, /^Cowbell2_Muted_v3/]) },
  { key: 94, name: 'Tamboerijn schud', L: one(V(`${IDI}/Tambourine 1`), /^Tamb1_Shake_rr/) },
  { key: 95, name: 'Maracas terug', L: some(FP('Maracas'), /^02_\d+\.flac$/, 8) },
  { key: 96, name: 'Cabasa wrijf', L: vl(V(`${IDI}/Cabasa`), 'Cabasa1_Rub', ['v1', 'v2'], '_Mid') },
  { key: 97, name: 'Shaker tik', L: one(shS, /^Mid_Shaker_Slap_rr/) },
  { key: 98, name: 'Shaker laag', L: one(shS, /^Mid_ShakerLowFaster_(Down|Up)_rr/) },
  { key: 99, name: 'Shaker groot tik', L: one(shL, /^LShaker_Hit_rr/) },
  { key: 100, name: 'Shaker groot', L: one(shL, /^LShaker_Shake1[DU]_rr/) },
  { key: 101, name: 'Guiro snel', L: one(V(`${IDI}/Guiro`), /^Guiro_Fast/) },
  { key: 102, name: 'Claves 2', L: layers(V(`${IDI}/Claves`), [/^Claves2_Hit_v1/, /^Claves2_Hit_v2/, /^Claves2_Hit_v3/]) },
  { key: 103, name: 'Klappen groep', L: one(V(`${IDI}/Claps`), /^Clap_rr/) },
  { key: 104, name: 'Vingerbekkens', L: one(V(`${IDI}/Finger Cymbals`), /^Fing_Cymb/) },
];

const darb = V(`${MEM}/Darbuka`), frame = V(`${MEM}/Frame Drum`), cajon = V(`${IDI}/Cajon`), slit = V(`${IDI}/Slit Drum`);
const bob = join(src, 'gogodze', 'Samples', 'bobobo'), sp = join(src, 'sonicpi');
const bobobo = (stem) => layers(bob, [1, 2, 3, 4].map((v) => new RegExp(`^bobobo_${stem}_vl${v}_rr[123]\\.wav$`)));
const HAND = [
  ...[1, 2, 3, 4, 5].map((h) => ({ key: 35 + h, name: `Darbuka slag ${h}`, L: vl(darb, `Darbuka_${h}_hit`, ['vl1', 'vl2']) })),
  { key: 41, name: 'Darbuka doom', L: some(FP('Darbuka'), /^doom_/, 8) },
  { key: 42, name: 'Darbuka tak', L: one(FP('Darbuka'), /^tak_/) },
  { key: 43, name: 'Darbuka pa', L: one(FP('Darbuka'), /^pa_/) },
  { key: 44, name: 'Lijsttrommel groot', L: vl(frame, 'HDrumL_Hit', ['v2', 'v3'], '_Sum') },
  { key: 45, name: 'Lijsttrommel groot gedempt', L: vl(frame, 'HDrumL_HitMuted', ['v2', 'v3'], '_Sum') },
  { key: 46, name: 'Lijsttrommel groot hand', L: one(frame, /^HDrumL_Hand/) },
  { key: 47, name: 'Lijsttrommel klein', L: vl(frame, 'HDrumS_Hit', ['v2', 'v3'], '_Sum') },
  { key: 48, name: 'Lijsttrommel klein gedempt', L: vl(frame, 'HDrumS_HitMuted', ['v2', 'v3'], '_Sum') },
  { key: 49, name: 'Lijsttrommel klein hand', L: one(frame, /^HDrumS_Hand/) },
  { key: 50, name: 'Cajon bas', L: vl(cajon, 'Cajon_hit1', ['mp', 'f', 'fff']) },
  { key: 51, name: 'Cajon 2', L: vl(cajon, 'Cajon_hit2', ['pp', 'mp', 'f']) },
  { key: 52, name: 'Cajon 3', L: vl(cajon, 'Cajon_hit3', ['p', 'mp', 'f']) },
  ...['bass', 'tenor_l', 'tenor_l2', 'tenor_s', 'tenor_s2', 'treble_l', 'treble_l2', 'treble_s', 'treble_s2']
    .map((stem, i) => ({ key: 53 + i, name: `Bobobo ${stem.replace(/_/g, ' ')}`, L: bobobo(stem) })),
  { key: 62, name: 'Spleettrommel laag', L: layers(slit, [/^LogDrumLo_MedM_v1/, /^LogDrumLo_MedM_v2/, /^LogDrumLo_MedM_v3/]) },
  { key: 63, name: 'Spleettrommel hoog', L: layers(slit, [/^LogDrumHi_MedM_v1/, /^LogDrumHi_MedM_v2/, /^LogDrumHi_MedM_v3/]) },
  // Tabla: de acht ghe's verschillen in lengte en toonhoogte (verschillende
  // slagen, geen herhalingen), dus elk een eigen noot; ke, tas en tun zijn
  // herhalingen van dezelfde slag en wisselen af.
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ key: 63 + n, name: `Tabla ghe ${n}`, L: one(sp, new RegExp(`^tabla_ghe${n}\\.`)) })),
  { key: 72, name: 'Tabla ke', L: one(sp, /^tabla_ke\d/) },
  { key: 73, name: 'Tabla dhec', L: one(sp, /^tabla_dhec/) },
  { key: 74, name: 'Tabla re', L: one(sp, /^tabla_re\./) },
  { key: 75, name: 'Tabla na', L: one(sp, /^tabla_na\./) },
  { key: 76, name: 'Tabla na open', L: one(sp, /^tabla_na_o/) },
  { key: 77, name: 'Tabla na kort', L: one(sp, /^tabla_na_s/) },
  { key: 78, name: 'Tabla tas', L: one(sp, /^tabla_tas\d/) },
  { key: 79, name: 'Tabla te 1', L: one(sp, /^tabla_te1/) },
  { key: 80, name: 'Tabla te 2', L: one(sp, /^tabla_te2/) },
  { key: 81, name: 'Tabla te m', L: one(sp, /^tabla_te_m/) },
  { key: 82, name: 'Tabla te ne', L: one(sp, /^tabla_te_ne/) },
  { key: 83, name: 'Tabla tun', L: one(sp, /^tabla_tun\d/) },
];

const tmp = mkdtempSync(join(tmpdir(), 'mmb-wereld-'));
const { build } = createRequire(join(root, 'editor/package.json'))('esbuild');
await build({
  entryPoints: [join(root, 'editor/src/modular-mb/sampleBank.ts')],
  bundle: true, format: 'esm', platform: 'neutral', outdir: tmp, outExtension: { '.js': '.mjs' }, logLevel: 'silent',
});
const B = await import(pathToFileURL(join(tmp, 'sampleBank.mjs')).href);

/** Decodeer naar float, stereo op 44,1 kHz. Een bank heeft één kanaaltal voor
 *  alle samples (de offsets in de slot-tabel tellen in frames), dus een
 *  mono-opname (bobobo, tabla, FreePats) komt op beide kanalen. */
function decode(file) {
  const ch = 2;
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-f', 'f32le', '-ac', String(ch), '-ar', String(RATE), '-'], { maxBuffer: 1 << 30 });
  if (r.status !== 0) throw new Error(`ffmpeg: ${file}: ${r.stderr}`);
  return { x: new Float32Array(r.stdout.buffer.slice(r.stdout.byteOffset, r.stdout.byteOffset + r.stdout.byteLength)), ch };
}
/** Stilte ervoor weg, staart onder -60 dB weg (hooguit MAX_SEC), korte uitloop. */
function trim({ x, ch }) {
  const n = Math.floor(x.length / ch);
  const amp = (i) => (ch === 2 ? Math.max(Math.abs(x[2 * i]), Math.abs(x[2 * i + 1])) : Math.abs(x[i]));
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, amp(i));
  let first = 0, last = n - 1;
  while (first < n && amp(first) < peak * 0.003) first++;
  first = Math.max(0, first - 32);
  while (last > first && amp(last) < peak * 0.001) last--;
  const end = Math.min(n, last + Math.round(0.03 * RATE), first + Math.round(MAX_SEC * RATE));
  const y = x.slice(ch * first, ch * end), frames = y.length / ch, fade = Math.min(frames, Math.round(0.03 * RATE));
  for (let i = 0; i < fade; i++) {
    const g = 0.5 - 0.5 * Math.cos(Math.PI * (i + 1) / fade), f = frames - 1 - i;
    for (let c = 0; c < ch; c++) y[ch * f + c] *= g;
  }
  return { x: y, ch, peak, frames };
}

function makeBank(file, title, map) {
  const slots = [], zones = [];
  for (const m of map) {
    const L = m.L.map((files) => files.map((f) => ({ f, ...trim(decode(f)) })));
    // Per instrument: de hardste opname op -3 dBFS, de zachtere lagen houden hun verhouding.
    const norm = 0.708 / Math.max(...L.flat().map((s) => s.peak));
    const top = Math.max(...L.flat().map((s) => s.peak));
    L.forEach((variants, i) => {
      const gain = Math.pow(Math.max(...variants.map((s) => s.peak)) / top, LAYER_RANGE - 1);
      const loopMode = B.zoneMode(1, { roundRobin: variants.length > 1, choke: 0 });
      for (const s of variants) {
        const data = new Int16Array(s.x.length);
        for (let k = 0; k < s.x.length; k++) data[k] = Math.max(-32768, Math.min(32767, Math.round(s.x[k] * norm * 32767)));
        zones.push({
          slot: slots.length, lowKey: m.key, highKey: m.key,
          lowVel: i === 0 ? 0 : Math.floor(i * 127 / L.length) + 1, highVel: i === L.length - 1 ? 127 : Math.floor((i + 1) * 127 / L.length),
          root: m.key, tuneCents: 0, gain, pan: 0, loopMode, loopStart: 0, loopEnd: 0, decay: 0, release: 0.05, velTrack: VEL_TRACK_DB, attack: 0,
        });
        slots.push({ data, channels: s.ch, rate: RATE, name: `${m.name} ${i + 1}` });
      }
    });
    const sec = L.flat().reduce((a, s) => a + s.frames, 0) / RATE;
    console.log(`  ${String(m.key).padStart(3)} ${m.name.padEnd(28)} ${L.length} lagen x ${L.map((v) => v.length).join('/')}  ${sec.toFixed(1)} s  ` +
      `piek per laag ${L.map((v) => (20 * Math.log10(Math.max(...v.map((s) => s.peak)) * norm)).toFixed(0)).join(' ')} dB`);
  }
  if (slots.length > 256 || zones.length > 512) throw new Error(`${file}: ${slots.length} samples / ${zones.length} zones: boven de grens (256 / 512)`);
  const out = join(outDir, file);
  writeFileSync(out, Buffer.from(B.buildBank(title, slots, zones)));
  const back = readFileSync(out);
  const p = B.parseBank(back.buffer.slice(back.byteOffset, back.byteOffset + back.byteLength));
  console.log(`${B.bankSummary(slots, zones)}\ngeschreven: ${out} (${(back.length / 1048576).toFixed(1)} MB), teruggelezen "${p.name}": ${p.slots.length} samples, ${p.zones.length} zones\n`);
}

if (!existsSync(outDir)) throw new Error(`geen map ${outDir}`);
console.log('Bank 33: percussie');
makeBank('world-percussion.mmbs', 'Wereldpercussie', PERC);
console.log('Bank 34: handtrommels');
makeBank('world-handdrums.mmbs', 'Handtrommels', HAND);
