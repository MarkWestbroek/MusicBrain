// Drumstel: een drumstel als samplerbank op de General MIDI-noten, akoestisch
// (bank 31) of elektronisch (bank 32: CR-8000, 35: CR-78, 36: VL-1), en
// wereldpercussie (banken 33 en 34). Dezelfde opbouw dient voor de gitaar
// (bank 37), de bas (bank 38) en de blazers (banken 39 tot 42).
// MidiIn → SAMPLER (acht stem-cellen als PolyGroup, bank 31) → OUT (stereo).
//
// De bank is de MuldjordKit (Lars Muldjord, FreePats-versie, CC BY 4.0),
// omgezet met tools/mmb-wasm/muldjord-to-mmbs.mjs: aanslaglagen per trommel,
// elke klap speelt helemaal uit (one-shot).
//
// De elektronische bank zijn de veertien stemmen van onze eigen CR-8000
// (tp_mmb_cr8000), los aangeslagen zonder en met accent
// (tools/mmb-wasm/cr8000-to-mmbs.mjs).

import { seedInternals } from './seedModules';
import { uid } from './store';
import type { ModularProject, ModuleInstance, Patch, PatchConnection, Rack, RackSlot } from './types';

/** Bank-knop van de sampler voor het drumstel (editor/scripts/bank-index.mjs). */
export const DRUMKIT_BANK = 31;
/** Bank-knop voor het elektronische drumstel. */
export const EKIT_BANK = 32;

