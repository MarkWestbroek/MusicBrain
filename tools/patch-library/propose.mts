// Voorstellen voor de patch-pool maken uit de patches van build-library.ts.
//
//   node tools/mmb-mcp/node_modules/tsx/dist/cli.mjs tools/patch-library/propose.mts <snapshots> <uit>
//
// <snapshots> is de map van `build-library.ts --snapshots`. Per patch in de
// lijst hieronder komt er in <uit> een koppel te staan zoals een take uit de
// editor: <slug>.patch.json (met de nieuwe naam en beschrijving), <slug>.mid
// en <slug>.wav (offline gerenderd met tools/mmb-wasm/bounce.mts), plus één
// index.json met de patchcontrole en de gemeten niveaus.
//
// Dit script stuurt niets naar de server.

import fs from 'node:fs';
import path from 'node:path';
import { bouncePatch, loadPatchJson, writeWav, type MidiEvent } from '../mmb-wasm/bounce.mts';
import { encodeSmf } from '../../editor/src/modular-mb/sim/midiRecorder';
import { slugName } from '../../editor/src/modular-mb/sim/mediaLibrary';

const [snapDir, outDir] = process.argv.slice(2);
if (!snapDir || !outDir) { console.error('gebruik: propose.mts <snapshots> <uit>'); process.exit(1); }

// ── demo's ──────────────────────────────────────────────────────────────

/** [tel, noot of akkoord, duur in tellen, velocity 1..127] */
type Hit = [number, number | number[], number, number?];
interface Demo { bpm?: number; hits?: Hit[]; cc?: [number, number, number][]; press?: [number, number][]; seconds?: number; tail?: number }

function eventsOf(d: Demo): MidiEvent[] {
  const beat = 60 / (d.bpm ?? 100);
  const ev: MidiEvent[] = [];
  for (const [t, n, dur, vel] of d.hits ?? []) {
    for (const note of Array.isArray(n) ? n : [n]) {
      ev.push({ t: t * beat, status: 0x90, d1: note, d2: vel ?? 100 });
      ev.push({ t: (t + dur) * beat - 0.005, status: 0x80, d1: note, d2: 0 });
    }
  }
  for (const [t, cc, v] of d.cc ?? []) ev.push({ t: t * beat, status: 0xB0, d1: cc, d2: v });
  for (const [t, v] of d.press ?? []) ev.push({ t: t * beat, status: 0xD0, d1: v, d2: 0 });
  return ev.sort((a, b) => a.t - b.t || a.status - b.status);
}
/** Een reeks gelijke noten achter elkaar: [noot, velocity?] per stap. */
const run = (start: number, step: number, len: number, notes: (number | [number, number] | null)[]): Hit[] =>
  notes.flatMap((n, i): Hit[] => n === null ? [] : [[start + i * step, Array.isArray(n) ? n[0] : n, len, Array.isArray(n) ? n[1] : 100]]);
const ramp = (from: number, to: number, cc: number, a: number, b: number): [number, number, number][] =>
  Array.from({ length: 9 }, (_, i) => [from + (to - from) * i / 8, cc, Math.round(a + (b - a) * i / 8)]);

// ── de voorstellen ──────────────────────────────────────────────────────

interface Entry { from: string; title: string; tags: string[]; description: string; demo: Demo }

