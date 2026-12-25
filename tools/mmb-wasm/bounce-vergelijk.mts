// Meet of de bounce (bounce.mts) hetzelfde geeft als de editor: dezelfde patch
// en hetzelfde akkoord door de echte AudioEngine in Chrome en door de
// Node-schil, monster voor monster vergeleken.
//
// Nodig: een dev-server van de editor en Playwright met Chrome.
//   cd editor; npx vite --port 5199 --strictPort
//   node tools/mmb-mcp/node_modules/tsx/dist/cli.mjs tools/mmb-wasm/bounce-vergelijk.mts [patch …]
// Zonder argumenten: de vaste set hieronder. Omgeving: BOUNCE_URL (standaard
// http://localhost:5199/), PLAYWRIGHT_DIR (map met node_modules/playwright).
//
// De browser start zijn worklets en levert berichten af op momenten die we
// alleen ongeveer kennen (de klok loopt per quantum van 128 frames). Daarom
// zoekt de vergelijking een paar quanta rond de gemeten tijden (begin van de
// opname, aanslag, loslaten, en of de noten over twee quanta verdeeld
// binnenkwamen); bij de juiste stand is het verschil afrondingsruis (onder
// −120 dB), ernaast niet.

import { createRequire } from 'node:module';
import { bouncePatch, loadPatch, applyOverrides, writeWav, type MidiEvent } from './bounce.mts';
import { planSimGraph } from '../../editor/src/modular-mb/sim/simGraph';

// De eerste acht zijn de vaste set; de rest is erbij gemeten op 2026-12-25.
const DEFAULT_SET = [
  'catalog:Synthex ×8',                     // alleen wasm, acht stemmen in één module
  '6-stemmig-ladder-filter',                // VCO/AHDSR/VCA/ladder per stem, mixer8
  'choir-eq-comp-at-2',                     // sampler + bank, LFO via het klavier-gemak, EQ, compressor
  'mellotron-fluit-8',                      // tape-strip op de bank van de sampler
  'dx7-8',                                  // DX7 met fabrieksbanken, mixer8
  'fairlight-cmi',                          // CMI-tabel uit de patch, reverb
  'martenot-diffuseur',
  'sid-piano-at-vibrato',
  'e-piano-12',
  'cs-80-koper-4',                          // losse modules per stem, chorus en reverb
  'axel-f-lead',                            // EQ en echo na de mixer
  'sampler-8-auto-wah-fet-warm-pad',
];
const ALL_NOTES = process.env.BOUNCE_NOTES ? process.env.BOUNCE_NOTES.split(',').map(Number) : [48, 55, 60, 63, 67, 70, 72, 75];
const HOLD_MS = 1500, TAIL_MS = 2000;
const TRIES = Number(process.env.BOUNCE_TRIES ?? 3);
const KEY_SHIFTS = [0], RETRIGGERS = [2];

interface PageResult { sr: number; tMade: number; tRec: number; tOn: number; tOff: number; l: string; r: string; error?: string }

// In de pagina draait gewone JavaScript: tsx zet hulpjes in functies die de
// browser niet kent, dus deze twee stukken gaan als tekst mee.
const INIT_JS = `
  const Orig = window.AudioWorkletNode;
  window.AudioWorkletNode = class extends Orig {
    constructor(ctx, name, o) {
      super(ctx, name, o);
      if (name === 'mmb-tap') window.__tap = ctx.currentTime;
    }
  };`;
const PAGE_JS = `async ({ project, patchId, notes, holdMs, tailMs }) => {
  const { AudioEngine } = await import('/src/modular-mb/sim/AudioEngine.ts');
  const { MasterRecorder } = await import('/src/modular-mb/sim/wavRecorder.ts');
  const { ensureSamplerBank } = await import('/src/modular-mb/sim/bankAutoLoad.ts');
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const patch = project.patches.find((x) => x.id === patchId);
  try {
    // De bank zoals SamplerBankBar hem kiest (dat paneel is hier niet in beeld).
    const sampler = project.modules.find((m) => ['tp_mmb_sampler', 'tp_mmb_tapestrip', 'tp_mmb_percuter'].includes(m.typeId)
      && patch.connections.some((c) => c.from.moduleId === m.id || c.to.moduleId === m.id));
    if (sampler) {
      const nn = Math.round(Number((patch.controlState[sampler.id] || {}).bank || 0));
      await ensureSamplerBank(nn, undefined, true, (patch.simBanks || {})[String(nn)]);
    }
    // Eerst een engine die alleen opwarmt: daarna zijn wasm, ROMs en de
    // worklet geladen en beginnen de modules van de echte engine samen.
    const { WasmModule: WM } = await import('/src/modular-mb/runtime/audio/WasmModule.ts');
    const warm = new AudioEngine();
    warm.build(project, patch);
    await warm.start();
    await wait(3000);
    warm.dispose();
    // De opgewarmde nodes niet hergebruiken: een node uit de parkeerpool
    // houdt zijn bijgegroeide heap, en we willen verse modules meten.
    for (const list of WM.pool.values()) for (const e of list) e.node.port.postMessage({ t: 'dispose' });
    WM.pool.clear();
    await wait(300);
    const engine = new AudioEngine();
    engine.build(project, patch);
    await engine.start();
    const tap = engine.recorderTap();
    const raw = tap.context.rawContext;
    const tMade = raw.currentTime;
    await wait(1500);
    const rec = new MasterRecorder();
    await rec.start(tap);
    await wait(400);
    const tOn = raw.currentTime;
    for (const n of notes) engine.noteOn(n, 100 / 127);
    await wait(holdMs);
    const tOff = raw.currentTime;
    for (const n of notes) engine.noteOff(n);
    await wait(tailMs);
    const out = await rec.stop();
    engine.stop();
    const b64 = (f) => { const u = new Uint8Array(f.buffer, f.byteOffset, f.byteLength); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); };
    return { sr: out.sampleRate, tMade, tRec: window.__tap, tOn, tOff, l: b64(out.channels[0]), r: b64(out.channels[1]) };
  } catch (e) {
    return { sr: 0, tMade: 0, tRec: 0, tOn: 0, tOff: 0, l: '', r: '', error: e && e.message ? e.message : String(e) };
  }
}`;

