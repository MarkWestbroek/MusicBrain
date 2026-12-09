// Meespelende drummer op een opname: leest een wav (gitaar, piano), laat de
// luisteraar (src/drummer) er in stukjes van 128 samples doorheen lopen zoals
// in de browser, en schrijft de opname met de CR-78 eroverheen als wav.
// Drukt per 5 s tempo, zekerheid en stand af, plus hoe dicht de tellen bij
// de aanslagen van de opname liggen.
//
//   npx tsx scripts/drummerRender.ts <in.wav> [<in2.wav> ...] [--out <map>] [--drums-only]
import { readFileSync, mkdirSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
// @ts-expect-error mjs zonder types
import { load, wav16 } from '../../tools/mmb-wasm/offline-host.mjs';
import { Drummer, type DrumHit, type DrumName } from '../src/drummer/feel';
import { ODF_RATE } from '../src/drummer/onset';

function readWav(path: string): { x: Float32Array; sr: number } {
  const b = readFileSync(path);
  let o = 12, sr = 44100, ch = 1, bits = 16, data: Buffer | null = null;
  while (o < b.length - 8) {
    const id = b.toString('ascii', o, o + 4), len = b.readUInt32LE(o + 4);
    if (id === 'fmt ') { ch = b.readUInt16LE(o + 10); sr = b.readUInt32LE(o + 12); bits = b.readUInt16LE(o + 22); }
    if (id === 'data') { data = b.subarray(o + 8, Math.min(b.length, o + 8 + len)); break; }
    o += 8 + len + (len & 1);
  }
  if (!data || bits !== 16) throw new Error(`${path}: alleen 16-bit pcm`);
  const n = Math.floor(data.length / 2 / ch), x = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let c = 0; c < ch; c++) s += data.readInt16LE((i * ch + c) * 2); x[i] = s / ch / 32768; }
  return { x, sr };
}

// CR-78: drum-nummer, toon, decay en mengniveau per stem.
const KIT: Record<DrumName, { drum: number; tone: number; decay: number; gain: number }> = {
  kick: { drum: 0, tone: 0.4, decay: 0.5, gain: 0.9 },
  snare: { drum: 1, tone: 0.5, decay: 0.45, gain: 0.6 },
  hat: { drum: 5, tone: 0.5, decay: 0.3, gain: 0.35 },
};

async function renderDrums(hits: DrumHit[], n: number, sr: number): Promise<Float32Array> {
  const out = new Float32Array(n);
  for (const name of Object.keys(KIT) as DrumName[]) {
    const k = KIT[name];
    const m = await load('tp_mmb_cr78', { drum: k.drum, tone: k.tone, decay: k.decay, level: 0.8 });
    if (Math.abs(m.rate - sr) > 1) throw new Error(`opname is ${sr} Hz, de CR-78 draait op ${m.rate} Hz`);
    const mine = hits.filter((h) => h.drum === name).sort((a, b) => a.time - b.time);
    let hi = 0, gateLeft = 0;
    for (let t = 0; t < n; t += m.block) {
      let acc = -1;
      while (hi < mine.length && mine[hi].time * sr < t + m.block) { if (mine[hi].time * sr >= t - m.block) acc = mine[hi].accent; hi++; }
      if (acc >= 0) { m.set('accent_cv', acc); gateLeft = 2; }
      m.set('gate', gateLeft-- > 0 && acc >= 0 ? 1 : 0);
      m.ex.mmb_render(m.block);
      const o = m.out('out');
      for (let i = 0; i < m.block && t + i < n; i++) out[t + i] += o[i] * k.gain;
    }
  }
  return out;
}

const args = process.argv.slice(2);
const outIdx = args.indexOf('--out');
const outDir = resolve(outIdx >= 0 ? args[outIdx + 1] : '.');
const drumsOnly = args.includes('--drums-only');
const files = args.filter((a, i) => !a.startsWith('--') && (outIdx < 0 || i !== outIdx + 1));
if (!files.length) { console.error('gebruik: tsx scripts/drummerRender.ts <in.wav> [...] [--out <map>]'); process.exit(1); }
mkdirSync(outDir, { recursive: true });