const ENTRIES: Entry[] = [
  { from: 'Oxygène strings (Eminent + Small Stone)', title: 'Oxygène-strijkers', tags: ['strijkers', 'pad', 'subtractief', 'poly'],
    description: 'De strijkers van Jean-Michel Jarre (Oxygène, Équinoxe): zaagtanden door een ensemble-chorus en dan door een trage phaser, zoals de Eminent 310 door een Small Stone. Acht stemmen met een trage inzet, plaatgalm erachter. Houd akkoorden lang aan; de phaser doet het werk.',
    demo: { bpm: 60, tail: 5, hits: [[0, [57, 60, 64], 4, 90], [4, [53, 57, 60, 65], 4, 90], [8, [48, 55, 60, 64], 4, 90], [12, [55, 59, 62, 67], 4, 90]] } },
  { from: 'Oxygène vogeltjes (zelfspelend)', title: 'Voorbijvliegende vogeltjes', tags: ['fx', 'subtractief', 'mono'],
    description: 'De vogeltjes die bij Jarre door het stereobeeld vliegen, zelfspelend. Een hoge sinus krijgt per tjirp een snelle toonhoogte-veeg, een triller en een willekeurige hoogte; een trage blokgolf maakt er groepjes van, de echo herhaalt ze en een trage LFO laat ze van links naar rechts vliegen. Draai aan de rate van de sequencer voor het tempo van de tjirpjes en aan de pan-LFO voor de vliegsnelheid.',
    demo: { seconds: 18 } },
  { from: 'Oxygène wind (ruis door ladder)', title: 'Zeewind', tags: ['fx', 'subtractief', 'mono'],
    description: 'Wind en branding: roze ruis door een resonerend ladderfilter waarvan de cutoff door twee trage LFO\'s zwerft. Houd een toets vast: de wind zwelt aan en gaat liggen als je loslaat; hoger op het klavier fluit hij hoger. Meer Res geeft een fluitende storm, witte ruis geeft branding.',
    demo: { bpm: 60, tail: 5, hits: [[0, 48, 6, 100], [6.5, 67, 6, 100]] } },
  { from: 'Mellotron koor (8 Voice Choir)', title: 'Mellotron-koor', tags: ['sampler', 'pad', 'poly'],
    description: 'Het koor van de Mellotron: de koorbank (bank 05) achter de bandmechanica van TAPE STRIP. Elk bandje duurt acht seconden en stopt dan abrupt; sla je dezelfde toets snel opnieuw aan, dan is het bandje nog niet terug en begint het halverwege. Wow, flutter en slijtage staan op "oud apparaat". Aftertouch drukt het kussen aan, veel toetsen tegelijk laten de motor zakken.',
    demo: { bpm: 60, tail: 3, hits: [[0, [48, 55, 60, 64], 3.5, 90], [4, [45, 52, 57, 60], 3.5, 90], [8, [41, 53, 57, 60], 3.5, 90], [12, [43, 55, 59, 62], 4, 90]] } },
  { from: 'Jump-koper (Octa-VCO · VCF · VCA)', title: 'Jump-koper', tags: ['koper', 'subtractief', 'poly'],
    description: 'Het synthkoper van de vroege jaren tachtig, in de stijl van de Oberheim OB-Xa. Eén Octa-VCO, één Octa-VCF en één Octa-VCA dragen samen acht stemmen, elk met een eigen filter- en amp-envelope; Detune zet de acht stemmen een paar cent uit elkaar. Modwheel geeft vibrato. Speel de akkoorden kort en in het middenregister.',
    demo: { bpm: 130, tail: 2.5, hits: [0, 8].flatMap((o): Hit[] => [
      [o, [55, 59, 62], 0.4, 110], [o + 0.75, [55, 59, 62], 0.4, 100], [o + 1.5, [55, 60, 64], 0.4, 110], [o + 2.5, [55, 60, 64], 0.4, 100],
      [o + 3.25, [53, 57, 60], 0.4, 110], [o + 4, [53, 57, 60], 0.4, 100], [o + 4.75, [55, 59, 62], 0.4, 110], [o + 5.5, [55, 59, 62], 1.8, 115]]) } },
  { from: 'Popcorn (Moog-pluk)', title: 'Popcorn', tags: ['lead', 'subtractief', 'poly'],
    description: 'De plop van de Moog-hits uit de jaren zeventig: een blokgolf door een ladderfilter dat per noot in een tiende seconde dichtklapt, zonder sustain. Vier stemmen, zodat snelle loopjes elkaar niet afkappen. Meer Res klinkt natter; een langere decay op de filter-envelope haalt de plop eraf.',
    demo: { bpm: 132, tail: 2, hits: [
      ...run(0, 0.5, 0.25, [72, 67, 72, 64, 60, 64, 55, null, 72, 67, 72, 64, 60, 64, 55, null]),
      ...run(8, 0.5, 0.25, [74, 69, 74, 65, 62, 65, 57, null, 76, 72, 76, 67, 64, 67, 60, null])] } },
  { from: 'Lucky Man-lead (Minimoog)', title: 'Glijdende Moog-lead', tags: ['lead', 'subtractief', 'mono'],
    description: 'De glijdende sololead van de vroege Minimoog-platen. Drie blokgolven op één toets (unison, negen cent spreiding) door een ladderfilter, met portamento en legato; bandecho en plaat erachter. Modwheel geeft vibrato. Speel één noot tegelijk, maak grote sprongen en eindig laag.',
    demo: { bpm: 90, tail: 3.5, cc: [...ramp(7, 10, 1, 0, 110), [13, 1, 0]],
      hits: [[0, 50, 2.1, 100], [2, 62, 1.1, 100], [3, 69, 2.1, 100], [5, 74, 1.1, 100], [6, 81, 4.1, 110], [10, 69, 1.1, 100], [11, 57, 2.1, 100], [13, 38, 4, 100]] } },
  { from: 'DX7 E.Piano 1 (ROM1A-11) · chorus', title: 'Ballad-piano 1985', tags: ['keys', 'fm', 'poly'],
    description: 'Het bekendste DX7-geluid: E.PIANO 1 uit de fabrieks-ROM 1A, de elektrische piano van de ballads uit de jaren tachtig. Acht stemmen, BBD-chorus en een beetje plaat. Zacht spelen is rond en belachtig, hard spelen geeft de bekende blaf.',
    demo: { bpm: 72, tail: 4, hits: [
      ...run(0, 0.5, 3, [[48, 70], [55, 60], [60, 70], [64, 80], [67, 90], [71, 100]]), [4, [53, 60, 64, 69], 3.5, 60],
      ...run(8, 0.5, 3, [[45, 80], [52, 70], [57, 80], [60, 95], [64, 110], [67, 120]]), [12, [43, 55, 59, 62, 65], 4, 105]] } },
  { from: 'DX7 Bass 1 (ROM1A-15)', title: 'FM-bas 1985', tags: ['bas', 'fm', 'poly'],
    description: 'BASS 1 uit de DX7-ROM 1A: de strakke FM-bas van de popplaten uit het midden van de jaren tachtig. Een FET-compressor maakt hem strak, met een vleugje plaat erachter. Speel hem een of twee octaven onder het midden.',
    demo: { bpm: 118, tail: 2, hits: [0, 4, 8, 12].flatMap((o, i): Hit[] => {
      const r = [36, 36, 41, 43][i]!;
      return run(o, 0.5, 0.4, [[r, 115], [r, 90], [r + 12, 110], [r, 90], [r + 7, 105], [r, 90], [r + 10, 110], [r + 12, 100]]);
    }) } },
  { from: 'Higher Ground-clavi (DX7 + auto-wah)', title: 'Funk-clavinet met wah', tags: ['keys', 'fm', 'fx', 'poly'],
    description: 'Een clavinet door een envelope-filter, de funk van begin jaren zeventig. CLAV 1 uit de DX7-ROM, zes stemmen, met op de bus een MS-20-filter dat door een envelope follower wordt opengeduwd: hoe harder je speelt, hoe verder de wah opengaat. Sens op de follower bepaalt de gevoeligheid, Release hoe snel hij dichtvalt. Speel kort en percussief.',
    demo: { bpm: 100, tail: 2, hits: [0, 4, 8, 12].flatMap((o): Hit[] =>
      run(o, 0.25, 0.2, [[40, 125], null, [52, 70], [40, 60], [55, 120], null, [52, 70], [57, 110], null, [52, 60], [59, 125], [57, 70], [55, 110], null, [52, 90], [50, 70]])) } },
  { from: 'On the Run (VCS3-sequence, zelfspelend)', title: 'Op de vlucht', tags: ['lead', 'subtractief', 'mono'],
    description: 'Een jachtige sequence in de stijl van de Synthi AKS uit 1973, zelfspelend: acht noten op elf stappen per seconde, een filter dat langzaam open en dicht zwiept en een hi-hat van ruis. Draai aan de trage LFO voor de zwiep, aan Res op het ladderfilter, of verander een stap in de sequencer.',
    demo: { seconds: 18 } },
  { from: 'Stranger Things-arpeggio (zelfspelend)', title: 'Arpeggio uit de jaren tachtig', tags: ['lead', 'subtractief', 'mono'],
    description: 'Een Cmaj7-arpeggio op en neer in zestienden, zoals in de synthsoundtracks die de jaren tachtig naspelen. Twee zaagtanden een paar cent uit elkaar door een ladderfilter dat in een halve minuut open en weer dicht gaat; Tides doet die trage beweging. Zelfspelend, met BBD-chorus, stereo bandecho en plaat. Draai Tides Rate omhoog voor een snellere zwiep.',
    demo: { seconds: 24 } },
  { from: 'Kathedraal (WT-VCO orgel ×12 · Shimmer)', title: 'Kathedraal', tags: ['pad', 'keys', 'wavetable', 'poly'],
    description: 'Twaalf stemmen van de orgel-golftabel zonder filter, in een shimmer-galm die elke ronde een octaaf hoger terugkomt. Speel langzame akkoorden en laat de ruimte uitklinken. Probeer de andere banken van de WT-VCO (Vocal, Pulse) en Interval op de shimmer: +7 geeft een kwint, −12 een octaaf omlaag.',
    demo: { bpm: 60, tail: 7, hits: [[0, [50, 57, 62, 65], 3.8, 90], [4, [48, 55, 60, 64], 3.8, 90], [8, [46, 53, 58, 62], 3.8, 90], [12, [45, 52, 57, 61, 64], 4.5, 90]] } },
  { from: 'Draw-VCO ×4 · Console EQ', title: 'Getekende golf', tags: ['keys', 'wavetable', 'poly'],
    description: 'Vier stemmen van de oscillator die jouw eigen getekende golfvorm speelt, door een VCF en de Britse kanaal-EQ. Open de wave-tekenaar en teken een golf: die gaat live naar deze oscillator. Zonder tekening klinkt de standaardgolf.',
    demo: { bpm: 110, tail: 2.5, hits: [...run(0, 0.5, 0.45, [48, 55, 60, 64, 67, 64, 60, 55, 45, 52, 57, 60, 64, 60, 57, 52]), [8, [41, 53, 57, 60], 3.5, 100], [12, [43, 55, 59, 62], 4, 100]] } },
  { from: 'FM-VCO klokken (2-op, 1 : 3,5)', title: 'Glazen klokken', tags: ['keys', 'fm', 'poly'],
    description: 'Twee-operator-FM met losse modules: per stem moduleert een sinus op 3,5 keer de toonhoogte de FM-VCO, en een eigen envelope laat die modulatie uitsterven. De klok zet helder in en klinkt rond uit. Verander coarse van de modulator voor andere klokken (12 geeft orgel, 19 hout) of FM amt voor meer metaal.',
    demo: { bpm: 80, tail: 6, hits: [...run(0, 1, 2, [[72, 100], [76, 85], [79, 95], [84, 110], [79, 80], [76, 90], [74, 85]]), [7, [60, 67, 72, 76], 4, 100]] } },
  { from: 'Akkoord-machine (Chord → Octa-VCO)', title: 'Akkoordmachine', tags: ['pad', 'subtractief', 'mono'],
    description: 'Eén toets speelt een heel akkoord. CHORD zet vier stemmen rond de gespeelde noot (hier Maj7, licht gespreid) op vier cellen van de Octa-VCO; samen gaan ze door een ladderfilter met één envelope, zoals een stringmachine of een house-stab. Kies een ander akkoord op CHORD (Min7, Sus4, Dim7), draai Inv voor omkeringen en Spread voor een wijdere ligging.',
    demo: { bpm: 104, tail: 3, hits: [[0, 48, 0.4], [0.75, 48, 0.4], [1.5, 48, 1.2], [4, 53, 0.4], [4.75, 53, 0.4], [5.5, 53, 1.2], [8, 50, 0.4], [8.75, 50, 0.4], [9.5, 55, 1.2], [12, 48, 3.5]] } },
  { from: 'Quantizer-melodie (LFO → Quant, zelfspelend)', title: 'Dwaalmelodie', tags: ['lead', 'subtractief', 'mono'],
    description: 'Een melodie die zichzelf verzint: twee LFO\'s worden opgeteld en door de quantizer op A-mineur pentatonisch vastgeklikt. Elke nieuwe noot slaat de envelope aan; blijft de noot gelijk, dan klinkt hij door. Zelfspelend. Kies een andere Scale of Root, of draai Glide open voor glijdende noten; de gain van LFO B bepaalt hoe grillig de melodie springt.',
    demo: { seconds: 20 } },
  { from: 'Sitar-snaren (String → Resonator)', title: 'Meeklinkende snaren', tags: ['fysisch', 'keys', 'poly'],
    description: 'Zes getokkelde snaren, met op de bus een bank van twaalf meeklinkende snaren per kant, gestemd op C-majeur, zoals de sympathische snaren van een sitar of de klankkast van een piano. Speel in C: verwante noten laten de bank zingen, vreemde noten veel minder. Scale en Root op de resonator stemmen de bank om.',
    demo: { bpm: 92, tail: 6, hits: [...run(0, 0.5, 0.4, [[48, 110], [55, 90], [60, 100], [62, 85], [64, 100], [67, 110], [72, 115], [67, 85], [64, 95], [60, 85]]), [5.5, [48, 60, 64, 67], 1, 110], [8, 49, 0.5, 110], [9, 48, 1, 110]] } },
  { from: 'Wah-EP per stem (DX7 · Env-Follow-8 → Octa-VCF)', title: 'Kwakende e-piano', tags: ['keys', 'fm', 'fx', 'poly'],
    description: 'Acht DX7-stemmen, elk met een eigen envelope follower die het eigen filter openduwt. Anders dan een wah op de bus reageert elke noot op zijn eigen aanslag: een harde noot in een zacht akkoord kwaakt alleen. Sens en Release op de follower bepalen het gedrag, Type op de Octa-VCF het karakter.',
    demo: { bpm: 96, tail: 3, hits: [[0, [48, 55, 60, 64], 3.5, 55], ...run(1, 0.5, 0.4, [[72, 125], [76, 60], [79, 125], [76, 60], [72, 120]]), [4, [45, 52, 57, 60], 3.5, 55], ...run(5, 0.5, 0.4, [[69, 125], [72, 60], [76, 125], [72, 60], [69, 120]]), [8, [41, 53, 57, 60, 64], 4, 120]] } },
  { from: 'Ringmod-klokken (VCO × draaggolf)', title: 'Metalen klokken', tags: ['keys', 'fx', 'subtractief', 'poly'],
    description: 'Per stem een sinus maal een draaggolf op 3,5 keer de toonhoogte. Het product bevat alleen som- en verschiltonen, dus het wordt een klok die over het hele klavier gelijk blijft. Zet Mode op Diode voor de gemene diodenring, of haal de V/Oct-kabel van de ringmodulator los voor metaal dat per toets anders klinkt.',
    demo: { bpm: 66, tail: 6, hits: [...run(0, 1, 3, [[60, 110], [67, 95], [72, 105], [79, 115], [76, 90], [72, 100]]), [6, [55, 62, 67], 4, 110]] } },
  { from: 'Octaver-bas (OC-2)', title: 'Bas met octaver', tags: ['bas', 'subtractief', 'fx', 'mono'],
    description: 'Een monofone zaagtandbas door de analoge octaver, de flip-flop van de klassieke octaafpedalen: één octaaf lager stevig erbij, twee octaven lager een beetje, het droge signaal ernaast. Speel één noot tegelijk in het middenregister; de sub komt eronder. Up is de truc voor een octaaf omhoog, rauw en fuzzy. Compressor met wat drive op de bus.',
    demo: { bpm: 96, tail: 2, hits: [0, 8].flatMap((o): Hit[] =>
      [[o, 48, 0.9, 115], [o + 1, 48, 0.4, 95], [o + 1.5, 55, 0.9, 110], [o + 2.5, 51, 0.4, 100], [o + 3, 53, 0.9, 110], [o + 4, 48, 0.9, 115], [o + 5, 46, 0.9, 105], [o + 6, 43, 1.8, 115]]) } },
];

