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
// zoekt de vergelijking een paar quanta rond de gemeten tijden; bij de juiste
// stand is het verschil afrondingsruis (onder −120 dB), ernaast niet.

import { createRequire } from 'node:module';
import { bouncePatch, loadPatch, applyOverrides, writeWav, type MidiEvent } from './bounce.mts';

const DEFAULT_SET = [
  'catalog:Synthex ×8',                     // alleen wasm, acht stemmen in één module
  '6-stemmig-ladder-filter',                // VCO/AHDSR/VCA/ladder per stem, mixer8
  'choir-eq-comp-at-2',                     // sampler + bank, LFO via het klavier-gemak, EQ, compressor
  'mellotron-fluit-8',                      // tape-strip op de bank van de sampler
  'dx7-8',                                  // DX7 met fabrieksbanken, mixer8
  'fairlight-cmi',                          // CMI-tabel uit de patch, reverb
  'martenot-diffuseur',
  'sid-piano-at-vibrato',
];
const NOTES = process.env.BOUNCE_NOTES ? process.env.BOUNCE_NOTES.split(',').map(Number) : [48, 55, 60, 63, 67, 70, 72, 75];
const HOLD_MS = 1500, TAIL_MS = 2000;
const KEY_SHIFTS = [0], RETRIGGERS = [2];
const DELAYS: Record<string, number>[] = process.env.BOUNCE_DELAYS ? JSON.parse(process.env.BOUNCE_DELAYS) : [{}];

interface PageResult { sr: number; tMade: number; tRec: number; tOn: number; tOff: number; l: string; r: string; error?: string }