interface KitText { bank: number; rack: string; name: string; description: string; /** STRUM (slagmotor) tussen MIDI-IN en de sampler. */ strum?: boolean }
const ACOUSTIC: KitText = {
  bank: DRUMKIT_BANK, rack: 'Drumstel', name: 'Drumstel (MuldjordKit)',
  description: 'Een akoestisch drumstel op de General MIDI-noten: basdrum 35/36, snare 38/40 (37 = gedempte slag), hihat 42 dicht, 44 pedaal, 46 open, toms 41/43, 45/47, 48 en 50, crash 49/57, china 52, ride 51/59 en de bel op 53. '
    + 'Elke trommel heeft drie tot acht aanslaglagen: zacht spelen geeft een ander sample, niet alleen een zachter. Acht klappen tegelijk; een nieuwe klap neemt de oudste stem. '
    + 'Samples: MuldjordKit van Lars Muldjord (FreePats-versie), CC BY 4.0.',
};
const ELECTRONIC: KitText = {
  bank: EKIT_BANK, rack: 'Elektronisch drumstel', name: 'Elektronisch drumstel (CR-8000)',
  description: 'De veertien stemmen van de CR-8000 op de General MIDI-noten: basdrum 35/36, rimshot 37, snare 38/40, handclap 39, toms 41/43/45 (laag) en 47/48/50 (hoog), hihat 42/44 dicht en 46 open, bekken 49/51/57, koebel 56, conga 62/63/64 en claves 75. '
    + 'Twee aanslaglagen: vanaf velocity 96 klinkt de slag met accent. Dicht dempt open. Acht klappen tegelijk. '
    + 'De samples komen uit de eigen CR-8000-module; wie aan de klank wil draaien neemt die module zelf.',
};
/** Bank-knoppen voor de wereldpercussie (tools/mmb-wasm/world-to-mmbs.mjs). */
export const WORLD_PERC_BANK = 33;
export const WORLD_HAND_BANK = 34;
const WORLD_PERC: KitText = {
  bank: WORLD_PERC_BANK, rack: 'Wereldpercussie', name: 'Wereldpercussie',
  description: 'Latijnse en kleine percussie op de General MIDI-noten: handklap 39, tamboerijn 54, koebel 56, vibraslap 58, bongo 60/61, quinto 62 gedempt en 63 open, tumba 64, agogo 67/68, cabasa 69, maracas 70, guiro 73/74, claves 75, houtblok 76/77, shaker 82 en castagnetten 85. '
    + 'Vanaf noot 86 de rest: conga open en gedempt, gedempte tumba en bongo, meer koebellen, tamboerijn schudden, maracas terug, cabasa wrijven, shakers, snelle guiro, tweede claves, klappende groep en vingerbekkens (tot 104). '
    + 'Trommels en bellen hebben twee tot vier aanslaglagen; waar er meerdere opnames zijn wisselen die af. '
    + 'Samples: Versilian Community Sample Library en FreePats World Percussion, beide CC0.',
};
const WORLD_HAND: KitText = {
  bank: WORLD_HAND_BANK, rack: 'Handtrommels', name: 'Handtrommels',
  description: 'Handtrommels van overal: darbuka 36 tot 40 (vijf slagen) en 41 doom, 42 tak, 43 pa; lijsttrommel groot 44 tot 46 en klein 47 tot 49 (open, gedempt, hand); cajon 50 tot 52; bobobo uit Ghana 53 tot 61 (bas, tenor en treble, groot en klein, elk twee slagen); spleettrommel 62/63; tabla 64 tot 83 (acht ghe-slagen, ke, dhec, re, na, tas, te, tun). '
    + 'De bobobo heeft vier aanslaglagen met drie opnames per laag, de andere trommels twee of drie lagen; de tabla heeft er geen. '
    + 'Samples: Versilian Community Sample Library, Karoryfer Gogodze Phu Vol I, FreePats World Percussion en de tabla uit Sonic Pi, alle CC0.',
};
/** Bank-knoppen voor de CR-78 en de VL-1 (tools/mmb-wasm/drumbox-to-mmbs.mjs). */
export const CR78_KIT_BANK = 35;
export const VL1_KIT_BANK = 36;
const CR78_KIT: KitText = {
  bank: CR78_KIT_BANK, rack: 'Drumstel CR-78', name: 'Drumstel CR-78',
  description: 'De klanken van de CR-78 op de General MIDI-noten: basdrum 35/36, rimshot 37, snare 38 en 40 (helderder), hihat 42/44 en 46 open, bekken 49/57 en 51 kort, tamboerijn 54, koebel 56, bongo 60/61, conga 62 gedempt, 63 hoog en 64 laag, maracas 70, guiro 73 kort en 74 lang, claves 75. '
    + 'Vanaf velocity 96 klinkt een slag met accent: harder en met meer toonbuiging. De dichte hihat dempt de open. Toms heeft de CR-78 niet. '
    + 'De samples komen uit de eigen CR-78-module; wie aan Tone en Decay wil draaien neemt die module zelf.',
};
const VL1_KIT: KitText = {
  bank: VL1_KIT_BANK, rack: 'Drumstel VL-1', name: 'Drumstel VL-1',
  description: 'De drie klanken van de ritmebox van de Casio VL-1 op de General MIDI-noten: Po (de lage piep) op 35/36, Sha (de ruis) op 38/40 en Pi (de hoge piep) op 37, 42, 44 en 46. '
    + 'De chip kent geen accent; de aanslag regelt alleen het volume. De samples komen uit de eigen VL-RHYTHM-module.',
};
/** Bank-knoppen voor de funkgitaar en de basgitaar (tools/mmb-wasm/guitar-to-mmbs.mjs). */
export const FUNK_GUITAR_BANK = 37;
export const BASS_GUITAR_BANK = 38;
const FUNK_GUITAR: KitText = {
  bank: FUNK_GUITAR_BANK, rack: 'Funkgitaar', name: 'Funkgitaar', strum: true,
  description: 'Een elektrische gitaar (Gretsch) met vier speelwijzen op aanslag: zacht (tot velocity 39) is de dode tik, midden (40 tot 89) een gedempte korte noot, hard (vanaf 90) klinkt de noot door tot je loslaat. '
    + 'Zo speel je een funkslag met één hand: akkoord hoog op het klavier, zachte tikken ertussen, loslaten dempt af. Bereik E2 tot D6 (noten 40 tot 86), acht stemmen. '
    + 'STRUM maakt van elk akkoord een slag: om en om neer en op, de noten een paar milliseconden na elkaar; de opslag raakt alleen de bovenste snaren. Zet Spread op 0 voor strakke akkoorden. '
    + 'Samples: Black And Green Guitars van Karoryfer Samples, CC0. De dode tik is uit de gedempte opname gemaakt (alleen de inzet).',
};
const BASS_GUITAR: KitText = {
  bank: BASS_GUITAR_BANK, rack: 'Basgitaar', name: 'Basgitaar',
  description: 'Een elektrische basgitaar, vijf snaren: lage B (noot 23) tot D4 (noot 62). Zacht (tot velocity 35) is een dode noot, daarboven geplukt in twee aanslaglagen (vanaf 96 de harde); loslaten dempt de snaar af. '
    + 'Elke laag heeft twee opnames die afwisselen. Samples: Black And Blue Basses van Karoryfer Samples, CC0.',
};
/** Bank-knoppen voor de blazers (tools/mmb-wasm/winds-to-mmbs.mjs). */
export const TRUMPET_BANK = 39;
export const ALTO_SAX_BANK = 40;
export const TROMBONE_BANK = 41;
export const HORN_SECTION_BANK = 42;
const STAB = 'De speelwijze hangt aan de aanslag: tot velocity 103 een aangehouden noot die afdempt als je loslaat, vanaf 104 een korte stoot die uitspeelt. ';
const TRUMPET: KitText = {
  bank: TRUMPET_BANK, rack: 'Trompet', name: 'Trompet',
  description: 'Een echte trompet, F3 tot C6 (noten 53 tot 84). ' + STAB
    + 'De aangehouden noot heeft twee sterktes van de opname (zacht geblazen tot 69, hard vanaf 70), de stoot ook (vanaf 116 de harde), met twee opnames die afwisselen. Een aangehouden noot duurt hooguit vijf seconden. '
    + 'Samples: VSCO 2 Community Edition van Versilian Studios, CC0.',
};
const ALTO_SAX: KitText = {
  bank: ALTO_SAX_BANK, rack: 'Altsax', name: 'Altsax',
  description: 'Een echte altsaxofoon, Db3 tot Ab5 (noten 49 tot 80). ' + STAB
    + 'Zacht geblazen tot 69, hard vanaf 70 (twee opnames die afwisselen). De stoot is de inzet van de harde noot; de bron heeft geen staccato-opnames. Een aangehouden noot duurt hooguit vijf seconden. '
    + 'Samples: Weresax van Karoryfer Samples, CC0.',
};
const TROMBONE: KitText = {
  bank: TROMBONE_BANK, rack: 'Trombone', name: 'Trombone',
  description: 'Een echte tenortrombone, Bb1 tot F4 (noten 34 tot 65). ' + STAB
    + 'De aangehouden noot heeft drie sterktes van de opname (tot 49, 50 tot 84, vanaf 85), de stoot twee (vanaf 116 de harde), met twee opnames die afwisselen. '
    + 'Falls staan drie octaven boven de noot waar ze op beginnen: toetsen 79 tot 101 geven een fall vanaf G2 tot F4. '
    + 'Samples: VSCO 2 Community Edition van Versilian Studios, CC0.',
};
const HORN_SECTION: KitText = {
  bank: HORN_SECTION_BANK, rack: 'Blazerssectie', name: 'Blazerssectie',
  description: 'Trompet, altsax en trombone samen onder één toets: trompet en sax op de gespeelde noot, de trombone een octaaf lager. Bereik F3 tot Bb5 (noten 52 tot 82). ' + STAB
    + 'Zacht geblazen tot 69, hard vanaf 70; de stoot heeft twee opnames die afwisselen. De trompet staat iets links, de trombone iets rechts. '
    + 'De bank is vooraf gemengd uit de banken 39, 40 en 41; wie de drie los wil regelen neemt drie samplers met die banken. '
    + 'Samples: VSCO 2 Community Edition (Versilian Studios) en Weresax (Karoryfer Samples), beide CC0.',
};
/** Bank-knoppen voor de houtblazers, hoorn en tuba (tools/mmb-wasm/woodwinds-to-mmbs.mjs). */
export const FLUTE_BANK = 43;
export const CLARINET_BANK = 44;
export const OBOE_BANK = 45;
export const BASSOON_BANK = 46;
export const FRENCH_HORN_BANK = 47;
export const TUBA_BANK = 48;
const VSCO = 'Een aangehouden noot duurt hooguit vijf seconden. Samples: VSCO 2 Community Edition van Versilian Studios, CC0.';
const FLUTE: KitText = {
  bank: FLUTE_BANK, rack: 'Fluit', name: 'Fluit',
  description: 'Een echte dwarsfluit, C4 tot C7 (noten 60 tot 96). ' + STAB
    + 'Zacht (tot 69) is zonder vibrato, hard (vanaf 70) met. De stoot heeft twee sterktes (vanaf 116 de harde), met twee opnames die afwisselen; onder G4 is hij de inzet van een aangehouden noot. De laagste noten zijn zacht opgenomen en hebben hoorbaar adem. '
    + VSCO,
};
const CLARINET: KitText = {
  bank: CLARINET_BANK, rack: 'Klarinet', name: 'Klarinet',
  description: 'Een echte klarinet, D3 tot F6 (noten 50 tot 89). ' + STAB
    + 'De aangehouden noot heeft drie sterktes van de opname (tot 49, 50 tot 84, vanaf 85), de stoot twee (vanaf 116 de harde), met twee opnames die afwisselen. '
    + VSCO,
};
const OBOE: KitText = {
  bank: OBOE_BANK, rack: 'Hobo', name: 'Hobo',
  description: 'Een echte hobo, Bb3 tot F6 (noten 58 tot 89). ' + STAB
    + 'Zacht (tot 69) is zonder vibrato, hard (vanaf 70) met. De stoot heeft twee sterktes (vanaf 116 de harde), met twee opnames die afwisselen. '
    + VSCO,
};
const BASSOON: KitText = {
  bank: BASSOON_BANK, rack: 'Fagot', name: 'Fagot',
  description: 'Een echte fagot, Bb1 tot Eb5 (noten 34 tot 75). ' + STAB
    + 'Zacht geblazen tot 69, hard vanaf 70; de stoot ook in twee sterktes (vanaf 116 de harde), met twee opnames die afwisselen. '
    + VSCO,
};
const FRENCH_HORN: KitText = {
  bank: FRENCH_HORN_BANK, rack: 'Hoorn', name: 'Hoorn',
  description: 'Een echte hoorn, A1 tot F5 (noten 33 tot 77). ' + STAB
    + 'De aangehouden noot heeft drie sterktes van de opname (tot 49, 50 tot 84, vanaf 85), de stoot twee (vanaf 116 de harde), met twee opnames die afwisselen. Tussen C4 en D5 heeft de bron geen open opnames: daar is een noot tot zeven halve tonen verschoven. '
    + VSCO,
};
const TUBA: KitText = {
  bank: TUBA_BANK, rack: 'Tuba', name: 'Tuba',
  description: 'Een echte tuba, F1 tot D4 (noten 29 tot 62). ' + STAB
    + 'Zacht geblazen tot 69, hard vanaf 70; de stoot ook in twee sterktes (vanaf 116 de harde), met drie of vier opnames die afwisselen. '
    + VSCO,
};