const url = process.env.BOUNCE_URL ?? 'http://localhost:5199/';
const pwDir = process.env.PLAYWRIGHT_DIR ?? `${(process.env.LOCALAPPDATA ?? '').replace(/\\/g, '/')}/npm-cache/_npx/e41f203b7505f1fb/node_modules/`;
const { chromium } = createRequire(pwDir)('playwright') as typeof import('playwright');

const refs = process.argv.slice(2).length ? process.argv.slice(2) : DEFAULT_SET;
const browser = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
let failed = 0;
for (const ref of refs) {
  const [patchRef, ...sets] = ref.split('|');
  const lp = await loadPatch(patchRef!);
  applyOverrides(lp, sets);
  // Niet meer noten dan stemmen: wie er dan gestolen wordt hangt af van het
  // quantum waarin elke noot binnenkomt, en dat ligt in de browser niet vast.
  const plan = planSimGraph(lp.project, lp.patch);
  const mi = lp.project.modules.find((m) => m.typeId === 'tp_mmb_midiin' && plan.inRack.has(m.id));
  const unison = Number(lp.patch.controlState[mi?.id ?? '']?.unison ?? 0) >= 1;      // unison: één noot neemt alle stemmen
  const NOTES = ALL_NOTES.slice(0, unison ? 1 : Math.max(1, plan.midiVoices));
  // De browser is niet op het monster herhaalbaar (zie de kop). Eén meting
  // die op het monster klopt bewijst dat de bounce hetzelfde rekent; daarom
  // een paar pogingen, en de beste telt.
  let verdict = '', okAny = false;
  for (let attempt = 1; attempt <= TRIES && !okAny; attempt++) {
  const page = await browser.newPage();
  await page.addInitScript(INIT_JS);
  await page.goto(url);
  await page.waitForTimeout(2000);
  const res = await page.evaluate(`(${PAGE_JS})(${JSON.stringify({ project: lp.project, patchId: lp.patch.id, notes: NOTES, holdMs: HOLD_MS, tailMs: TAIL_MS })})`) as PageResult;
  await page.close();
  if (res.error) { verdict = `FOUT    ${patchRef}: in de browser: ${res.error}`; break; }

  const f32 = (s: string): Float32Array => { const b = Buffer.from(s, 'base64'); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
  const bl = f32(res.l), br = f32(res.r), sr = res.sr, frames = bl.length;
  const qOf = (t: number): number => Math.round((t - res.tMade) * sr / 128);
  const qOn = qOf(res.tOn), qOff = qOf(res.tOff), qRec = qOf(res.tRec);
  const seconds = (qRec + 16) * 128 / sr + frames / sr;
  // `split`: de eerste zoveel noten worden een quantum eerder losgelaten dan
  // de rest (de browser verdeelt acht berichten soms over twee quanta).
  let onSplit = 0;
  const events = (on: number, off: number, split = 0): MidiEvent[] => NOTES.flatMap((n, i) => [
    { t: (on + (onSplit && i >= onSplit ? 1 : 0)) * 128 / sr, status: 0x90, d1: n, d2: 100 }, { t: (off + (split && i >= split ? 1 : 0)) * 128 / sr, status: 0x80, d1: n, d2: 0 }]);
  let peak = 0;
  for (let i = 0; i < frames; i++) peak = Math.max(peak, Math.abs(bl[i]!), Math.abs(br[i]!));
  const diff = (out: { left: Float32Array; right: Float32Array }, off: number, a: number, z: number): number => {
    let e = 0, p = 0;
    for (let i = Math.max(0, a); i < Math.min(z, frames, out.left.length - off); i++) {
      const dl = bl[i]! - out.left[i + off]!, dr = br[i]! - out.right[i + off]!;
      e += dl * dl + dr * dr; p += bl[i]! * bl[i]! + br[i]! * br[i]!;
    }
    return 10 * Math.log10(e / (p + 1e-30) + 1e-30);
  };
  // Eerst de aanslag (tot net voor het loslaten), dan het loslaten.
  const holdEnd = (qOff - qRec - 4) * 128;
  // Het klavier-gemak gaat als los bericht naar de module en kan een quantum
  // eerder of later aankomen dan de MIDI; de hertrigger wacht 5 ms op een timer.
  let best = { db: 99, ds: 0, dk: 0, key: 0, rt: 2 };
  for (const key of KEY_SHIFTS) for (const rt of RETRIGGERS) for (let ds = -10; ds <= 10; ds++) {
    const out = bouncePatch(lp.project, lp.patch, { sampleRate: sr, seconds, events: events(qOn + ds, qOff + 40), keyShiftQuanta: key, retriggerQuanta: rt });
    for (let dk = -6; dk <= 6; dk++) { const db = diff(out, (qRec + dk) * 128, 0, holdEnd); if (db < best.db) best = { db, ds, dk, key, rt }; }
    if (best.db < -100) break;
  }
  // Niet gelijk? Misschien kwamen de noten in de browser verdeeld over twee
  // quanta binnen: de eerste zoveel in het ene, de rest in het volgende.
  if (best.db > -100) {
    let found = 0;
    for (let k = 1; k < NOTES.length && best.db > -100; k++) {
      onSplit = k;
      for (let ds = best.ds - 3; ds <= best.ds + 3; ds++) {
        const out = bouncePatch(lp.project, lp.patch, { sampleRate: sr, seconds, events: events(qOn + ds, qOff + 40), keyShiftQuanta: best.key, retriggerQuanta: best.rt });
        for (let dk = -6; dk <= 6; dk++) { const db = diff(out, (qRec + dk) * 128, 0, holdEnd); if (db < best.db) { best = { ...best, db, ds, dk }; found = k; } }
      }
    }
    onSplit = found;
  }
  let all = { db: 99, los: 0, split: 0 };
  for (let los = -6; los <= 10; los++) {
    const out = bouncePatch(lp.project, lp.patch, { sampleRate: sr, seconds, events: events(qOn + best.ds, qOff + los), keyShiftQuanta: best.key, retriggerQuanta: best.rt });
    const db = diff(out, (qRec + best.dk) * 128, 0, frames);
    if (db < all.db) all = { db, los, split: 0 };
  }
  if (best.db < -100 && all.db > -100) {
    for (let los = all.los - 1; los <= all.los; los++) for (let split = 1; split < NOTES.length; split++) {
      const out = bouncePatch(lp.project, lp.patch, { sampleRate: sr, seconds, events: events(qOn + best.ds, qOff + los, split), keyShiftQuanta: best.key, retriggerQuanta: best.rt });
      const db = diff(out, (qRec + best.dk) * 128, 0, frames);
      if (db < all.db) all = { db, los, split };
    }
  }
  if (process.env.BOUNCE_DUMP) {
    const out = bouncePatch(lp.project, lp.patch, { sampleRate: sr, seconds, events: events(qOn + best.ds, qOff + all.los, all.split), keyShiftQuanta: best.key, retriggerQuanta: best.rt });
    const off = (qRec + best.dk) * 128, name = patchRef!.replace(/[^a-z0-9]+/gi, '-');
    writeWav(`${process.env.BOUNCE_DUMP}/${name}.browser.wav`, bl, br, sr);
    writeWav(`${process.env.BOUNCE_DUMP}/${name}.node.wav`, out.left.slice(off, off + frames), out.right.slice(off, off + frames), sr);
  }
  const ok = all.db < -100;
  okAny = ok;
  verdict = (`${ok ? 'GELIJK ' : 'ANDERS '} ${patchRef!.padEnd(34)} poging ${attempt}/${TRIES}, ${NOTES.length} noten, ${sr} Hz, ${(frames / sr).toFixed(1)} s, piek ${peak.toFixed(3)}: aanslag ${best.db.toFixed(1)} dB, geheel ${all.db.toFixed(1)} dB  (quanta: aanslag ${best.ds >= 0 ? '+' : ''}${best.ds}${onSplit ? ` (vanaf noot ${onSplit + 1} een quantum later)` : ''}, opname ${best.dk >= 0 ? '+' : ''}${best.dk}, los ${all.los >= 0 ? '+' : ''}${all.los}${all.split ? ` (vanaf noot ${all.split + 1} een quantum later)` : ''}, klavier +${best.key}, hertrigger ${best.rt})`);
  if (!ok && process.env.BOUNCE_VERBOSE) console.log('  ' + verdict);
  }
  if (!okAny) failed++;
  console.log(verdict);
}
await browser.close();
process.exit(failed ? 1 : 0);