// In de pagina draait gewone JavaScript: tsx zet hulpjes in functies die de
// browser niet kent, dus deze twee stukken gaan als tekst mee.
const INIT_JS = `
  const Orig = window.AudioWorkletNode;
  window.AudioWorkletNode = class extends Orig {
    constructor(ctx, name, o) { super(ctx, name, o); if (name === 'mmb-tap') window.__tap = ctx.currentTime; }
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
    // worklet geladen en worden de modules van de echte engine vlak na
    // elkaar aangemaakt. Helemaal tegelijk beginnen ze niet: de browser
    // brengt elke worklet tot leven zodra zijn wasm er staat, soms een
    // quantum na de andere. De vergelijking zoekt die verschuiving (zie
    // onder); de bounce zelf start alles in hetzelfde quantum.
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
  const page = await browser.newPage();
  await page.addInitScript(INIT_JS);
  await page.goto(url);
  await page.waitForTimeout(2000);
  const res = await page.evaluate(`(${PAGE_JS})(${JSON.stringify({ project: lp.project, patchId: lp.patch.id, notes: NOTES, holdMs: HOLD_MS, tailMs: TAIL_MS })})`) as PageResult;
  await page.close();
  if (res.error) { console.log(`${patchRef}: FOUT in de browser: ${res.error}`); failed++; continue; }

  const f32 = (s: string): Float32Array => { const b = Buffer.from(s, 'base64'); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
  const bl = f32(res.l), br = f32(res.r), sr = res.sr, frames = bl.length;
  const qOf = (t: number): number => Math.round((t - res.tMade) * sr / 128);
  const qOn = qOf(res.tOn), qOff = qOf(res.tOff), qRec = qOf(res.tRec);
  const seconds = (qRec + 16) * 128 / sr + frames / sr;
  // `split`: de eerste zoveel noten worden een quantum eerder losgelaten dan
  // de rest (de browser verdeelt acht berichten soms over twee quanta).
  const events = (on: number, off: number, split = 0): MidiEvent[] => NOTES.flatMap((n, i) => [
    { t: on * 128 / sr, status: 0x90, d1: n, d2: 100 }, { t: (off + (split && i >= split ? 1 : 0)) * 128 / sr, status: 0x80, d1: n, d2: 0 }]);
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
  let best = { db: 99, ds: 0, dk: 0, key: 0, rt: 2, delay: {} as Record<string, number> };
  let startDelay: Record<string, number> = {};
  for (const delay of DELAYS) for (const key of KEY_SHIFTS) for (const rt of RETRIGGERS) for (let ds = -10; ds <= 10; ds++) {
    const out = bouncePatch(lp.project, lp.patch, { sampleRate: sr, seconds, events: events(qOn + ds, qOff + 40), keyShiftQuanta: key, retriggerQuanta: rt, startDelay: delay });
    for (let dk = -6; dk <= 6; dk++) { const db = diff(out, (qRec + dk) * 128, 0, holdEnd); if (db < best.db) best = { db, ds, dk, key, rt, delay }; }
    if (best.db < -100) break;
  }
  // Niet gelijk? In de browser komen de modules niet altijd in hetzelfde
  // quantum tot leven (de ene worklet is eerder aangesloten dan de andere).
  // Zoek per module of hij een of twee quanta eerder of later begon dan de
  // rest. Eerder = alle andere later; de aanslag schuift dan mee.
  if (best.db > -100) {
    const ids = lp.project.modules.filter((m) => lp.patch.rackIds.some((r) => lp.project.racks.find((x) => x.id === r)?.slots.some((sl) => sl.moduleId === m.id)))
      .filter((m) => m.typeId !== 'tp_mmb_out' && !/^tp_mmb_mixer/.test(m.typeId)).map((m) => m.id);
    const typeOf = new Map(lp.project.modules.map((m) => [m.id, m.typeId]));
    const groups = process.env.BOUNCE_PER_MODULE ? ids.map((id) => [id]) : [...new Set(ids.map((id) => typeOf.get(id)!))].map((t) => ids.filter((id) => typeOf.get(id) === t));
    let rel: Record<string, number> = {};
    const tryRel = (cand: Record<string, number>): boolean => {
      const min = Math.min(0, ...ids.map((id) => cand[id] ?? 0));
      const delay: Record<string, number> = {};
      for (const id of ids) delay[id] = (cand[id] ?? 0) - min;
      let better = false;
      for (let ds = best.ds - 2; ds <= best.ds + 2; ds++) {
        const out = bouncePatch(lp.project, lp.patch, { sampleRate: sr, seconds, events: events(qOn + ds, qOff + 40), keyShiftQuanta: best.key, retriggerQuanta: best.rt, startDelay: delay });
        for (let dk = best.dk - 2; dk <= best.dk + 2; dk++) { const db = diff(out, (qRec + dk) * 128, 0, holdEnd); if (db < best.db - 0.05) { best = { ...best, db, ds, dk, delay }; better = true; } }
      }
      return better;
    };
    for (let round = 0; round < 3 && best.db > -100; round++) {
      let any = false;
      // Per type tegelijk (alle stemmen van één soort): dat houdt het zoeken kort.
      for (const group of groups) {
        if (best.db < -100) break;
        for (const d of [-1, 1, -2, 2]) {
          const cand = { ...rel };
          for (const id of group) cand[id] = (rel[id] ?? 0) + d;
          if (tryRel(cand)) { rel = cand; any = true; break; }
        }
      }
      if (!any) break;
    }
    const names = new Map(lp.project.modules.map((m) => [m.id, m.typeId.replace('tp_mmb_', '')]));
    best.delay = Object.fromEntries(Object.entries(rel).filter(([, d]) => d !== 0).map(([id, d]) => [process.env.BOUNCE_PER_MODULE ? `${names.get(id)}:${id.slice(-3)}` : names.get(id)!, d]));
    startDelay = (() => { const min = Math.min(0, ...ids.map((id) => rel[id] ?? 0)); return Object.fromEntries(ids.map((id) => [id, (rel[id] ?? 0) - min])); })();
  }
  let all = { db: 99, los: 0, split: 0 };
  for (let los = -6; los <= 10; los++) {
    const out = bouncePatch(lp.project, lp.patch, { sampleRate: sr, seconds, events: events(qOn + best.ds, qOff + los), keyShiftQuanta: best.key, retriggerQuanta: best.rt, startDelay });
    const db = diff(out, (qRec + best.dk) * 128, 0, frames);
    if (db < all.db) all = { db, los, split: 0 };
  }
  if (best.db < -100 && all.db > -100) {
    for (let los = all.los - 1; los <= all.los; los++) for (let split = 1; split < NOTES.length; split++) {
      const out = bouncePatch(lp.project, lp.patch, { sampleRate: sr, seconds, events: events(qOn + best.ds, qOff + los, split), keyShiftQuanta: best.key, retriggerQuanta: best.rt, startDelay });
      const db = diff(out, (qRec + best.dk) * 128, 0, frames);
      if (db < all.db) all = { db, los, split };
    }
  }
  if (process.env.BOUNCE_DUMP) {
    const out = bouncePatch(lp.project, lp.patch, { sampleRate: sr, seconds, events: events(qOn + best.ds, qOff + all.los, all.split), keyShiftQuanta: best.key, retriggerQuanta: best.rt, startDelay });
    const off = (qRec + best.dk) * 128, name = patchRef!.replace(/[^a-z0-9]+/gi, '-');
    writeWav(`${process.env.BOUNCE_DUMP}/${name}.browser.wav`, bl, br, sr);
    writeWav(`${process.env.BOUNCE_DUMP}/${name}.node.wav`, out.left.slice(off, off + frames), out.right.slice(off, off + frames), sr);
  }
  const ok = all.db < -100;
  if (!ok) failed++;
  console.log(`${ok ? 'GELIJK ' : 'ANDERS '} ${patchRef!.padEnd(34)} ${sr} Hz, ${(frames / sr).toFixed(1)} s, piek ${peak.toFixed(3)}: aanslag ${best.db.toFixed(1)} dB, geheel ${all.db.toFixed(1)} dB  (quanta: aanslag ${best.ds >= 0 ? '+' : ''}${best.ds}, opname ${best.dk >= 0 ? '+' : ''}${best.dk}, los ${all.los >= 0 ? '+' : ''}${all.los}${all.split ? ` (vanaf noot ${all.split + 1} een quantum later)` : ''}, klavier +${best.key}, hertrigger ${best.rt}${Object.keys(best.delay).length ? ', start ' + JSON.stringify(best.delay) : ''})`);
}
await browser.close();
process.exit(failed ? 1 : 0);