// ── uitvoeren ───────────────────────────────────────────────────────────

const index = JSON.parse(fs.readFileSync(path.join(snapDir, 'index.json'), 'utf8')) as { patches: { file: string; name: string }[] };
fs.mkdirSync(outDir, { recursive: true });
const db = (x: number): number => (x > 0 ? Math.round(200 * Math.log10(x)) / 10 : -999);
const SR = 48000;
const report: Record<string, unknown>[] = [];

for (const e of ENTRIES) {
  const src = index.patches.find((p) => p.name === e.from);
  if (!src) throw new Error(`geen snapshot voor "${e.from}"`);
  // Naam en beschrijving in het patchbestand zelf, zodat een geladen patch ze meeneemt.
  const snap = JSON.parse(fs.readFileSync(path.join(snapDir, src.file), 'utf8'));
  for (const p of snap.patches) { p.name = e.title; p.description = e.description; delete p.folder; }
  for (const r of snap.racks) r.name = `${e.title} rack`;
  const slug = slugName(e.title);
  const json = JSON.stringify(snap, null, 1);
  const lp = loadPatchJson(json, slug);
  const events = eventsOf(e.demo);
  const r = bouncePatch(lp.project, lp.patch, { sampleRate: SR, seconds: e.demo.seconds, tail: e.demo.tail ?? 3, events });
  fs.writeFileSync(path.join(outDir, `${slug}.patch.json`), json);
  writeWav(path.join(outDir, `${slug}.wav`), r.left, r.right, SR, 'i24');
  fs.writeFileSync(path.join(outDir, `${slug}.mid`), encodeSmf(events.map((x) => ({ ...x, t: x.t * 1000 })), { lengthMs: r.seconds * 1000, name: e.title, bpm: e.demo.bpm ?? 100 }));
  // Niveaus: piek, rms, deel van de tijd met signaal, verschil tussen links en rechts.
  const W = Math.round(SR * 0.05);
  let peak = 0, sq = 0, side = 0, active = 0, wins = 0, bad = 0;
  for (let i = 0; i < r.left.length; i += W) {
    let s = 0; const end = Math.min(r.left.length, i + W);
    for (let k = i; k < end; k++) {
      const a = r.left[k]!, b = r.right[k]!;
      if (!Number.isFinite(a) || !Number.isFinite(b)) { bad++; continue; }
      peak = Math.max(peak, Math.abs(a), Math.abs(b)); s += a * a + b * b; side += ((a - b) / 2) ** 2;
    }
    sq += s; wins++; if (Math.sqrt(s / (2 * (end - i))) > 0.003) active++;
  }
  const row = {
    slug, title: e.title, from: e.from, tags: e.tags, description: e.description, seconds: +r.seconds.toFixed(1),
    peakDb: db(peak), rmsDb: db(Math.sqrt(sq / (2 * r.left.length))), sideDb: db(Math.sqrt(side / r.left.length)),
    activePct: Math.round(100 * active / wins), bad, notes: events.filter((x) => x.status === 0x90).length,
    check: lp.findings, warnings: r.warnings, assets: r.assets,
  };
  report.push(row);
  console.log(`${e.title.padEnd(30)} ${String(row.seconds).padStart(5)} s  piek ${String(row.peakDb).padStart(6)}  rms ${String(row.rmsDb).padStart(6)}  l/r ${String(row.sideDb).padStart(6)}  actief ${String(row.activePct).padStart(3)}%`
    + (row.check.length ? `  controle: ${row.check.join(' | ')}` : '') + (row.warnings.length ? `  let op: ${row.warnings.join(' | ')}` : '') + (bad ? '  NaN!' : ''));
}
fs.writeFileSync(path.join(outDir, 'index.json'), JSON.stringify(report, null, 1));