/** Bank-knoppen voor de strijkers en het klavecimbel (tools/mmb-wasm/strings-to-mmbs.mjs). */
export const VIOLINS_BANK = 49;
export const VIOLAS_BANK = 50;
export const CELLI_BANK = 51;
export const DOUBLE_BASS_BANK = 52;
export const STRING_SECTION_BANK = 53;
export const SOLO_VIOLIN_BANK = 54;
export const HARPSICHORD_BANK = 55;
const BOW = 'De speelwijze hangt aan de aanslag: tot velocity 69 zacht gestreken, tot 103 hard gestreken, vanaf 104 een korte streek (spiccato) die uitspeelt, met twee opnames die afwisselen. '
  + 'Een gestreken noot klinkt door zolang je de toets vasthoudt. ';
const VIOLINS: KitText = {
  bank: VIOLINS_BANK, rack: 'Violen', name: 'Violen',
  description: 'Een echte groep violen, F#3 tot G6 (noten 54 tot 91). ' + BOW + 'De korte streek heeft twee sterktes (vanaf 116 de harde). ' + VSCO,
};
const VIOLAS: KitText = {
  bank: VIOLAS_BANK, rack: 'Altviolen', name: 'Altviolen',
  description: 'Een echte groep altviolen, B2 tot F6 (noten 47 tot 89). ' + BOW + 'De korte streek heeft twee sterktes (vanaf 116 de harde). ' + VSCO,
};
const CELLI: KitText = {
  bank: CELLI_BANK, rack: 'Celli', name: 'Celli',
  description: 'Een echte groep celli, B1 tot A5 (noten 35 tot 81). ' + BOW + 'De korte streek heeft twee sterktes (vanaf 116 de harde). ' + VSCO,
};
const DOUBLE_BASS: KitText = {
  bank: DOUBLE_BASS_BANK, rack: 'Contrabas', name: 'Contrabas',
  description: 'Een echte contrabas, gestreken, Eb1 tot Eb4 (noten 27 tot 63). ' + BOW + 'Tot E2 (40) heeft de korte streek twee sterktes (vanaf 116 de harde), daarboven één. ' + VSCO,
};
const STRING_SECTION: KitText = {
  bank: STRING_SECTION_BANK, rack: 'Strijkersgroep', name: 'Strijkersgroep',
  description: 'De hele strijkersgroep over het klavier, in stereo, Eb1 tot G6 (noten 27 tot 91): onderaan contrabas en celli, in het midden celli en altviolen, daarboven de violen. Elke toets speelt de instrumenten die die noot hebben, op de gespeelde hoogte; de violen zitten links, de celli en de bas rechts. ' + BOW + VSCO,
};
const SOLO_VIOLIN: KitText = {
  bank: SOLO_VIOLIN_BANK, rack: 'Soloviool', name: 'Soloviool',
  description: 'Eén echte viool met vibrato, F#3 tot Eb7 (noten 54 tot 99). ' + BOW + 'De korte streek heeft twee sterktes (vanaf 116 de harde). ' + VSCO,
};
const HARPSICHORD: KitText = {
  bank: HARPSICHORD_BANK, rack: 'Klavecimbel', name: 'Klavecimbel',
  description: 'Een echt klavecimbel naar Vlaams model, E1 tot E6 (noten 28 tot 88). Een klavecimbel kent geen hard en zacht, dus de aanslag kiest het register: tot velocity 103 het achtvoets alleen, vanaf 104 met het viervoets (een octaaf hoger) erbij, voller en helderder. Loslaten dempt de snaar; het tikje van de terugvallende toets zit er niet in. '
    + 'Samples: Versilian Community Sample Library (VCSL), CC0.',
};

