// Uitleg per module en per knop, voor de help in de speelmodus (ⓘ Uitleg boven het
// front, lang drukken op een knop) — doc/plans/help-en-instrumenttour.md.
//
// Los van de moduledefinities (seedModules.ts): een project bewaart zijn
// eigen kopie van de moduletypen, dus tekst die daarin stond zou in bestaande
// projecten ontbreken. Hier staat hij één keer, voor iedereen. Nederlands en
// Engels (UK) per regel. De module-uitleg ("notes" in de definitie) blijft de
// lange versie; dit is de korte, voor spelers.
//
// moduleHelp.test.ts eist een regel voor elke knop op de fronts van de
// standaardset.

import { getLang } from '../i18n';

type Text = readonly [nl: string, en: string];
export interface ModuleHelp { about: Text; controls: Readonly<Record<string, Text>> }

export const MODULE_HELP: Readonly<Record<string, ModuleHelp>> = {
  tp_mmb_epiano: {
    about: ['Elektrische piano als model van tine (Rhodes) of tong (Wurlitzer) en pickup, zonder samples. Zacht en hard spelen klinkt echt anders.',
            'An electric piano modelled from tine (Rhodes) or reed (Wurlitzer) and pickup, no samples. Soft and hard playing really sound different.'],
    controls: {
      type: ['Tine = Rhodes-kant, rond en glazig; Reed = Wurlitzer-kant, holler en nasaler.', 'Tine = the Rhodes side, round and glassy; Reed = the Wurlitzer side, hollower and more nasal.'],
      timbre: ['Waar de tine voor de pickup staat: laag = dun en glazig (veel octaaf), hoger = vol en rond.', 'Where the tine sits in front of the pickup: low = thin and glassy (lots of octave), higher = full and round.'],
      bell: ['De tik in de aanslag: een hoge, snel wegstervende boventoon.', 'The ping in the attack: a high overtone that dies away quickly.'],
      tremolo: ['Hoe sterk het geluid tussen links en rechts wiegt.', 'How strongly the sound sways between left and right.'],
      trem_rate: ['Hoe snel de tremolo wiegt.', 'How fast the tremolo sways.'],
      drive: ['Hoe dicht de tine bij de pickup staat: meer = rauwer, grommend bij hard spelen.', 'How close the tine is to the pickup: more = barking when you play hard.'],
      decay: ['Hoe lang een noot uitklinkt (hoge noten korter, zoals echt).', 'How long a note rings on (higher notes shorter, as on the real thing).'],
    },
  },
  tp_mmb_elements: {
    about: ['Modale synthese zoals Mutable Elements: een exciter (strijken, blazen, aanslaan) laat een resonator klinken.',
            'Modal synthesis as on Mutable Elements: an exciter (bow, blow, strike) sets a resonator ringing.'],
    controls: {
      bow: ['Hoeveel strijkstok: een aanhoudende, ruwe aanzet.', 'How much bow: a sustained, scratchy excitation.'],
      blow: ['Hoeveel blazen: lucht en ruis door de resonator.', 'How much breath: air and noise through the resonator.'],
      strike: ['Hoeveel aanslag: een tik of klap.', 'How much strike: a tap or a hit.'],
      envelope: ['Contour: de vorm van de aanzet, van kort en percussief tot lang aanzwellend.', 'Contour: the shape of the excitation, from short and percussive to a long swell.'],
      blow_meta: ['Flow: het karakter van het blazen, van zacht briesje tot turbulent.', 'Flow: the character of the breath, from a soft breeze to turbulent.'],
      strike_meta: ['Mallet: waarmee je aanslaat, van zachte hamer tot harde stok en sample-achtige tikken.', 'Mallet: what you strike with, from a soft mallet to a hard stick and sampled clicks.'],
      bow_timbre: ['Klankkleur van de strijkstok: donker tot helder.', 'Tone of the bow: dark to bright.'],
      blow_timbre: ['Klankkleur van het blazen: donker tot helder.', 'Tone of the breath: dark to bright.'],
      strike_timbre: ['Klankkleur van de aanslag: dof tot helder.', 'Tone of the strike: dull to bright.'],
      geometry: ['Vorm van de resonator: van snaar via plaat en buis naar klok.', 'Shape of the resonator: from string via plate and tube to bell.'],
      brightness: ['Hoeveel hoge boventonen de resonator laat klinken.', 'How many high overtones the resonator lets ring.'],
      damping: ['Hoe snel de klank uitsterft.', 'How quickly the sound dies away.'],
      position: ['Waar je aanslaat of strijkt: midden geeft een hollere klank.', 'Where you strike or bow: the middle sounds hollower.'],
      space: ['Stereobreedte en galm.', 'Stereo width and reverb.'],
    },
  },
  tp_mmb_vcswitch: {
    about: ['Schakelaar: Sel kiest A of B, voor twee kanalen tegelijk.', 'Switch: Sel picks A or B, for two channels at once.'],
    controls: {
      glide: ['Hoe snel hij van A naar B gaat: 0 = hard, een paar ms = zonder tik.', 'How fast it moves from A to B: 0 = hard, a few ms = without a click.'],
      mode: ['Gate: Sel boven de helft kiest B. Fade: Sel mengt traploos.', 'Gate: Sel above half picks B. Fade: Sel blends smoothly.'],
      manual: ['Kies B met de hand.', 'Pick B by hand.'],
    },
  },
  tp_mmb_midiin: {
    about: ['De ingang voor je keyboard: zet toetsen, aanslag en wieltjes om in stuurspanning voor de stemmen.', 'The input for your keyboard: turns keys, velocity and wheels into control voltage for the voices.'],
    controls: {
      velcurve: ['Aanslagcurve. Zacht: licht spelen klinkt al vol. Norm: zoals je speelt. Hard: vol vraagt een flinke aanslag. Vast: altijd even hard.',
                 'Velocity curve. Soft: a light touch already sounds full. Norm: as you play. Hard: full needs a firm touch. Fixed: always the same.'],
    },
  },
  tp_mmb_out: {
    about: ['De uitgang: wat hier binnenkomt hoor je.', 'The output: whatever arrives here is what you hear.'],
    controls: { level: ['Het eindvolume.', 'The final volume.'] },
  },
  tp_mmb_organ: {
    about: ['Tonewheel-orgel met negen trekstangen: 91 toonwielen draaien altijd, een toets tapt er negen af.', 'A tonewheel organ with nine drawbars: 91 tonewheels always spin, a key taps nine of them.'],
    controls: {
      d16: ['Trekstang 16′: een octaaf onder de noot (de sub).', 'Drawbar 16′: an octave below the note (the sub).'],
      d513: ['Trekstang 5⅓′: een kwint boven de 16′.', 'Drawbar 5⅓′: a fifth above the 16′.'],
      d8: ['Trekstang 8′: de grondtoon.', 'Drawbar 8′: the fundamental.'],
      d4: ['Trekstang 4′: een octaaf hoger.', 'Drawbar 4′: an octave up.'],
      d223: ['Trekstang 2⅔′: octaaf plus kwint.', 'Drawbar 2⅔′: an octave and a fifth up.'],
      d2: ['Trekstang 2′: twee octaven hoger.', 'Drawbar 2′: two octaves up.'],
      d135: ['Trekstang 1⅗′: twee octaven plus een terts.', 'Drawbar 1⅗′: two octaves and a third up.'],
      d113: ['Trekstang 1⅓′: twee octaven plus een kwint.', 'Drawbar 1⅓′: two octaves and a fifth up.'],
      d1: ['Trekstang 1′: drie octaven hoger, het fluitje bovenin.', 'Drawbar 1′: three octaves up, the whistle on top.'],
      perc: ['Percussie: een tik op de 2e of 3e harmonische, alleen op de eerste noot van een legato-reeks.', 'Percussion: a click on the 2nd or 3rd harmonic, only on the first note of a legato run.'],
      vib: ['Scanner-vibrato (V1–V3) of chorus (C1–C3, met het droge geluid erbij).', 'Scanner vibrato (V1–V3) or chorus (C1–C3, mixed with the dry sound).'],
      click: ['De key click: de tik van een toets die midden in de golf sluit.', 'The key click: the tick of a key closing in the middle of the wave.'],
    },
  },
  tp_mmb_rotary: {
    about: ['Draaiende luidspreker (Leslie): hoorn en trommel draaien elk in hun eigen tempo.', 'A rotating speaker (Leslie): horn and drum each spin at their own speed.'],
    controls: {
      speed: ['Langzaam of snel; bij het omschakelen hoor je hoorn en trommel opwinden of uitlopen.', 'Slow or fast; when switching you hear horn and drum speed up or slow down.'],
      drive: ['De buizenvoorversterker: meer = warmer en vuiler.', 'The valve preamp: more = warmer and dirtier.'],
    },
  },
  tp_mmb_dx7: {
    about: ['Yamaha DX7: zes-operator-FM met de fabrieksklanken.', 'Yamaha DX7: six-operator FM with the factory sounds.'],
    controls: {
      bank: ['Kiest een van de fabrieksbanken (1A–4B), of USR voor je eigen .syx.', 'Picks one of the factory banks (1A–4B), or USR for your own .syx.'],
      program: ['De klank in de bank (0–31); het display toont de naam.', 'The sound within the bank (0–31); the display shows its name.'],
    },
  },
  tp_mmb_vibe: {
    about: ['Univibe: vier fasetrappen rond één lampje, een scheve, ademende zweving.', 'Uni-Vibe: four phase stages around one lamp, a lopsided, breathing sweep.'],
    controls: {
      speed: ['Hoe snel het lampje knippert.', 'How fast the lamp pulses.'],
      intensity: ['Hoe diep de zweving gaat.', 'How deep the sweep goes.'],
      mode: ['Chorus = droog + nat (het klassieke geluid), Vibrato = alleen nat, Light = zuivere vibrato.', 'Chorus = dry + wet (the classic sound), Vibrato = wet only, Light = clean vibrato.'],
    },
  },
  tp_mmb_tapestrip: {
    about: ['De mechaniek van een Mellotron: per toets een bandje van acht seconden, met wow, flutter en slijtage.', 'The mechanics of a Mellotron: an eight-second tape per key, with wow, flutter and wear.'],
    controls: {
      bank: ['Welke samplebank er op de bandjes staat (fluit, strijkers …).', 'Which sample bank is on the tapes (flute, strings …).'],
      contact: ['Het drukkussen tegen de kop: de opkomst en het dipje in de toon bij het indrukken.', 'The pressure pad against the head: the rise and the little pitch dip when you press.'],
      wow: ['Langzame schommeling in de toonhoogte.', 'Slow wobble in pitch.'],
      flutter: ['Snelle trilling in de toonhoogte.', 'Fast flutter in pitch.'],
      wear: ['Slijtage: bandruis, minder hoog, wat verzadiging.', 'Wear: tape hiss, less treble, some saturation.'],
      motor: ['Hoe ver de motor zakt als je veel toetsen tegelijk speelt.', 'How much the motor slows when you hold many keys.'],
    },
  },
  tp_mmb_charvcf: {
    about: ['Drie filters die vervormen: Steiner krijst, Wasp is vuil, Polivoks schuurt.', 'Three filters that distort: Steiner screams, Wasp is dirty, Polivoks grinds.'],
    controls: {
      model: ['Kiest het filter; het display toont de naam.', 'Picks the filter; the display shows its name.'],
      cutoff: ['De helderheid: waar het filter afsnijdt.', 'The brightness: where the filter cuts off.'],
      res: ['Resonantie: hoog gaan Steiner en Polivoks zelf zingen.', 'Resonance: turned up, Steiner and Polivoks sing by themselves.'],
      mode: ['Laagdoorlaat, banddoorlaat of hoogdoorlaat.', 'Low-pass, band-pass or high-pass.'],
      drive: ['Stuurt het filter harder aan: meer vervorming.', 'Drives the filter harder: more distortion.'],
    },
  },
  tp_mmb_ladder: {
    about: ['Moog-stijl ladderfilter: 24 dB laagdoorlaat.', 'A Moog-style ladder filter: 24 dB low-pass.'],
    controls: {
      cutoff: ['De helderheid: tot waar het hoog doorkomt.', 'The brightness: how much treble gets through.'],
      q: ['Resonantie: een piek op de cutoff; hoog gaat hij zingen.', 'Resonance: a peak at the cutoff; turned up high it sings.'],
      drive: ['Hoe hard het filter wordt aangestuurd: meer = vetter en vervormd.', 'How hard the filter is driven: more = fatter and distorted.'],
      cv_amt: ['Hoe ver de filter-envelope het filter opent bij elke noot.', 'How far the filter envelope opens the filter on each note.'],
    },
  },
  tp_mmb_vcf: {
    about: ['Filter met keuze uit laag-, band- en hoogdoorlaat.', 'A filter with a choice of low-, band- and high-pass.'],
    controls: {
      cutoff: ['De helderheid: tot waar het hoog doorkomt.', 'The brightness: how much treble gets through.'],
      q: ['Resonantie: een piek op de cutoff; hoog gaat hij zingen.', 'Resonance: a peak at the cutoff; turned up high it sings.'],
      cv_amt: ['Hoe ver de filter-envelope het filter opent bij elke noot.', 'How far the filter envelope opens the filter on each note.'],
    },
  },
  tp_mmb_ahdsr: {
    about: ['Envelope: hoe een noot opkomt, blijft staan en uitklinkt.', 'Envelope: how a note rises, holds and dies away.'],
    controls: {
      attack: ['Aanzet: hoe snel de noot opkomt. Laag = een tik, hoog = zacht aanzwellen.', 'Attack: how fast the note rises. Low = a click, high = a soft swell.'],
      decay: ['Hoe snel hij na de piek zakt naar het sustainniveau.', 'How fast it falls from the peak to the sustain level.'],
      sustain: ['Het niveau zolang je de toets vasthoudt.', 'The level while you hold the key.'],
      release: ['Uitklinken: hoe lang de noot nog doorklinkt na het loslaten.', 'Release: how long the note rings on after you let go.'],
    },
  },
  tp_mmb_cvmath: {
    about: ['Rekent met besturingssignalen: optellen en versterken.', 'Does sums with control signals: adding and scaling.'],
    controls: {
      gain_a: ['Hoeveel van ingang A meetelt.', 'How much of input A counts.'],
      gain_b: ['Hoeveel van ingang B meetelt.', 'How much of input B counts.'],
      gain_c: ['Hoeveel van ingang C meetelt (hier vaak de druk of de LFO).', 'How much of input C counts (here often pressure or the LFO).'],
    },
  },
  tp_mmb_bbd_chorus: {
    about: ['Analoge chorus (emmertjesgeheugen): breder en warmer.', 'Analogue bucket-brigade chorus: wider and warmer.'],
    controls: { mix: ['Hoeveel chorus er bij het droge geluid komt.', 'How much chorus is mixed with the dry sound.'] },
  },
  tp_mmb_elements_reverb: {
    about: ['Plaatgalm (uit Mutable Instruments Elements).', 'Plate reverb (from Mutable Instruments Elements).'],
    controls: { amount: ['Hoeveel galm erbij komt. Het droge geluid blijft even luid: helemaal open is droog plus galm, niet alleen galm.', 'How much reverb is added. The dry sound stays at the same level: fully open is dry plus reverb, not reverb only.'] },
  },
  tp_mmb_synthex: {
    about: ['Naar de Elka Synthex: twee oscillatoren per stem door een vierpolig filter, met chorus.', 'After the Elka Synthex: two oscillators per voice through a four-pole filter, with chorus.'],
    controls: {
      freq: ['Filter: de helderheid.', 'Filter: the brightness.'],
      res: ['Filter: de resonantiepiek.', 'Filter: the resonance peak.'],
      env_amt: ['Hoeveel de filter-envelope het filter opent bij elke noot.', 'How much the filter envelope opens the filter on each note.'],
      aa: ['Aanzet van het volume: hoe snel een noot opkomt.', 'Volume attack: how fast a note comes in.'],
      ar: ['Uitklinken van het volume na loslaten.', 'Volume release after you let go.'],
      o2_detune: ['Oscillator 2 iets verstemd: zweving en breedte.', 'Oscillator 2 slightly detuned: beating and width.'],
      chorus: ['De stereochorus.', 'The stereo chorus.'],
    },
  },
  tp_mmb_vco: {
    about: ['Oscillator: de bron van de toon.', 'Oscillator: the source of the tone.'],
    controls: {
      wave: ['De golfvorm: sinus, driehoek, zaag of blok.', 'The waveform: sine, triangle, saw or square.'],
      fm_amt: ['Hoeveel de FM-ingang de toonhoogte moduleert (bij 1: een octaaf per eenheid).', 'How much the FM input moves the pitch (at 1: one octave per unit).'],
    },
  },
  tp_mmb_vca: {
    about: ['Versterker: regelt het volume.', 'Amplifier: controls the volume.'],
    controls: {
      gain: ['Het basisvolume; een envelope op CV telt erbij op.', 'The base volume; an envelope on CV adds on top.'],
      resp: ['Lin: recht evenredig. Exp: een exponentiële curve, zodat een envelope natuurlijk uitsterft.', 'Lin: in a straight line. Exp: an exponential curve, so an envelope fades naturally.'],
    },
  },
  tp_mmb_para_eq: {
    about: ['Parametrische EQ in mixerstijl.', 'A mixing-desk style parametric EQ.'],
    controls: {
      lf_gain: ['Het laag: harder of zachter.', 'The bass: up or down.'],
      lmf_gain: ['Het laag-midden: harder of zachter.', 'The low mids: up or down.'],
    },
  },
  tp_mmb_digital_echo: {
    about: ['Digitale echo van begin jaren tachtig: herhalingen met wat gruis.', 'An early-eighties digital echo: repeats with a bit of grit.'],
    controls: {
      time: ['De tijd tussen de herhalingen.', 'The time between repeats.'],
      feedback: ['Hoeveel herhalingen: hoger = langer.', 'How many repeats: higher = longer.'],
      mix: ['Hoeveel echo er bij het droge geluid komt.', 'How much echo is mixed with the dry sound.'],
      sync: ['Zet de tijd op een nootwaarde van het tempo; Off = de Time-knop.', 'Sets the time to a note value of the tempo; Off = the Time knob.'],
      tempo: ['Het tempo voor Sync; volgt het tempo van de patch.', 'The tempo for Sync; follows the patch tempo.'],
    },
  },
  tp_mmb_sid: {
    about: ['De geluidschip van de Commodore 64: drie stemmen en een filter.', 'The Commodore 64 sound chip: three voices and a filter.'],
    controls: {
      cutoff: ['Filter: de helderheid.', 'Filter: the brightness.'],
      res: ['Filter: de resonantie.', 'Filter: the resonance.'],
      pw: ['Pulsbreedte: van hol (smal) tot vol (vierkant).', 'Pulse width: from hollow (narrow) to full (square).'],
      attack: ['Hoe snel een noot opkomt (registerwaarde 0–15).', 'How fast a note comes in (register value 0–15).'],
      decay: ['Hoe snel hij daarna zakt (0–15).', 'How fast it then falls (0–15).'],
    },
  },
  tp_mmb_lfo: {
    about: ['Langzame oscillator voor beweging (vibrato, wah, zweving).', 'A slow oscillator for movement (vibrato, wah, sweep).'],
    controls: {
      rate: ['Hoe snel.', 'How fast.'],
      depth: ['Hoe diep.', 'How deep.'],
    },
  },
  tp_mmb_string: {
    about: ['Getokkelde snaar (Karplus-Strong).', 'A plucked string (Karplus-Strong).'],
    controls: { pluck: ['De aanslag: laag = dof, hoog = helder.', 'The pluck: low = dull, high = bright.'] },
  },
  tp_mmb_tube: {
    about: ['Buizenversterker: warme, asymmetrische vervorming die meeademt met je spel.', 'A valve amp: warm, asymmetric distortion that breathes with your playing.'],
    controls: {
      drive: ['Hoe hard de buizen worden aangestuurd.', 'How hard the valves are driven.'],
      stack: ['De toonregeling: Fender, Marshall of Vox.', 'The tone stack: Fender, Marshall or Vox.'],
      bass: ['Laag.', 'Bass.'],
      mid: ['Midden.', 'Middle.'],
      treble: ['Hoog.', 'Treble.'],
      presence: ['Presence: het allerhoogste, scherpte.', 'Presence: the very top, the bite.'],
    },
  },
  tp_mmb_rings: {
    about: ['Resonator (Mutable Instruments Rings): snaren, klokken en staven die je aanslaat.', 'A resonator (Mutable Instruments Rings): strings, bells and bars you strike.'],
    controls: {
      model: ['Het soort resonator: modaal (klok, marimba), meetrillende snaren, snaar …', 'The kind of resonator: modal (bell, marimba), sympathetic strings, string …'],
      structure: ['Hoe zuiver of vals de boventonen zijn, of hoe de snaren gekoppeld zijn.', 'How pure or inharmonic the overtones are, or how the strings are coupled.'],
      brightness: ['Helderheid.', 'Brightness.'],
      damping: ['Hoe snel hij uitsterft.', 'How quickly it dies away.'],
      position: ['Waar je hem aanslaat: midden = hol, rand = helder.', 'Where you strike it: middle = hollow, edge = bright.'],
      fm: ['Hoeveel de FM-ingang de toonhoogte verschuift: midden = uit, rechts omhoog, links omlaag.', 'How much the FM input shifts the pitch: centre = off, right up, left down.'],
    },
  },
  tp_mmb_shimmer: {
    about: ['Galm met een octaaf omhoog in de lus: een glinsterende wolk.', 'Reverb with an octave up in the loop: a shimmering cloud.'],
    controls: {
      shimmer: ['Hoeveel van het verschoven geluid terug de galm in gaat (0 = gewone galm).', 'How much of the shifted sound goes back into the reverb (0 = plain reverb).'],
      size: ['Hoe groot en lang de galm.', 'How big and long the reverb.'],
    },
  },
  tp_mmb_plaits: {
    about: ['Macro-oscillator (Mutable Instruments Plaits): 24 klankmodellen.', 'A macro oscillator (Mutable Instruments Plaits): 24 sound models.'],
    controls: {
      engine: ['Kiest het klankmodel; het display toont de naam.', 'Picks the sound model; the display shows its name.'],
      harmonics: ['Eerste macroknop: per model anders, vaak de boventonen.', 'First macro: different per model, often the overtones.'],
      timbre: ['Tweede macroknop: vaak de helderheid.', 'Second macro: often the brightness.'],
      morph: ['Derde macroknop: vaak de vorm of de mengverhouding.', 'Third macro: often the shape or the blend.'],
      decay: ['Hoe lang een aangeslagen noot uitklinkt.', 'How long a struck note rings on.'],
      fm: ['Hoeveel de FM-ingang de toonhoogte verschuift (midden = uit). Zonder kabel: een toonhoogte-tik per aanslag.', 'How much the FM input shifts the pitch (centre = off). Without a cable: a pitch sweep on every trigger.'],
    },
  },
  tp_mmb_stereo_phaser: {
    about: ['Stereo phaser: draaiende uitsparingen in het spectrum, links en rechts verschoven.', 'Stereo phaser: sweeping notches, offset between left and right.'],
    controls: {
      rate: ['Hoe snel de phaser draait.', 'How fast the phaser sweeps.'],
      depth: ['Hoe diep.', 'How deep.'],
    },
  },
  tp_mmb_complex: {
    about: ['Complex-oscillator (Buchla 259): boventonen uit FM en vouwen in plaats van een filter.', 'A complex oscillator (Buchla 259): overtones from FM and folding instead of a filter.'],
    controls: {
      timbre: ['Hoe ver de golf gevouwen wordt: 0 = zuivere sinus, verder open = meer boventonen.', 'How far the wave is folded: 0 = pure sine, further = more overtones.'],
      fm: ['Hoeveel de tweede oscillator de toonhoogte moduleert.', 'How much the second oscillator modulates the pitch.'],
      symmetry: ['Voegt even boventonen toe.', 'Adds even overtones.'],
    },
  },
  tp_mmb_lpg: {
    about: ['Low-pass gate: filter en volume samen, met het nagloeien van een vactrol.', 'Low-pass gate: filter and volume together, with the after-glow of a vactrol.'],
    controls: {
      offset: ['Hoe ver de gate openstaat zonder aanslag.', 'How far the gate is open without a hit.'],
      decay: ['Hoe lang de vactrol nagloeit: de staart van elke noot.', 'How long the vactrol glows on: the tail of each note.'],
    },
  },
  tp_mmb_slope: {
    about: ['Functiegenerator: stijgen en dalen, als envelope of LFO.', 'A function generator: rise and fall, as an envelope or LFO.'],
    controls: {
      rise: ['Hoe snel hij stijgt.', 'How fast it rises.'],
      fall: ['Hoe snel hij daalt: de lengte van de noot.', 'How fast it falls: the length of the note.'],
    },
  },
  tp_mmb_mixtur: {
    about: ['Trautonium (Mixtur): ondertonen in plaats van boventonen, door vaste formanten.', 'Trautonium (Mixtur): undertones instead of overtones, through fixed formants.'],
    controls: {
      sub1: ['Volume van ondertoon 1.', 'Level of undertone 1.'],
      sub2: ['Volume van ondertoon 2.', 'Level of undertone 2.'],
      sub3: ['Volume van ondertoon 3.', 'Level of undertone 3.'],
      sub4: ['Volume van ondertoon 4.', 'Level of undertone 4.'],
      div1: ['Welke ondertoon: de toon gedeeld door dit getal (2 = octaaf lager, 3 = kwint daaronder …).', 'Which undertone: the pitch divided by this number (2 = an octave down, 3 = a fifth below that …).'],
    },
  },
  tp_mmb_hall: {
    about: ['Grote galm: een zaal, kamer of kerk met een lange, levende staart.', 'Large reverb: a hall, room or church with a long, living tail.'],
    controls: {
      algo: ['Soort ruimte: Hall, Room, Chamber of Random (de dwalende 480L-beweging).', 'Kind of space: Hall, Room, Chamber or Random (the wandering 480L motion).'],
      size: ['Hoe groot de ruimte is.', 'How big the space is.'],
      decay: ['De galmtijd in seconden.', 'The reverb time in seconds.'],
      predelay: ['Wachttijd voor de galm begint.', 'Delay before the reverb starts.'],
      early: ['De eerste weerkaatsingen tegen de muren.', 'The first reflections off the walls.'],
      diffusion: ['Hoe snel de galm een dichte wolk wordt.', 'How quickly the reverb turns into a dense cloud.'],
      hidamp: ['Hoe snel het hoog uitsterft.', 'How quickly the highs die away.'],
      lomult: ['Laag langer (boven 1) of korter (onder 1) dan de rest.', 'Lows longer (above 1) or shorter (below 1) than the rest.'],
      mod: ['Beweging in de staart; haalt het metalige weg.', 'Movement in the tail; removes the metallic ring.'],
      width: ['Stereobreedte van de galm.', 'Stereo width of the reverb.'],
      mix: ['Hoeveel galm er bij het droge geluid komt.', 'How much reverb is mixed with the dry sound.'],
      freeze_btn: ['Houd de galm vast: hij klinkt eindeloos door.', 'Hold the reverb: it rings on forever.'],
    },
  },
  tp_mmb_conv: {
    about: ['Convolutiegalm: de nagalm van een ruimte, vastgelegd als impulsrespons.', 'Convolution reverb: the reverb of a space, captured as an impulse response.'],
    controls: {
      ir: ['Welke ruimte: Hall, Room, Chamber, Plate, Church of Small.', 'Which space: Hall, Room, Chamber, Plate, Church or Small.'],
      size: ['Rekt de ruimte op (groter, donkerder) of drukt hem in (kleiner, helderder).', 'Stretches the space (bigger, darker) or squeezes it (smaller, brighter).'],
      length: ['Kapt de galm af na zoveel seconden.', 'Cuts the reverb off after this many seconds.'],
      predelay: ['Wachttijd voor de galm begint.', 'Delay before the reverb starts.'],
      locut: ['Haalt het laag uit de galm.', 'Removes the lows from the reverb.'],
      hicut: ['Haalt het hoog uit de galm.', 'Removes the highs from the reverb.'],
      width: ['Stereobreedte van de galm.', 'Stereo width of the reverb.'],
      mix: ['Hoeveel galm er bij het droge geluid komt.', 'How much reverb is mixed with the dry sound.'],
    },
  },
  tp_mmb_reverb: {
    about: ['Plaat- of veergalm.', 'Plate or spring reverb.'],
    controls: {
      size: ['Hoe lang de galm natrilt.', 'How long the reverb rings on.'],
      mix: ['Hoeveel galm er bij het droge geluid komt.', 'How much reverb is mixed with the dry sound.'],
    },
  },
  tp_mmb_martenot: {
    about: ['Ondes Martenot: een bijna zuivere toon met klankschakelaars die je kunt combineren.', 'Ondes Martenot: a nearly pure tone with timbre switches you can combine.'],
    controls: {
      onde: ['O (onde): de zuivere golf.', 'O (onde): the pure wave.'],
      creux: ['C (creux): hol, alleen oneven boventonen.', 'C (creux): hollow, odd overtones only.'],
      gambe: ['G (gambe): strijkend en rijk.', 'G (gambe): bowed and rich.'],
      nasillard: ['N (nasillard): neuzig.', 'N (nasillard): nasal.'],
      octaviant: ['8 (octaviant): het octaaf erbij.', '8 (octaviant): adds the octave.'],
    },
  },
  tp_mmb_diffuseur: {
    about: ['De luidsprekers van de Ondes Martenot.', 'The loudspeakers of the Ondes Martenot.'],
    controls: {
      type: ['Principal = gewone kast, Palme = twaalf meetrillende snaren, Métallique = een gong als membraan.', 'Principal = plain cabinet, Palme = twelve sympathetic strings, Métallique = a gong as the speaker cone.'],
      mix: ['Hoeveel van de kast er bij het directe geluid komt.', 'How much of the cabinet is mixed with the direct sound.'],
    },
  },
  tp_mmb_cmi: {
    about: ['Fairlight CMI: 32 golfvormen die na elkaar klinken, getekend op PAGE 4.', 'Fairlight CMI: 32 waveforms played one after another, drawn on PAGE 4.'],
    controls: {
      seg: ['Hoe lang elk van de 32 segmenten duurt (DUR op Page 4 rekt of krimpt dat per segment).', 'How long each of the 32 segments lasts (DUR on Page 4 stretches or shrinks it per segment).'],
      smooth: ['0 = hard van golfvorm wisselen (de CMI), hoger = laten overvloeien.', '0 = switch waveforms hard (the CMI), higher = blend them.'],
      loop: ['Zolang je de toets vasthoudt loopt hij vanaf dit segment rond; 32 = op het laatste blijven.', 'While you hold the key it cycles from this segment; 32 = stay on the last one.'],
      attack: ['Hoe snel een noot opkomt.', 'How fast a note comes in.'],
      release: ['Hoe lang hij uitklinkt na loslaten.', 'How long it rings on after you let go.'],
      filter: ['Filter dat de toon volgt, zoals Page 7: hoger = helderder, 8 = standaard, 15 = uit.', 'Filter that follows the pitch, as on Page 7: higher = brighter, 8 = standard, 15 = off.'],
    },
  },
  tp_mmb_arp: {
    about: ['Arpeggiator: speelt de toetsen die je vasthoudt als een reeks.', 'Arpeggiator: plays the keys you hold as a sequence.'],
    controls: {
      mode: ['Volgorde: omhoog, omlaag, heen en weer, willekeurig, of zoals je aansloeg.', 'Order: up, down, up and down, random, or as played.'],
      octaves: ['Over hoeveel octaven de reeks loopt.', 'How many octaves the sequence spans.'],
      tempo: ['Het tempo (volgt ♩ in de werkbalk).', 'The tempo (follows ♩ in the toolbar).'],
    },
  },
  tp_mmb_rhythm: {
    about: ['Ritmebox met de ritmes van de Roland CR-78.', 'A rhythm box with the Roland CR-78 rhythms.'],
    controls: {
      rhythm: ['Kiest het ritme; het display toont de naam.', 'Picks the rhythm; the display shows its name.'],
      variation: ['Maat A, B, of A en B om en om.', 'Bar A, B, or A and B alternating.'],
      tempo: ['Het tempo (volgt ♩ in de werkbalk).', 'The tempo (follows ♩ in the toolbar).'],
      accent: ['Hoe hard de accenten eruit springen.', 'How much the accents stand out.'],
      bass: ['Volume van de basdrum.', 'Bass drum level.'],
      snare: ['Volume van de snare.', 'Snare level.'],
      metal: ['Volume van hihat, cymbal en maracas.', 'Level of hi-hat, cymbal and maracas.'],
      perc: ['Volume van bongo, conga, claves, koebel en rimshot.', 'Level of bongo, conga, claves, cowbell and rimshot.'],
      fill: ['Welke fill-in; Auto kiest er een die bij het ritme past.', 'Which fill-in; Auto picks one that suits the rhythm.'],
      fill_every: ['Om de hoeveel maten een fill-in; Off = alleen met de knop.', 'How many bars between fill-ins; Off = only with the button.'],
      fill_now: ['De volgende maat wordt een fill-in.', 'Makes the next bar a fill-in.'],
    },
  },
  tp_mmb_cr8000: {
    about: ['Ritmebox met de veertien stemmen van de Roland CR-8000.', 'A rhythm box with the fourteen voices of the Roland CR-8000.'],
    controls: {
      rhythm: ['Kiest het ritme; het display toont de naam.', 'Picks the rhythm; the display shows its name.'],
      variation: ['Maat A, B, of A en B om en om.', 'Bar A, B, or A and B alternating.'],
      tempo: ['Het tempo (volgt ♩ in de werkbalk).', 'The tempo (follows ♩ in the toolbar).'],
      run: ['Start en stopt het ritme.', 'Starts and stops the rhythm.'],
      accent: ['Hoe hard de accenten eruit springen (tot vier keer zo hard).', 'How much the accents stand out (up to four times as loud).'],
      bass: ['Volume van de basdrum.', 'Bass drum level.'],
      snare: ['Volume van snare en rimshot.', 'Level of snare and rimshot.'],
      drums: ['Volume van de toms en de conga\'s.', 'Level of the toms and congas.'],
      metal: ['Volume van hi-hats en bekken.', 'Level of hi-hats and cymbal.'],
      perc: ['Volume van koebel, claves en handclap.', 'Level of cowbell, claves and handclap.'],
    },
  },
  tp_mmb_vlrhythm: {
    about: ['De ritmebox van de Casio VL-1: drie klanken, tien ritmes.', 'The rhythm box of the Casio VL-1: three sounds, ten rhythms.'],
    controls: {
      rhythm: ['Kiest het ritme; het display toont de naam.', 'Picks the rhythm; the display shows its name.'],
      tempo: ['Het tempo (volgt ♩ in de werkbalk).', 'The tempo (follows ♩ in the toolbar).'],
      run: ['Start en stopt het ritme.', 'Starts and stops the rhythm.'],
    },
  },
  tp_mmb_ay: {
    about: ['De geluidschip van de ZX Spectrum en de Atari ST: drie blokgolven, ruis en een envelope.', 'The sound chip of the ZX Spectrum and the Atari ST: three square waves, noise and an envelope.'],
    controls: {
      level_1: ['Volume van kanaal A (0 tot 15).', 'Volume of channel A (0 to 15).'],
      level_2: ['Volume van kanaal B.', 'Volume of channel B.'],
      level_3: ['Volume van kanaal C.', 'Volume of channel C.'],
      tone_1: ['De blokgolf van kanaal A aan of uit.', 'Channel A square wave on or off.'],
      noise_1: ['Ruis op kanaal A (voor drums en effecten).', 'Noise on channel A (for drums and effects).'],
      env_1: ['Kanaal A volgt de envelope van de chip in plaats van Level.', 'Channel A follows the chip envelope instead of Level.'],
      noise: ['De kleur van de ruis: laag sist, hoog gromt.', 'The colour of the noise: low hisses, high growls.'],
      env_shape: ['De vorm van de envelope; het display toont de naam.', 'The envelope shape; the display shows its name.'],
      env_rate: ['De snelheid van de envelope; helemaal open wordt hij een toon.', 'The envelope speed; fully open it becomes a tone.'],
      env_mode: ['Buzz: de envelope volgt de toon van kanaal A (de ST-bas).', 'Buzz: the envelope follows the pitch of channel A (the ST bass).'],
      env_oct: ['In Buzz: hoeveel octaven onder kanaal A.', 'In Buzz: how many octaves below channel A.'],
      decay: ['Laat het volume na de aanslag in stappen zakken (0 = aanhouden).', 'Lets the volume step down after the attack (0 = hold).'],
      clock: ['Welke computer: bepaalt welke hoge noten vals klinken.', 'Which computer: decides which high notes sound out of tune.'],
      spread: ['Verdeelt A, B en C over links, midden en rechts.', 'Spreads A, B and C across left, centre and right.'],
    },
  },
  tp_mmb_cz: {
    about: ['Een stem zonder filter: DCW maakt een sinus scheef en daarmee feller.', 'A voice without a filter: DCW skews a sine wave to make it brighter.'],
    controls: {
      wave1: ['De golfvorm van lijn 1; het display toont de naam.', 'The waveform of line 1; the display shows its name.'],
      wave2: ['De golfvorm van lijn 2.', 'The waveform of line 2.'],
      dcw: ['Hoe fel de klank is (zoals de cutoff van een filter).', 'How bright the sound is (like a filter cutoff).'],
      envamt: ['Hoeveel de blauwe envelope de klank opent (links van het midden: dicht).', 'How much the blue envelope opens the sound (left of centre: closes it).'],
      keyfollow: ['Hoge noten minder fel.', 'Makes high notes less bright.'],
      wattack: ['Hoe traag de klank opengaat.', 'How slowly the sound opens.'],
      wdecay: ['Hoe traag hij weer dichtgaat.', 'How slowly it closes again.'],
      wsustain: ['Hoe open hij blijft zolang je de toets vasthoudt.', 'How open it stays while you hold the key.'],
      wrelease: ['Hoe traag hij dichtgaat na het loslaten.', 'How slowly it closes after you let go.'],
      attack: ['Hoe traag de noot opkomt.', 'How slowly the note fades in.'],
      decay: ['Hoe traag hij na de aanslag zakt.', 'How slowly it drops after the attack.'],
      sustain: ['Het volume zolang je de toets vasthoudt.', 'The volume while you hold the key.'],
      release: ['Hoe lang hij naklinkt na het loslaten.', 'How long it rings on after you let go.'],
      interval: ['Lijn 2 in halve tonen hoger of lager.', 'Line 2 up or down in semitones.'],
      fine: ['Lijn 2 een beetje vals: zweving.', 'Line 2 slightly out of tune: beating.'],
      mix: ['De balans tussen lijn 1 en lijn 2.', 'The balance between line 1 and line 2.'],
      ring: ['Vermenigvuldigt de twee lijnen: belachtig.', 'Multiplies the two lines: bell-like.'],
    },
  },
  tp_mmb_vltone: {
    about: ['De stem van de Casio VL-1: acht cijfers maken de klank.', 'The voice of the Casio VL-1: eight digits make the sound.'],
    controls: {
      sound: ['De golfvorm; het display toont de naam.', 'The waveform; the display shows its name.'],
      attack: ['Hoe traag de noot opkomt (0 = meteen).', 'How slowly the note fades in (0 = at once).'],
      decay: ['Hoe traag hij na de aanslag zakt.', 'How slowly it drops after the attack.'],
      suslevel: ['Het niveau waar hij op blijft hangen.', 'The level it settles at.'],
      sustime: ['Hoe lang hij daar blijft (9 = zolang je de toets vasthoudt).', 'How long it stays there (9 = as long as you hold the key).'],
      release: ['Hoe lang hij naklinkt na het loslaten.', 'How long it rings on after you let go.'],
      vibrato: ['Zweving in de toonhoogte (0 = uit, hoger = trager en dieper).', 'Wobble in pitch (0 = off, higher = slower and deeper).'],
      tremolo: ['Zweving in het volume (0 = uit, hoger = trager).', 'Wobble in volume (0 = off, higher = slower).'],
      octave: ['De octaafschuif: laag, midden, hoog.', 'The octave slider: low, middle, high.'],
    },
  },
  tp_mmb_pads: {
    about: ['Drukknoppen.', 'Push buttons.'],
    controls: {
      b1: ['Knop 1: hier start en stopt hij de ritmebox.', 'Button 1: here it starts and stops the rhythm box.'],
      b2: ['Knop 2: hier terug naar de één.', 'Button 2: here back to beat one.'],
    },
  },
  tp_mmb_acid: {
    about: ['303-stijl basstem: draai aan Cutoff, Reso en Env mod terwijl hij speelt.', 'A 303-style bass voice: turn Cutoff, Reso and Env mod while it plays.'],
    controls: {
      cutoff: ['Filter: de helderheid.', 'Filter: the brightness.'],
      res: ['Filter: het piepen.', 'Filter: the squelch.'],
      envmod: ['Hoeveel het filter per noot opengaat.', 'How much the filter opens on each note.'],
      decay: ['Hoe snel het filter weer dichtgaat.', 'How quickly the filter closes again.'],
      accent: ['Hoe hard geaccentueerde noten eruit springen.', 'How much accented notes jump out.'],
      wave: ['Zaag of blok.', 'Saw or square.'],
    },
  },
  tp_mmb_clock: {
    about: ['De klok waar alles in de maat op loopt.', 'The clock everything runs in time to.'],
    controls: {
      tempo: ['Het tempo (volgt ♩ in de werkbalk).', 'The tempo (follows ♩ in the toolbar).'],
      swing: ['Swing: elke tweede zestiende later.', 'Swing: every second sixteenth later.'],
    },
  },
  tp_mmb_crush: {
    about: ['Bitcrusher: maakt het geluid korrelig, zoals een oude sampler.', 'Bitcrusher: makes the sound grainy, like an old sampler.'],
    controls: {
      rate: ['De samplefrequentie: lager geeft schelle spiegeltonen.', 'The sample rate: lower adds harsh, clangy tones.'],
      bits: ['Het aantal bits: minder is ruiziger en hoekiger.', 'The number of bits: fewer is noisier and more jagged.'],
      smooth: ['Rondt de trapjes af: doffer.', 'Rounds off the steps: duller.'],
    },
  },
  tp_mmb_pitch: {
    about: ['Volgt de toon die je zingt of speelt en maakt er V/Oct en een gate van.', 'Follows the note you sing or play and turns it into V/Oct and a gate.'],
    controls: {
      sens: ['Hoe zacht een toon mag zijn om gevolgd te worden.', 'How quiet a note may be and still be followed.'],
      range: ['Low voor bas en lage stemmen, High voor de rest.', 'Low for bass and low voices, High for everything else.'],
      glide: ['Laat de toon naar een nieuwe hoogte glijden.', 'Makes the pitch slide to a new note.'],
      octave: ['Verschuift de gevolgde toon in octaven.', 'Shifts the followed pitch in octaves.'],
    },
  },
  tp_mmb_folder: {
    about: ['Wavefolder: vouwt de golf terug voor boventonen (West Coast).', 'Wavefolder: folds the wave back for overtones (West Coast).'],
    controls: {
      fold: ['Hoe vaak de golf vouwt: meer = helderder.', 'How often the wave folds: more = brighter.'],
      symmetry: ['Schuift de golf opzij: even boventonen erbij.', 'Shifts the wave sideways: adds even overtones.'],
    },
  },
  tp_mmb_morph_wt: {
    about: ['Wavetable-oscillator die vloeiend tussen acht golfvormen schuift.', 'A wavetable oscillator that glides smoothly between eight waveforms.'],
    controls: {
      morph: ['Waar je tussen de acht golfvormen zit.', 'Where you are between the eight waveforms.'],
      wslot: ['Welk frame een getekende golf vervangt.', 'Which frame a drawn wave replaces.'],
      bank: ['De set golfvormen: analoog, stem, harmonischen, digitaal, eigen.', 'The set of waveforms: analogue, vocal, harmonics, digital, user.'],
    },
  },
  tp_mmb_beads: {
    about: ['Beads (Mutable): knipt wat binnenkomt in korrels, of wordt een delay of een klankbron.',
            'Beads (Mutable): cuts what comes in into grains, or turns into a delay or a sound source.'],
    controls: {
      time: ['Waar de korrels in het opgenomen geluid beginnen (rechts verder terug); in de delaystand de delaytijd.', 'Where grains start in the recording (further back to the right); in delay mode the delay time.'],
      size: ['Hoe lang een korrel duurt; helemaal open wordt het een delay.', 'How long a grain lasts; fully open it becomes a delay.'],
      shape: ['De vorm van een korrel: van tik via zacht tot omgekeerd.', 'The shape of a grain: from a click via soft to reversed.'],
      pitch: ['Toonhoogte van de korrels, met rustpunten op kwint en octaaf.', 'Pitch of the grains, with resting points at the fifth and octave.'],
      density: ['Hoeveel korrels: rechts willekeurig, links regelmatig, in het midden geen.', 'How many grains: random to the right, regular to the left, none in the middle.'],
      feedback: ['Hoeveel van de uitgang terug in de buffer gaat.', 'How much of the output goes back into the buffer.'],
      mix: ['Droog of nat.', 'Dry or wet.'],
      reverb: ['De ingebouwde galm.', 'The built-in reverb.'],
      freeze_btn: ['Houdt de opname vast: de korrels spelen wat er nu in zit.', 'Holds the recording: the grains play what is in it now.'],
    },
  },
  tp_mmb_clouds: {
    about: ['Korrelwolk (Mutable Instruments Clouds).', 'A granular cloud (Mutable Instruments Clouds).'],
    controls: {
      position: ['Waar in het geheugen de korrels vandaan komen.', 'Where in the buffer the grains come from.'],
      size: ['Hoe groot de korrels zijn.', 'How big the grains are.'],
    },
  },
  tp_mmb_stages: {
    about: ['Ketting van segmenten: envelope of LFO (Mutable Instruments Stages).', 'A chain of segments: envelope or LFO (Mutable Instruments Stages).'],
    controls: { t1: ['De tijd van het eerste segment: sneller of trager.', 'The time of the first segment: faster or slower.'] },
  },
  tp_mmb_marbles: {
    about: ['Toevalsgenerator die noten en ritme kiest (Mutable Instruments Marbles).', 'A random generator that picks notes and rhythm (Mutable Instruments Marbles).'],
    controls: {
      tempo: ['Het tempo (volgt ♩ in de werkbalk).', 'The tempo (follows ♩ in the toolbar).'],
      bias: ['Of de noten eerder laag of hoog vallen.', 'Whether the notes tend to land low or high.'],
    },
  },
};

const pick = (t: Text): string => (getLang() === 'nl' ? t[0] : t[1]);

/** De korte uitleg van een module, of null. */
export function moduleAbout(typeId: string): string | null {
  const h = MODULE_HELP[typeId];
  return h ? pick(h.about) : null;
}
/** De regel bij een knop, of null. */
export function controlHelp(typeId: string, controlId: string): string | null {
  const t = MODULE_HELP[typeId]?.controls[controlId];
  return t ? pick(t) : null;
}