for (const file of files) {
  const { x, sr } = readWav(file);
  const d = new Drummer(sr);
  const hits: DrumHit[] = [];
  const beats: { t: number; bar: number; playing: boolean }[] = [];
  const log: string[] = [];
  d.onHit = (h) => hits.push(h);
  const moves: string[] = []; let lastMoves = 0;
  d.onBeat = (t, bar, s) => { beats.push({ t, bar, playing: s.playing }); if (d.barMoves !== lastMoves) { lastMoves = d.barMoves; moves.push(t.toFixed(0)); } };
  // Aanslagwaarden bewaren om achteraf de tellen tegen de opname te meten.
  const flux: number[] = [];
  const push = d.detector.push.bind(d.detector);
  d.detector.push = (s, emit) => push(s, (f) => { flux.push(f.flux); emit(f); });
  let nextLog = 5;
  for (let i = 0; i < x.length; i += 128) {
    d.push(x.subarray(i, Math.min(x.length, i + 128)));
    if (i / sr >= nextLog) {
      const s = d.state;
      log.push(`${nextLog}s ${s.bpm.toFixed(0)}bpm z${s.confidence.toFixed(2)} ${s.intensity === 0 ? 'stil' : s.hatOnly ? (s.oneClear ? 'hat+1' : 'hat') : 'vol'} hat${s.hatsPerBeat} kracht${s.energy.toFixed(2)}`);
      nextLog += 5;
    }
  }

  // Meting: ligt er bij elke tel een aanslag in de buurt, en hoe ver ernaast?
  const lat = d.detector.latency;
  const sorted = [...flux].sort((a, b) => a - b), thr = sorted[Math.floor(sorted.length * 0.9)];
  const onsets: number[] = [];
  for (let k = 1; k < flux.length - 1; k++) if (flux[k] > thr && flux[k] >= flux[k - 1] && flux[k] > flux[k + 1]) onsets.push(k / ODF_RATE - lat);
  const played = beats.filter((b) => b.playing);
  let near = 0; const offs: number[] = [];
  for (const b of played) {
    let best = 9;
    for (const o of onsets) if (Math.abs(o - b.t) < Math.abs(best)) best = o - b.t;
    if (Math.abs(best) <= 0.05) { near++; offs.push(best); }
  }
  offs.sort((a, b) => a - b);
  const med = offs.length ? offs[offs.length >> 1] : 0;
  const first = played[0]?.t ?? -1;
  console.log(`\n${basename(file)}  ${(x.length / sr).toFixed(0)} s, ${beats.length} tellen, ${played.length} gespeeld, ${hits.length} slagen`);
  console.log(`  drum valt in op ${first.toFixed(1)} s; tel met aanslag binnen 50 ms: ${played.length ? Math.round((100 * near) / played.length) : 0} %, mediaan afwijking ${(med * 1000).toFixed(0)} ms`);
  // Per 10 s: welk deel van de aanslag-energie valt op de tel (±1/8 tel), op
  // de tussentel, en ernaast. Op de tel hoog = goed; tussentel hoger dan tel
  // = de drummer zit een halve tel verschoven.
  const seg: string[] = [];
  for (let s0 = 0; s0 < x.length / sr; s0 += 10) {
    let on = 0, off = 0, all = 0;
    for (let bi = 1; bi < beats.length; bi++) {
      const a = beats[bi - 1].t, b = beats[bi].t;
      if (a < s0 || a >= s0 + 10) continue;
      for (let k = Math.round((a + lat) * ODF_RATE); k < Math.round((b + lat) * ODF_RATE); k++) {
        const v = Math.max(0, (flux[k] ?? 0) - thr); if (!v) continue;
        const ph = (k / ODF_RATE - lat - a) / (b - a);
        all += v;
        if (ph < 0.125 || ph > 0.875) on += v; else if (ph > 0.375 && ph < 0.625) off += v;
      }
    }
    seg.push(all ? `${s0}s ${Math.round((100 * on) / all)}/${Math.round((100 * off) / all)}` : `${s0}s -`);
  }
  console.log('  op tel/tussentel %: ' + seg.join(' | '));
  console.log('  ' + log.join(' | '));
  console.log(`  stemmen voor de één, vanaf de huidige één: ${[0, 1, 2, 3].map((r) => d.votesLow[(r + d.barOffsetNow) % 4]!.toFixed(1)).join(' ')}; voor de hoge tel: ${[0, 1, 2, 3].map((r) => d.votesHigh[(r + d.barOffsetNow) % 4]!.toFixed(1)).join(' ')}; één verlegd ${d.barMoves}x op ${moves.join(', ')} s`);
  const count = (n: string) => hits.filter((h) => h.drum === n).length;
  console.log(`  kick ${count('kick')}, snare ${count('snare')}, hat ${count('hat')}`);

  const drums = await renderDrums(hits, x.length, sr);
  // De opname is zacht ingesproken: til hem naar een vast niveau.
  let pk = 1e-6; for (let i = 0; i < x.length; i++) pk = Math.max(pk, Math.abs(x[i]));
  const g = drumsOnly ? 0 : 0.7 / pk;
  const mix = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) mix[i] = Math.tanh(x[i] * g + drums[i] * 0.6);
  const out = join(outDir, basename(file).replace(/\.wav$/i, '') + '-drummer.wav');
  wav16(out, [mix], sr);
  console.log('  → ' + out);
}