export const seedTrumpetPatch = (project: ModularProject): ModularProject => seedKit(project, TRUMPET);
export const seedAltoSaxPatch = (project: ModularProject): ModularProject => seedKit(project, ALTO_SAX);
export const seedTrombonePatch = (project: ModularProject): ModularProject => seedKit(project, TROMBONE);
export const seedHornSectionPatch = (project: ModularProject): ModularProject => seedKit(project, HORN_SECTION);
export const seedFlutePatch = (project: ModularProject): ModularProject => seedKit(project, FLUTE);
export const seedClarinetPatch = (project: ModularProject): ModularProject => seedKit(project, CLARINET);
export const seedOboePatch = (project: ModularProject): ModularProject => seedKit(project, OBOE);
export const seedBassoonPatch = (project: ModularProject): ModularProject => seedKit(project, BASSOON);
export const seedFrenchHornPatch = (project: ModularProject): ModularProject => seedKit(project, FRENCH_HORN);
export const seedTubaPatch = (project: ModularProject): ModularProject => seedKit(project, TUBA);
export const seedViolinsPatch = (project: ModularProject): ModularProject => seedKit(project, VIOLINS);
export const seedViolasPatch = (project: ModularProject): ModularProject => seedKit(project, VIOLAS);
export const seedCelliPatch = (project: ModularProject): ModularProject => seedKit(project, CELLI);
export const seedDoubleBassPatch = (project: ModularProject): ModularProject => seedKit(project, DOUBLE_BASS);
export const seedStringSectionPatch = (project: ModularProject): ModularProject => seedKit(project, STRING_SECTION);
export const seedSoloViolinPatch = (project: ModularProject): ModularProject => seedKit(project, SOLO_VIOLIN);
export const seedHarpsichordPatch = (project: ModularProject): ModularProject => seedKit(project, HARPSICHORD);
export const seedFunkGuitarPatch = (project: ModularProject): ModularProject => seedKit(project, FUNK_GUITAR);
export const seedBassGuitarPatch = (project: ModularProject): ModularProject => seedKit(project, BASS_GUITAR);
export const seedDrumKitPatch = (project: ModularProject): ModularProject => seedKit(project, ACOUSTIC);
export const seedElectronicKitPatch = (project: ModularProject): ModularProject => seedKit(project, ELECTRONIC);
export const seedCr78KitPatch = (project: ModularProject): ModularProject => seedKit(project, CR78_KIT);
export const seedVl1KitPatch = (project: ModularProject): ModularProject => seedKit(project, VL1_KIT);
export const seedWorldPercussionPatch = (project: ModularProject): ModularProject => seedKit(project, WORLD_PERC);
export const seedHandDrumsPatch = (project: ModularProject): ModularProject => seedKit(project, WORLD_HAND);

function seedKit(project: ModularProject, kit: KitText): ModularProject {
  const p = seedInternals(project);
  const fresh = (tid: string): ModuleInstance => {
    const proto = p.modules.find((m) => m.typeId === tid)!;
    return { ...proto, id: uid('mod'), internal: false, visual: proto.visual };
  };
  const mi = fresh('tp_mmb_midiin');
  const smp = fresh('tp_mmb_sampler');
  const strum = kit.strum ? fresh('tp_mmb_strum') : null;
  const out = fresh('tp_mmb_out');
  const N = 8;

  let offset = 0;
  const slot = (m: ModuleInstance): RackSlot => {
    const s: RackSlot = { id: uid('slot'), moduleId: m.id, row: 0, hpOffset: offset };
    offset += m.visual.hpWidth;
    return s;
  };
  const rack: Rack = {
    id: uid('rack'), name: kit.rack,
    description: `MidiIn → ${strum ? 'STRUM → ' : ''}SAMPLER (acht stem-cellen als PolyGroup, bank ${kit.bank}) → OUT (stereo).`,
    rows: 1, hpPerRow: 64,
    slots: [slot(mi), ...(strum ? [slot(strum)] : []), slot(smp), slot(out)],
    kind: 'physical',
    polyGroups: [
      ...(strum ? [{
        id: uid('poly'), label: 'STRUM', voiceCount: N,
        members: Array.from({ length: N }, (_, i) => ({ kind: 'cell' as const, moduleId: strum.id, cellGroupId: 'voice', cellIndex: i })),
      }] : []),
      {
        id: uid('poly'), label: 'SAMPLER', voiceCount: N,
        members: Array.from({ length: N }, (_, i) => ({ kind: 'cell' as const, moduleId: smp.id, cellGroupId: 'voice', cellIndex: i })),
      },
    ],
  };
  rack.hpPerRow = Math.max(64, offset + 4);

  const c = (fm: ModuleInstance, fp: string, tm: ModuleInstance, tp: string): PatchConnection => ({
    id: uid('conn'), from: { moduleId: fm.id, portId: fp }, to: { moduleId: tm.id, portId: tp },
  });
  const patch: Patch = {
    id: uid('patch'), name: kit.name,
    description: kit.description,
    voiceCount: N,
    rackIds: [rack.id],
    connections: [
      c(mi, 'pitch', smp, 'voct_1'),
      ...(strum ? [
        c(mi, 'pitch', strum, 'voct_1'), c(mi, 'gate', strum, 'gate_1'), c(mi, 'vel', strum, 'vel_1'),
        c(strum, 'gout_1', smp, 'gate_1'), c(strum, 'vout_1', smp, 'vel_1'),
      ] : [c(mi, 'gate', smp, 'gate_1'), c(mi, 'vel', smp, 'vel_1')]),
      c(smp, 'out_l', out, 'l'),
      c(smp, 'out_r', out, 'r'),
    ],
    controlState: {
      [mi.id]: { channel: 0, voiceCount: N, steal: 0 },
      [smp.id]: { bank: kit.bank, level: 0.8 },
      ...(strum ? { [strum.id]: { spread: 6, dir: 2, up: 4, upvel: 0.8 } } : {}),
      [out.id]: { level: 0.85 },
    },
    envelopes: [], lfos: [],
  };

  return {
    ...p,
    racks: [...p.racks, rack],
    modules: [...p.modules, mi, ...(strum ? [strum] : []), smp, out],
    patches: [...p.patches, patch],
    activeRackId: rack.id,
    activePatchId: patch.id,
  };
}
