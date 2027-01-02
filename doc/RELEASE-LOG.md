# MusicBrain — Release log

> Chronologisch overzicht van opgeleverde wijzigingen (nieuwste boven).
> Forward-looking werk staat in [BACKLOG.md](BACKLOG.md).
> De volledige, ongekuiste dev-notities van vóór deze splitsing staan in
> `Requirements.backup-2026-05-31.md`. De hoofd-`Requirements.md` blijft het
> requirements/ontwerp-document.

---

## Firmware

> **Gat: 0.5.16 t/m 0.5.48 (juni–september 2026) staan hier niet.** Die
> modulebatch — o.a. Elements, Rings, Plaits, Clouds, Tides, Marbles, Stages,
> Peaks, Warps, DX7, Morph-WT, sampler, tape echo, resonator, CR-78,
> quantizer, chord en Grids — is alleen in de commit-berichten en deels in de
> Editor-tabel hieronder vastgelegd. Wie tijd heeft: aanvullen vanuit
> `git log firmware/`.

### 2027-01-02 — Strijkers en klavecimbel in de sampler (banken 49 tot 55)

Zeven nieuwe samplerbanken met een patch in het menu Poly: violen, altviolen,
celli, contrabas, de hele strijkersgroep in stereo, een soloviool en een
klavecimbel. Bron: VSCO 2 Community Edition en VCSL van Versilian Studios, CC0.

- **Strijkers**: tot velocity 69 zacht gestreken, tot 103 hard, vanaf 104 een
  korte streek met twee opnames die afwisselen. Een gestreken noot heeft een lus
  en klinkt door tot je loslaat (de blazers stoppen na vijf seconden).
- **Klavecimbel** (Vlaams model): de aanslag kiest het register, vanaf 104
  klinkt het viervoets mee. Het tikje bij loslaten ontbreekt.
- Gemaakt met `tools/mmb-wasm/strings-to-mmbs.mjs`; details in
  `editor/public/banks/README.md`. Gemeten in de sampler, nog niet beluisterd.

### 2027-01-02 — fw 0.5.141: DIGITAL ECHO blijft ook bij trage tempo's in de maat

Past een nootwaarde van Sync niet in de ene seconde geheugen (rechterspoor
meegerekend), dan neemt de DIGITAL ECHO nu de helft, net als de bandecho
(FW-FX-1). Voorheen bleef hij op één seconde staan en liep hij uit de maat. Een
patch met Sync uit, of met een nootwaarde die past, klinkt hetzelfde. Nog niet
beluisterd, niet geflasht.

### 2027-01-01 — fw 0.5.140: bandecho loopt mee met het tempo, fill-ins voor RHYTHM

**STEREO TAPE ECHO** (FW-FX-1): dezelfde Sync, Tempo en Clk als de DIGITAL ECHO.

- **Sync** zet de tijd op een nootwaarde van 1/16 tot 1/2 (ook triolen en
  gepunteerd), **Tempo** volgt het patchtempo en twee pulsen op **Clk** zijn tap
  tempo. Ratio blijft werken, dus links 1/8 en rechts anderhalf keer zo lang kan.
- De band is één seconde. Past een nootwaarde daar niet op (rechterspoor
  meegerekend), dan neemt hij de helft, zodat de echo in de maat blijft. De
  DIGITAL ECHO doet dat sinds fw 0.5.141 ook.

**RHYTHM** (FW-SQ-3): de zeven fill-ins van de CR-78, uit de Service Notes.

- **Every** speelt om de 2, 4, 8, 12 of 16 maten een fill; **Fill!** of een puls
  op de ingang **Fill** maakt de eerstvolgende maat een fill. Een fill vervangt
  een hele maat, daarna gaat het ritme verder.
- **Fill** kiest welke. Auto (en een fill die niet bij de maatsoort past) kiest
  zelf: 1 bij de wals, 2 bij triolen, 5 bij de rest. Die keuze is van ons, niet
  van Roland.
- Alle zeven zijn in de scan goed te lezen, accenten inbegrepen. Fill! staat ook
  op het speelfront.

Sync en Every staan standaard uit; dan zijn beide modules bit-gelijk aan
fw 0.5.139. Gemeten in `wasmEchoSync.test.ts` en `wasmClassics2.test.ts`. Nog niet
beluisterd en niet geflasht.

### 2027-01-01 — editor: houtblazers, hoorn en tuba in de sampler (banken 43 tot 48)

Fluit (43), klarinet (44), hobo (45), fagot (46), hoorn (47) en tuba (48) als
echte opnames, uit VSCO 2 Community Edition (Versilian Studios, CC0), met
dezelfde speelwijze als de banken 39 tot 42: tot velocity 103 een aangehouden
noot in twee of drie sterktes (hooguit vijf seconden), vanaf 104 een stoot met
afwisselende opnames. Bij fluit en hobo is zacht zonder en hard met vibrato.

- **Patches** (menu Poly): "🎶 Fluit", "🎶 Klarinet", "🎶 Hobo", "🎶 Fagot",
  "📯 Hoorn" en "📯 Tuba", SAMPLER ×8.
- **Grenzen van de bron:** tussen C4 en D5 is de hoorn alleen gedempt opgenomen,
  daar is een open noot tot zeven halve tonen verschoven; de laagste fluitnoten
  hebben hoorbaar adem.
- **Script:** `tools/mmb-wasm/woodwinds-to-mmbs.mjs`; de gedeelde functies staan
  in `winds-common.mjs` (de banken 39 tot 42 komen er bit-gelijk uit). Details in
  `editor/public/banks/README.md`.
- Nog niet beluisterd; op de Teensy moeten de banken nog op de SD-kaart.

### 2027-01-01 — fw 0.5.139: CHARACTER, drie karakterfilters (Steiner, Wasp, Polivoks)

Nieuwe module `tp_mmb_charvcf` (paneel CHARACTER, 10 HP): drie tweepolige
filters die om hun vervorming bekend zijn, gekozen met Model (FW-AU-20).

- **Steiner**, naar het Steiner-Parker-filter van de Synthacon: de resonantie
  loopt over diodes terug. Vanaf Res ongeveer 0,8 zingt hij zelf, begrensd
  door de diodes.
- **Wasp**, naar het filter van de EDP Wasp: CMOS-inverters als integrator,
  die vroeg en scheef verzadigen (even harmonischen, ook zonder Drive). Zingt
  net niet zelf.
- **Polivoks**: opamps die tegen hun stijgsnelheid aanlopen; de resonantie
  slaat vanaf ongeveer 0,9 om in een vervormde toon.
- **Knoppen**: Model (met display), Cutoff, Res, Mode (LP, BP, HP), Drive,
  CV amt, Level. Ingangen F CV en Res+. De echte Polivoks heeft geen
  hoogdoorlaat; hier is het de derde uitgang van hetzelfde netwerk.
- **Wat het is en niet is**: modellen naar het principe van de schakeling
  (waar de niet-lineariteit zit en hoe de resonantie begrensd wordt), in een
  state-variable filter met vier deelstappen per sample. Niet doorgemeten op
  componentniveau en niet geijkt naast een origineel.
- **Gemeten** (`wasmCharVcf.test.ts`): 12 dB per octaaf in alle drie de
  standen; Steiner en Polivoks zingen op 200, 1000 en 4000 Hz rond de cutoff
  (Steiner binnen 3 %, Polivoks ongeveer 6 % te laag), de Wasp niet; Drive
  geeft bij elk model meer dan 10 dB extra derde harmonische; de uitgang
  blijft binnen ±1 (zachte knie vanaf 0,8). De firmware bouwt.
- **Voorbeeld**: Solo ▾ "🎚️ Karakterfilters (Steiner, Wasp, Polivoks)".
- **Niet gedaan**: de 808-resten uit dezelfde backlogregel. Clap, toms en
  koebel zitten al in de CR-8000, elk met een eigen gate-ingang.
- **Open**: luisteren, aliasing meten (`wasmAlias.test.ts` kent de module nog
  niet), rekentijd op de Teensy.

### 2027-01-01 — fw 0.5.138: DIGITAL ECHO loopt mee met het tempo (Sync, tap tempo)

De digitale echo (`tp_mmb_digital_echo`) kan zijn tijd aan het tempo hangen
(FW-FX-1). De stereo-echo's met CV op tijd, feedback en mix waren er al; wat
ontbrak was de koppeling met het tempo.

- **Sync** (nieuwe knop met display): Off, 1/16, 1/8T, 1/8, 1/4T, 1/8., 1/4,
  1/4., 1/2. Met Sync aan is de tijd die nootwaarde van het tempo; Time en de
  ingang T+ doen dan niets. Ratio werkt nog wel: 1,5 geeft links een achtste
  en rechts een gepunteerde.
- **Tempo** (nieuwe knop, 20 tot 300 bpm): volgt het tempo van de patch, dus
  ook ♩ TAP in de balk, MIDI-clock en de song.
- **Clk** (nieuwe ingang): twee pulsen binnen 0,2 tot 3 s geven het tempo.
  Tap tempo met een pad, of een doorlopende tel (CLOCK Beat). Draaien aan
  Tempo wint daarna weer.
- **Grens**: de band is één seconde lang. Een halve noot past vanaf 120 bpm,
  een kwartnoot vanaf 60; daaronder blijft de tijd op één seconde staan (sinds fw 0.5.141: de helft).
- **Bestaande patches** veranderen niet: Sync staat standaard op Off. Het
  paneel is even breed gebleven; de knoppen zijn iets omhoog geschoven.
- **Kern** `mmb_dsp/tempo_sync.h`, gedeeld door firmware en wasm. Contract:
  controls `sync` en `tempo`, poort `clock`.
- **Getest** (`wasmEchoSync.test.ts`): de eerste herhaling valt op de
  nootwaarde (zes gevallen, binnen 4 ms), Sync uit volgt Time, twee pulsen op
  Clk zetten het tempo en de knop wint daarna. De firmware bouwt. Niet
  beluisterd, niet geflasht.
- **Open**: hetzelfde op de STEREO TAPE ECHO.

### 2027-01-01 — fw 0.5.137: RHYTHM krijgt Samba, Mambo, Cha-cha, Beguine en Rhumba

De ritmebox met de CR-78-presets (`tp_mmb_rhythm`) gaat van 15 naar 20
ritmes. De vijf Latijnse ritmes ontbraken omdat de scan van de Service Notes
te slecht was; een scherpere scan (400 dpi) is nu wel te lezen.

- **Nieuw op de Rhythm-knop** (15 tot 19): Samba (A en B verschillen: A zonder
  basdrum, B met de surdo-figuur en een snare op elke zestiende), Mambo,
  Cha-cha, Beguine (claves 3-2) en Rhumba. Mambo/Cha-cha en Beguine/Rhumba
  delen op het origineel een knop (A en B); hier zijn het losse ritmes met
  A = B.
- **Onzeker**: van de Rhumba zijn alleen basdrum, bongo en maracas te lezen;
  claves en accenten lopen in de druk in elkaar en zijn een aanname. In
  Samba B staan twee bongoslagen op de grens van laag en hoog. Zie
  `doc/plans/ritmebox.md` §2a.
- **Niet gedaan**: de zeven fill-ins (de module heeft geen fill-knop).
- **Getest**: de C++-controle (20 patronen, elke regel zo lang als de maat),
  en in de wasm dat de ritmes 15 tot 19 spelen, elk anders zijn en dat de
  Cha-cha zes accenten per maat geeft. Niet beluisterd, niet geflasht.

### 2027-01-01 — editor: echte blazers in de sampler (banken 39 tot 42)

Trompet, altsax en trombone als samplerbank, en de drie samen als sectie.
Tot nu toe waren er alleen synthetische blazers.

- **Bank 39 trompet, 40 altsax, 41 trombone** (`trumpet.mmbs`, `alto-sax.mmbs`,
  `trombone.mmbs`; 12, 21 en 17 MB). De speelwijze hangt aan de aanslag: tot
  velocity 103 een aangehouden noot (loslaten dempt af) in de sterktes van de
  opname (trompet en sax twee, trombone drie), vanaf 104 een korte stoot die
  uitspeelt, met twee opnames die afwisselen. De altsax heeft geen
  staccato-opnames: de stoot is daar de inzet van de harde noot. De trombone
  heeft falls op de toetsen 79 tot 101, drie octaven boven de noot waar de fall
  op begint.
- **Bank 42 blazerssectie** (`horn-section.mmbs`, 20 MB, stereo): de drie onder
  één toets, trompet en sax op de noot en de trombone een octaaf lager, vooraf
  gemengd uit de drie banken. Eén sampler speelt zo de hele sectie. Drie
  samplers onder één klavier kon niet zonder meer: de sampler kiest zijn
  opname op de gespeelde noot, en een octaaf lager voor alleen de trombone
  vraagt een optelling per stem die er in de patch niet is.
- **Patches** (menu Poly): "🎺 Blazerssectie", "🎺 Trompet", "🎷 Altsax" en
  "🎺 Trombone".
- **Bronnen**: VSCO 2 Community Edition (Versilian Studios) voor trompet en
  trombone, Weresax (Karoryfer Samples) voor de altsax; beide CC0. Bouwscript
  `tools/mmb-wasm/winds-to-mmbs.mjs`; de lijst staat in
  `editor/public/banks/README.md`.
- **Gemeten** in de offline-render: alle aangehouden noten en stoten binnen 9
  cent van de noot (de meeste binnen 3), de lagen wisselen op de genoemde
  aanslag, de stoot duurt 0,2 tot 0,4 s. Test `windBanks.test.ts` (indeling).
- **Open**: luisteren. Een aangehouden noot duurt hooguit vijf seconden (geen
  lus). De banken staan nog niet in de release `banks` en de patches nog niet
  als voorstel in de pool.

### 2026-12-31 — editor: basgitaar en funkgitaar bijgestemd (banken 37 en 38)

De basgitaar klonk in een baslijn gemiddeld 23 cent te hoog (gemeld door
LIEDJE). Oorzaak: een hard geplukte snaar begint tot 20 cent te hoog en zakt
daarna, en in korte noten hoor je alleen dat begin; daarnaast staan de
opnames zelf tot 20 cent naast 440 Hz, bij de gitaar 30 cent op de lage
snaren. `guitar-to-mmbs.mjs` meet nu per noot en per laag de afwijking in de
eerste halve seconde en corrigeert die in de zone. Nagemeten in de bounce:
dertien basnoten en twaalf gitaarnoten binnen 2 cent. Een lang aangehouden
harde basnoot eindigt daardoor een paar cent te laag. Alleen de banken zijn
gewijzigd (opnieuw bij de release `banks`); geen firmware.

### 2026-12-31 — fw 0.5.136: STRUM (slagmotor), funkgitaar en basgitaar (banken 37 en 38)

Voor een funkslag: een gesampelde elektrische gitaar, een module die van een
akkoord een neer- of opslag maakt, en een gesampelde basgitaar.

- **STRUM** (`tp_mmb_strum`, nieuwe module). Staat tussen MIDI-IN en een
  polyfone klankbron. Een akkoord dat in één keer wordt aangeslagen komt eruit
  als een slag: de noten Spread ms na elkaar, gesorteerd op toonhoogte. Neer
  gaat van laag naar hoog, Op van hoog naar laag en raakt alleen de bovenste
  snaren, iets zachter. Wissel doet om en om en begint na 0,4 s pauze weer met
  neer. Een losse noot gaat direct door. Acht cellen, zoals de SAMPLER; de
  toonhoogte gaat buiten STRUM om. Noten binnen 6 ms horen bij één slag, dus
  de slag komt 6 ms later. Firmware en simulator (dezelfde klasse).
- **Bank 37, funkgitaar.** Een Gretsch uit Black And Green Guitars (Karoryfer,
  CC0), E2 tot D6. Vier speelwijzen op aanslag: dode tik (tot 39), staccato
  (40 tot 89), doorklinkend in twee lagen (vanaf 90); loslaten dempt af. De
  dode tik zit niet in de bron en is uit de staccato-opname gemaakt.
- **Bank 38, basgitaar.** Vijfsnarige bas uit Black And Blue Basses
  (Karoryfer, CC0), lage B tot D4: dode noot (tot 35) en twee geplukte lagen.
- **Patches** "🎸 Funkgitaar" (MIDI-IN → STRUM → SAMPLER) en "🎸 Basgitaar" in
  het menu Poly; twee voorstellen voor de pool in `drumkit-proposals.mts`.
- Bouwscript: `tools/mmb-wasm/guitar-to-mmbs.mjs`; bronnen en indeling in
  `editor/public/banks/README.md`. De banken staan bij de release `banks`.
- Tests: `wasmStrum` (richting, spreiding, wisselen), `guitarBanks` (indeling).
  Nagemeten in de bounce: neer, op, neer, op met 6 ms per snaar. Niet
  beluisterd; op de Teensy niet gemeten.

### 2026-12-31 — fw 0.5.135: de snaar (STRING) gaat tot 20 Hz en pakt de goede noot

Twee fouten in de Karplus-Strong-snaar (`tp_mmb_string`), gemeld door LIEDJE.

- **Ondergrens.** Alles onder de lage E van een gitaar (noot 40, 82 Hz) klonk
  als 82 Hz: de snaar uit de Teensy Audio Library heeft een vertragingslijn van
  536 samples. De module gebruikt nu een eigen stroom met dezelfde rekenkunde
  en een lijn van 2205 samples (`KarplusStream.h`), dus tot 20 Hz. Een
  basgitaar (lage E, 41 Hz) kan nu. Boven 82 Hz is de klank ongewijzigd. Kost
  3,3 KB extra geheugen per snaar. Firmware en simulator.
- **Verkeerde toonhoogte bij de aanslag (alleen simulator en bounce).** Een
  sprong in V/Oct die tegelijk met de gate aankomt werd soms halverwege
  gelezen, zodat een noot de hele duur te laag of te hoog klonk (ruwweg 1 % van
  de noten). De snaar leest toonhoogte en aanslag nu aan het eind van het
  blok, net als de sampler sinds de vorige release. Op de Teensy speelde dit
  niet.
- Tests: `wasmStringPitch` (sprong met de gate mee; noten 36, 31, 28 en 24
  zuiver). De firmware bouwt; op de Teensy is het nog niet gemeten.

### 2026-12-31 — editor: unison met spreiding in één regel (ED-RV-9 afgerond)

Unison zat al in de firmware en op het paneel van de MIDI-IN (schakelaar
**Uni**, knop **Sprd**), maar het was nooit in de simulator nagemeten en je
moest het zelf opzoeken. Beide zijn nu geregeld.

- **Nagemeten in de simulator.** De MIDI-IN draait als wasm, dus de
  firmwareklasse doet het stemgedrag. Nieuwe test `wasmMidiUnison`: één toets
  stuurt alle stemmen, 40 ct spreiding geeft −20 tot +20 ct symmetrisch rond
  de toon, de laatste toets wint en loslaten valt terug op de toets die nog
  ligt. Door de bounce: vier stemmen zonder spreiding zijn vier keer zo hard
  en zweven niet; met spreiding zweeft de klank.
- **Recept-werkwoord `unison`.** In de commandoregel (Ctrl+K): `unison`,
  `unison 4`, `unison 4 25` (stemmen, centen), `unison 40 ct`,
  `zet unison uit`. Een mono-patch wordt eerst meerstemmig (twee stemmen als
  je geen aantal noemt). Zonder getal blijft de spreiding die er stond, en
  anders 20 ct. De knop loopt tot 100 ct.
- **AI en MCP:** tool `set_unison` (`on`, `voices`, `spread`). De MCP-server
  moet opnieuw starten voor hij de tool aanbiedt.

Let op: unison is luider dan één stem, omdat alle stemmen tegelijk klinken.
Het werkwoord meldt dat. `unison` is iets anders dan "pan de stemmen van
links naar rechts": dat verdeelt de stemmen over het stereobeeld.

Getest: recept-tests en de wasm-test; niet beluisterd.

### 2026-12-31 — editor: de CR-78 en de VL-1 op MIDI-noten (banken 35 en 36)
<!-- EN: editor: the CR-78 and the VL-1 on MIDI notes (banks 35 and 36) -->
- **Drumstel CR-78** (bank 35, `cr78-kit.mmbs`, 3 MB): basdrum 35/36,
  rimshot 37, snare 38 en 40 (helderder), hihat 42/44 en 46 open, bekken
  49/57 en 51 kort, tamboerijn 54, koebel 56, bongo 60/61, conga 62 gedempt,
  63 hoog en 64 laag, maracas 70, guiro 73 kort en 74 lang, claves 75. Vanaf
  velocity 96 klinkt de slag met accent. Dicht dempt open. Toms heeft de
  CR-78 niet.
- **Drumstel VL-1** (bank 36, `vl1-kit.mmbs`, 40 KB): Po op 35/36, Sha op
  38/40, Pi op 37, 42, 44 en 46. De chip kent geen accent: één laag, de
  aanslag regelt het volume.
- De samples komen uit de eigen modules (`tp_mmb_cr78`, `tp_mmb_vlrhythm`):
  `tools/mmb-wasm/drumbox-to-mmbs.mjs`. Een paar noten van de CR-78 zijn
  dezelfde klank met een andere stand van Tone, Decay of V/Oct. Beide banken
  staan in git. Patches "🥁 Drumstel CR-78" en "🥁 Drumstel VL-1" (menu Poly).
- Gemeten met de bounce: elke noot op velocity 40, 80 en 120 klinkt en loopt
  op; Po staat op 780 Hz en Pi op 1559 Hz. Niet beluisterd. Voor de Teensy:
  de banken als `35.mmbs` en `36.mmbs` op de SD-kaart.

### 2026-12-31 — editor: wereldpercussie in de sampler (banken 33 en 34)
<!-- EN: editor: world percussion in the sampler (banks 33 and 34) -->
- **Wereldpercussie** (bank 33, `world-percussion.mmbs`, 19 MB): conga's,
  bongo's, koebellen, agogo, cabasa, maracas, guiro, claves, houtblok,
  shakers, tamboerijn, castagnetten, handklap en vibraslap. Op de General
  MIDI-noten waar die bestaan (39, 54 tot 85), de rest op 86 tot 104. Patch:
  "🪘 Wereldpercussie" (menu Poly).
- **Handtrommels** (bank 34, `world-handdrums.mmbs`, 33 MB): darbuka 36 tot
  43, lijsttrommels 44 tot 49, cajon 50 tot 52, bobobo uit Ghana 53 tot 61,
  spleettrommel 62/63 en tabla 64 tot 83. Patch: "🪘 Handtrommels".
- Trommels en bellen hebben twee tot vier aanslaglagen en waar er meerdere
  opnames zijn wisselen die af (de bobobo: vier lagen met drie opnames). De
  tabla heeft geen lagen; de acht ghe-slagen staan elk op een eigen noot.
- Bronnen, alle vier **CC0**: Versilian Community Sample Library, Karoryfer
  Gogodze Phu Vol I (bobobo), FreePats World Percussion (darbuka doom/tak/pa,
  maracas, castagnetten) en de tabla uit Sonic Pi. Omzetten:
  `tools/mmb-wasm/world-to-mmbs.mjs`. Twee banken omdat één bank 256 samples
  aankan. De banken staan niet in git maar in de release (`banks.json`).
- Per instrument staat de hardste opname op -3 dBFS; de afstand tussen de
  lagen is in dB gehalveerd, anders is een zachte aanslag op een klavier
  bijna niet te horen. Opnames binnen één laag verschillen onderling tot
  5 dB: dat is hoe ze zijn opgenomen.
- Gemeten met de bounce: elke noot van beide banken op velocity 40, 80 en
  120 klinkt. Niet beluisterd. Niet gevonden met een vrije licentie: djembe,
  taiko, talking drum, udu, timbales, surdo, cuica, pandeiro.

### 2026-12-31 — editor: een elektronisch drumstel (bank 32), en de sampler kiest de goede trommel
<!-- EN: editor: an electronic drum kit (bank 32), and the sampler picks the right drum -->
- **Elektronisch drumstel** (bank 32, `cr8000-kit.mmbs`, 2 MB): de veertien
  stemmen van de CR-8000 op de General MIDI-noten. Basdrum 35/36, rimshot 37,
  snare 38/40, handclap 39, toms 41/43/45 en 47/48/50, hihat 42/44 dicht en
  46 open, bekken 49/51/57, koebel 56, conga 62/63/64, claves 75. Twee
  aanslaglagen: vanaf velocity 96 klinkt de slag met accent. Dicht dempt
  open. Patch: "🥁 Elektronisch drumstel (CR-8000)" (menu Poly).
- De samples komen uit de eigen CR-8000-module (`tp_mmb_cr8000`), los
  aangeslagen zonder en met accent: `tools/mmb-wasm/cr8000-to-mmbs.mjs`. Geen
  samples van derden. De bank staat in git.
- **Hersteld: de sampler speelde in de simulator soms een verkeerde zone.**
  Een kabel wordt lineair geresampled, dus een sprong in V/Oct die samen met
  de gate aankomt is op het eerste sample van een blok nog onderweg. Viel de
  gate-flank daar, dan koos de sampler de zone van een tussenwaarde: bij een
  drumstel een andere trommel (op de nieuwe toonhoogte) of stilte, bij een
  gewone bank een sample uit een ander toetsgebied. SAMPLER en TAPE STRIP
  lezen noot en velocity nu aan het eind van het blok (`mmb_in_last` in
  `mmb_abi.h`). Alleen de wasm-kant; op de Teensy speelt dit niet (geen
  resampling tussen MIDI-In en sampler).
- Gemeten met de bounce: alle 23 noten op velocity 60 en 120 achter elkaar,
  46 slagen, elk de goede stem (voor het herstel viel er in die reeks één per
  ronde weg). De test `wasmSamplerDrums` legt het vast: hij faalt op de oude
  sampler. Niet beluisterd. Voor de Teensy: de bank als `32.mmbs` op de
  SD-kaart zetten.

### 2026-12-30 — editor: het lint met een volumeduim, zoals de Ondes Martenot
<!-- EN: editor: the ribbon with a volume thumb, like the Ondes Martenot -->
- **👍 naast het lint** (schermtoetsenbord, ook in de speelmodus op de
  telefoon): het lint bepaalt alleen de toon, een strook links ervan laat
  hem klinken. Hoger op de strook is luider, loslaten is stil. Zo articuleer
  je met de duim en glijd of vibreer je met de andere hand.
- Zonder duim is het lint stil: je zoekt een toon op en laat hem dan horen.
  De toon blijft staan als je de vinger van het lint tilt, tot de duim
  loslaat.
- **⇄** zet de strook rechts, voor linkshandigen.
- De luidheid volgt de duim in een patch die de druk gebruikt (Ondes
  Martenot, MIXTUR). In een andere patch is de duim aan en uit.
- Gemeten in Chrome op telefoonformaat met twee aanrakingen op de Ondes
  Martenot: stil zonder duim, zacht met de duim laag, vijf keer zo hard met
  de duim hoog, uitsterven na loslaten. Niet op een echte telefoon geprobeerd.

### 2026-12-30 — fw 0.5.134: een akoestisch drumstel in de sampler, met afwisseling en afkappen
<!-- EN: An acoustic drum kit in the sampler, with round-robin and choke groups -->
Nog niet geflasht; de firmware compileert, op de Teensy is niets gemeten.
Niet beluisterd.
- **Sampler: afwisseling (round-robin).** Staan er meerdere zones op dezelfde
  noot en aanslag met de afwisselvlag, dan klinkt bij elke aanslag de volgende.
  Een roffel op één trommel klinkt daardoor niet als hetzelfde sample op een rij.
- **Sampler: afkapgroepen.** Een aanslag in een groep dempt de andere stemmen
  die in dezelfde groep klinken. De dichte hihat kapt zo de open hihat af.
- Beide zitten in het veld `loopMode` van een zone (bits 4–6 de groep, bit 7
  de afwisseling; `sample_bank.h`). Het bankformaat blijft versie 2; oude
  banken hebben die bits op 0 en klinken als voorheen. De Tape strip leest
  dezelfde banken en pakt het veld op dezelfde manier uit.
- **Bank 31: Drumstel (MuldjordKit).** Een akoestisch drumstel op de General
  MIDI-noten: basdrum 35/36, snare 38/40 (37 is de gedempte slag), hihat 42
  dicht, 44 pedaal en 46 open, vier toms op 41/43, 45/47, 48 en 50, crash
  49/57, china 52, ride 51/59 en de bel op 53. Drie tot zes aanslaglagen per
  trommel; basdrum, snare, toms, hihat en ride hebben twee of drie
  afwisselende samples per laag. 135 samples, 40 MB, stereo.
- De samples zijn de **MuldjordKit** van Lars Muldjord in de stereomix van
  FreePats, onder CC BY 4.0. Omzetten: `tools/mmb-wasm/muldjord-to-mmbs.mjs`.
  De bank staat niet in git maar hangt aan de release `banks`.
- **Patch "🥁 Drumstel (MuldjordKit)"** in het menu Poly: MidiIn → SAMPLER ×8
  → OUT. Hij werkt ook in de offline bounce.
- Gemeten in de bounce: elke noot klinkt op drie aanslagen oplopend in sterkte;
  de snare en de hihat lopen door drie samples, de basdrum door twee; een open
  hihat zakt na een dichte van −42 naar −81 dB. De hihat en de ride staan in de
  stereomix ver onder de trommels en zijn 4 tot 6 dB opgehaald; dat is op
  meetwaarden gedaan, niet op het gehoor.
- Open: de Teensy houdt per sample een kop van een halve seconde in PSRAM; bij
  135 stereosamples is dat ongeveer 12 MB. Of dat past, moet op het apparaat
  blijken; de kop kan korter (`samplerHead`).

### 2026-12-30 — fw 0.5.133: Rings en Plaits krijgen de ingangen van het origineel
<!-- EN: Rings and Plaits get the inputs of the original -->
Nog niet geflasht; de firmware compileert, op de Teensy is niets gemeten.
Niet beluisterd.
- **Rings: FM-ingang** met een eigen attenuverter (knop FM). Midden = uit,
  rechts omhoog, links omlaag; helemaal open is 1 eenheid CV een octaaf.
  In de simulator gemeten: een octaaf via FM is hetzelfde als een octaaf via
  Coarse.
- **Plaits: FM-ingang** met attenuverter, zoals het origineel. Met een kabel
  schaalt de knop de CV. Zonder kabel stuurt hij de ingebouwde envelope naar
  de toonhoogte: een dalende of stijgende tik per trigger (handig voor een
  kick). In het midden doet hij niets, dus bestaande patches klinken gelijk.
- **Plaits: Model-ingang**: telt op bij de Engine-knop, 1 eenheid CV loopt
  over alle 24 engines. De keuze wordt bij de trigger genomen, niet tijdens
  de noot, zoals het origineel.
- **Panelen**: Rings heeft op de onderste rijen vijf kolommen (FM-knop en
  FM-jack in het midden), Plaits zes jacks op de onderste rij en de FM-knop
  naast Fine. Beide panelen zijn in Chrome bekeken: niets overlapt.
- **Nagelopen**: het paneel toont elke ingang die de firmware heeft (0
  ontbrekend). Clouds heeft alle ingangen van het origineel. Nog niet: de
  audio-ingang van Rings (resonator op een extern signaal). De wasm kan het,
  de firmware nog niet; daarom staat de jack niet op het paneel.

### 2026-12-30 — bounce: een hele song per spoor
<!-- EN: bounce: a whole song, one wav per track -->
- **`tools/mmb-wasm/song-bounce.mts`**: neemt een songbestand uit ≣ Sporen
  (`.mmbsong.zip` of de uitgepakte map) en schrijft per spoor een wav,
  opnieuw gerenderd uit de patch, de MIDI en de knopbewegingen van dat
  spoor. De sporen zijn even lang en beginnen gelijk. Met `--mix` komt er
  een mix bij met volume, pan en mute zoals ≣ Sporen; `--only 1,3` rendert
  een deel. Zie [README-bounce](../tools/mmb-wasm/README-bounce.md).
- **Spoor zonder patch of zonder noten**: daarvan gaat de opname zelf mee
  (FLAC via ffmpeg), en het antwoord zegt dat erbij.
- **MCP**: de tool `render_song` doet hetzelfde.
- Geprobeerd op een song met vier sporen met patch (Harp, CMI, CS-80, DX7:
  36 s in 8 s) en op een song van drie FLAC-sporen zonder patch.

### 2026-12-29 — fw 0.5.132: AY, de geluidschip AY-3-8910 / YM2149
<!-- EN: AY, the AY-3-8910 / YM2149 sound chip -->
Nog niet geflasht; rekentijd op de Teensy niet gemeten. Niet beluisterd, en
niet naast een echte chip of een bestaande emulatie gelegd.
- **AY** (`tp_mmb_ay`): de chip van de ZX Spectrum 128, de Amstrad CPC, de
  MSX en (als YM2149) de Atari ST. Drie kanalen met elk een blokgolf; per
  kanaal Tone en Noise aan of uit en het volume: Level 0 tot 15 (ongeveer
  3 dB per stap) of de envelope van de chip. Een ruisgenerator
  (schuifregister van 17 bits, periode 1 tot 31) en een envelope met de acht
  vormen van de chip. Stereo uit; Spread verdeelt A, B en C.
- **Het karakter van de chip**: de toon komt van een deler van 12 bits op de
  klok, dus hoge noten zijn iets vals (A7 is op de Spectrum 27 cent te hoog,
  op de CPC 24 cent te laag); Clock kiest de computer (1,7734, 1 of 2 MHz).
  De envelope kan snel genoeg om zelf een toon te zijn; in de stand Buzz
  volgt hij kanaal A, voor de bas van de Atari ST. Decay laat het volume na
  de aanslag in stappen zakken, zoals een tracker dat in software deed.
- **Polyfoon**: de drie kanalen zijn een polygroep, MIDI-IN verdeelt de
  noten. Voorbeeldpatch "AY ×3 (Spectrum / Atari ST)" in het menu Poly; zes
  presets op de module.
- **Bron**: eigen code naar het gegevensblad van de AY-3-8910. De blokgolven
  zijn met polyBLEP gemaakt en niet op de klok van de chip; ruis en envelope
  lopen op de samplefrequentie mee.
- **Getest**: tien tests op de wasm (de deler per klok, blokgolf, het volume
  per stap, Decay, ruis, de envelope-vormen, Buzz, Spread, geen
  oversturing). De firmware bouwt.

### 2026-12-29 — fw 0.5.131: CRUSH (bitcrusher) en PITCH (toonhoogtevolger)
<!-- EN: CRUSH (bitcrusher) and PITCH (pitch follower) -->
Nog niet geflasht; rekentijd op de Teensy niet gemeten. Niet beluisterd, en
PITCH is alleen met gemaakte golven getest, niet met een stem of een snaar.
- **CRUSH** (`tp_mmb_crush`): Rate houdt elk sample vast (250 Hz tot de
  volle samplefrequentie, zonder filter, dus met spiegeltonen) en Bits rondt
  af op 1 tot 16 bits. Smooth trekt een lijn in plaats van een trap. Mix,
  Level, en CV-ingangen Rate+ en Bits+. Vijf presets; voorbeeldpatch
  "String + CRUSH" in het menu Solo.
- **PITCH** (`tp_mmb_pitch`): audio erin; V/Oct, Gate en Env eruit, plus
  Thru. Voor een stem tegelijk. Range Low volgt 28 tot 780 Hz, High 58 tot
  1570 Hz; Sens is de drempel, Glide laat de toon glijden, Octave verschuift
  hem. De methode is YIN (De Cheveigné en Kawahara, 2002), met het rekenwerk
  over de blokken verdeeld.
- **Gemeten op de kern** (sinus, zaag en een golf met een zwakke grondtoon,
  41 tot 1500 Hz): de gevolgde toon zit binnen 4 cent. De gate komt 32 tot
  57 ms na het begin van de toon in High en 71 tot 103 ms in Low. Een toon
  boven het bereik komt een octaaf te laag uit; ruis geeft geen gate.
- **Voorbeeldpatch** "Pitch volgt (schaduwstem)" in het menu Solo: een
  fluit die je speelt, en een CZ die via PITCH een octaaf lager meespeelt.
  Met AUDIO IN in plaats van de fluit volgt hij een stem; dat is niet
  geprobeerd.
- **CZ**: de schakelaar Ring werkte niet op de Teensy (de firmware las de
  schakelaar niet als aan/uit). Hersteld; in de editor werkte hij al.
- **Getest**: twaalf tests op de wasm. De firmware bouwt.

### 2026-12-29 — fw 0.5.130: CZ, een stem met phase distortion naar de Casio CZ-101
<!-- EN: CZ, a phase-distortion voice after the Casio CZ-101 -->
Nog niet geflasht; rekentijd op de Teensy niet gemeten. Niet beluisterd, en
niet naast een echte CZ gelegd.
- **CZ** (`tp_mmb_cz`): een stem zonder filter. Hij leest een sinus uit met
  een scheve fase; de knop DCW regelt de scheefheid en daarmee de felheid,
  met een eigen envelope (A D S R, hoeveelheid met Env, ook negatief) en Key
  om hoge noten minder fel te maken. Acht golfvormen: zaag, blok, puls,
  dubbele sinus, zaag-puls en drie resonanties. Twee lijnen: lijn 2 heeft een
  eigen golfvorm, Interval (halve tonen) en Detune (tot 50 cent); Line 1-2
  mengt en Ring vermenigvuldigt de twee. Een tweede envelope voor het volume.
  Ingangen V/Oct, Gate en DCW (CV, telt op bij de knop); uitgangen Out en
  W env (de DCW-envelope).
- **Anders dan het apparaat**: de envelopes zijn ADSR's in plaats van de acht
  stappen van de CZ, beide lijnen delen de envelopes, en er is geen ruis of
  vibrato in de stem zelf. De fasevormen zijn naar het gepubliceerde principe
  gebouwd (octrooi US 4,658,691), niet tegen een CZ geijkt.
- **Spiegeltonen**: de stem rekent op twee keer de samplefrequentie en de
  fase mag nooit sneller dan in vier samples door een knik. Gemeten op de
  kern (alle golfvormen, C4, C6 en F#7, DCW 0, 0,5 en 1): alles wat geen
  boventoon van de noot is blijft onder -43 dB ten opzichte van het geheel.
- **Voorbeeldpatch** "CZ ×4 (phase distortion)" in het menu Poly: vier
  stemmen door de mixer, het modwiel op de DCW-ingang. Zeven presets op de
  module (Brass, Resobas, E-piano, Klok, Orgel, Strijkers, Sync-lead); dat
  zijn eigen klanken, geen fabrieksklanken van de CZ.
- **Getest**: negen tests op de wasm (toonhoogte per golfvorm, DCW 0 is een
  sinus, resonantie schuift mee, beide envelopes, lijn 2 en Ring, de
  DCW-ingang). De firmware bouwt; er is nog 23,7 KB RAM1 vrij.

### 2026-12-29 — editor + bounce: morph afgerond, en de bounce speelt ZANG en de USER-bank van de DX7

- **Een lus in de morph wordt geweigerd.** Trek je in een morph-patch een
  kabel naar de MORPH-module vanuit iets dat zelf mee morpht (een module met
  een gemorphte knop of een gewogen ingang), dan komt die kabel er niet en
  zegt de editor waarom. Tot nu toe meldde het MORPH-paneel het alleen
  achteraf. MIDI-IN, een eigen LFO of een eigen envelope mogen altijd. Geldt
  in de patcher en in de matrix; een lus die er al lag blijft staan en wordt
  nog steeds gemeld.
- **Een oude morph is meteen zelfstandig.** Een morph die bewaard is voordat
  hij zijn eigen tabellen droeg (voor 28 december) krijgt ze nu bij het laden
  van het project, als A en B er nog zijn. Exporteren of voorstellen werkt
  dan zonder eerst de schuif te bewegen.
- **Bounce: `--lyric` en `--dx7-user`.** De lyricbank van ZANG (`.mmbl`) en
  de USER-bank van de DX7 (`.syx`, 32 voices) staan in de browser en niet in
  de patch; de bounce kon ze dus niet spelen. Nu geef je ze als bestand mee,
  ook via de MCP-tool `render_patch` (`lyric`, `dx7User`). Zonder bestand
  zegt de uitvoer onder `waarschuwingen` welke bank ontbreekt. Zie
  [`tools/mmb-wasm/README-bounce.md`](../tools/mmb-wasm/README-bounce.md).
- Getest: lus en tabellen met unittests (16), de bounce met een proefbank
  voor ZANG en twee proefbanken voor de DX7 (13 van 13). Niet in de browser
  geprobeerd en niet met een echte lyricbank of een echte DX7-bank.

### 2026-12-29 — fw 0.5.129: CR-8000, ritmebox naar de Roland CompuRhythm CR-8000
<!-- EN: CR-8000, a rhythm box after the Roland CompuRhythm CR-8000 -->
Nog niet geflasht; rekentijd op de Teensy niet gemeten. Niet beluisterd naast
een echt apparaat.
- **CR-8000** (`tp_mmb_cr8000`): veertien stemmen: basdrum, snare, lage en
  hoge tom, lage, midden- en hoge conga, koebel, claves, handclap, rimshot,
  bekken, dichte en open hi-hat. Zestien ritmes met maat A en B, tempo,
  start/stop, externe klok (een puls per tel), reset, accent en vijf
  groepsvolumes (Bass, Snare, Drums, Metal, Perc). Elke stem heeft een eigen
  gate-ingang om hem los te spelen; de ingang Acc geeft zo'n losse slag het
  accent. Uitgangen: stereo, Step, Bar en Acc.
- **Bron van de stemmen**: de Roland CR-5000/8000 Service Notes (eerste
  editie, 8 december 1981). Uit de afregeltabel (serienummers vanaf 101300)
  komen de frequenties (BD 88 en 57 Hz, SD 333 en 227 Hz, toms 106 en 152 Hz,
  conga's 200, 294 en 690 Hz, claves 2,33 kHz, koebel 800 en 555 Hz, de zes
  blokgolven van hi-hat en bekken 794 tot 283 Hz), de niveaus aan de uitgang
  en de uitsterftijden. Uit de beschrijving: BD en SD uit twee
  bridged-T-netwerken, toms waarvan de toon met de sterkte meezakt, de hoge
  conga geklemd op diodes, de rimshot uit twee blokgolven die bij de aanslag
  opnieuw starten, de handclap uit ruis met zaagtandstoten. Accent op maximum
  is +12 dB, zoals de tabel aangeeft.
- **Eigen invulling.** De filters rond de blokgolven en de ruis zijn niet uit
  het schema overgenomen, de mate van toonzakking bij toms en conga's is
  geschat, en "decay time" is gelezen als de tijd tot 10 % van de piek.
- **De ritmes zijn niet die van de CR-8000.** Het zijn eigen patronen in de
  gangbare stijlen (Rock 1 tot 3, Disco 1 en 2, Funk, Shuffle, Slow rock,
  Swing, Waltz, Bossa nova, Samba, Mambo, Cha-cha, Rhumba, Reggae). De
  patronen van het origineel zitten in het ROM van de processor en staan niet
  in de Service Notes.
- **Gemeten** (native, losse slagen): de piekniveaus per stem volgen de tabel
  binnen ongeveer 10 %; de uitsterftijd klopt bij toms, conga's, claves en
  hi-hats, en is korter dan de tabel bij de basdrum (78 tegen 96 ms) en het
  bekken (255 tegen 380 ms).
- **Editor**: paneel van 22 HP met display voor de ritmenaam, uitleg per
  knop, receptcatalogus (cr8000, compurhythm), speelfront, voorbeeldpatch
  "CR-8000 (ritmebox)" onder de solo-instrumenten. Volgt het patchtempo.
- **Tests**: `sim/wasmCr8000.test.ts` (elke stem op zijn ingang, frequenties
  uit de tabel, accent tot vier keer, dicht dempt open, stappen per ritme,
  start en externe klok).

### 2026-12-28 — fw 0.5.128: de Casio VL-1 als twee modules (VL-TONE en VL-RHYTHM)
<!-- EN: The Casio VL-1 as two modules (VL-TONE and VL-RHYTHM) -->
Nog niet geflasht; rekentijd op de Teensy niet gemeten. Klank nog niet
beluisterd en niet tegen een echt apparaat geijkt.
- **VL-TONE** (`tp_mmb_vltone`): de stem. Tien golfvormen (Piano, Fantasy,
  Violin, Flute, Guitar 1 en 2, English Horn, Electro 1 tot 3), allemaal
  pulsvormen op een raster van zestienden van de periode. De envelope loopt in
  15 niveaus met stappen van 12 ms; een RC-schakeling erachter rondt de
  trapjes. De acht cijfers van het ADSR-getal van de VL-1 zijn acht knoppen
  van 0 tot 9 (Sound, Attack, Decay, Sus lvl, Sus time, Release, Vibrato,
  Tremolo), plus de octaafschuif en de stemschroef. Mono, zoals het origineel.
  De vijf fabrieksklanken en de voorbeelden uit de handleiding staan als
  presets.
- **VL-RHYTHM** (`tp_mmb_vlrhythm`): de ritmebox. Drie klanken: Po (blokgolf
  ~780 Hz, 38 ms), Pi (dezelfde stoot op dubbele snelheid, 19 ms) en Sha
  (ruis uit een schuifregister, 160 ms). Tien ritmes: March, Waltz, 4-Beat,
  Swing, Rock 1, Rock 2, Bossa nova, Samba, Rhumba, Beguine. Tempo, Run,
  externe klok (een puls per tel) en reset zoals de RHYTHM-module; de drie
  klanken zijn ook los te spelen via de ingangen Po, Pi en Sha.
- **Bron.** Golfvormen, envelope-tabellen, de RC-schakeling, de drumklanken
  en de patronen komen uit de VL1-emulator van PolyValens (2006), vrijgegeven
  onder CC0-1.0 of MIT (github.com/linuxmao-org/VL1-emulator). Dat is zelf een
  emulatie. De code hier is eigen (`mmb_dsp/vl_tone.h`, `mmb_dsp/vl_rhythm.h`):
  pulsen met polyBLEP in plaats van 16× oversampling.
- **Vergeleken met die emulatie** (hun code native gebouwd, dezelfde noot):
  boventonen binnen ongeveer 1 dB, het verloop van de envelope binnen 0,5 dB
  (mediaan), begin en einde van de noot binnen enkele tientallen ms. Electro 3
  met tremolo wijkt tot 5 dB af in de boventonen. Sterkste alias bij een
  grondtoon van 1,35 kHz: −46 tot −57 dB.
- **Wat afwijkt of onzeker is.** Vibrato en tremolo volgen de emulatie
  (15/cijfer en 35/cijfer Hz: een hoger cijfer is trager), terwijl de
  handleiding zegt dat een hoger cijfer meer effect geeft. De Electro-klanken
  springen op een vaste 10,4 ms (tempostand 4); op de VL-1 volgt dat het tempo.
  Tempo is hier in bpm per tel, niet de schaal −9..+9.
- **Editor**: panelen met display voor de klank- en ritmenaam, uitleg per
  knop, receptcatalogus (casio, vl1), speelfront, voorbeeldpatch "VL-1 (stem +
  ritme)" onder de solo-instrumenten. VL-RHYTHM volgt het patchtempo.
- **Tests**: `sim/wasmVl1.test.ts` (toonhoogte per golfvorm, envelope-stappen,
  de tien patronen per kwart tel, duur van Po/Pi/Sha, start en externe klok).

### 2026-12-28 — fw 0.5.127: de Teensy voert een morph-patch zelf uit (MORPH-module)
<!-- EN: The Teensy runs a morph patch itself (MORPH module) -->
FW-MORPH-1 en FW-MORPH-2 uit [plans/morph-a-b.md](plans/morph-a-b.md). Compileert
voor de Teensy 4.1; nog niet geflasht en niet op het apparaat gemeten.
- **MORPH** (`tp_mmb_morph`, kern `mb::runtime::Morph`): de stand van een
  morph-patch als module. Stand = `t0` + `depth` × de cv-ingang, begrensd op
  0 (patch A) en 1 (patch B). Uitgang `t` geeft de werkelijke stand; `slew`
  (standaard 5 ms) strijkt de stapjes van een mod wheel glad.
- **Gewogen kabels** (FW-MORPH-1). Een kabel met `"morph"` in de config
  (`a`, `b`, `as`, `bs`, `ax`, `bx`) krijgt een gewicht dat de stand volgt.
  Audio: de kabel loopt via een verborgen mixer-ingang en `AudioGraph::setMorph`
  zet de gain. CV: een ingang met zo'n kabel wordt een gewogen som van al zijn
  voeders (`CvGraph::Sum`); zonder morph-kabel blijft "de laatste verandering
  wint" gelden. Patches zonder morph merken hier niets van.
- **MorphRuntime** (FW-MORPH-2) leest `patch.morph` uit de config: de
  MORPH-module en per gemorphte knop een tabel met waarden over de stand. Per
  CV-tik de kabelgewichten, om de vier tikken de knoppen, en alleen knoppen
  waarvan de waarde verandert. De taper zit in de tabel; de firmware
  interpoleert of kiest de dichtstbijzijnde stap (schakelaars, toggles).
- De rekenregels (`mb::runtime::morph`: gewichten, tabellen) staan in de kern
  en zijn daar getoetst (`test_morph.cpp`, 6 tests; 148 kerntests groen).
- **Te meten als de Teensy weer aan de pc hangt**: of een LFO op de morph
  zonder tikken klinkt (gains gaan per CV-tik, niet per sample), de rekentijd
  van de knoppen bij een 8-stemmige morph, en of de CV-som zich hetzelfde
  gedraagt als in de simulator.

### 2026-12-28 — editor: de morph sturen met een kabel (MORPH-module)

- **De stand van een morph is nu een module in het rack**: MORPH, met de
  knoppen Stand, Diepte en Slew, een CV-ingang en een uitgang. De schuif op
  het MORPH-paneel is de knop Stand. Wat je in de CV-ingang steekt beweegt de
  morph: mod wheel, aftertouch, een LFO, een envelope, een CvMath.
- **Stuur met** op het MORPH-paneel legt die kabel voor je: mod wheel
  (MIDI-IN Mod), aftertouch (MIDI-IN Press), pitch bend (via een CvMath die
  het bereik opschaalt) of een LFO (er komt een LFO in het rack). Een kabel
  die je zelf trekt toont het paneel als "kabel: …".
- **Diepte**: 100 % is de hele weg van A naar B. Bij LFO en bend is dat
  vanuit het midden, dus een halve slag per kant; 50 % is een kwart per kant.
  De eerste versie van vandaag liep op 50 % al tegen de randen (Marks proef).
  De LFO begint op 50 %, bend op 100 %.
- **Eén diepte bij de LFO** (na Marks melding dat paneel en LFO twee
  verschillende dieptes toonden): de diepte op het paneel is de knop Depth
  van de LFO zelf. De Diepte van de MORPH staat daarbij op een halve slag
  (plus of min), zodat Depth 1 precies van A naar B gaat. Draai je toch aan
  beide, dan toont het paneel wat er samen uitkomt.
- **De sturing hoort bij de patch**: de MORPH-module, zijn kabels en de
  hulpmodules blijven bij een schuifbeweging bewaard en gaan naar de Teensy
  (firmware 0.5.127 en later; oudere firmware krijgt de vorm van vroeger,
  alleen kabels met gewicht ≥ 0,5). De schuif zelf gaat als een knopbeweging
  naar de Teensy, zonder nieuwe config.
- **Een morph-patch is zelfstandig** (aanvulling, zelfde dag). De patch
  draagt zelf wat er beweegt: de soort van elke gewogen kabel (`morph`) en
  de knoptabellen (`Patch.morph.controls`, dezelfde die de Teensy krijgt).
  Daardoor werken schuif en sturing ook waar A en B ontbreken: in een
  geëxporteerde patch, een patch uit de pool en in de bounce. Zonder A en B
  kan de editor de fusie niet opnieuw mengen en niet bewaren in A of B; het
  paneel zegt dat. In de eerste versie van vandaag deed de sturing in een
  geëxporteerde morph niets. Een morph van vóór vandaag krijgt zijn tabellen
  bij de eerste schuifbeweging.
- **Je eigen voorstel openen** (Marks melding: de LFO was niet verbonden).
  Een morph uit de pool of uit een bestand is een kopie op een eigen rack.
  Stonden A en B nog in het project, dan vond de kopie ze terug op hun id
  en mengde de schuif hem opnieuw uit patches op een ander rack: de kabel
  naar de MORPH-module raakte los. Bij het inlezen krijgen A en B van de
  kopie nu een verse id (`addPatchSnapshot`), en `upsertMorph` weigert een
  morph op een ander rack dan A en B (`morphParents`).
- **De bounce volgt de MORPH-module** (`tools/mmb-wasm/bounce.mts`): per
  render-quantum de kabelgewichten en de gemorphte knoppen. Getoetst: een
  LFO van 2 Hz laat de helderheid in de render op en neer gaan (aandeel
  boven 1 kHz tussen 0,02 en 0,09), zonder sturing staat ze stil; ook met
  vier stemmen.
- Hersteld: in een poly-patch vonden de sturing en de schuif de gewogen
  kabels per stem niet (`setCableWeight` kende alleen de naam zonder stem).
- **Morph onder een andere naam…** in Bewaar ▾: een tweede morph tussen
  dezelfde A en B, met een eigen stand en een eigen sturing. Twee morphs op
  één rack delen de MORPH-module; knoppen en kabels zijn per patch.
- **Rondlopen**: stuurt een module de morph die zelf mee morpht (een
  gemorphte knop of een gewogen ingang), dan meldt het paneel dat in rood.
  De kabel wordt niet geweigerd.
- In de simulator draait dezelfde kern als wasm en meldt de module zijn
  stand; de editor zet daarmee kabelgewichten en knoppen (`morphMod.ts`). Een
  CV-ingang met een morph-kabel telt zijn voeders nu op, zoals de firmware.
- De losse instelling van eerder vandaag (`Patch.morph.mod`) wordt bij het
  openen omgezet naar kabels.
- Niet: CMI-profielen (Page 4) volgen alleen de schuif. Gates en
  keuzeschakelaars springen halverwege. De simulator en de bounce
  interpoleren knoppen tussen 17 tabelpunten (binnen 1 % van de exacte
  taper), zoals de Teensy.
- Code: `recipe/morphModule.ts` (`setMorphSource`, `readSteer`),
  `recipe/morph.ts` (`morphOwn`, `morphCycle`, `morphTable`), `teensyLink.ts`
  (`morphFw`), `sim/AudioEngine.ts` (`morphStand`). Gemeten in Chrome met de
  echte engine: mod wheel 0 → 127 brengt de stand van 0 naar 1, de cutoff van
  150 naar 6000 Hz en de kabelgewichten van 1/0 naar 0/1, en terug; een LFO
  op 50 % zwaait bij de schuif in het midden tussen 0,25 en 0,75. Niet op
  gehoor en niet met een echt keyboard geprobeerd.

### 2026-12-27 — editor: glijden en buigen werken op elke patch met een MIDI-IN

- Op de Martenot, de Mixtur en andere patches zonder bend-kabel deden het
  lint (〰), *opzij: buigen* en het pitchwiel op het scherm niets: de MIDI-IN
  gaf de bend niet door (B→P stond uit). De editor zet dat nu zelf aan, de
  eerste keer dat je buigt of het lint aanraakt. De knop *MIDI-IN
  klaarzetten* is daarmee weg.
- Het lint zet het bendbereik op ±24 en geeft de patch zijn eigen bereik
  terug zodra je weer op het klavier speelt.
- Een patch die de bend zelf bekabelt (CS-80), wordt niet dubbel gebogen.
- Nieuwe Martenot- en Mixtur-patches hebben B→P al aan, dus ook het
  pitchwiel van een echt keyboard werkt daar.
- Nieuwe stand *opzij: wisselen + vibrato*: wiebelen op een toets geeft
  vibrato, zoals op de toetsen van de ondes Martenot, en pas voorbij de rand
  wisselt de noot. Ligt de vinger stil, dan wordt de toon weer zuiver.

### 2026-12-26 — fw 0.5.126: geen fluittoon meer na een noot in Elements
<!-- EN: No more whistling after a note in Elements -->
Nog niet geflasht; op de Teensy niet beluisterd.
- Bij een hoge Geometry of een hoge noot kon Elements na het loslaten gaan
  fluiten: een toon rond 10,5 kHz die in een paar seconden tot bijna vol
  niveau groeide. Gehoord op noot 62 van *Elements solo (stuiterbel)*; het
  gebeurde ook met Bow op 0.
- **Oorzaak**: de onderste acht boventonen hebben elk een strijklus. Is die
  maar 2 of 3 samples lang (een boventoon boven 8 kHz), dan kan hij via de
  strijktabel gaan rondzingen. Dit zit in de originele code van Mutable
  Instruments.
- **Oplossing**: lussen korter dan 4 samples draaien niet meer mee. De gewone
  filters voor die boventonen blijven klinken.
- **Gemeten op de pc**: noot 36 t/m 96 op tien Geometry-standen, geen toon
  blijft hangen. Klank bij lage Geometry en lage noten bit voor bit gelijk;
  met Bow open onder 7,5 kHz geen meetbaar verschil, daarboven hooguit 2 dB.
- Code: `mi-elements/elements/dsp/resonator.cc`; test in
  `sim/wasmElementsCv.test.ts`.

### 2026-12-26 — Een patch uit een link speelt met zijn eigen samplebank

- Had je in de Simulatie-tab ooit zelf een bank gekozen voor een nummer, dan
  ging die keuze ook voor op een patch die je via een link opende
  (`?patch=`). Een strijkerspatch kon zo als taiko klinken. Een patch uit een
  link gebruikt nu zijn eigen bank, of anders de standaardbank voor dat
  nummer. Ook na herladen.
- Je onthouden keuze blijft staan voor je andere patches. Kies je in de patch
  uit de link zelf een bank, dan telt je keuze daar ook weer.
- Een bank die traag binnenkomt overschrijft de bank die daarna gevraagd is
  niet meer. De freestyle-machine slaat de onthouden keuze ook over.
- Code: `sim/bankAutoLoad.ts` (`setFromLink`), `sim/SamplerBankBar.tsx`.

### 2026-12-25 — Snellere reactie op toetsen en knoppen (ED-SM-1)

- Van toets tot geluidsuitgang ging het van ongeveer 45 naar 20 ms (Chrome op
  Windows, gemeten met echte toetsaanslagen op Synthex, E-piano en DX7). Bijna
  al die tijd zat in de geluidsbuffer van de browser; de editor vraagt nu de
  kortste.
- In de Simulatie-tab staat **Reactie: snel / veilig**. Snel is standaard op
  een computer, veilig (zoals het was) op een telefoon of tablet. Hoor je
  tikken, kies dan veilig. De keuze geldt na herladen.
- De OUT-knop en de mixerknoppen reageren in 30 ms in plaats van 120 ms. De
  bounce doet hetzelfde.
- Uitval geteld in de browser: nul bij zes zware patches met twaalf noten
  tegelijk, en nul in 8 s freestyle. Bij een eerdere proef viel er alleen
  tijdens het laden van patches soms een paar milliseconden weg. Niet gemeten
  op een trage computer, een telefoon, Firefox of Safari.
- Code: `sim/audioLatency.ts`, `sim/LatencySelect.tsx`; drie nieuwe tests.

### 2026-12-25 — Songbestanden met FLAC: vier keer zo klein

- De editor leest in een songbestand (`.mmbsong.zip`) nu ook FLAC per spoor,
  via een link (`?song=`), van schijf en uit de library. De browser decodeert
  op de samplerate van het bestand, en de editor controleert de lengte: de
  sporen blijven precies gelijk lopen.
- `song-pack` schrijft voortaan FLAC, 16 bit. In de lijst kan `"audio"` ook
  `"flac24"` zijn (24 bit) of `"wav24"` (zoals voorheen). FLAC vraagt ffmpeg.
- Gemeten met Thuis (acht sporen, 29 s): de opnames gaan van 67 MB naar 10 MB,
  in 24 bit naar 24 MB. De patches en MIDI erbij zijn nog 6 MB.
- In Chrome monster voor monster vergeleken met de wavs: 24 bit is exact
  gelijk, 16 bit wijkt hooguit 0,9 stap van 16 bit af. Safari en een
  echte telefoon zijn niet geprobeerd.
- De editor zelf bewaart songs nog als wav, 24 bit. Code: `sim/trackAudio.ts`;
  drie nieuwe tests.

### 2026-12-25 — Song uit een link: voortgang tijdens het laden

- Een link met `?song=` toonde tot het bestand binnen was een leeg raster van
  vier sporen, zonder melding. Bij 74 MB op een telefoon leek dat de song zelf
  (melding van Mark). Nu staat er "Song laden… 23 van 74 MB" met een balk, de
  pagina scrolt naar ≣ Sporen, en opnemen kan pas als de song er is.
- Herlaadt de pagina halverwege, dan begint het laden opnieuw. Eerst bleef hij
  dan leeg, omdat `song=` al uit het adres was.
- Uitpakken maakt geen dubbele kopie van de audio meer.
- Nagebootst in Chrome op telefoonformaat met 40 Mbit en de song Thuis (acht
  sporen): na 15 s staan alle acht erin, en alle acht klinken. Niet op een
  echte telefoon geprobeerd. Code: `sim/songLoading.ts`; één nieuwe test.

### 2026-12-25 — Mixerknoppen bewegen live mee (editor en bounce)

- Volume en pan van MIXER, MIXER 8 en MIXER 16 deden niet mee als de
  MIDI-speler knopbewegingen afspeelde: de simulator kon ze alleen verwerken
  door alles opnieuw op te bouwen, en dat doet afspelen niet. Nu glijden ze in
  20 ms naar hun stand, zoals de OUT-knop.
- Zelf aan een mixerknop draaien bouwt de simulator ook niet meer opnieuw op.
  Klinkende noten lopen dus door.
- De bounce doet hetzelfde. In Chrome nagemeten met de 6-stemmige
  ladder-filter: volume naar 0,2 en pan naar links geven in editor en bounce
  hetzelfde niveau en hetzelfde moment. Eén nieuwe test.

### 2026-12-25 — Bounce: knopbewegingen doen mee (tools, ED-BN-1)

- `bounce.mts` en de MCP-tool `render_patch` spelen de knopbewegingen van een
  take mee. Staat er een `.auto.json` met dezelfde naam naast de .mid, dan gaat
  dat vanzelf; `--auto <bestand>` kiest een ander, `--auto none` laat ze weg.
- Zelfde regels als de MIDI-speler.
- Nagemeten met twee echte takes van 12 oktober tegen hun eigen opname: de
  helderheid ligt er 0,03 en 0,08 octaaf naast, zonder knopbewegingen een halve
  octaaf. Zonder automation is de uitvoer op zes patches monster voor monster
  gelijk aan de vorige versie. Drie nieuwe tests.
- De MCP-server moet opnieuw gestart worden om `auto` te kennen.

### 2026-12-25 — ≣ Sporen: van een spoor naar zijn patch en MIDI

- In de editor is de naam van een spoor een link (↗). Een klik maakt de patch
  van dat spoor actief, als nieuwe patch "Spoor <naam>" in het project, en zet
  de MIDI van het spoor met de knopbewegingen in de MIDI-speler; de editor gaat
  naar de Simulatie-tab. Nog eens klikken geeft geen tweede kopie.
- Alleen bij sporen waar een patch of MIDI in zit, en niet in de speelmodus.
- Code: `sim/trackOpen.ts` (2 tests). In Chrome geprobeerd met de proefsong van
  de kerstkaart: spoor 3 en spoor 1 openen hun eigen patch en .mid, en de partij
  klinkt in de MIDI-speler.
- Niet geprobeerd: een spoor met knopbewegingen, en een telefoon.

### 2026-12-25 — Een song openen via een link (`?song=`), en song-pack (tools)

- `https://editor.musicbrain.nl/?song=<url>` haalt een songbestand
  (`.mmbsong.zip`, hooguit 200 MB) op en zet het in ≣ Sporen; het paneel gaat
  open op de Simulatie-tab. ▶ speelt de sporen. De server van het bestand moet
  de editor toelaten (`Access-Control-Allow-Origin`). Geen token nodig.
- `tools/mmb-wasm/song-pack.mts lijst.json` maakt zo'n songbestand buiten de
  editor: per spoor een wav, en als ze er zijn de .mid en de patch (pool-slug,
  bestand, url of `catalog:`), met `set` zoals de bounce. Hooguit acht sporen.
- Geprobeerd: vier stukken van de kerstkaart (harp, CMI, CS-80, DX7) ingepakt
  tot 34 MB, via een link geopend in Chrome vanaf een andere server: vier
  sporen met audio, MIDI en patch, volume en pan uit de lijst, de klok loopt.
- Niet geprobeerd: het geluid op het gehoor, een telefoon, een bestand van 200 MB.
- Er is nog geen knop om van een spoor naar zijn patch en MIDI te gaan; die
  zitten wel in het songbestand.

### 2026-12-25 — ≣ Sporen: acht sporen, en een song naar de library en terug

- **＋ 4 sporen erbij** onder spoor 4 maakt van een song acht sporen. Het geldt
  per song en blijft staan bij bewaren in de browser, in het songbestand en in
  de library. Terug naar vier kan zolang spoor 5 t/m 8 leeg zijn. Oude songs
  blijven vier sporen.
- **⤒ library** zet de song in de library op musicbrain.nl, met het token van
  Simulatie → Library: `<group>.song.json` (tempo, sporen, MIDI, knopbewegingen,
  patches) en per opgenomen spoor een wav, in de map `opnames/songs`, group
  `mmbsong-<naam>-<datum>-<tijd>`. **☁ uit library** toont de songs daar,
  nieuwste eerst, en laadt er een.
- Het songbestand op schijf (zip) is niet veranderd; de library krijgt dezelfde
  bestanden los, omdat een zip daar niet als soort bekend is.
- Code: `sim/song.ts` (`songSlots`), `sim/songLibrary.ts`, `songParts` en
  `songFromParts` in `sim/songFile.ts`; 6 nieuwe tests.
- In Chrome geprobeerd: vier naar acht sporen, een songbestand met zes en met
  acht sporen inlezen, acht sporen afspelen (de klok loopt, geen fouten), en de
  rondreis naar een nagebootste library en terug.
- Niet geprobeerd: de echte library (of die `.song.json` aanneemt en de wavs
  publiek teruggeeft), acht sporen op een telefoon, en het geluid van acht
  sporen tegelijk op het gehoor.

### 2026-12-25 — Editor: een link opent een patch met een partij erbij (`&midi=`, `&set=`, `&bank=`)

Een link naar de editor kon alleen een patch uit de pool openen (`?patch=<slug>`).
Nu kan dezelfde link ook een partij klaarzetten en de patch per partij anders
instellen. Aanleiding: de kerstkaartmuziek, met per instrument een link.

- `&midi=<url>` haalt een .mid op en zet hem in de MIDI-speler; de editor opent
  op de Simulatie-tab met de MIDI-speler als bron. Afspelen start niet vanzelf:
  een browser laat pas geluid toe na een klik, dus de bezoeker drukt op ▶.
  De server van de .mid moet de editor toelaten (`Access-Control-Allow-Origin`).
- `&auto=<url>` haalt de .auto.json van die partij erbij (knopbewegingen).
- `&set=module.control=waarde` zet een knop anders dan in de patch; herhaalbaar.
  `module` is een module-id, een typeId, een typeId zonder `tp_mmb_`, of de naam.
- `&bank=NN=bestand.mmbs` zet een andere samplebank op bank-knop NN;
  `&bank=bestand.mmbs` doet dat op de bank-knop van de sampler in de patch.
  De link wint van een eerdere eigen bankkeuze voor die knop.
- `set` en `bank` schrijven zoals `--set` en `--bank` van de bounce, en gelden
  alleen samen met `patch=`: een link verandert nooit de patch die je open had.
- Wat niet lukt (onbekende module of knop, bank niet op de server, .mid niet
  bereikbaar) komt in één melding; de rest van de link gaat door.
- Code: `editor/src/modular-mb/sim/linkOpen.ts` (5 tests). In Chrome geprobeerd
  met `choir-eq-comp-at-2`, bank 27 en een .mid van een andere server: de bank
  staat erin, de partij staat klaar en klinkt na één klik op ▶.
- Nog niet: met `&mode=play` is de MIDI-speler niet zichtbaar, dus een link met
  `midi` opent altijd de editor. Een song (vier sporen) openen via een link kan niet.

### 2026-12-24 — fw 0.5.125: minder aliasing in Tube Amp en Fuzz
<!-- EN: Less aliasing in Tube Amp and Fuzz -->
Uit FW-AU-24. Nog niet geflasht; de rekentijd op de Teensy is niet gemeten.
- **Tube Amp op vol**: sterkste alias onder 10 kHz van −38 naar **−69 dB**
  (sinus 3457 Hz) en van −70 naar **−93 dB** (zaag A3). Oorzaak: elke trap
  had een eigen oversampler, en wat bij het terugrekenen naar 44,1 kHz net
  boven 22 kHz doorlekte, mengde de volgende trap naar het hoorbare gebied.
  Nu loopt de hele keten (twee triodes, toonstack, eindtrap) binnen één
  oversampler, met een laagdoorlaat op 18 kHz na trap 1 en vóór de eindtrap
  (de capaciteit van een echte buistrap) en ADAA op de drie vervormers.
- **Fuzz op vol**: van −44 naar **−61 dB** (sinus) en van −65 naar **−76 dB**
  (zaag). Een laagdoorlaat op 14 kHz tussen de twee trappen: de tweede trap
  krijgt een flank in plaats van een sprong.
- **Klank**: Tube Amp gelijk (niveau binnen 0,01 dB, boventonen tot 16 kHz
  binnen 0,3 dB; zaag A3 op Drive 0,5 en 1). Fuzz even luid; de hoge
  boventonen (rond 5 kHz en hoger) verschillen tot 3 dB. Studio, Overdrive
  en Distortion zijn ongewijzigd. Tube Amp heeft 16 samples vertraging in
  plaats van 48.
- **Rekentijd**: ADAA was in fw 0.5.107 uit de Tube gehaald omdat een `log`
  per sample de Teensy liet vastlopen. Nu zonder bibliotheekaanroepen:
  `fastLog`, `fastExp`, `tanhFast` in `mmb_dsp/adaa.h` (bits en een korte
  veelterm). Tube Amp gebruikt één oversampler in plaats van drie en geen
  `tanh` meer per sample; geschat komt hij rond de huidige 26 % uit, maar
  dat is een telling van bewerkingen, geen meting. Op de pc is Fuzz 3×
  lichter en Tube Amp 1,8× zwaarder (de pc wacht op één lange rekenketen;
  dat zegt weinig over de Teensy). **Na het flashen eerst meten**:
  `{"type":"bench","what":"tube"}` en `"drive"`.
- `SoftLimit` zet de uitgang vast op ±1: bij een onzinnig grote ingang kwam
  er 1,00003 uit (de invariantentest `bitcheck/check.sh oversample` faalde
  daar al op; nu slaagt hij).
- De VST-plugins gebruiken dezelfde kernen en zijn niet opnieuw gebouwd.
- Tests: `sim/wasmAlias.test.ts` met strengere grenzen (Tube Amp −62/−87,
  Fuzz −54/−70), `bitcheck/check.sh tube` en `oversample`, vitest 1772,
  `pio run`.

### 2026-12-25 — Bounce: een patch en een .mid naar wav, zonder browser (tools, ED-BN-1)

Geen nieuwe firmware en geen wijziging aan de editor.

- **`tools/mmb-wasm/bounce.mts`**: patch (slug uit de pool, json, url of
  `catalog:<label>`) plus een .mid erin, stereo wav eruit. 12 tot 100 keer
  sneller dan realtime, bij dezelfde invoer altijd dezelfde uitvoer. Niveau
  als in de editor, niet genormaliseerd. Opties: samplerate, uitklank, knoppen
  overschrijven (`--set sampler.bank=27`), een andere bank, f32/i24/i16.
- **Zelfde klank als de simulator**: de bounce laadt de worklet-code van de
  editor zelf (`mmb-worklet.js`) en gebruikt de graaf-uitvouwer, de
  bankparser, de CMI-tabellen en de patchcontrole van de editor. Nagebouwd is
  alleen het doorgeven van signalen: kabels, mixers, OUT, het klavier-gemak.
- **Materiaal**: samplerbanken uit `editor/public/banks` (ook voor de
  tape-strip), de fabrieksbanken van de DX7, de golftabel van de CMI uit de
  patch. Niet: lyricbank van ZANG, USER-bank van de DX7, getekende golven,
  automation, AUDIO IN.
- **MCP**: de tool `render_patch` in `tools/mmb-mcp`, ook met een lijst noten
  in plaats van een .mid en op de actieve patch van het werkproject.
- **Gemeten** tegen de echte engine in Chrome (`bounce-vergelijk.mts`,
  44,1 kHz): negen patches zijn bit-gelijk, elk monster hetzelfde getal
  (Synthex ×8, Mellotron-fluit, Fairlight CMI, Martenot + Diffuseur, SID met
  LFO, E-piano ×12, Choir-EQ-comp, Sampler auto-wah + FET, Axel F). Met een
  mixer van meer dan twee kanalen scheelt het de laatste bit (DX7 ×8:
  −141 dB), en met chorus of reverb daarachter tot −88 dB (CS-80 koper):
  Chrome telt de kanalen in een andere volgorde op (afgeleid, niet
  nagemeten). Twaalf patches gemeten, elf gelijk. Alle 27 patches uit de
  publieke pool renderen met geluid.
- **Hersteld na de eerste commit** (5696ee05): de vertraging op een kabel
  tussen twee modules was één of twee quanta, afhankelijk van de
  rekenvolgorde; in de editor is het altijd één. Een LFO liep daardoor 3 ms
  uit de pas met de rest.
- Tests: `bounce.test.mts` (5) en `render_patch` in de rooktest van de MCP.
  Uitleg: [`tools/mmb-wasm/README-bounce.md`](../tools/mmb-wasm/README-bounce.md).

### 2026-12-24 — fw 0.5.124: OUT, één kabel in L klinkt in het midden
<!-- EN: OUT: L is normalled to R, a single cable into L plays on both sides -->
Besluit van Mark (2026-12-24), laatste punt van FW-MOD-1. Nog niet geflasht.
- **L is doorverbonden naar R.** Zit er alleen een kabel in L, dan gaat dat
  signaal naar beide kanalen. Met een kabel in R is L weer alleen links.
  Alleen R blijft alleen rechts. Per OUT-module bekeken.
- Firmware: `AudioModule::inputNormal()` (OUT geeft `l → r`), toegepast in
  `AudioGraph::build`; meerdere bronnen op L gaan samen mee. Simulator:
  een extra weg van L naar het rechterkanaal in `sim/AudioEngine.ts`
  (`outNormalled`).
- **Bestaande patches:** een patch met alleen L gepatcht klonk links en
  klinkt nu in het midden. In de catalogus komt dat niet voor: alle 128
  OUT-modules in de 127 voorbeeldpatches hebben L én R. Eigen patches en
  de pool zijn niet geteld. Er is bewust geen contract-melding voor: die
  zou bij elke patch met een kabel in L verschijnen.
- Plugins: dezelfde regel in `tools/plugin/src/PatchEngine.h` (MMB Patch
  en de patch-plugins). Gemeten met MmbPluginCheck op de Test-patch:
  alleen L → links en rechts gelijk (rms 0,295 / 0,295); alleen R → alleen
  rechts (0 / 0,295); L en R → als voorheen.
- Getest verder: de regel (`sim/outNormal.test.ts`), alle editortests, de
  firmware bouwt. Niet gemeten: het geluid in de browser en op de Teensy.
- **Open:** de offline-render (`tools/mmb-wasm/offline-host.mjs`) doet het
  nog op de oude manier.

### 2026-12-24 — fw 0.5.123: Compressor-CV telt op, ingangen op Plaits en Peaks, tempo vanaf 20
<!-- EN: Comp CV inputs add to the knob; Level CV on Plaits and Accent CV on Peaks; tempo from 20 bpm everywhere -->
Restpunten van FW-MOD-1 en ED-PNL-1. Nog niet geflasht (de Teensy is weg).
- **Compressor (COMP): T+ en D+ tellen bij de knop op.** Een kabel verving
  de knop en de CV werd als dB gelezen: een envelope van 0..1 gaf een drempel
  van 0..1 dB, dus geen compressie. Nu geldt, zoals bij de andere
  "+"-ingangen sinds 0.5.110: waarde = knop + CV × het knopbereik (drempel
  −48…0 dB, drive 0…1). Een negatieve CV comprimeert meer. Firmware
  (`KnobCv`) en wasm (`mmb_knob_cv`); test `sim/wasmCompCv.test.ts`.
  **Bestaande patches** met een kabel op T+ of D+ klinken anders; het
  contract heeft daarvoor een melding per poort (`contract-remap: port …`).
- **Plaits heeft een Level-ingang, Peaks een Acc-ingang.** Firmware en wasm
  hadden ze al; nu staan ze op het paneel. Level is het niveau van de
  ingebouwde LPG zodra er een kabel in zit (envelope erop = geen losse VCA
  nodig); Acc is hoe hard de slag is. De andere poorten op die rij zijn
  opgeschoven.
- **Tempo overal vanaf 20 bpm.** De Clock ging tot 20, het patchtempo, de
  song en de ritmebox tot 30. Nu is het overal 20–300 (`tempo.ts`,
  `sim/song.ts`, `rhythm_box.h`, paneel van RHYTHM).
- **Teksten die niet klopten:** OUT zei dat een mono-bron op L of R werkt;
  hij klinkt dan alleen op die kant (zo doen firmware en simulator het
  allebei). De uitleg bij Amount van de Elements-galm zegt nu dat het droge
  geluid even luid blijft.
- `contract_dump.py` kent nu ook `contract-remap: port naam since … note "…"`
  en schrijft `editor/contract-history.json` (de kopie voor de
  patchcontrole in de app).
- Niet gedaan: OUT zo maken dat één kabel op L naar beide kanten gaat. Dat
  verandert hoe bestaande patches klinken; besluit van Mark.

### 2026-12-24 — Contract: hernoemde en verdwenen poorten en knoppen (geen nieuwe firmware, ED-ST-1 stap 6)
<!-- EN: Contract records renamed and removed ports and controls -->
- Een firmware-header kan nu vastleggen wat er met een poort of knop gebeurd
  is, als commentaar (de binary verandert niet, fw blijft 0.5.122):
  `contract-rename: control lamp -> lamp_age since 0.5.78`,
  `contract-removed: port sync since 0.5.109`,
  `contract-remap: control q since 0.5.122 note "…"` (of `map 0:8,1:9`).
  Met `[tp_...]` achter het woord geldt een regel voor één type in een
  bestand met meerdere types.
- `tools/contract_dump.py` zet ze in `module-types.json` als `renames`,
  `renamesSince`, `removed` en `remaps`, alleen bij modules waar iets
  staat. Het script weigert een hernoeming waarvan het doel niet bestaat,
  een oude naam die nog bestaat, en ketens.
- Met terugwerkende kracht vastgelegd (uit de 103 versies van het contract
  in git): Vibe `lamp` → `lamp_age` (0.5.78), VCO-poort `sync` verdwenen
  (0.5.109), en bij de MS-20 een melding voor `q` en `drive` (0.5.122).
  Plaits 0.5.90 hoort er niet bij: daar veranderden alleen de labels.
- De editor gebruikt dit nog niet; de patchcontrole die oude patches omzet
  volgt apart (regel bij een nieuwe hernoeming: zet hem in de header en
  draai `python tools/contract_dump.py`).

### 2026-12-24 — Recepten en de AI kennen alle modules (editor, ED-RC-1)
<!-- EN: Recipes and the AI know every module -->
- De receptcatalogus (`editor/src/modular-mb/recipe/catalog.ts`) miste 44
  modules: alles van oktober en later, zoals SID, Synthex, CMI, E-piano,
  Organ, Acid, Mixtur, Martenot, Drive, Tube, Wah, Rotary, Shimmer, Clock,
  Euclid, Ratchet en Arp. Ze hebben nu een korte naam, een soort en
  zoekwoorden in het Nederlands en Engels.
- Daardoor vind je ze met Ctrl+K op gewone woorden ("leslie", "rhodes",
  "303", "mellotron", "fuzz", "roffel") en kan de AI ze in een recept kiezen.
- Drie woorden wijzen nu naar de module die ervoor gemaakt is: "overdrive"
  naar Drive (was de compressor) en "ring modulator" naar Ringmod (was
  Warps). "tremolo" ging al naar Tremolo.
- Nieuwe test `recipe/catalog.test.ts`: elke interne module moet in de
  catalogus staan, en een korte naam mag geen zoekwoord van een andere
  module overschrijven.

### 2026-12-24 — Computertoetsen blijven spelen na een patch- of bankkeuze (editor)

- De toetsen A S D F … vielen uit zodra je een patch of bank koos: de
  keuzelijst hield de focus en de toetsen golden als typen in die lijst.
  Ze spelen nu door op een keuzelijst, schuif of vinkje; in een tekst- of
  getalveld blijft een letter een letter. Een lijst die je met de muis of
  vinger zet, laat de focus meteen los en verspringt dus niet mee; met de
  pijltjes houdt hij de focus.

### 2026-12-24 — Knopbewegingen bewerken in de MIDI-speler (editor, ED-SM-10 stap 4)
<!-- EN: Edit knob movements in the MIDI player -->
- Onder de pianorol van een take heeft elke lijn drie knoppen: **✎**
  tekenen (sleep in de lijn, de stand volgt je muis of vinger), **≈**
  gladmaken (schokjes eruit, de vorm blijft; vaker klikken maakt hem
  gladder) en **✕** wissen (de knop blijft op de stand van de patch).
- De speler speelt meteen de bewerkte lijn. **↶ ongedaan** gaat stap voor
  stap terug, **💾 bewaar .auto.json** schrijft het bestand om naast de .mid
  te zetten.
- De lijnen in ≣ Sporen blijven alleen-lezen: een spoor is audio, een lijn
  veranderen zou daar het geluid niet veranderen.
- Niet gedekt: de CC-kopie van een gebonden knop in de .mid verandert niet
  mee, en tekenen kan alleen in een lijn die al bestaat.
- Een oude opname volgt nu ook een hernoemde knop: een beweging op de oude
  VIBE-knop `lamp` speelt op `lamp_age` (het gat uit ED-ST-1 stap 6).

### 2026-12-24 — AI-voorstel bij de patchcontrole (editor, ED-ST-1 stap 7)
<!-- EN: AI proposal for what the patch check cannot repair for certain -->
- De melding van de patchcontrole heeft onder Details per patch een knop
  **✨ AI-voorstel**, als er een kabel of knop is weggehaald of iets je
  oordeel vraagt (een poort in de verkeerde richting, een onbekend
  moduletype, een knop die anders is gaan werken).
- Het model krijgt de bevindingen, met erbij waar de weggehaalde kabel liep,
  en kijkt zelf in de patch. Het voorstel staat in de melding met
  **Toepassen** en **Niet doen**; toepassen is één bewerking, Ctrl+Z maakt
  hem ongedaan. Er landt niets zonder jouw ja.
- Het gebruikt het AI-profiel uit de commandoregel (Ctrl+K, ⚙). Zonder
  profiel is de knop grijs.
- Getest met een nagemaakt antwoord; met een echt model nog niet geprobeerd.

### 2026-12-24 — Oude patches volgen hernoemde knoppen en poorten (editor, ED-ST-1 stap 6)
<!-- EN: Old patches follow renamed knobs and ports -->
- Heet een knop of poort in de firmware anders dan toen je de patch
  bewaarde, dan zet de patchcontrole hem om: kabels, knopstanden,
  onderschriften en fronts gaan mee. Voorheen ging de kabel weg en bleef
  de stand ongebruikt liggen.
- Is een poort of knop echt verdwenen, dan gaat hij weg met de reden erbij
  ("bestaat niet meer sinds firmware 0.5.109").
- Is een knop iets anders gaan betekenen, dan meldt de editor dat één keer.
  Nu geldt dat voor Res en Drive van de MS-20 (sinds 0.5.122).
- De firmware legt het pad vast (MODULES, `// contract-rename:` in de
  module-headers); de editor leest het uit `editor/contract-history.json`.
  Nu vastgelegd: VIBE `lamp` → `lamp_age`, VCO-poort `sync` weg.
- Een project onthoudt met welk contract het bewaard is
  (`contractVersion`), zodat een melding of omrekening maar één keer komt.
- Geen nieuwe firmware nodig: er is niets te flashen.

### 2026-12-24 — ♩ tempo en ≣ Sporen ook na Binnenkijken (editor, ED-ST-1 stap 2)
<!-- EN: Tempo and Tracks in the top-right bar after Look inside -->
- De balk rechtsboven (▶ Sim, ⏺, A =, MIDI) heeft nu ook **♩ tempo** (tikken
  = tap tempo, ▾ = het tempomenu) en **≣ Sporen**, op elke tab.
- ≣ klapt het sporenpaneel open onder de balk, zodat je kunt inspelen
  terwijl je in de Patcher of het Rack zit. Op het Front staat het paneel
  onder het toetsenbord, op Simulatie stond het al rechts.
- Het is één stand: wat je hier aanzet, staat in de speelmodus ook aan
  (`tracksOpen.ts`). Het tempo is dat van de patch, zoals overal.
- Na Binnenkijken staan ♩ en ≣ niet meer ook nog in de werkbalk van het
  toetsenbord; in de speelmodus en op volledig scherm wel, zoals voorheen.

### 2026-12-24 — Editors openen bij de module zelf (editor, ED-ST-1 stap 4)
<!-- EN: Open a module's editor from the module itself -->
- Een module met een eigen editor heeft nu een geel **✎** rechtsboven op
  het paneel, in de Patcher en in het Rack. Eén editor opent direct; CMI
  (Page 4, Wave) en SAMPLER (Sample, Multisample) geven een lijstje.
- Rechtsklik op de module in het rack noemt dezelfde editors. Boven het
  front staan ze als knop zodra de module op het front staat.
- Welke module welke editor heeft staat op één plek (`moduleEditors.ts`):
  CMI, DX7, Draw-VCO, Morph-WT, SAMPLER, TAPE STRIP, PERCUTER en ZANG.
- Geopend vanaf een module richt Wave zich op die module, Page 4 op die
  stem (met zijn poly-groep) en Zang op de bank van die module.
- De speelmodus verandert niet: daar staat alleen PAGE 4 boven het front.
  Klank ▾ in de bovenbalk blijft als snelkoppeling.

### 2026-12-24 — DX7: eigen bank (.syx) ook in de simulator (editor, ED-SM-6)
<!-- EN: DX7: your own bank (.syx) now also plays in the simulator -->
- Een DX7-bank van 32 voices (.syx) ging alleen naar de Teensy. Nu is hij
  ook **Bank 8 (USER)** in de browser: de wasm-DX7 had die bank al, de
  aansluiting ontbrak (`dx7UserBank.ts`).
- Laden: **Klank ▾ → DX7 → ⤒ USER-bank (.syx)**, of de knop in de
  Teensy-modal, die nu ook zonder Teensy werkt. Is de Teensy verbonden, dan
  krijgt die de bank ook.
- De bank blijft in de browser bewaard (hij staat niet in de patch, net als
  op de Teensy). Het naamdisplay op het paneel en het front, de keuzelijst
  in de eigenschappen en de ROM-lijst van de DX7-editor tonen de namen uit
  het bestand in plaats van "USER 0…31".
- Eén losse voice (163 bytes) wordt geweigerd met uitleg.
- Gemeten in de browser met ROM 2A als proefbank: Bank 8 klinkt na het laden
  als Bank 2 (−35,4 dB en 1,04 nuldoorgangen per ms, tegen −36,2 en 1,05), en
  vóór het laden als de standaard-E.PIANO (−32,0 en 1,86). Na herladen van de
  pagina nog steeds.
- De wavetable-helft van ED-SM-6 (Draw-VCO, Morph-WT) deed de wave-tekenaar
  al; het backlog-item was daarin verouderd.

### 2026-12-12 — fw 0.5.122: MS-20 zingt op de cutoff, ook zonder drive
<!-- EN: fw 0.5.122: MS-20 self-oscillates on the cutoff, also without drive -->
- Tot nu toe oscilleerde de MS-20 (en het MS-20-filter in de sampler en de
  tape-strip) alleen met veel drive, en dan een kwint te laag: 684 Hz bij
  een cutoff van 1 kHz. Oorzaak: de drive stond in de tanh van de
  resonantielus (`tanh(drive·u)`) en vermenigvuldigde zo de lusversterking;
  bij resonantie 1 zat die precies op de grens (K = 2,0).
- CC-SPICE heeft een Korg-35-kloon in ngspice gemeten: die zingt als sinus
  op 0,99 × de cutoff, ook bij vijf keer te veel lusversterking (0,96 ×).
- Nu: drive is de ingangsversterking vóór het filter, de clipper in de lus
  heeft helling 1, en resonantie 1 is K = 2,15 (de pot van de kloon).
  Gemeten in wasm: vanaf resonantie ≈ 0,93 zingt hij, bij 1 op 0,999 × de
  cutoff (rms 0,27, ngspice ≈ 0,29), bij elke drive. Gewone signalen klinken
  bij elke drive even luid als voorheen.
- Gevolg voor bestaande patches: met drive boven 1 is de resonantie minder
  scherp dan voorheen (de drive telde mee); draai Res iets op. Patches met
  Res boven 0,93 gaan nu zingen.
- `mmb_dsp/korg35.h`; `tp_mmb_ms20`, `tp_mmb_sampler` en `tp_mmb_tapestrip`
  herbouwd. Zie [dsp-check-2026-10.md](dsp-check-2026-10.md) §8.

### 2026-12-12 — wasm-ABI: SPI- en I2C-frames per blok (geen nieuwe firmware)
<!-- EN: wasm ABI: outgoing SPI and I2C frames per block (no new firmware) -->
- Besluit van Mark (via Omnium): een wasm-module die kaarten op de
  busboard aanstuurt, levert per render-blok een lijst uitgaande frames —
  bus, chip-select of I2C-adres, bytes — plus de LDAC/CONVST/ADC_RESET-
  strobes. Het chipmodel blijft in de onderdeelbibliotheek van Omnium.
- De kaartdrivers uit `firmware/lib/mb-bus-cards` draaien daarvoor
  ongewijzigd in wasm, tegen een host-HAL (`tools/mmb-wasm/hal/`: Arduino.h,
  SPI.h, Wire.h) die elke transactie vastlegt. Aanzetten met
  `#define MMB_BUS 1`; modules zonder die vlag veranderen niet.
- De worklet stuurt de frames als `{t:'bus'}` naar de hoofdthread
  (`WasmModule.onBus`, `WasmModule.tapBus`).
- Ongewijzigd, zoals besloten: de klok per module (`mmb_native_rate`,
  `mmb_block`), de pin (git-commit van het wasm-bestand), trigger = gate,
  `mmb_midi` zonder tijdstempel.
- Testmodule `tp_mmb_busprobe` (niet in de catalogus) met DAC8, GATE8 en
  ENC4; `wasmBus.test.ts` controleert de bytes tegen de datasheets van
  AD5754, 74HCT595 en MCP23017. Zie [tools/mmb-wasm/README.md](../tools/mmb-wasm/README.md).
- Nog open: alleen uitgaand (MISO en I2C-reads geven 0); `offline-host.mjs`
  en de plugin-gastheer lezen de lijst nog niet.

### 2026-11-01 — fw 0.5.121: ritmebox met externe klok mist geen stap meer op de eerste tel
<!-- EN: fw 0.5.121: rhythm box on external clock no longer rushes the first beat's steps -->
- Met een externe klok (Ext Clock, een puls per tel) speelde de ritmebox
  bij de eerste tel na een start stap 2–4 meteen achter de één: hij had nog
  geen tel gemeten en rekende met 1 sample. Bij Rock 1 viel zo de hihat op
  1-en weg. Mark hoorde het in een bounce van MMB Patch in Logic; op de
  Teensy met Clock Beat gebeurde hetzelfde.
- Nu neemt de box voor die eerste tel de lengte uit Tempo (in MMB Patch is
  dat het tempo van de DAW, dus exact); vanaf de tweede tel meet hij weer.
- `mmb_dsp/rhythm_box.h`, `tp_mmb_rhythm.wasm` en MMB Patch herbouwd.
  Gemeten op 80 bpm: de hat op 1-en klinkt (0,32, als de andere hats).

### 2026-11-01 — fw 0.5.120: Rings krijgt een Mix-uitgang
<!-- EN: fw 0.5.120: Rings gets a Mix output -->
- Bij Poly 2 of 4 valt elke noot op óf ODD (`out_l`) óf EVEN (`out_r`), om
  en om; de eerste noot op EVEN. Een seed die alleen `out_l` in een
  mono-effect stak, liet zo elke tweede noot weg, en een losse noot was stil
  ("🔔 Rings + FREQ SHIFT", "💍 Rings + Ring mod"; gevonden door VST in de
  plugin).
- Nieuw: `out` is nu de som van odd en even. Dat is wat ODD op de hardware
  geeft zolang er in EVEN geen kabel zit. Tot nu was `out` een alias van
  `out_l`. Op het paneel staat hij als **Mix** naast Fine. De twee
  mono-seeds gebruiken `out`; `out_l`/`out_r` blijven de stereo-splitsing.
  Het recept (Ctrl+K) neemt in een stemketen de mix in plaats van L, en
  zonder keten nog steeds L/R op twee mixerkanalen.
- Gemeten in wasm, één noot: Poly 2 geeft `out_l` 0,000, `out_r` 0,570 en
  `out` 0,570; Poly 1 geeft 0,390, 0,343 en 0,647.
- Nog niet geflasht (Teensy is weg).

### 2026-10-30 — fw 0.5.119: 64 samplebanken (was 16)
<!-- EN: fw 0.5.119: 64 sample banks (was 16) -->
- De Bank-knop van SAMPLER, TAPE STRIP en PERCUTER loopt van 00 tot 63:
  `/mmb/banks/00..63.mmbs` op de SD-kaart (`SampleBank::kBanks`). Upload
  (`bankPut`) en wissen gaan ook tot 63; lyricbanken (ZANG) blijven 0–15.
- Bij het opstarten leest de firmware de bankmap één keer door in plaats
  van elk nummer te proberen. De status meldt `sdBanks` nu als lijst van
  nummers (64 bits passen niet betrouwbaar in een JSON-getal); de editor
  leest ook nog het oude masker. Namenlijst `sdBankNames` tot de hoogste.
- RAM1: 1,4 KB meer voor de namen (64 × 29); nog 22,9 KB vrij.
- Standaardindeling (`editor/scripts/bank-index.mjs`): de 15 banken zonder
  nummer kregen 16–30, zodat simulator en plugin ze met de knop kiezen.
  **Op de kaart van de Teensy staan ze nog niet**: met `bank_put.py`
  erop zetten als hij terug is. Nog niet geflasht (Teensy is weg).

### 2026-10-29 — fw 0.5.118: MIDI-IN krijgt een aanslagcurve
<!-- EN: fw 0.5.118: MIDI-IN gets a velocity curve -->
- Nieuwe schakelaar **Vel** (`velcurve`) op MIDI-IN: hoe de velocity van
  het keyboard op `vel` en `velK` komt. **Zacht** (x^0,6: licht spelen klinkt
  al vol), **Norm** (lineair, de standaard en tot nu de enige), **Hard**
  (x^1,7: meer verschil, vol vraagt een flinke aanslag) en **Vast** (altijd
  0,8, geen aanslaggevoeligheid).
- Bewust op MIDI-IN en niet per instrument: de curve gaat over speler en
  keyboard en geldt zo voor alles wat aan `vel` hangt. Hoe een instrument
  zelf op de aanslag reageert (de e-piano: volume vel^1,3, bel vel^2,8)
  blijft karakter van dat instrument. Eén instrument anders laten reageren
  kan met een CV-MATH tussen `vel` en de ingang.
- Bestaande patches blijven gelijk (Norm). Tests: `wasmMidiVelCurve.test.ts`;
  de core-tests (`test_midiin.cpp`) slagen.

### 2026-10-29 — fw 0.5.117: E-PIANO wordt weer luider als je harder speelt
<!-- EN: fw 0.5.117: the E-PIANO gets louder again when you play harder -->
- Mark: "velocity lijkt iets te doen met de toon, maar niet met het volume."
  Gemeten: een losse noot was in orde (vel 0,2 → 1,0: +17 dB), maar een
  akkoord van drie of vier noten zat vanaf velocity ~0,65 tegen de limiter
  achter de som. Harder spelen werd dan alleen helderder (bel, tine), niet
  luider: 4 noten vel 0,65 → 1,0 gaf 0 dB.
- De som gaat nu met 0,6 in plaats van 1,3 de limiter in (−6,7 dB). Tot
  vier noten groeit het volume nu mee: 4 noten vel 0,2 → 1,0 van −30,6 naar
  −13,6 dB RMS. Pas een vol akkoord van zes noten op vol raakt de limiter
  nog; die blijft het vangnet voor akkoorden met sustain.
- Daardoor is de e-piano op dezelfde Level ~7 dB zachter. In de seed
  "🎹 E-piano ×12" staat Level nu op 1 (+2 dB). Eigen patches: Level of de
  uitgang wat hoger zetten.
- De velocitycurve zelf (vel^1,3) is niet veranderd.

### 2026-10-29 — fw 0.5.116: VCA-BUS krijgt een sidechain-ingang
<!-- EN: fw 0.5.116: the VCA bus compressor gets a sidechain input -->
- `tp_mmb_bus_comp` heeft nu een ingang `sc` (mono), net als PUMP: met een
  sleutel erop luistert de detector alleen daarnaar, door SC HPF; los werkt
  hij zoals voorheen (bestaande patches klinken gelijk). De SSL-pomp: de mix
  ademt mee op een kick die er zelf niet in zit, trager en ronder dan PUMP.
- Ook in de firmware telt `sc` als aangesloten tot 2 s na het laatste blok.
- Paneel: zes jacks op één rij (L, R, SC, GR, L, R). Tests: twee nieuwe in
  `wasmBusComp.test.ts` (pompen op de sleutel; eigen ingang genegeerd).

### 2026-10-29 — fw 0.5.115: PUMP, compressor met sidechain (3630-stijl)
<!-- EN: fw 0.5.115: PUMP, a sidechain compressor in the spirit of the Alesis 3630 -->
- Nieuwe module `tp_mmb_pump` (plan: [sidechain-comp.md](plans/sidechain-comp.md)):
  een schone VCA-compressor met een **sidechain-ingang** `sc` (mono). Met een
  sleutel erop luistert de detector alleen daarnaar; zonder kabel naar de
  eigen ingang, als gewone compressor. Dat is de pomp van de French house:
  kick op SC, pad op L/R.
- Knoppen zoals het apparaat: Threshold −40 … +20 dB (0 = −18 dBFS), Ratio
  1 … 20 en ∞, Attack 0,1–200 ms, Release 50 ms–3 s, Peak/RMS (in RMS
  volgen de tijden het programma), Knee hard/zacht, Output ±20 dB, en een
  **gate** (drempel, helemaal links = uit; Rate = sluittijd 20 ms–2 s) die
  ook in Bypass werkt. Extra: SC HP (60/100/150 Hz in de detector), Listen
  (hoor de sleutel), Mix, Bypass. Uitgangen GR (CV) en Gate; Thr+ als CV bij
  de drempel op.
- De kern `mmb_dsp/pump_comp.h` rekent op elke samplerate (`MMB_RATE_FLEX`),
  klaar voor de plugin op 96 kHz. Effect-bypass in de patch-plugins: PUMP
  heeft een eigen `bypass`-knop (nu 9 effecten).
- Firmware: `sc` telt als aangesloten tot 2 s na het laatste audioblok, zodat
  een bron die bij stilte niets zendt de detector niet tussen twee kicks naar
  de eigen ingang laat springen.
- Seed "🏠 French pump (PUMP-sidechain)": een Min7-akkoord uit vier
  zaagtanden door Ladder en BBD, stereo door PUMP; de kick (Peaks, op de tel
  van de Clock op 124) zit op SC en in de mix.
- Tests: `wasmPump.test.ts` (statische curve, ∞, knie, attack/release,
  sidechain, SC HP, gate ook in bypass, Listen/Mix/Bypass, mono, 96 kHz).
- Nog niet: meting op de Teensy (`getStatus`), luisteroordeel, en de
  sidechain-bus in de plugin (VST-sessie).

### 2026-11-01 — Regressietest voor alle plugins; .syx bewaren in MMB DX7
<!-- EN: Regression test across all installed plugins; .syx export works inside MMB DX7 -->
- `tools/plugin/test/regress.py` loopt alle geïnstalleerde MMB-plugins langs
  (en met `--patches` elke patch van MMB Patch): klinkt hij, geen NaN, geen
  extreme piek, gelijk niveau na bewaren en terugladen, en binnen 3 dB van
  het ijkpunt (`regress-baseline.json`). Het rapport zet per plugin de wav en
  een schermafdruk van het venster onder elkaar. Eerste ronde: 194 stuks,
  3 stil: twee ZANG-patches zonder lyricbank op deze Mac, en de vocoder met
  microfoon (AUDIO IN zit nog niet in de patchmotor; plugin-patches.md §8).
- De knop ".syx" in de DX7-editor deed in de plugin niets (de webview kan
  niet downloaden); hij opent nu een bewaarvenster van de plugin
  (`mmbSaveFile`, via `saveFile.ts`, ook bruikbaar voor latere subeditors).

### 2026-11-01 — MMB DX7 en MMB CMI: venster opgeknapt, CMI weer zichtbaar
<!-- EN: MMB DX7 editor laid out properly in the plugin window; MMB CMI window no longer blank -->
- MMB CMI toonde in Logic een leeg venster: de knop Page 4 zocht een patch
  die een losse module niet heeft, en die fout liet de hele pagina vallen.
  Page 4 krijgt nu een eigen patch.
- De DX7-editor in MMB DX7 en in MMB Patch (tab DX7) liep door elkaar: de
  plugin-pagina zet de regelhoogte op 0 en de editor erfde die. Hij zet nu
  zijn eigen regelhoogte; tabelcellen blijven op één regel.
- In MMB DX7 vult de editor het venster en schaalt mee, zonder ✕, *edit uit*
  en de Roto-sectie via MIDI (de Roto loopt daar via Logic). Het klavier
  speelt in beide plugins (de editor zei eerst "geen DX7 in de patch").

### 2026-11-01 — MMB DX7: elke stemparameter een DAW-parameter
<!-- EN: MMB DX7: a DX7 instrument plugin with all 145 voice parameters as DAW parameters and 256 factory programs -->
- Nieuwe AU/VST3 **MMB DX7**: achtstemmig, met alle 145 parameters van een
  DX7-stem als parameter van de plugin. Logic kan ze automatiseren en de
  Roto-Control kan ze leren via zijn Logic-koppeling (Mark).
- De 256 fabrieksklanken staan in het presetmenu van Logic; een keuze zet
  alle parameters.
- Het venster is de DX7-editor van de MusicBrain-editor; hij loopt mee met
  automation en met wat de Roto draait.
- Zie [plugin.md](plans/plugin.md), "MMB DX7".

### 2026-11-01 — MMB CMI: Page 4 in de plugin
<!-- EN: MMB CMI: the CMI page (draw harmonics, bank, from sample) inside the plugin -->
- De losse MMB CMI heeft rechtsboven **Page 4**: harmonischen tekenen, de
  bank, een klank uit een sample, zoals in de editor. Wat je maakt klinkt
  meteen en gaat mee in het Logic-project.
- `MmbPluginCheck ... attr=<naam>:<bestand>` zet een eigenschap in de
  toestand (zo is dit getest).

### 2026-11-01 — MMB RINGS: parameter Uitgang (Stereo of Mix)
<!-- EN: MMB RINGS: output parameter, Stereo (odd/even) or Mix -->
- De losse RINGS-plugin heeft een parameter **Uitgang**. Stereo (standaard,
  zoals eerst): de oneven stemmen links, de even rechts, dus bij Poly 2 of
  meer springen opeenvolgende noten om en om. Mix: beide samen in het
  midden, de Mix-uitgang die MODULES in fw 0.5.120 maakte.
- Algemeen in `HostProcessor.h`: elke module met `out_l`, `out_r` en `out`
  krijgt deze keuze. Bestaande projecten klinken gelijk.

### 2026-11-01 — MMB Patch: DX7-editor en CMI-pagina's als tab
<!-- EN: MMB Patch: the DX7 editor and the CMI pages as tabs; CMI patches play their own waveform -->
- Een patch met een DX7 of CMI heeft in MMB Patch achter Expert een tab
  **DX7** of **CMI**, met dezelfde editor als in de MusicBrain-editor. Wat
  je daar maakt hoor je meteen en gaat mee in het Logic-project (Mark:
  stap 6 van [plugin-patches.md](plans/plugin-patches.md)).
- Het schermtoetsenbord van de DX7-editor speelt de plugin zelf.
- Fout hersteld: een CMI in MMB Patch speelde altijd zijn ingebouwde golf,
  niet het profiel uit de patch. De patch draagt de tabel nu mee.
- Gemeten: een DX7-editstem in het project klinkt in plaats van de
  bankklank, ook na bewaren en opnieuw openen.

### 2026-11-01 — MMB Patch: banknamen op het paneel
<!-- EN: MMB Patch: bank names on the sampler/Mellotron/Percuter strips -->
- Het bankstrookje van sampler, Mellotron (TAPE STRIP) en Percuter toont in
  MMB Patch de naam uit de bankmap van de plugin, ook in de kieslijst; eerst
  stond er alleen "bank 07" en overal "(leeg)", terwijl de bank wel klonk
  (Mark).
- Bankmap op de Mac bijgewerkt naar de nummering sinds 30-10: 7 de fluit,
  20 de shakuhachi (de kopie van index.json was van vóór de wissel).

### 2026-11-01 — MMB Patch: de catalogus in het presetmenu van de DAW
<!-- EN: MMB Patch: the patch catalogue as DAW programs (preset menu), playable without opening the window -->
- De 113 patches uit Basisset, Poly en Solo staan als programma's in het
  presetmenu van Logic (en elke DAW). Een keuze laadt meteen, ook zonder
  venster; het venster volgt. Een project bewaart de keuze (getest:
  opnieuw openen klinkt identiek).
- De generator bakt per patch alleen de motorconfiguratie in (1,5 MB); de
  bediening bouwt de weergave zelf uit de catalogus (`catalogId`).

### 2026-11-01 — MMB Patch: samplebanken in een patch
<!-- EN: MMB Patch: sample banks load inside a patch (sampler, Mellotron, Percuter) -->
- Sampler, TAPE STRIP (Mellotron) en PERCUTER klinken nu ook in een patch:
  de motor laadt de bank van hun Bank-knop uit de bankmap, dezelfde als die
  van SAMPLER en TAPESTRIP. Draai je de knop (of automation), dan laadt MMB
  Patch de nieuwe bank buiten de audiothread (een timer); een poly-groep
  leest het bestand één keer.
- Het laden van een `.mmbs` is één gedeelde functie (`MmbsLoad.h`) voor de
  losse plugins en de patchmotor.
- ZANG laadt zijn lyricbank uit `MusicBrain/lyrics/NN.mmbl` naast de
  bankmap (op de Mac `~/Library/Application Support/MusicBrain/lyrics`),
  zoals `/mmb/lyrics` op de Teensy. Zo'n bank maak je met 🎤 Zang in de
  editor; staat hij er niet, dan meldt de plugin dat. Getest met een bank
  van `say` ("la la la"): ZANG zingt.
- In MMB Patch klinken nu alle catalogpatches, op de vocoder met
  microfoon na (een instrumentplugin heeft geen audio-ingang); Zang alleen
  met een eigen lyricbank.
- `MmbPluginCheck` laat tijdens het renderen de message-loop lopen, zodat
  timers van de plugin meedoen.

### 2026-11-01 — MMB Patch: de ritmebox volgt Logic
<!-- EN: MMB Patch: the rhythm box follows the DAW transport (tempo, start/stop, bar line) -->
- Speelt Logic, dan loopt een ritmebox (RHYTHM, de CR-78-presets) in MMB
  Patch mee: hij zwijgt tot de eerstvolgende maatstreep en loopt dan op de
  tellen van Logic (externe klok, een puls per tel), dus ook tempowissels.
  Stopt Logic, dan stopt hij; na een sprong (cycle, verplaatsen) begint hij
  weer op de maatstreep. Speelt Logic niet, dan loopt hij vrij op zijn
  Tempo, zoals eerst (Mark: "zou die moeten starten met dat Logic speelt?").
- `PatchEngine::transport`, gevoed door HostProcessor uit de playhead van
  de DAW; `MmbPluginCheck ... transport=<bpm>[:<kwart>[:<start s>]]`.
- Gemeten op 100 bpm: start op de maatstreep speelt meteen door; start op
  tel 2 zwijgt tot de volgende maat.

### 2026-11-01 — MMB CR-78 Kit: de CR-78 op drumnoten
<!-- EN: MMB CR-78 Kit: the twelve CR-78 voices as a drum kit on General MIDI notes -->
- Nieuwe AU/VST3 "MMB CR-78 Kit" (`tools/plugin/src/Cr78KitPlugin.cpp`): de
  twaalf klanken van de CR-78 (zelfde kern als de module) elk op hun
  General-MIDI-noot: 36 Kick, 38 Snare, 37 Rim, 42/46 HiHat, 49 Cymbal,
  56 Cowbell, 60/61 Bongo, 62–64 Conga, 54 Tamb, 70 Maracas, 73 Guiro,
  75 Claves. Zo speelt Logic hem met Drummer, de Step Sequencer of een
  regio, op het tempo en transport van Logic (Mark: "CR78 in MIDI note
  mode").
- Aanslag is accent; per klank Tone, Decay, Bend, Level en Pan, plus Master.
- Zachte begrenzing (tanh) op de som, zoals de ritmebox: kick, snare, twee
  hats en bekken samen gaven eerst precies 1,000 (geknipt; MODULES), nu
  0,95. Losse slagen: kick 0,70 → 0,60, snare 0,48 → 0,45.
- Gemeten: elke slag begint precies 64 samples na zijn noot (de gemelde
  vertraging van de omzetting); auval geslaagd.

### 2026-11-01 — MMB Patch: DX7-banken, PADS-knoppen, namen uit de patch
<!-- EN: MMB Patch: DX7 factory banks, PADS buttons as parameters, names from the patch -->
- DX7 in een patch: Bank en Program deden niets, want niemand gaf hem zijn
  banken; hij speelde altijd E.PIANO 1. De patchmotor laadt nu de 8
  fabrieksbanken (`generated/dx7_roms.h` uit `editor/public/dx7/roms.bin`,
  `PatchEngine.h`). Een wissel geldt vanaf de volgende noot, zoals op de
  Teensy (Mark: "program en bank change doet niets").
- Knoppen (`button`, zoals PADS) zijn nu ook parameters: Start/Stop van de
  ritmebox werkt (Mark: "CR-78: start - stop doet het niet").
- Een parameter zonder label op het front heet naar het onderschrift van de
  patch (`controlLabels`): "Start/Stop" in plaats van "PADS 1".

### 2026-11-01 — Patchmotor: Plaits, Rings, Elements, Clouds, DX7 en Warps erbij
<!-- EN: Patch engine: modules at other sample rates or block sizes now run behind a resampler; 113 of 125 catalogue patches play -->
- Modules die op 32 of 48 kHz of met een andere blokgrootte rekenen,
  draaien in de patchmotor achter een fifo met resampler (`PatchEngine.h`).
  In MMB Patch klinken nu 113 van de 125 catalogpatches (was 71). Plaits
  en DX7 meten op A4 precies 440 Hz.
- `out`/`aux` werken als `out_l`/`out_r`, zoals in de firmware: de
  Plaits-seeds (en Clouds ambient, Generative jam) kabelen zo.
- Modules met een blok kleiner dan 32 gaven alleen hun laatste subblok
  door aan de volgende module; nu het hele motorblok.
- Gevonden, niet van de motor: Rings geeft bij een losse noot niets op
  `out_l` (ook de losse plugin), dus "Rings + FREQ SHIFT" is stil.

### 2026-10-30 — MMB Patch: elke patch in één plugin
<!-- EN: MMB Patch: one plugin that plays any patch from the catalogue or an editor project -->
- Nieuwe AU/VST3 "MMB Patch": kies in het venster een patch uit de
  catalogus (Basisset, Poly, Solo) of open een project uit de editor
  (Bestand…). Geen build per patch meer (stap 4 van
  [plugin-patches.md](plans/plugin-patches.md)).
- 256 vaste DAW-parameters; elke slot krijgt naam en eenheid van de knop
  van de geladen patch. De patch gaat mee in het project.
- De patchmotor rekent nu ook de 4- en 16-kanaals mixer zelf.
- Een patch zonder eigen front krijgt in de plugin het automatische front
  van de speelmodus (`autoFront`, `pluginFronts` in `patchPlugins.ts`),
  in plaats van alleen Expert (Mark: "de rest is gegenereerd en
  schuifjes"). De DAW-parameters beginnen met de knoppen van dat front.
- Gemeten: CS-80 en Poly 8 via MMB Patch bit-gelijk aan de vaste plugins.
  71 van de 125 catalogpatches klinken; modules op 32/48 kHz of met een
  andere blokgrootte (Plaits, Rings, Peaks, Elements, Clouds, DX7, Warps)
  en banken (Sampler, Mellotron, Zang) passen nog niet in de motor.
- Details: [plugin.md](plans/plugin.md) ("MMB Patch").

### 2026-10-30 — Plugins: bank laden zonder te haperen, "laden…" en de bankkiezer
<!-- EN: Plugins: banks load on a background thread, show "loading…", and the bank picker works in the plugin -->
- SAMPLER en TAPESTRIP laden een bank op een eigen thread (`bankPool_` in
  `MmbPluginBase.h`). Eerst stond de UI stil zolang een grote bank laadde,
  zodat "laden…" nooit te zien was. Nu tonen het strookje, de balk en de
  DAW-tekst van Bank "07 · Shakuhachi — laden…" tot de bank klinkt. Een
  nieuwere keuze maakt een lopende overbodig.
- De bankkiezer op het strookje (klik = lijst, ‹ › = stap; MODULES,
  aa816b3) werkt ook in de plugin. De lijst komt uit de bankmap van de
  plugin zelf (native `mmbBankList` → `hostBankList()` in
  `sim/bankAutoLoad.ts`). Test: `sim/hostBank.test.ts`.
- `MmbPluginCheck` wacht na het zetten van Bank tot de lading klaar is.

### 2026-10-30 — Plugins: de knopbank blijft die je bewaarde; 64 banken
<!-- EN: Plugins: a saved bank stays the same bank even if the bank folder changes; 64 banks -->
- SAMPLER en TAPESTRIP bewaren een knopbank als nummer én bestandsnaam.
  Staat er bij het openen op dat nummer een andere bank (andere bankmap,
  andere computer), dan klinkt toch de bewaarde bank, met een gele melding
  op het paneel. Ontbreekt het bestand, dan het nummer met de melding.
  Draai je de knop, dan geldt het nummer weer. Details:
  [plugin.md](plans/plugin.md) ("Knopbank vasthouden").
- De Bank-knop loopt tot 63 (fw 0.5.119); 16–30 zijn nu ook te kiezen,
  bijvoorbeeld 21 "Orchestral Harp". Kopieer `editor/public/banks/index.json`
  naar de bankmap (gedaan op deze Mac).
- Nette namen: vier banken hadden als naam een afgekapte bestandsnaam
  ("small bells trimmed normalis"). index.json kreeg een veld `title` voor
  de weergave (`bank-index.mjs`, TITLES): Small Bells, Small Bells (lus),
  Hand Drum (2 lagen), Elements (test). `name` blijft de kop van het
  bestand, want daarop koppelt de simulator aan de SD-kaart. De Teensy toont
  nog de kop.
- **Op Windows**: `tools/plugin/generated` staat niet in git. Draai na het
  ophalen eerst `npm run build:plugin-ui` (met MMB_JUCE_DIR), anders blijft
  de knop op 15 staan (MODULES).
- `MmbPluginCheck` kreeg `savestate=` en `loadstate=`. auval SAMPLER en
  TAPESTRIP geslaagd.

### 2026-10-30 — Plugins: sidechain voor PUMP en Bus comp
<!-- EN: Plugins: PUMP and Bus comp get a DAW sidechain input -->
- PUMP en BUS COMP hebben in de plugin een tweede ingang "Sidechain"
  (`MmbPluginBase.h`, `HostProcessor.h`). In Logic kies je de bron
  rechtsboven in het pluginvenster (Side Chain); de som van L en R gaat naar
  de poort `sc`. Zo pompt een pad op een kick van een ander spoor.
- Zolang er nog niets op de sidechain binnenkwam, luistert de detector naar
  de eigen ingang, zoals in het rack met SC los. Na de eerste klank op de
  sidechain blijft hij op de sleutel (ook in een break zonder kick) tot het
  project of de plugin opnieuw start.
- Gemeten met `MmbPluginCheck ... sc=kick.wav` (nieuw): een pad zakt op elke
  tel weg en zwelt aan; zonder sleutel drukt PUMP de pad gelijkmatig in.

### 2026-10-30 — Patch-plugins: aanslagcurve op het front
<!-- EN: Patch plugins: velocity curve on the front -->
- Het Spelen-front van de poly-seeds (Poly 8) en van CS-80 Brass kreeg
  **Aanslag**: de Vel-schakelaar van MIDI-IN (fw 0.5.118: Zacht / Norm /
  Hard / Vast). In de plugin is het ook een DAW-parameter. Met Zacht speelt
  een stug keyboard (KeyStep Pro) makkelijker zacht en vol.
- Helpregel (`moduleHelp.ts`, MIDI-IN) en Engels ("Touch") erbij.

### 2026-10-30 — Plugins: alle losse plugins opnieuw gebouwd
<!-- EN: Plugins: all single-module plugins rebuilt -->
- Alle 74 module-plugins en de twee patch-plugins zijn opnieuw gebouwd en
  geïnstalleerd, met de fixes van de afgelopen dagen: een knopdraai is een
  DAW-gebaar (automation opnemen, c29cffb) en de kern-instrumenten (ACID,
  CMI, ORGAN, SYNTHEX, SEM, MARTENOT, …) horen de aanslag (7592728).
  auval: 78/78.

### 2026-10-29 — Patch-plugins: Poly 8 en CS-80 Brass als één AU/VST3
<!-- EN: Patch plugins: a whole patch (voices, MIDI-IN, effects) as one AU/VST3; Poly 8 and CS-80 Brass -->
- Een hele patch uit de catalogus is nu één plugin: de JSON die de Teensy
  krijgt, met elke module als wasm2c-instantie, met de CV-timing en
  MIDI-IN van de firmware. Eerst "MMB Poly 8" en "MMB CS-80 Brass". De
  knoppen van het front worden DAW-parameters.
- Aftertouch en modwheel werken via MIDI-IN, zoals op de hardware; in
  VST3 via de MIDI-parameteremulatie van JUCE.
- De 8-stemmige seeds kregen een speelfront (Golfvorm, Helderheid,
  Resonantie, Filter-envelope, Aanzet, Uitklinken, Vibrato, Volume); dat
  zijn de parameters van "MMB Poly 8" en het front in de speelmodus.
- De wasm2c-route kreeg een functietabel per module (meerdere modules per
  plugin). Testhulpjes staan in `tools/plugin/test/`.
- Details: [plugin.md](plans/plugin.md) ("Patch-plugins"),
  [plugin-patches.md](plans/plugin-patches.md) §5.

### 2026-10-29 — Plugins: meerdere exemplaren per project (wasm2c)
<!-- EN: Plugins: host-based modules now run their simulator .wasm via wasm2c, one instance per plugin copy -->
- De 53 plugins via de wasm-gastheer konden maar één keer per project
  draaien. Nu draaien ze de `.wasm` van de simulator als C (wasm2c), met
  een eigen instantie per exemplaar. Gemeten tegen native: 35 bit-gelijk,
  de rest onhoorbaar verschillend (≥ 82 dB); twee exemplaren geven exact
  hetzelfde; auval 75/75.
- Bouwen vraagt wabt (`-DMMB_WABT_DIR`), zie `tools/plugin/README.md`;
  `MmbPluginCheck` kreeg `instances=N`.
- Details: [plugin.md](plans/plugin.md) ("Meerdere exemplaren"),
  [plugin-patches.md](plans/plugin-patches.md) §4.

### 2026-10-27 — Plugins: SAMPLER en TAPE STRIP (Mellotron) met banken
<!-- EN: Plugins: SAMPLER and TAPE STRIP load .mmbs banks (bank knob from a bank folder, or an own bank saved in the project) -->
- SAMPLER en TAPE STRIP zijn nu ook AU/VST3 (75 plugins). De Bank-knop
  kiest zoals op de Teensy een bank uit de bankmap
  (`~/Library/Application Support/MusicBrain/banks`, gevuld uit
  `editor/public/banks`). "Eigen…" onder het paneel kiest een losse
  `.mmbs`, die in het project bewaard blijft.
- `AbiPlugin` vraagt de DAW-rate via `mmb_set_rate`, zodat modules met
  `MMB_RATE_FLEX` op 48/96 kHz rekenen. `MmbPluginCheck` kreeg
  `ownbank=`.
- Plan en metingen: [plugin.md](plans/plugin.md) ("Banken in de plugin"),
  [plugin-patches.md](plans/plugin-patches.md) §3.

### 2026-10-29 — Plugins: banknaam in de DAW en op het paneel
<!-- EN: Plugins: the bank name shows in the DAW and on the panel -->
- SAMPLER en TAPESTRIP: de parameter Bank toont in de DAW "03 · Warm Pad"
  in plaats van een getal (Logic: Controls-weergave, automatisering), met
  een eigen bank "Eigen · <naam>". De naam komt uit index.json in de
  bankmap, anders uit de kop van de `.mmbs` (`MmbPluginBase.h`, bankKnobName).
- Het strookje op het paneel toont in de plugin de bank die de plugin
  laadde (`setHostBank` in `sim/bankAutoLoad.ts`, gevuld door
  `plugin-ui/main.tsx`); daar is geen Teensy en geen server. Draait de
  knop nog, dan "05 · laden…". Test: `sim/hostBank.test.ts`.

### 2026-10-29 — Kern-plugins: velocity werkt (E-PIANO)
<!-- EN: Kernel plugins: velocity works (E-PIANO) -->
- In `KernelPlugin.h` ging per stem de gate naar de kern vóór de velocity.
  E-PIANO slaat aan op de opgaande gate en las daar dus de oude velocity
  (de eerste keer 0 → vaste 0,7): elke aanslag klonk even hard. Nu gaan
  toonhoogte en velocity eerst, de gate als laatste.
- Gemeten, één noot: vel 10 → piek 0,007, vel 70 → 0,088, vel 127 → 0,207
  (eerst 0,123 bij elke velocity). Geldt voor alle kern-plugins met
  noten (o.a. ACID, CMI, ORGAN, SYNTHEX, SEM, MARTENOT); die moeten nog
  opnieuw gebouwd worden.

### 2026-10-29 — Patch-plugins: noten hangen niet meer
<!-- EN: Patch plugins: notes no longer hang; choice controls start in the patch's position -->
- Sinds alle knoppen een parameter zijn, begon elke keuzeknop in de stand
  van het paneel in plaats van die van de patch: CV-MATH stond op Sum in
  plaats van Mult, dus envelope + aanslag naar de VCA. Na het loslaten hield
  de aanslag de stem open (Poly 8 en CS-80), en het geheel klonk harder en
  vervormd. Ook de envelopecurves (Exp) stonden verkeerd.
- De generator (`editor/scripts/pluginPatches.ts`) geeft een switch nu de
  stand uit `controlState` als `defaultIndex`. Gecontroleerd met een losse
  noot en met akkoordreeksen: de stem klinkt uit, de galm sterft weg.
- `mmb-plugin-check` kan een notenreeks spelen: `seq=<bestand>` met per
  regel `<seconden> <noot> <aanslag>` (aanslag 0 = loslaten).

### 2026-10-29 — Patch-plugins: Expert-tab, alle knoppen als parameter
<!-- EN: Patch plugins: an Expert tab with every control per module; all controls are DAW parameters with stable ids -->
- Naast de fronts een tab Expert: alle knoppen van de patch per module,
  zonder vormgeving, met scrollen. Een poly-patch toont ze één keer voor
  alle stemmen, zoals de editor.
- Al die knoppen zijn DAW-parameters (Poly 8: 82, CS-80: 107), met een vast
  id (`ladder1_cutoff`). Let op: automatisering die met de eerdere id's
  `p0`, `p1`, … is opgenomen, werkt niet meer.
- Richting voor stap 5 vastgelegd: de plugin wordt de patcher, met
  gepatchte racks als presets ([plugin-patches.md](plans/plugin-patches.md) §6).

### 2026-10-29 — Patch-plugins: het front als bediening, met tabs
<!-- EN: Patch plugins: the patch front is now the plugin UI, with fronts as tabs and a Bypass switch per effect -->
- MMB Poly 8 en MMB CS-80 Brass openen nu het front van de patch in plaats
  van een lijst schuifjes. Meer fronts zijn tabs (CS-80: Spelen en
  Effecten); elk effect heeft daar een Bypass-schakelaar.
- Lange envelopeschuiven zijn op een front korter (18 mm), ook in de
  speelmodus van de editor.
- Draaien aan een knop op de bediening is nu een gebaar voor de DAW
  (begin/einde, 400 ms na de laatste beweging): Logic neemt het in Touch
  en Latch op als automatisering. Geldt voor alle plugins met de
  webbediening; de losse modules krijgen het bij de volgende bouw.
- De audio-ingang `sc` (sidechain van PUMP en Bus comp) telt in de
  plugins niet als hoofdingang; hij is stil en "niet aangesloten" tot er
  een sidechain-bus is.
- Details: [plugin.md](plans/plugin.md) ("Patch-plugins").

### 2026-10-29 — Patch-plugins: effect-bypass, CS-80 met tabs Spelen en Effecten
<!-- EN: Patch plugins: effect bypass (10 ms crossfade, trails); CS-80 front split into Play and Effects tabs -->
- Elk effect op een front van een patch-plugin krijgt een parameter
  "<naam> bypass". De patchmotor schakelt in 10 ms om, met trails (de
  staart van een galm of echo klinkt uit); het droge pad komt uit
  `bypassRoute.ts`. Compressors en EQ's gebruiken hun eigen Bypass-knop.
- De parameters komen uit alle fronts van de patch. De CS-80 heeft nu twee
  tabs: Spelen (met nieuw Filter-attack, Druk op vibrato en
  Vibrato-snelheid) en Effecten (Chorus, Galm, elk met bypass).
- Bekend verschil: editor, simulator en firmware kennen de bypass nog niet.
- `MmbPluginCheck`: `at=<s>:<param>=<waarde>` zet een parameter tijdens het
  renderen. Details: [plugin.md](plans/plugin.md) ("Patch-plugins").

### 2026-10-29 — Effect-bypass: droog pad per moduletype
<!-- EN: effect bypass: the dry path per module type -->
- `editor/src/modular-mb/bypassRoute.ts`: per effecttype (categorie
  `effect`) het droge pad voor een bypass in de patchmotor: mono in/uit,
  stereo L/R (rechts valt terug op links) en mono → stereo volgen een
  patroon; Warps, Ringmod, Resonator en Freq shift staan met de hand
  vast, de Stereo-VCA krijgt geen bypass. De acht compressors en EQ's met
  een eigen Bypass-knop houden die. De test eist een besluit per
  effecttype. De motor zelf (`__bypass`, crossfade, trails) komt in de
  patch-plugins; sim en firmware volgen later.

### 2026-10-27 — wasm-ABI: `mmb_set_rate` voor de plugin op 96 kHz
<!-- EN: wasm ABI: mmb_set_rate, so plugin hosts can run modules at 96 kHz -->
- `mmb_abi.h`: een gastheer mag vóór `mmb_init` een samplerate vragen;
  alleen modules met `MMB_RATE_FLEX` volgen hem, de rest blijft op
  `MMB_NATIVE_RATE` (plan: [plugin-patches.md](plans/plugin-patches.md) §9).
  De browser vraagt niets: de simulator klinkt als de Teensy.
- Eerste flex-module: LADDER (zelfde doorlaat op 44,1 en 96 kHz, test
  `wasmRate.test.ts`). Oude `.wasm` zonder de export blijven werken.

### 2026-10-27 — fw 0.5.114: RATCHET, roffels per stap
<!-- EN: fw 0.5.114: RATCHET, a step sequencer for hi-hat rolls -->
- Nieuwe module `tp_mmb_ratchet` (plan: [ratchet.md](plans/ratchet.md)):
  zestien stappen op een stapklok (Clock ×4), per stap rust, 1, 2, 3, 4,
  6 of 8 slagen binnen de stap, of 3:2 en 3:4 (drie slagen over twee of
  vier stappen: de zestiendentriool en de achtstetriool). Geen eigen
  tempo: de module meet de klok en deelt die op, ook met swing.
- Over een roll lopen Acc (Base → Base + Ramp) en Pitch (0 → Sweep halve
  tonen) mee. Twee patronen (A/B-gate), Roll-gate voor een fill, Rat+ als
  CV op de standen, Thru om de Grids-hat erdoor te laten.
- CR-78: de HiHat volgt nu ook V/Oct (het hoogdoorlaatfilter schuift mee),
  zodat een RATCHET-sweep te horen is. Zonder kabel klinkt hij gelijk.
- Seed "🥁 Ratchet trap (Grids + RATCHET)": Grids op 140 speelt kick, snare
  en hats, RATCHET voegt de rolls toe op een CR-78-hat.
- Bekend: de Peaks-hat volgt accent noch V/Oct (Peaks bewaart accent wel,
  maar gebruikt het niet). Gebruik voor rolls de CR-78-hat.
- Deze build bevat ook de schonere ROTARY-voorversterker en de
  DRAW-VCO-Vorm-schakelaar hieronder.

### 2026-10-27 — DRAW-VCO: Vorm-schakelaar met vaste golfvormen
<!-- EN: DRAW-VCO gets a Shape switch with fixed waveforms -->
- Nieuwe control `shape`: Getekend (standaard, de tekening of tot dan
  een driehoek, dus bestaande patches klinken gelijk), Sinus, Driehoek,
  Zaag, Blok, Puls 25 % en Orgel (grondtoon plus de 2e, 3e en 4e
  harmonische). De tabellen staan in `mmb_dsp/draw_shapes.h`, gedeeld
  door de firmware en de wasm.
- Daarmee kan DRAW-VCO in de plugin iets anders spelen dan een driehoek.
  Er zijn zeven fabriekspresets. Tekenen in het paneel (editor en plugin)
  is de volgende stap.

### 2026-10-27 — ROTARY: schone voorversterker; plugins: SID-filter aan, presets voor alle modules
<!-- EN: ROTARY preamp clean at low drive; plugins: SID starts with filter on, factory presets for every module -->
- **ROTARY (alle platforms):** de Leslie-voorversterker (`mmb_dsp/leslie.h`)
  vervormde al bij Drive 0: 4 % derde harmonische op DAW-niveau. Nu
  tanh met een kwadratische drive. Drive 0 en 0,2 zijn vrijwel schoon
  (≤ 0,7 %), en vanaf ongeveer 0,5 wordt het vuil. De editor-wasm volgt.
- **Plugins:** de SID begint met het filter aan (`PLUGIN_DEFAULTS`),
  anders lijkt de hele filterkolom dood. Fabriekspresets voor alle
  modules behalve DRAW-VCO. STK SOUND bouwt nu ook op de Mac.
  Details: [plans/plugin.md](plans/plugin.md) §2e.

### 2026-10-25 — Plugins op de Mac: AU en VST3 gebouwd, webview werkt, auval groen
<!-- EN: Plugins on macOS: AU and VST3 built, WebKit panel works, auval passes -->
- Eerste Mac-build (Intel, macOS 15.6.1) met alleen de Command Line Tools en
  CMake/Ninja uit pip. HALL, SID, PLAITS en REVERB zijn gebouwd als AU, VST3
  en Standalone, en alle vier komen door `auval`.
- HALL meet hetzelfde als op Windows en in de simulator. Het editorpaneel
  werkt in WebKit, in beide richtingen.
- Valkuilen staan in [plans/plugin.md](plans/plugin.md) §2e: lege
  bundelmappen na de configure, en het controleprogramma heet `MmbPluginCheck`
  (laadt alleen VST3).
- In Logic en Reaper geladen en gespeeld. Er bleek nog wat te ontbreken, en
  dat zit er nu in voor alle plugins: geen tekstselectie meer bij het
  slepen (WebKit), een vergrootbaar venster (1,5× tot 4×, met sleephoek,
  grootte bewaard in het project), een waardevenster tijdens het draaien,
  en **fabriekspresets** uit `editor/src/modular-mb/modulePresets.ts`
  (HALL: 7). Een preset die in Logic bewaard is, is als XML terug te lezen.
- Zeven modules erbij op de Mac (ROTARY, ORGAN, EPIANO, ACID, TAPE ECHO,
  CLOUDS, ELEMENTS), en fabriekspresets voor tien modules. Hersteld voor
  alle platforms: de drawbars van ORGAN (schuiven) zijn nu parameters, en
  een CV-ingang met de naam van een knop (ACID accent, CLOUDS freeze) botst
  niet meer met die knop.

### 2026-10-15 — Proef: HALL als VST3/Standalone-plugin (JUCE), zelfde klank als de simulator
<!-- EN: Proof of concept: HALL as a VST3 and standalone plugin on the same kernel, measured identical to the simulator -->
- Mark kreeg de tip modules als plugin te verkopen; eerst een gratis proef
  ([plans/plugin.md](plans/plugin.md)). `tools/plugin/`: JUCE-project met
  HALL als VST3 en Standalone (Windows, kale knoppen) en `mmb-plugin-check`,
  dat een VST3 laadt zoals een DAW en een impulsrespons rendert.
- Gemeten: plugin en wasm geven tot op twee decimalen dezelfde RT60 per
  band, start en L/R-correlatie. Eén kern, drie gastheren.
- **Bediening = het editorpaneel** (`editor/src/plugin-ui`, ModulePanel in
  de webview van JUCE 8, WebView2 op Windows), in beide richtingen aan de
  parameters gekoppeld en bewezen met `mmb-plugin-check … editor= poke=`
  (muissleep in het paneel zet de parameter; een parameter van de gastheer
  staat in het paneel). JUCE 8.0.4 laat de allereerste opvraag van de
  beginstand vallen; de pagina vraagt daarom nog eens.
- **SID als instrument-plugin** (`SidPlugin.cpp`): MIDI-noten naar de cellen
  van `mmb_dsp::SidMulti` met een kleine stemverdeler, pitchbend ±2; C-E-G
  gemeten. **Parameters komen uit het paneel** (`editor/scripts/
  pluginParams.ts` → `generated/<typeId>_params.h`), de romp
  `MmbPluginBase.h` doet de rest: een nieuwe module is één bestand en één
  CMake-regel. Mac-recept in de README (AU erbij), nog niet geprobeerd.
- **Elf modules erbij, gegenereerd**: alles op de uniforme kern-interface
  wordt automatisch een plugin (`pluginParams.ts` leest ook de
  wasm-gastheer; `KernelPlugin.h`, `generated/modules.cmake`): CONV
  (4 s), LADDER, SEM, DRIVE, TUBE, FOLDER, FREQSHIFT, WAH, LPG, ENSEMBLE,
  DIFFUSEUR. Met HALL en SID 13 plugins, alle geladen en gerenderd.
- **De hele bibliotheek (2026-10-16): 73 VST3's.** Notenvertaler
  `NoteMap.h` (mono/poly, pedaal, bend) voor de instrumenten; CV-ingangen
  als parameters; `AbiPlugin.h` draait de wasm-gastheer van een module
  native (bronnen uit `build.sh`), zodat ook REVERB, de compressors/EQ's,
  de echo's, STK, FOF en de Mutable-ports plugin zijn. Bouw met clang-cl.
  Beperking: gastheer-plugins één exemplaar per DAW-proces.
- **Audacity 4.0.1** (eerste echte gastheer) valideert HALL als realtime-
  effect; SID niet (Audacity kent geen MIDI/instrumenten). Nog geen DAW
  met MIDI op deze pc. Open: licentie-sweep, Mac, schalen, velocity/pedaal.

### 2026-10-14 — CONV: convolutiegalm in de simulator; op de Teensy nog te zwaar
<!-- EN: CONV: a convolution reverb with six generated spaces, in the simulator for now -->
- Plan [plans/conv-reverb.md](plans/conv-reverb.md) (besluiten Mark: eigen
  en vrije IR's, langer dan 2 s als het kan, Size erbij, eerst CONV dan
  Cloud Seed).
- Kern `mmb_dsp/conv.h`: niet-uniform opgedeelde convolutie (eigen reële
  FFT, blokken 64 … 4096, de grote verdeeld over de tikken), stereo-IR tot
  4 s, vertraging 64 samples die van de pre-delay afgaat. Bank met zes
  gegenereerde ruimtes (Hall, Room, Chamber, Plate, Church, Small); **Size**
  rekt de IR op (grotere, donkerdere ruimte) of drukt hem in, **Length**
  kapt af. Lo cut, Hi cut, Width, Mix (+ CV).
- Module `tp_mmb_conv` (10 HP) met IR-knop en naamdisplay, help, front,
  seed "⛪ Rings + CONV". Tests `wasmConv.test.ts`: exact gelijk aan een
  rechtstreekse convolutie over alle blokgrenzen, vertraging, galmtijden,
  Size, Length.
- **Teensy: nog niet.** Gemeten (fw-proefbouw 0.5.114, niet uitgebracht):
  CONV met een IR van 2,6 s kost 82 % cpu. De PSRAM haalt ~37 MB/s
  (64 klokcycli per float bij doorlezen, RAM2: 4) en de convolutie leest per
  partitie per periode alle spectra; dat is de grens, niet de rekenkracht.
  Keuze voor de Teensy-kant ligt bij Mark (plan §8).

### 2026-10-14 — HALL: een grote galm in Lexicon-stijl, vier algoritmes en Freeze (fw 0.5.113)
<!-- EN: HALL: a large Lexicon-style reverb with four algorithms (Hall, Room, Chamber, Random Hall) and Freeze -->
- Plan [plans/hall-reverb.md](plans/hall-reverb.md), besluiten van Mark:
  alle vier de algoritmes, Freeze erbij, een aparte module naast REVERB
  ("deze is zwaarder, dus de keuze is belangrijk"), convolutie daarna.
- Nieuwe kern `mmb_dsp/hall.h` (eigen code, gepubliceerde technieken):
  pre-delay met vroege reflecties (8 aftakkingen per kant, schalen met
  Size), vier all-passes (Dattorro-coëfficiënten), een FDN van 8 lijnen met
  Householder-menging, per lijn demping in drie banden zodat **Decay een
  echte RT60** is (0,2–30 s) en **Lo ×** / **Hi damp** de galmtijd van laag
  en hoog zetten; gemoduleerde lijnlengten (Random: een willekeurige
  dwaling, de 480L-beweging). Freeze via knop of gate. CV op Size, Decay en
  Mix telt op bij de knop.
- Module `tp_mmb_hall` (14 HP), firmware `HallModule.h` (KernelStream; de
  buffers, ~180 KB, van de heap en terug bij parkeren), wasm
  `hall_wasm.cc`. Seed "🏛️ STK + HALL" (strijkstok in een zaal van 3,2 s).
- Gemeten in de simulator (`wasmHall.test.ts`): RT60 per band klopt binnen
  25 % voor alle algoritmes, staart boven 1 kHz vlak (< 4 dB pieken), dicht
  na 100 ms, L/R gedecorreleerd, Freeze 10 s stabiel. Onder 1 kHz kleuren
  kleine ruimtes (Room) meer: kamermodi, zoals een echte kamer.
- **Teensy: 14,4 % cpu** (REVERB 14,9 %). Let op het geheugen: na het
  opstarten is ~270 KB heap vrij; HALL (~180 KB) en REVERB (~150 KB) samen
  in één patch passen niet.

### 2026-10-13 — Elements: de 19 geredde programma's als bank, met Program en een naamdisplay (editor)
<!-- EN: Elements: a program bank with the 19 programs rescued from the standalone 5× Elements, chosen with a Program knob and shown by name -->
- Stap 1 van [plans/elements-programmas.md](plans/elements-programmas.md),
  eerst om ze te kunnen beluisteren (Mark). Nieuw `modulePrograms.ts`: per
  moduletype een fabrieksbank; Elements = de 19 programma's van de losse
  5× Elements (`sounds/Elements/`), 1–8 met hun naam, 9–19 als "prog N"
  tot we ze een naam geven.
- Op het paneel (onderaan links) en het front: knop **Program** met een
  **naamdisplay**; in de patcher een keuzelijst op naam (zoals de DX7).
  Kiezen zet de knoppen van het programma via `setPatchControl` (dus ook
  naar alle stemmen, de Teensy en de automation); **Coarse, Fine en Level
  blijven staan** (besluit Mark). De seed "💎 Elements (modaal)" begint op
  programma 1.
- De firmware hoeft `program` niet te kennen (contract: genegeerd); de
  knopstanden gaan zoals altijd als losse controls naar de Teensy.
- Nog niet: een eigen bank per patch met Bewaar, MIDI Program Change, de
  VCV-importeur. Test `modulePrograms.test.ts`.

### 2026-10-13 — Een gestolen stem slaat weer aan: de wah komt terug met sustain (FW-10, fw 0.5.112)
<!-- EN: Voice stealing retriggers the envelopes again, so a held sustain pedal no longer swallows the attack and the filter sweep -->
- Mark: "met sustain is er geen wah meer" (4-stemmige Ladder, simulator).
  Zijn toetsenbord houdt bij sustain de noten zelf vast (geen CC 64 in de
  opname): tot 12 noten tegelijk, 44 aanslagen terwijl alle 4 stemmen bezet
  waren. De MIDI-IN steelt dan een stem, en zette diens gate laag en meteen
  weer hoog in dezelfde aanroep. De CV-graaf leest één keer per tik (1 ms) en
  zag dus geen nieuwe flank: de filter-envelope (Reset aan) sloeg niet opnieuw
  aan. Dat stond al als FW-10 in de backlog, ook op de Teensy.
- Nu: na een steal blijft de gate van die stem twee tikken laag
  (`retrigLow_`), en in de mono-stand zonder Legato geeft een nieuwe toets
  terwijl de vorige ligt ook een nieuwe aanslag (met Legato niet, zoals
  bedoeld). In de core, dus Teensy en simulator gelijk. Test
  `wasmMidiSteal.test.ts`.

### 2026-10-13 — Sustainpedaal op de AHDSR, en een VC SWITCH (fw 0.5.112)
<!-- EN: AHDSR: sustain-pedal input with Hold and Release offsets (−H+, −R+), so the pedal can stretch an envelope -->
<!-- EN: VC SWITCH: new dual A/B voltage-controlled switch for CV, with glide and crossfade -->
- Mark wilde op de 6× Ladder het sustainpedaal "een alternatieve AHDSR"
  laten inschakelen (lange Hold, lange Release).
- **AHDSR**: ingang **Ped** (gate) met twee knoppen **−H+** en **−R+** (ms,
  ook negatief): zolang het pedaal hoog is tellen ze op bij Hold en Release
  (som ≥ 0). Pedaal los tijdens de uitklank = kortere release vanaf waar hij
  is, zonder sprong (de voortgang schaalt mee), zoals dempers. In de core
  (`mb/runtime/Ahdsr`), dus Teensy en simulator gelijk. Paneel blijft 8 HP.
- **VC SWITCH** (`tp_mmb_vcswitch`, 6 HP): dubbele spanningsgestuurde
  A/B-schakelaar in het CV-domein (zoals de Doepfer A-150). Eén **Sel** voor
  twee kanalen (A1/B1 → Out1, A2/B2 → Out2), zodat één pedaal de amp- en de
  filter-envelope tegelijk omzet. **Mode** Gate (Sel ≥ 0,5 = B) of Fade
  (traploos mengen), **Glide** (0 = hard, een paar ms = klikvrij, langer =
  overvloeien), **B** met de hand.
- Het pedaal: MIDI-IN `cc2Num` (of `cc1Num`) op 64 zetten; die CC-uitgang
  geeft 0/1 en gaat naar Ped of Sel. Tests `wasmPedalSwitch.test.ts`.

### 2026-10-12 — BEADS: Mutable Instruments Beads, een dag na de vrijgave (fw 0.5.112)
<!-- EN: BEADS: Mutable Instruments Beads, a day after Émilie Gillet released the source — granular, delay/looper and wavetable modes, all four media -->
- Émilie Gillet zette op 11 oktober de broncode van Beads online (MIT,
  pichenettes/eurorack d8f4739). Plan: [plans/beads.md](plans/beads.md).
- **Gevendord** in `firmware/lib/mi-beads` (beads/dsp + resources,
  byte-identiek; twee stmlib-headers uit pichenettes/stmlib). Eigen
  `beads_host.h` (MIT), gedeeld door Teensy en simulator: knoppen en CV zoals
  `beads.cc`/`cv_reader.h` (attenuverterwet, detune-wet van Pitch,
  CV-bereiken), geen ingang = wavetable-klankbron (Synth), Quality = medium
  met eigen samplerate (24/32/48 kHz), lineair omgezet van en naar 44,1 kHz.
- **SEED Lock** (standaard aan, zoals het origineel na het opstarten): zonder
  vergrendeling geeft de triggergenerator geen korrels (gate laag). In de
  **delaystand** (Size helemaal open) is Time de delaytijd en Density het
  ritme; in het midden (0,5) de langste tijd.
- Paneel 18 HP (Time/Size/Shape/Pitch met attenuverters, Density groot,
  Seed + Lock, Freeze, Feedback/Dry-Wet/Reverb, Quality; 11 jacks). Help,
  front, receptcatalogus, seed **🔮 Plaits + BEADS** (Solo ▾). Tests
  `wasmBeads.test.ts` (korrels in alle vier de media, delay, wavetable).
- **Teensy**: `BeadsModule.h`, opnamebuffer 768 KB in PSRAM, reverb op de
  heap; `libmi-beads.a` in de `.text.mmbdsp`-sectie. Op de Brain getest
  (2026-10-13): klinkt; korrels 9–17 % cpu (Tape+ 8,7, Vintage 10,5,
  Digital 12,4, Tape 16,4, veel korrels 17), wavetable 14 %, maar de
  **delaystand 54–58 %** (Tape+ 29 %): FW-BEADS-1. Getagd als fw-0.5.112.
- Niet (nog): de vrij toe te wijzen CV-ingang en de automatische
  ingangsversterking van het origineel.

### 2026-10-12 — De programma's van de 5× Elements gered; Elements-seed reageert op aanslag
- Mark vond de patchbank van de losse 5× Elements-Teensy (`firmware/app-elements`)
  niet terug, en had het idee dat hij toen "een of twee knoppen" meer had.
  Die firmware kon alleen de **namen** uitlezen (`p list`: 19 programma's).
  Om de knopstanden te redden: `tools/teensy-flash-dump`, een leesprogramma
  dat het ruwe LittleFS-gebied (1 MB, 0x606C0000) over USB stuurt zonder het
  bestandssysteem te koppelen (dat formatteert bij een mislukte mount, en de
  Elements-firmware schrijft een lege bank als het lezen mislukt). Controlesom
  klopt; op de pc ontleed met `littlefs-python`. Alles staat in
  `sounds/Elements/` (JSON met de 19 programma's en het ruwe gebied).
- Bevinding: alles wat die firmware via CC regelde, staat in de bank én heeft
  een knop op onze Elements. "short" en "longer" zijn in de bank gelijk; het
  verschil zat in het spelen. Wat wél ontbrak: in de seed "💎 Elements
  (modaal)" (en de varianten) was de **aanslag niet aan Strength** gekoppeld;
  de losse firmware deed dat per noot. Nu wel (`MidiIn.vel → strength`).

### 2026-10-12 — Basisset: Buchla-stem plukt, DX7 E.Piano + Vibe (editor; script kent `afgewezen`)
- **Buchla-stem** (Mark: "hard en vormloos"): het gate van het klavier ging
  naar de `in` van SLOPE, die dan het gate volgt; zolang je een toets
  vasthield stonden LPG en timbre vol open. Gemeten: vlak op −11,6 dB en even
  helder tot het loslaten. Nu gaat het gate naar `trig` (AD, Fall 0,6 s):
  elke toets is een pluk, van −11,7 dB naar −52 dB in 0,8 s, en van helder
  naar rond in 0,4 s.
- **DX7 + Vibe** (Mark: "niet zo interessant") wordt **DX7 E.Piano + Vibe**:
  achtstemmig, E.PIANO 1 uit ROM 1A, door de univibe. `seedDx7PolyPatch`
  kreeg bank, program en een effectketen. Nieuwe naam, dus een nieuw label
  in de pool; de oude "DX7 + Vibe" kan Mark afwijzen.
- **Basisset-script**: herkent de nieuwe pool `afgewezen` van Imprint
  (afwijzen verwijdert niet meer, met reden) en stuurt zo'n patch nooit
  opnieuw in; de proefstand toont de reden.
- Deze wijzigingen kwamen per ongeluk mee in commit 648995b van een andere
  sessie; ze waren af en getest.

### 2026-10-12 — Clouds-paneel zonder overlap, 18 HP; test op overlappende panelen (editor)
- Mark: "de knoppen overlappen" (Clouds op de site). Het paneel rekende met
  14 HP op een module van 16 HP, en vijf grote knoppen naast elkaar passen
  daar niet. Nu 18 HP zoals het origineel: Position, Size, Pitch boven,
  Density en Texture eronder, dan de kleine knoppen, Mode en Freeze, en drie
  rijen jacks. **Pitch CV (V/Oct) en Mix CV** staan er nu ook op; de firmware
  en de simulator hadden ze al (ED-PNL-1). Racks schuiven vanzelf op.
- KNOBS (6 HP): de vier knoppen medium in plaats van groot; twee grote
  pasten niet naast elkaar.
- Nieuwe test `panelOverlap.test.ts`: geen knoppen of jacks over elkaar
  heen en niets buiten het paneel, voor alle interne modules.

### 2026-10-12 — Elements: paneel zoals het origineel, met alle CV-ingangen (fw 0.5.111)
<!-- EN: Elements: panel laid out like the original, with all ten CV inputs and attenuverters, FM input, both external exciter inputs and the PLAY button -->
- Mark: "ik heb het gevoel dat ik in Elements via gemapte CC's meer kon doen
  dan nu via de knoppen" en "houd zoveel mogelijk de oorspronkelijke layout
  aan, mensen kennen dat; ook de stippellijntjes en de scheiding".
- **Paneel** (34 HP, was 20): exciter links, resonator rechts, met de
  scheidingslijn; stippellijnen van Contour naar Bow en Blow, en van Flow,
  Mallet, Geometry en Brightness naar hun CV-ingang. Onderaan tien
  attenuverters (− +) met hun CV-jacks, links de I/O-kolom met V/Oct, FM,
  Gate, Strength, twee keer **Ext In** (eigen geluid als blaas- of
  aanslag-exciter; zat al in de firmware, niet op het paneel) en Out L/R.
  **PLAY** slaat aan zonder gate. Level, Signature, ModFrq en ModOff (niet
  op het origineel) klein onderaan rechts. Racks schuiven vanzelf op.
- **Firmware en simulator**: de tien CV-ingangen (Bow/Blow/Strike Timbre,
  Flow, Mallet, Damping, Geometry, Position, Brightness, Space): knop +
  attenuverter × CV, begrensd zoals het origineel (`BIND` in
  `cv_scaler.cc`); gedeelde tabel `mmb_dsp/elements_cv.h`. **FM** is nu de
  attenuverter van de FM-ingang (midden = uit, 1 eenheid = een octaaf bij
  open), zoals het origineel; tot nu een vaste verschuiving van ±24 halve
  tonen. Geen seed zette FM. De oude `exciter`-schakelaar is uit de
  simulator (stond niet op het paneel; de firmware accepteert hem nog).
- **Front in de speelmodus**: Elements laat 14 knoppen zien in plaats van 8
  (exciters, Contour, Flow, Mallet, Geometry, Brightness, de drie Timbres,
  Damping, Position, Space); Flow en Mallet groot, de rest klein, zodat het
  op een telefoon past (vier kolommen). Nieuw: `FRONT_SIZES` in
  `frontControls.ts`; alleen types met zo'n regel mogen meer dan 8 knoppen.
  Eigen fronts blijven zoals ze zijn.
- Paneeltekening: lijnen kunnen gestippeld (`dash`), een knop kan een
  ander gedrukt label hebben dan zijn naam (`panelLabel`).
- Contract: de handmatige uitzonderingen voor VCA (Gain/Resp) en VCO (FM)
  weg, die werken sinds 0.5.108/0.5.109.
- Helpregels voor Elements (NL/EN); test `wasmElementsCv.test.ts`.

### 2026-10-12 — "+"-ingangen tellen bij de knop op (fw 0.5.110)
<!-- EN: CV inputs marked "+" (chorus, echo, shimmer, reverb, stereo phaser, Clouds, Rings, Plaits) now add to their knob instead of replacing it -->
- Laatste punt van FW-MOD-1. Bij BBD chorus, digital echo, shimmer, reverb,
  stereo phaser, Clouds, Rings en Plaits **verving** een kabel op een
  "+"-ingang de knop (en las hij de CV in de eenheid van de knop: Hz,
  seconden). Nu telt hij op, zoals het "+" en de originelen van Mutable
  Instruments zeggen: waarde = knop + CV × het bereik van de knop,
  begrensd. Een LFO van ±1 zwaait dus over het hele bereik, een envelope van
  0..1 telt erbij op. Clouds Pitch: knop + CV in V/Oct (×12 halve tonen).
- Firmware: `KnobCv` in `AudioModule.h`; wasm: `mmb_knob_cv` in
  `mmb_abi.h`. Zonder kabel geldt de knop (de CV-graaf schrijft 0 bij
  loskoppelen).
- **Bestaande patches**: met een kabel op zo'n ingang verandert de klank,
  want de knop telt nu mee. De drie seeds met Tides op Clouds Position en
  Texture hebben die knoppen op 0 gekregen: precies als voorheen. Eigen
  patches met een CV op deze ingangen: de knop terugdraaien naar het
  minimum geeft het oude gedrag.
- Test `wasmKnobCv.test.ts`; sitepagina's en poortuitleg van de acht
  modules bij.

### 2026-10-12 — VCO-FM, LFO-Gate en Stages-Rate werken (fw 0.5.109)
<!-- EN: VCO: the FM input and FM knob work (pitch modulation in octaves); the unused Sync input is gone -->
<!-- EN: LFO: Gate input on the panel, so the Gated and OneShot run modes work -->
<!-- EN: Stages: Rate scales all segment times; the type switch labels match the firmware -->
- Vervolg op FW-MOD-1 (knoppen die niet deden wat het paneel zegt).
- **VCO**: FM × de FM-knop telt octaven bij de toonhoogte op (1 kHz-CV:
  vibrato en sweeps; audio-FM blijft de FM-VCO). De Sync-ingang is weg:
  `AudioSynthWaveform` kan zijn fase niet van buiten terugzetten, en een
  reset op 1 kHz is geen hard sync. Geen seed gebruikte FM of Sync.
- **LFO**: de Gate-ingang staat op het paneel (firmware had hem al), dus
  Run = Gated (loopt alleen zolang hoog) en OneShot (één ronde per flank)
  doen nu iets; ook in de simulator. Het recept (`addModulation`) blijft
  een LFO als één globale modulator plaatsen, ondanks de gate-ingang.
- **Stages**: de typeschakelaar heette R/H/S/A, de firmware doet ramp,
  step, hold, alt: nu R/S/H/A (geen seed gebruikte H of S). **Rate**
  (0,05–20×) schaalt alle tijden: zoveel generatorstappen per 1 kHz-tik. Bij
  Rate 1 precies als voorheen.
- Test `wasmModFixes.test.ts`; sitepagina's van VCO, LFO en Stages bij.

### 2026-10-12 — VCA: Gain en Resp werken (fw 0.5.108)
<!-- EN: VCA: the Gain knob and the Lin/Exp response now work; the CV adds on top of Gain -->
- Gevonden bij het schrijven van de modulepagina's (FW-MOD-1): de VCA sloeg
  Gain en Resp op maar gebruikte ze niet, op de Teensy én in de simulator;
  alleen de CV zette het niveau. De uitleg in de editor beloofde "een
  envelope telt erbij op". Mark: "maak het maar zoals bedoeld".
- Nu: niveau = clamp(Gain + CV, 0, 1), daarna de curve. **Lin** recht
  evenredig, **Exp** exponentieel over 48 dB (halverwege ~−24 dB), zodat een
  envelope natuurlijk uitsterft. Bij Gain 0 en Lin (de standaard) precies het
  oude gedrag; geen seed zet Gain hoger.
- Firmware `VcaModule.h` (`level()`), wasm `vca_wasm.cc` (zelfde formule,
  standaard gain 0), test `wasmVca.test.ts`; de oude test "dicht wat gain ook
  zegt" aangepast. Uitleg in `moduleHelp.ts` (ook Resp) en de notes.
- **Link-commando `{"type":"reboot"}`**: herstart de Teensy (zoals los en
  weer vast, ~4 s). Voor `tools/teensy-live/module_cpu.py`, dat de rekentijd
  per module meet: de firmware parkeert modules van een vorige patch
  (FW-13), en na twintig modules was het geheugen op (Clouds en de
  Elements-reverb kregen hun buffers niet; daarna liep de Teensy vast). Nu
  meet elke module op een schone Teensy.

### 2026-10-12 — Bovenbalk: drie menu's en een snelmenu (editor, ED-ST-1 stap 8)
- De bovenbalk na Binnenkijken had ruim twintig losse knoppen. Nu:
  📂 Patches…, ⌘ Recept, **Project ▾**, **Klank ▾**, **Testen ▾** en ?
  (`ToolbarMenus.tsx`). SysEx ▾ en Panels ▾ zitten in Project ▾. Klank ▾
  heeft ook Fairlight Page 4 / D (met UIT SAMPLE, de 3D-weergave en de
  CMI-bank), actief als de patch een CMI-stem heeft.
- Snelmenu (besluit 2026-10-01): elk menu-item heeft een ☆; aangezet staat
  het als losse knop rechts in de balk, per browser onthouden. Standaard
  Teensy, Internals en Test-patch.
- Plan: [plans/editor-structuur.md](plans/editor-structuur.md) stap 8.

### 2026-10-12 — Link van de site opent de patch meteen, ook in de speelmodus (editor)
- Imprint (via MODULES): de modulepagina's op musicbrain.nl linken naar
  patches; die moeten meteen open en speelbaar zijn. `?patch=<slug>` bood de
  patch tot nu toe alleen aan via de inbox. Nu opent hij meteen, langs de
  patchcontrole. `&mode=play` opent in de speelmodus; zonder mode (of
  `&mode=edit`) in de editor op de Patcher. Een kopie van dezelfde
  pool-patch die er al is wordt hergebruikt. Een onbekende slug geeft een
  melding. Plan: [plans/patch-pool.md](plans/patch-pool.md) §5.

### 2026-10-12 — Knopbewegingen in de sporen; een song als bestand op schijf (editor, ED-SM-10 stap 2 en 3)
- **Sporen** (≣): een spoor schrijft de knopbewegingen mee, net als een
  take (`SongTrack.automation`, songtijd). Drop-in vervangt ze in de regio;
  op het eind van de regio gaat elke knop die daar bewoog terug naar de stand
  die het spoor had (`spliceAutomation`). De browseropslag bewaart ze; songs
  van vóór vandaag laden met een lege lijst.
- **Tonen**: onder het spoor een regel "🎛 bewogen: Timbre"; open (standaard)
  per knop een smalle lijn, precies onder het balkje van het spoor, met de
  lus en de afspeelkop erop. Klik op de regel om de lijnen te verbergen. In
  📚 Takes staat 🎛 bij ▶ MIDI als de take knopbewegingen heeft.
- **Export** (⤴): per spoor ook `n.auto.json`; gebonden knoppen als CC in
  `n.mid`.
- **Song als bestand** (Mark: "kan ik bewaarde opnames van schijf inlezen?").
  Tot nu toe kon dat niet: ⤓ bewaart alleen in de browser, en de export heeft
  de sporen zelf niet. Nu: **💾 bestand** schrijft de hele song als één zip
  (`<naam>.mmbsong.zip`: song.json, per spoor wav 24 bit, mid en auto.json),
  **📁 van schijf** leest hem weer in, ook op een ander apparaat
  (`songFile.ts`). Een zip die opnieuw is ingepakt met compressie geeft een
  duidelijke melding.
- Tests: `songAutomation.test.ts` (naar songtijd, drop-in, lijnen, bestand
  heen en terug, export). In de browser nagelopen: spoor opnemen met een
  draai aan Timbre, lijn zichtbaar, 💾, spoor weg, 📁, alles terug.
- Afspelen van een song beweegt de knoppen van de patch niet: de sporen zijn
  audio, de beweging zit al in het geluid. De lijnen tonen hem.

### 2026-10-12 — Knopbewegingen in de take, en terugspelen (editor, ED-SM-10 stap 1)
- Mark: "Ik bewoog de cutoff, maar met de muis. Dat zou eigenlijk in de
  opname moeten landen." Nu: zolang ⏺ loopt wordt elke knopwijziging
  meegeschreven, zonder extra knop (muis op front of patcher, Roto-Control,
  een gebonden MIDI-knop). Ze komt via `setPatchControl` (`onControlWrite`),
  hoogstens één waarde per knop per 10 ms; de stand van vóór de eerste
  beweging staat op t = 0.
- Een vierde bestand bij de take: `<take>.auto.json` (`automation.ts`).
  Gebonden knoppen staan er ook als CC in de .mid, zodat een DAW ze als
  CC-lane ziet. De melding na de opname zegt welke knoppen bewogen zijn
  ("bewogen: Timbre").
- Terugspelen: **▶ Opnieuw** bij de laatste take, **▶ MIDI** in 📚 Takes, of
  de .mid en de .auto.json samen kiezen in de MIDI-speler. Noten én
  knopbewegingen; de knoppen op front, patcher en rack draaien mee. Het gaat
  via het previewpad van de knoptour (nu `controlPreview.ts`): engine en
  Teensy krijgen de waarde, de patch niet (geen Bewaar-knop, geen undo). Bij
  stoppen gaat alles terug op de patchwaarde; draai je tijdens het afspelen
  zelf aan een knop, dan stopt die knop met meespelen. Een take uit de
  library landt op een kopie van de patch met nieuwe id's; de knop wordt
  teruggevonden op moduletype en volgorde.
- Tests: `automation.test.ts` (opnemen en terugspelen geeft dezelfde waarden
  op dezelfde tijden, springen, CC niet dubbel, nieuwe id's).
- Nog niet: automation per spoor in ≣ Sporen (stap 2), de lanes (stap 3).
- Later die dag: onder de pianorol van de MIDI-speler per bewogen knop een
  lijn op dezelfde tijdas (`AutomationLanes.tsx`, gedeeld met ≣ Sporen).
  Een .mid van schijf neemt de .auto.json niet vanzelf mee (de browser mag
  niet naast het bestand kijken); kies ze samen, en de speler zegt dat.

### 2026-10-11 — Stemmen wijzigen raakt geen andere patches meer (editor)
- Mark: "ik maakte de 4-stemmige ladder 6-stemmig en toen 8; als ik terugga
  naar de 6 en 4 hebben die ook 8 stemmen." Patches die met "Bewaar als…"
  zijn gemaakt delen hun rack, en de stemmen (de kopieën van de modules en de
  poly-groep) zitten in dat rack. "N stemmen" (`setVoices`) paste het
  gedeelde rack aan, dus alle patches erop; minder stemmen haalde zelfs
  modules en kabels bij de andere patches weg.
- Nu: kopiëren bij schrijven (`forkSharedRacks` in `recipe/edits.ts`). Deelt
  een andere patch het rack, dan krijgt deze patch eerst een eigen kopie
  (rack, modules, poly-groepen, met de kabels en knopstanden op de nieuwe
  id's); de melding zegt dat. Het interne Brain-rack wordt nooit gekopieerd;
  "Terug" wijst nog naar het oude rack. Test met Marks scenario in
  `recipe/edits.test.ts`.
- Bestaande projecten worden niet vanzelf hersteld: zet bij een patch die
  het verkeerde aantal heeft de stemmen opnieuw (rechtsklik → N stemmen);
  hij krijgt dan zijn eigen rack.

### 2026-10-11 — Rekentijd: het oversamplingfilter 3,8× sneller; Tube werkt weer op de Teensy (fw 0.5.107)
- Mark: "de ladder ×4 kraakte op de Teensy." Zijn opname had 27 gaten van
  8,6 ms: de Teensy kreeg audioblokken niet op tijd af (patch op 61 % cpu).
- Het gedeelde 4×-filter (`oversample.h`) kostte 1653 klokcycli per sample
  (12 % cpu per stuk); nu 435 (3,2 %): vier parallelle sommen en een
  verdubbelde buffer, zelfde taps en zelfde klank. Complex, Drive, Folder,
  Ladder en Tube worden allemaal lichter. Marks Ladder ×4: 61 → 37 %.
- **Tube**: één Tube kostte sinds de ADAA van vandaag 139 % en liet de Teensy
  vastlopen. Nu: de ADAA in de triodes en de eindtrap is eruit (te duur, weinig
  winst), en zonder rechteringang rekent hij één kanaal: 26 %.
- Nieuw diagnosecommando `bench` (klokcycli per sample van een kern), zie
  [dsp-check-2026-10.md](dsp-check-2026-10.md) §7.
- Bijgewerkt bij het herbouwen: `tp_mmb_midiin.wasm` en `tp_mmb_tapestrip.wasm`
  liepen achter op hun bron (o.a. de stemtoon-instelling van 5 oktober).

### 2026-10-11 — E-piano: geen vervorming meer met sustain en volle akkoorden (fw 0.5.105)
- Mark: "klinkt toch nog overstuurd, met name met de sustain aan." Met
  sustain klinken veel tonen door; de som liep bij elke trilling vol in de
  begrenzer per sample (piek precies op het plafond) en vervormde.
- Nu: een limiter die het volume bijregelt (`OutputLimiter` uit limiter.h,
  zoals de sampler: snel omlaag, 250 ms terug, pas boven 0,8) met een zachte
  knie voor wat de attack mist. Acht tonen met sustain, hard aangeslagen:
  vervorming door de optelling −16,5 → −28,6 dB (Drive 0); het akkoord wordt
  ~3 dB teruggenomen in plaats van platgedrukt. Losse noten en gewone
  akkoorden blijven onder de drempel en veranderen niet.

### 2026-10-11 — E-piano: Drive gromt in plaats van dun en stil te worden (fw 0.5.104)
- Mark: "drive = 1 is geen drive, 0 is voluit?" Gemeten bij de Tine: Drive
  op vol werd 10 dB zachter en dun (tweede harmonische 5 dB boven de
  grondtoon), omdat de tine zo ver over de top van het pickupveld zwaaide dat
  de grondtoon instortte. Drive 0 was daardoor het luidst en voelde als
  "voluit".
- Nu: het bereik van Drive is kleiner (0,25 + 1,0·drive in plaats van 1,5),
  zodat de tine blijft waar hij gromt (op vol: h2 ≈ grondtoon, THD
  +1,5 dB), en het volume blijft gelijk over de hele knop (binnen ~1 dB).
  De standaardstand (Drive 0,4) is even luid als voorheen, wel iets schoner
  (THD −9 in plaats van −5 dB); Drive 0 is 6 dB zachter dan voorheen. Reed
  was al goed en is onveranderd.

### 2026-10-11 — Eigen Ladder in plaats van de Teensy Audio Library (fw 0.5.103)
- `tp_mmb_ladder` draait nu op `mmb_dsp/ladder.h`, in firmware én browser:
  hetzelfde Huovilainen-algoritme (van Hoesel, MIT) met ons 4×-filter en een
  zachte begrenzer op de 4×-rate. De versie uit de bibliotheek zette zijn
  uitgang zonder klem om naar 16 bit en klapte boven ±1 om; met een zaag op
  Drive 4 gaf dat −35 dB aliasing, nu −115 dB. Klank, zelf-oscillatie en
  niveau zijn gelijk gebleven (binnen 0,6 dB). Zelfde poorten en knoppen.
  Zie [dsp-check-2026-10.md](dsp-check-2026-10.md) §6.

### 2026-10-11 — Minder aliasing en schonere akkoorden: ADAA in Drive, Tube en e-piano (fw 0.5.102)
- Naar de DSP-check ([dsp-check-2026-10.md](dsp-check-2026-10.md)) en Marks
  "clippen vond ik te veel aanwezig, ook in de e-piano". Nieuw gedeeld:
  `mmb_dsp/adaa.h` (ADAA eerste orde + een zachte uitgangsbegrenzer).
- **Drive**: ADAA op alle clippers; de harde uitgangsklem is een zachte
  begrenzer. Sterkste alias bij Overdrive/Distortion op vol: −34 → −72 dB
  (hoge sinus), −64 → −96 dB (zaag A3). Volume gelijk.
- **Tube**: ADAA op de triodetrappen en de eindtrap, zachte uitgang. Studio
  duidelijk beter; Amp op vol nauwelijks (zie het rapport).
- **E-piano**: niet langer één tanh over de som van alle stemmen, maar een
  begrenzer die schoon is tot 0,7. Twee tonen samen gaven bij de standaard
  Drive intermodulatie op −27 dB, nu −49 dB; het grommen van de tine blijft.
  Het geheel wordt ~1 dB luider.
- Nieuwe test `sim/wasmAlias.test.ts` met een grens per geval.
- Gevonden en genoteerd, niet gerepareerd: de Ladder (Teensy Audio Library)
  aliast fors boven Drive 1; Tube Amp op vol vraagt tweede-orde ADAA of 8×.

### 2026-10-11 — Basisset naar de pool: release-script (tools)
- **`tools/pool-basisset/publish-basisset.ts`**: de standaardset uit de code
  als voorstellen naar de pool op musicbrain.nl, met dezelfde bestanden als
  ⤴ Voorstellen (patch, SysEx, front-hoes), CC0 en de labels `basisset` en
  `mmb-<id>`. Zonder `--send` een proefstand; wat al in de pool staat slaat
  het over. Daarna zet Mark de voorstellen in de admin op `centraal`.
  Nog niet ingestuurd. Plan [editor-structuur.md](plans/editor-structuur.md)
  stap 9.

### 2026-10-11 — Patchkiezer met tabbladen (editor)
- **`PatchBrowser.tsx`**: Mijn patches (per map), Voorbeelden (standaardset,
  Poly, Solo), Pool (musicbrain.nl) en Diagnose (testpatches, Stress), met
  zoeken. Open met **Meer…** onderaan de keuzelijst, in de speelmodus en na
  Binnenkijken; op de telefoon vult hij het scherm.
- Na Binnenkijken vervangt **📂 Patches…** de menu's Poly ▾, Solo ▾ en
  Stress ▾. De diagnoseknoppen blijven voorlopig staan.
- De poolbrowser is het tabblad Pool geworden (`PoolList`); 📚 Pool opent de
  kiezer op dat tabblad. Plan [editor-structuur.md](plans/editor-structuur.md)
  stap 5.

### 2026-10-11 — Patchcatalogus: alle seeds in één register (editor)
- **`patchCatalog.ts`**: de diagnoseknoppen, Poly ▾, Solo ▾, Stress ▾ en de
  standaardset als gegevens (124 items, elk met een vast id). De menu's in
  de bovenbalk lezen eruit (`SeedMenu.tsx`); voor de gebruiker verandert er
  niets, behalve dat een menu rechts in de bovenbalk nu naar links
  openklapt. `ModularMbApp.tsx` is ongeveer 530 regels korter.
- Elke seed wordt in de test gebouwd en langs de patchcontrole gelegd. De
  FM-testpatch had een filter-Q buiten het bereik; hersteld.
- Nieuwe seeds horen voortaan in het register (CLAUDE.md). Plan
  [editor-structuur.md](plans/editor-structuur.md) stap 1.

### 2026-10-10 — ⋯ op de telefoon; Simulatie-tab in twee kolommen (editor)
- **Telefoon, speelmodus:** patchkeuze en ⋯ op één regel (`PlayMenu.tsx`);
  onder ⋯ Bewaar, Bewaar als, Binnenkijken en Rondleiding. Eén meting van
  het scherm voor de hele editor (`weergave.ts`, `useWeergave`).
- **Simulatie-tab in twee kolommen** (onder 1100 px onder elkaar): rechts
  Sporen met ♩ tempo, telefoon als bedieningsvlak en wat er speelt. De
  Sporen werken daar met elke MIDI-bron, ook een extern keyboard.
- Plan [editor-structuur.md](plans/editor-structuur.md) stap 2b en 3; de
  plaatsingstabel is gecorrigeerd naar het besluit van 7 oktober (geen ▶ Sim
  rechtsboven in de speelmodus). 2 nieuwe tests.

### 2026-10-10 — Eén schermtoetsenbord; Binnenkijken past op de telefoon (editor)
- **Het toetsenbord van de Simulatie-tab is dat van de speelmodus**
  (`FrontKeys` met de bron als uitgang, `KeySink`): ook daar lange toetsen,
  ♩ tempo en ≣ Sporen; de computertoetsen werken zoals voorheen. ♩ en ≣
  staan nu ook in de Front-tab na Binnenkijken.
- **Volledig scherm, alleen toetsen:** geen ≣ Sporen meer; het paneel duwde
  de knoppen om eruit te gaan buiten beeld.
- **Geen pagina breder dan het scherm:** de projectknoppen, de tabs en de
  bank/patch-regel breken af (de projectbalk was 1500 px, ook op een
  laptop), en op een smal scherm komt de zijkolom van Patcher en Rack onder
  het schema. Chrome op Android zoomde eerder de hele pagina uit; dat was
  de reden om Desktopsite aan te zetten. De speelmodus clipt horizontale
  overloop, en de melding van de patchcontrole breekt lange woorden af.

### 2026-10-10 — Patchcontrole bij elke binnenkomst (editor, geen nieuwe firmware)
- **Elke patch wordt gecontroleerd** tegen de moduletypes van nu
  (`patchCheck.ts`): bij het opstarten, bij import, Nieuw en presets, en na
  het binnenhalen van één patch uit de pool, een link, SysEx of een take
  (`patchIntake.ts`). Zeker herstel gebeurt vanzelf, als bewerking met undo:
  kabels naar verdwenen poorten of modules weg, knopstanden terug in hun
  bereik, front-items zonder doel weg. Een uitgang die als ingang gebruikt
  wordt of een onbekend moduletype wordt gemeld, niet hersteld.
- **Melding** (`IntakeNotice.tsx`) in beide modi: wat er hersteld is, wat je
  oordeel vraagt, met Details, Ongedaan maken en, als de moduletypes van het
  project ouder zijn dan die van de editor, Modules verversen.
- De contracttest gebruikt dezelfde controle voor alle seeds en de
  standaardset. Plan: [plans/editor-structuur.md](plans/editor-structuur.md)
  stap 0a en 0b. 11 nieuwe tests.

### 2026-10-11 — Era CMI op de Teensy gemeten; zelfstandig spelen genoteerd
- Era CMI (SAMPLER, bank 05 Concert Choir, fw 0.5.101) tegen Clean: het
  volume blijft gelijk, het hoog boven 12 kHz stijgt van −46 naar −28 dB
  (de spiegelingen van de klok); bij een klok van 8 kHz minder. Details in
  [plans/fairlight.md](plans/fairlight.md) §10.
- Backlog **FW-SA-1**: de Teensy bewaart na het uitzetten alleen de sample- en
  lyricbanken. Voor spelen zonder pc moeten patches op de SD-kaart, en dan
  ook de CMI-tabellen (per patch of als hele CMI-bank).

### 2026-10-11 — Fairlight: de microfoon als bron voor UIT SAMPLE (editor)
- **● MICRO** in UIT SAMPLE: tik om op te nemen (de knop telt de seconden),
  nog eens om te stoppen, na 10 s stopt hij vanzelf. Ruw opgenomen (geen
  echo-onderdrukking, ruisfilter of automatisch volume) en daarna
  geanalyseerd zoals een bestand: zing of speel een toon en hij staat op
  Page 4. `startMicRecording` in `cmiSources.ts`.
- Getest met Chrome's nep-microfoon die een zaag van 220 Hz afspeelt:
  A3 · 220,0 Hz, 100 % harmonisch. Met een echte microfoon nog niet.

### 2026-10-11 — CMI-stem: Filter zoals Page 7 (fw 0.5.101)
- Nieuwe knop **Filter** (1–15, standaard 8) op `tp_mmb_cmi`, zoals FILTER op
  Page 7 van de Fairlight: een laagdoorlaat die de toon volgt. 8 = het filter
  van tot nu toe (bestaande patches klinken gelijk), elke stap een halve
  octaaf, 15 = filter uit (de spiegelingen van de 8-bit-klok komen erdoor).
- Nagezocht in de *Operation Manual* v3.09 (Page 7, "Level/Filter"); het
  plan zei eerder "met de hand, niet toonvolgend" en dat klopte niet
  (gecorrigeerd in [plans/fairlight.md](plans/fairlight.md) §0 en §9).
- Op de Teensy gemeten (A2): de spiegelingen boven 4,5 kHz gaan van −73 dB
  (stand 1) via −37 (8) naar −31 (15); de hoge harmonischen van −32 naar
  −22 dB; het volume blijft gelijk. Boven 12 verandert er weinig meer.
- Filter gaat mee in de CMI-bank; uitlegregel bij de knop. Kern
  `mmb_dsp/cmi.h`, firmware, wasm, contract 0.5.101, catalogus, test in
  `sim/wasmCmi.test.ts`.

### 2026-10-11 — Fairlight: CMI-bank (editor)
- Op Page 4 een rij **BANK**: 32 plekken met CMI-klanken in het project.
  Een klank is het profiel én de knoppen Seg, Smooth, Loop, Attack en
  Release. **LADEN** zet ze op de stem (één undo-stap; daarna Bewaar zoals
  altijd), **BEWAREN…** zet de klank van nu op de gekozen plek (vraagt eerst
  bij een bezette plek), ✕ maakt een plek leeg, **⤓/⤒** exporteert en
  importeert de bank als `.cmibank.json` (vervangen, of lege plekken vullen
  zonder dubbele). ◂ in de lijst wijst de klank aan die nu op de stem staat.
- Een nieuwe bank begint met de zeven startpunten (koper, zaag, vierkant,
  orgel, strijkers, koor, klok), elk met passende knoppen.
- Een patch naar de pool neemt zijn klank altijd mee (het profiel staat in
  de patch); nu ook vastgelegd in een test. De bank zelf gaat niet mee.
- `cmiBank.ts` (getest), `CmiBankRow.tsx`; plan
  [plans/fairlight.md](plans/fairlight.md) §8.

### 2026-10-10 — Fairlight: PAGE D, het profiel in 3D (editor)
- Bovenin het Page 4-venster nu [4] [D]. **PAGE D** toont het profiel als
  berglandschap, groen op zwart, van achter naar voor getekend zodat de
  voorste rijen de achterste afdekken:
  - **HARMONISCH** (Marks schets): harmonische 1 vooraan, 32 schuin naar
    achteren, de tijd naar rechts (volgt DURATION), het niveau omhoog;
    standaard in dB (48 dB), LIN als keuze. Tik op een rij en je tekent die
    harmonische op Page 4.
  - **GOLF**: de echte Page D van de CMI, de golfvorm van elk segment
    (maal ENERGY), segment 1 vooraan.
  - Stap 1, 2 of 4 rijen, zoals op de CMI.
- In UIT SAMPLE toont **3D** het resultaat van de analyse vóór OVERNEMEN.
- `cmiPageDRows.ts` (rijen en projectie, getest), `CmiPageD.tsx`. Plan:
  [plans/fairlight.md](plans/fairlight.md) §7.

### 2026-10-10 — Fairlight: UIT SAMPLE, een geluid analyseren naar Page 4 (editor)
- Nieuw op Page 4: **UIT SAMPLE**. Kies een audiobestand, een zone uit een
  samplebank van de server (de grondnoot van de zone helpt tegen
  octaaffouten) of de laatste opname van de patch; sleep begin en eind van
  het gebied in de golfvorm.
- De analyse (`cmiAnalyse.ts`): grondtoon met YIN, per segment opnieuw
  gemeten (vibrato smeert niet uit); 32 segmenten, standaard meetkundig
  oplopend (*aanzet fijner*); per segment een Hann-venster van vier perioden
  en de sterkte van harmonische 1–32 op precies k × f0. Niveaus per segment
  genormaliseerd (de klank), ENERGY = RMS-curve (het volume), DURATION
  volgt het origineel bij de Seg-knop van de stem. Een harmonisch gehalte
  onder 60 % geeft een waarschuwing (klokken, ruis).
- ▶ ORIGINEEL en ▶ CMI om te vergelijken (de proefklank gaat terug als je
  sluit zonder OVERNEMEN); OVERNEMEN zet het profiel op Page 4 en in de
  patch, daarna Bewaar zoals altijd.
- Getest: zaag, vierkant, verlopende klank, vibrato, ruis, duur, octaafhint
  en een rondreis profiel → golfvormen → analyse (`cmiAnalyse.test.ts`); in
  de browser een zaag op 220 Hz (A3 · 220,0 Hz, 100 % harmonisch) en Concert
  Choir uit de bank (A2, 76 %, 24 zones).
- Plan: [plans/fairlight.md](plans/fairlight.md) §6.

### 2026-10-10 — Laat horen: ▶ per knop in de uitleg (editor)
- In het uitlegblad staat ▶ voor elke knop. Het instrument speelt dan een
  gebroken akkoord op het tempo van de patch en draait acht seconden aan de
  knop: naar het minimum, langzaam naar het maximum en terug (Hz en ms
  logaritmisch, schakelaars lopen hun standen af). Een oranje ring wijst de
  knop aan; de balk bovenin toont zijn uitlegregel.
- **⏸ Pauze** houdt de klank vast; **Houden** zet die stand in de patch, dan
  verschijnt ● Bewaar en werkt Bewaar als… gewoon. **✕** (of Escape) zet de
  knop terug. Draai je zelf aan de knop, dan stopt de tour en geldt jouw stand.
- Het draaien is een preview: engine en Teensy, niet de patch (geen
  Bewaar-knop, geen undo) — `knobTour.ts`, `KnobTourBar.tsx`. Een patch die
  zelf speelt (ritmebox, sequencer) krijgt geen noten; met een ARP houdt de
  tour een akkoord vast.
- De knop boven het front heet nu **ⓘ Uitleg**: twee keer ? naast elkaar (de
  rondleiding staat naast Binnenkijken) was verwarrend.

### 2026-10-10 — Sampler: paneel opnieuw ingedeeld (editor)
- Met Era, Clock en Bits erbij stond de derde rij op elkaar (Marks melding):
  Clock over de Era-schakelaar, Sens half boven Bits, labels tegen de
  stemcellen. Limit, Bend, Era, Clock, Bits en Sens staan nu op één rij met
  ruimte ertussen; filter- en derde rij schoven 4–5 mm omhoog, weg van de
  cellen. Bestaande projecten krijgen het nieuwe paneel bij het laden.

### 2026-10-10 — Help per knop in de speelmodus (editor)
- **?** boven het front opent een blad: per module een korte uitleg en per
  knop één regel, Nederlands en Engels. **Lang drukken** op een knop
  (telefoon) toont alleen die regel als ballon; met de muis is het een
  tooltip. De rondleiding wijst de ?-knop aan.
- Tekst in `moduleHelp.ts` voor de 42 modules en 140 knoppen op de fronts van
  de standaardset; `moduleHelp.test.ts` eist een regel voor elke frontknop.
  Zonder regel valt een module terug op de eerste zin van zijn notes.
- Plan en ontwerp voor een instrumenttour die speelt en aan de knoppen draait:
  [plans/help-en-instrumenttour.md](plans/help-en-instrumenttour.md).

### 2026-10-09 — CMI: de morph mengt de Page 4-profielen (editor)
- Een morph-patch kreeg geen profiel mee en speelde de ingebouwde koperklank
  (Marks melding). Nu mengt `morphModuleData` (`recipe/morph.ts`) de
  profielen van A en B op stand t (`mixProfiles` in `cmiProfile.ts`):
  niveaus en ENERGY lineair, DURATION logaritmisch; de randen zijn precies A
  en B, een kant zonder profiel telt als koper. Tijdens het schuiven krijgt de
  Teensy de gemengde golfvormen een paar keer per seconde; de simulator haalt
  ze uit de patch. Gemeten in de browser (orgel → vierkant): de even
  harmonischen zakken van −4 dB (t 0) via −9 (t 0,5) naar −71 (t 1).

### 2026-10-09 — CMI op de Teensy: golfvormen als base64 (fw 0.5.100)
- Marks melding: de Page 4-profielen staan wel in de patch, maar op de
  Teensy klonk elke CMI-patch hetzelfde. Oorzaak: de 4160 waarden per stem
  gingen als JSON-lijst; de parser op de Teensy heeft daar tientallen KB heap
  voor nodig en bij een volle patch viel het bericht stil weg (de stem hield
  zijn ingebouwde koperklank). In de simulator werkte het wel (nagemeten:
  koor, orgel en vierkant geven elk een ander spectrum, ook na wisselen).
- Nu: groter dan een getekende golf gaat `wavetable` als `b64` (int16
  little-endian, ~11 KB als één string; `waveformMessage` in
  `teensyLink.ts`, `onWaveformB64` in `main.cpp`). Neemt een module een golf
  niet aan, dan staat dat in het Teensy-log. Getekende golven (256 waarden)
  blijven de lijst, dus oudere firmware werkt daarmee zoals voorheen.
- **Twee patches op hetzelfde rack** ("Bewaar als…") delen de CMI-module maar
  niet het profiel. De simulator herbouwt bij een patchwissel alleen als de
  topologie verandert, dus de tabel van de andere patch kwam nooit aan (in
  Marks twee opnames speelde de "hobo"-patch het profiel van de eerste). Nu
  zet het simulatiepaneel bij elke wissel de tabel van de nieuwe patch als
  die verschilt van wat de module heeft (`WasmModule.instanceBlob`), en de
  Teensy krijgt na een `selectPatch` de tabellen van die patch opnieuw (en bij
  een push de actieve patch als laatste). Nagemeten in de browser: orgel
  (h2, h6, h8) en vierkant (oneven) blijven elk van hun patch, ook heen en
  weer; op de Teensy (0.5.100, b64): koor h4 sterkst, koper h1 sterkst.

### 2026-10-09 — Tempo: één baas per patch, tap tempo, MIDI-clock (editor)
- **Eén tempo per patch** (`patch.tempo`, plan `doc/plans/tempo.md`): alle
  tempoknoppen volgen het (ritmebox, CLOCK, ARP, GRIDS, MARBLES, EUCLID,
  TURING), behalve op ExtClk of bewust op *eigen tempo* (`patch.tempoOwn`).
  Draai je aan zo'n knop, dan wordt dat het patchtempo en gaan de anderen
  mee. Volgorde van wie beslist: **MIDI-clock** > de **song** van de
  vierspoorsrecorder (met sporen) > het patchtempo.
- **♩ TAP** in de werkbalk van het toetsenbord (`TempoTap.tsx`): tikken =
  tap tempo (gemiddelde van de laatste vier intervallen, na 2 s opnieuw);
  ▾ = menu met het getal, *MIDI-clock volgen* en per tempomodule *volgt /
  eigen tempo / ExtClk*. Stap in de rondleiding.
- **MIDI-clock volgen**: 24 tikken per tel uit de ruwe Web MIDI-ingang;
  alleen live (engine + Teensy-poke), niet in de patch, zodat een verlopende
  DAW-klok de patch niet steeds gewijzigd maakt; stopt de klok, dan terug
  naar de patch.
- De vierspoorsrecorder gebruikt het patchtempo (zijn eigen regel voor
  "de eerste tempoknop" is weg); met sporen zet de song alle volgende knoppen.
- Zonder firmwarewijziging: de knoppen gaan via `setPatchControl` ook naar de
  Teensy. Fase 2 (de brain volgt MIDI-clock zelf) staat open (FW-CV-9).
- Zuiver deel getest (`tempo.test.ts`); in de browser op telefoonformaat:
  laden laat de patch schoon, tikken zet de ritmebox, het menu toont CLOCK
  (volgt) en EUCLID (ExtClk).

### 2026-10-09 — Fairlight: PAGE 4, DURATION en ENERGY (fw 0.5.99)
- **PAGE 4** (`CmiPage4.tsx`): de harmonische profielen van de CMI, groen
  op zwart, ook op de telefoon. 32 harmonischen × 32 segmenten tekenen, plus
  **DUR** (duur per segment) en **ENRG** (volumecurve), zoals Page 4 van de
  CMI Series II (nagekeken in de documentatie, zie het plan). Startpunten
  koper, zaag, vierkant, orgel, strijkers, koor, klok. Live hoorbaar tijdens
  het tekenen; bij loslaten in de patch.
- **Profiel in de patch**: nieuw veld `patch.moduleData[moduleId].cmi`
  (base64, ~1,4 KB), mee in Bewaar/Terug, export en pool; niet in de config
  naar de Teensy. `cmiProfile.ts` (opslag, COMPUTE, `harmonicsOf`),
  `cmiSync.ts`: de simulator krijgt de tabellen bij elke build, de Teensy na
  de config als `wavetable`-bericht (4160 waarden).
- **Stem**: DURATION en ENERGY per segment na de 4096 samples
  (`mmb_dsp/cmi.h`, buffer in `main.cpp` 4160).
- **Page 6 → Page 4**: de wave-tekenaar kan naar een CMI-stem; de tekening
  wordt geanalyseerd naar 32 harmonischen en dat wordt het profiel.
- Standaardset **🖥 Fairlight CMI** (koor-profiel + plaatgalm); een stap in
  de rondleiding (alleen als de patch een CMI heeft).

### 2026-10-09 — Fairlight: Era CMI op de sampler, de CMI-stem (fw 0.5.98)
- **SAMPLER, Era CMI** (`sample_player.h`): zoals de Fairlight CMI, een klok
  per stem. De leeskop valt op het raster van **Clock** (8–32 kHz, de rate
  waarop de bank "opgenomen" was), zonder interpolatie (zero-order hold: de
  spiegelingen lopen mee met de toon), gekwantiseerd op **Bits** (6–12,
  standaard 8), door een tweepolig filter op 0,45 × de effectieve klok van
  de stem: hoog spelen korrelig, laag dof. *Clean* blijft zoals het was.
  Tests in `sim/wasmSamplerCmi.test.ts` (spiegeling op 9 kHz bij een 12
  kHz-klok, bits, het filter volgt de toon).
- **CMI** (`tp_mmb_cmi`, `mmb_dsp/cmi.h`): de golfvormsynthese van de CMI
  (Page 4/5). 32 golfvormen van 128 samples (8 bit) na elkaar over de noot;
  **Seg** (ms per segment), **Smooth** (overvloeien), **Loop** (rondgaan
  vanaf segment n zolang de toets ligt), Att/Rel, Seg+ en Pos. Afspelen
  zonder interpolatie op 128 × de grondtoon, door een filter dat die klok
  volgt. De tabel komt van de editor als `wavetable`-bericht (4096 samples;
  de buffer in `main.cpp` gaat daarvoor van 256 naar 4096) of als wasm-blob;
  zonder tabel een ingebouwde koperklank. Solo ▾ **🖥 CMI (Fairlight-stem)**.
  Teensy: ~2,4 % cpu totaal. Tests in `sim/wasmCmi.test.ts`.
- Plan en besluiten: `doc/plans/fairlight.md`. Volgt: de editor (profiel →
  golfvormen, opslag in de patch, het Harmonischen-venster) en de FFT.

### 2026-10-08 — Sporen: vierspoors overdub in de speelmodus (editor)
- **≣ Sporen** in de werkbalk van het toetsenbord: vier sporen na elkaar
  inspelen als audio-overdub, wav + mid + patch per spoor (`sim/song.ts`,
  `sim/SongTransport.ts`, `sim/OverdubPanel.tsx`). Vrij opnemen: één maat
  aftellen (metronoom), dan zo lang je speelt, tot ■; de song is zo lang
  als het langste spoor. Daarna een regio (van maat t/m maat) loopen en met
  ● op een spoor de volgende ronde opnemen (drop-in, met kruisfades op de
  naden), zo vaak je wilt. De sporen en de metronoom lopen buiten de
  recorder-bus om (op een spoor komt alleen de patch); de tap-worklet meldt
  zijn startframe, zodat een stuk sample-precies uit de opname geknipt
  wordt. Tempo: vóór het eerste spoor volgt de song de tempoknop van de
  patch (ritmebox, Grids, Marbles, klok), daarna volgt die knop de song.
  Volume, pan, dempen, weg; ⤓ bewaren (IndexedDB `mmb-songs`, bewust),
  📂 laden, ⤴ export (mix.wav + n.mid + n.patch.json). Plan:
  `doc/plans/overdub.md`. Proef zonder handen op telefoonformaat.
- **Ritmebox in de maat** (2026-10-09, Marks melding): de box liep vrij
  vanaf het laden van de patch, dus zijn "één" viel ergens in de maat (in
  zijn opname 385 ms te laat). Nu zet ● hem stil en start hem opnieuw op
  maat 1 na het aftellen (`run` 0 → 1 via `engine.updateControl`, zonder de
  patch te wijzigen), en bij een drop-in op het begin van de ronde. Gemeten:
  eerste klap 0,3–0,5 ms na maat 1. Het tempobereik van de song is nu dat
  van de box (30–300 bpm, op 0,1); eerst stopte de song op 40 terwijl de box
  op 30 liep.

### 2026-10-08 — Ondes ×4: een ensemble van ondes door één Palme (editor)
- `seedMartenotPolyPatch` (`seedMartenot.ts`): MidiIn → [MARTENOT]×N
  (PolyGroup) → MIXER → DIFFUSEUR → OUT. Het instrument is eenstemmig;
  meerstemmig schreef men voor een ensemble (Messiaen, zes ondes), en zo
  deelt dit ensemble één kast. Aftertouch en modwiel naar alle stemmen.
  Standaardset **🎐 Ondes ×4** en Poly ▾. Teensy: akkoord van vier ~16,8 %.

### 2026-10-08 — Martenot zuiniger, Palme gestemd (fw 0.5.97)
- MARTENOT: sinus uit een tabel met interpolatie (512 punten, zoals
  Mutables `lut_sine`) in plaats van `sinf`, ook voor de oneven boventonen
  van creux en het vibrato. Op de Teensy, C3, totaal: zonder luidspreker
  7,7 → 4,5 %, met Métallique 10,1 → 7,1 %, met Palme 13,5 → 9,3 %.
- DIFFUSEUR Palme: de terugkoppeling stond door een vaste ×1,02 bij de
  meeste Ring-standen op het plafond (naklank zo hard als de noot). Nu volgt
  hij uit de echte demping in de lus, de aanslag schaalt mee met de
  naklinktijd, en de vertraging van het dempfilter gaat van de lijn af:
  de snaren staan precies op hun toon (C3 → 130,79 Hz). Naklank ~13 dB
  onder de noot bij Ring 0,55 en Mix 0,5; Ring en Gong op het gehoor
  inregelen volgt.

### 2026-10-07 — ARP, MARTENOT en DIFFUSEUR (fw 0.5.96)
- **ARP** (`tp_mmb_arp`, `ArpModule.h`): arpeggiator, het bruikbare deel van
  Mutable Yarns (FW-CV-8). Hoort zelf de toetsen, net als MIDI-IN: de
  firmware (`forwardMidiToRuntime`, CC 120/123) en de simulator
  (`AudioEngine.sendMidi`, panic) geven noten aan elke MIDI-IN én elke ARP.
  Up, Down, Up/Down, Random, Played; 1–4 octaven; tempo met notenwaarde
  (1/4 t/m 1/32, triolen) of externe klok; gate-lengte, latch, kanaal.
  Uit: `pitch`/`gate`/`vel` zoals de mono-uitgangen van MIDI-IN, plus `step`.
  De eerste aanslag uit stilstand speelt meteen; alles los = de noot stopt.
- **MARTENOT** (`tp_mmb_martenot`, `mmb_dsp/martenot.h`): Ondes
  Martenot-stem. De tiroir als zes mengknoppen (O onde, C creux, G gambe,
  N nasillard, 8 octaviant, S souffle), Volume Klavier of Touche (de druk
  is het volume, zoals de druktoets onder de linkerhand), vibrato met het
  modwiel erbij, glide voor de ring.
- **DIFFUSEUR** (`tp_mmb_diffuseur`, `mmb_dsp/diffuseur.h`): de luidsprekers
  als effect na de stemmen: Principal, Palme (twaalf chromatische snaren die
  meetrillen) en Métallique (gong als membraan). Een eigen module, zodat een
  poly-patch één kast deelt en hij ook achter iets anders kan.
- Standaardset: **🎐 Ondes Martenot** (met Palme) en **🔁 Arp + String
  echo** (latch aan); Solo ▾: Martenot + Palme / + Métallique. Tests in
  `sim/wasmMartenotArp.test.ts` (volgorde, latch, gate, klok, kanaal,
  touche, tiroir, vibrato, naklinken van palme en gong). Geflasht en gemeten:
  Martenot met Palme ~13,5 % cpu op de Teensy; Ring en Gong op het gehoor
  inregelen staat nog open.
- **Push naar de Teensy: nooit het hele project** (`teensyLink.ts`). Een
  project met de standaardset ging met 17 patches (275 KB) de lijn op, de
  Teensy neemt 96 KB. Nu: zonder geldige actieve patch alleen de eerste, de
  vergelijkset hoogstens vier bestaande patches, en past het nog niet, dan
  alleen de actieve patch (met een regel in het log).

### 2026-10-07 — Speelmodus in het Engels (editor)
- Taal uit `?lang=en|nl` (onthouden), anders de onthouden keuze, anders de
  browsertaal; een klein grijs wereldbolletje in de hoek rechtsboven wisselt. `<html lang>` volgt, zodat
  Chrome Vertalen en schermlezers de juiste taal zien.
- Engels (UK) voor de speelbalk, patchkeuze, bewaren, het schermtoetsenbord en
  het lint, de opnameknop en de rondleiding (`nlen()` en `useLang()` in
  `src/i18n.ts`).
- Inhoud van de standaardset (naam, uitleg, frontkopjes en -labels) via
  `modular-mb/contentEn.ts`, met de Nederlandse tekst als sleutel;
  `contentEn.test.ts` eist een vertaling voor elke seedtekst.
- Binnenkijken (de hele editor) blijft Nederlands.

### 2026-10-07 — Rondleiding door de speelmodus; werkbalk op de telefoon (editor)
- **Rondleiding** (`PlayTour.tsx`): start vanzelf bij het eerste bezoek aan de
  speelmodus en opnieuw met **?** naast Binnenkijken. Zestien stappen in de
  volgorde van Marks schets, van de patchkeuze tot het lint en het
  sluitkruis; ⛶ en 🎹 aantikken gaat vanzelf door, en op volledig scherm loopt
  de rondleiding mee (de ballon staat dan in het schermvullende element).
  Ankers zijn `data-tour`-attributen; `PlayTour.test.ts` bewaakt dat elk anker
  in de code bestaat.
- **Werkbalk van het toetsenbord**: alle knoppen even hoog (`TOOLBAR_BTN`), de
  opnameknop staat in de speelmodus in die werkbalk (▶ Sim, A= en MIDI
  rechtsboven alleen in de expertstand), opnemen is een rood rondje en paniek
  een grijs stopbord: Android tekende ⏺ en ⏹ allebei als oranje vierkantje.

### 2026-10-07 — Lint: het schermtoetsenbord als Trautonium-draad (editor, geen nieuwe firmware)
- **〰 Lint** in de werkbalk van het schermtoetsenbord (`sim/ScreenRibbon.tsx`,
  logica in `sim/ribbonLayout.ts` `RibbonPlayer`): een alternatieve invoer,
  dus overal waar het klavier staat (speelmodus, Simulatie-tab). Plek =
  traploze toonhoogte, hoogte op het lint (of echte pen-/schermdruk) =
  druk. Naar buiten gaan gewone MIDI-gebeurtenissen: een ankernoot plus
  pitch bend, en de druk als aftertouch. Voorbij het bendbereik schuift het
  anker legato mee (nieuwe noot vóór de oude los). Monofoon; een tweede
  vinger neemt het over en bij opstaan de eerste weer.
- *Aantrekken* (0 traploos … 1 vaste halve tonen) en *bereik* (±2/12/24),
  onthouden in de browser. **MIDI-IN klaarzetten** verschijnt als de patch
  de bend niet in de toonhoogte vouwt (`sim/ribbonSetup.ts`): zet B→P en
  `bendRange` via `setPatchControl` (dus ook op de Teensy en in de patch).
- Tests `sim/ribbon.test.ts` (11): plek/aantrekken/druk, bend t.o.v. het
  anker, legato-ankerwissel, tweede vinger, loslaten, klaarzetten.
- Volgende stap: een echt lint als invoerapparaat (SoftPot + FSR of Doepfer
  A-198 via de CV-ingang).

### fw 0.5.95 — MIXTUR: Trautonium-stem (2026-10-06)
- **`tp_mmb_mixtur`** (`mmb_dsp/mixtur.h`), naar het Mixtur-Trautonium van
  Oskar Sala. Glimlamp-oscillator: gebogen laadcurve en harde ontlading
  (`curve` = Lamp, tabel + polyBLEP), `unrest` = onrust per periode. Vier
  **ondertoondelers** die de perioden van de hoofdtoon tellen (f/1..f/24,
  exact in fase), elk met eigen niveau; `sub_cv` schaalt ze samen
  (pedaal). Drie **vaste formantfilters** (A/E/I/O/U, TPT-bandpass) die niet
  meebewegen met de toonhoogte; `fshift`, `freso`, `fmix`, `form_cv`
  glijdt door de klinkerrij. Dynamiek `dyn`: Vel (aanslag) of Press
  (continue druk, de draad), plus `glide`. Eén stem; twee manualen = twee
  modules of PolyGroup ×2. Uit: `out` en `amp` (CV).
- Solo ▾: **Mixtur (Trautonium)** en **Mixtur + Plate reverb**; de
  Solo-seed bekabelt vel en press. `frontControls.ts`: de vier ondertonen,
  delers en formant. Contract 114 modules.
- Tests (`wasmNewFx.test.ts`): f/2 en f/3 aanwezig en weg bij Sub 0;
  formant A helderder dan U; formanten blijven staan bij een octaaf lager
  (zwaartepunt 0,97 tegen 0,83 droog); Press volgt de druk.
- **Gemeten op de Teensy** (A2 110 Hz, Div 2-3-4-5): lijnen op f, f/2, f/3,
  f/4, f/5, stil ertussen (0,001); piek 0,42; ~5 % CPU.
- Volgende stappen (ontwerp, nog niet gebouwd): een lint-invoer als
  alternatief toetsenbord in de editor (positie = toonhoogte, druk =
  dynamiek, naast het schermtoetsenbord), en een echt lint als
  invoerapparaat (SoftPot + FSR, of Doepfer A-198 met positie en druk).
### 2026-10-05 — Front: displays, betere knoppenkeuze, zeventien opstart-patches (editor, geen nieuwe firmware)
- **Displays en LED's op het front** (`frontLayout.ts`): een display is een
  control-item en toont op het front de stand van zijn knop in de echte
  module, ook als die knop zelf niet op het front staat; lopende waarden van
  de engine (de stap van een sequencer) komen ook door. Een breed display
  neemt twee cellen. Een naamdisplay (DX7-voicenaam, ritmenaam,
  FOF-lettergreep) komt vanzelf vóór zijn knop te staan; cijferdisplays zet
  je er zelf op via rechtsklik of de frontvelden. Ook in de SVG-hoes voor de
  pool en in de AI-fronttools (`displays` per module).
- **Knoppenkeuze** (`frontControls.ts`, nieuw): per moduletype een lijst met
  wat een speler wil, in volgorde; geen stemming en geen volume per module.
  Het automatische front vult nu aan tot acht (de E-piano krijgt tremolo en
  drive erbij), neemt Rotary `speed` mee en laat mixerkanalen weg. Jacks
  alleen nog van modules die geen audio krijgen: de vrije R van de Rotary en
  de EXT-ingangen van de SID staan er niet meer op.
- **Plaits** toont de naam van de engine naast het nummer (paneel; bestaande
  projecten krijgen het na "interne modules verversen").
- **Standaardset van negen naar zeventien** (`demoSeeds.ts`): erbij DX7 ×8,
  CS-80 koper, Axel F lead, SID ×3, Buchla-stem, ritmebox (CR-78), acid jam
  en West Coast. Orgel (alle negen trekstangen, percussie, rotary), koper,
  ritmebox en acid hebben een ontworpen front "Spelen" in hun seed.
  Luisteroordeel over de nieuwe acht staat open. De beschrijving van DX7
  poly klopte niet meer (de fabrieksbanken zitten erin) en is bijgewerkt.
- **+ Toevoegen in de Front-tab** (`FrontTab.tsx`, `FrontFields.tsx`): kies een
  module en tik aan welke knoppen, displays en jacks op het front staan. Voor
  de telefoon, waar geen rechtsklik is; vanaf Auto wordt het front eerst
  bewaard.
- **Opnemen in de speelmodus** (`sim/RecordButton.tsx`, `sim/recordControl.ts`):
  de opnameknop uit de Simulatie-tab staat nu ook rechtsboven naast ▶ Sim, op
  elke tab en in de speelmodus; op volledig scherm rechts naast de
  patchkeuze. Zelfde recorder, zelfde bestanden (WAV,
  .mid, patch). De werkbalk van de speelmodus loopt op een telefoon door op
  een tweede regel; ▶ Sim en MIDI stonden daar rechts buiten beeld.
- **Mellotron fluit en strijkers** in de standaardset (`seedMellotronPatch`):
  tape strip ×8 op de serverbanken Flute en Slow Strings. Nieuw veld
  `Patch.simBanks` (bank-knop NN → bestand in `public/banks/`): de simulator
  laadt dan die bank voor iedereen, na de SD-naam van de Teensy en een eigen
  keuze in de bankbalk, vóór de standaardindeling. De CS-80 in de
  standaardset heeft vier stemmen in plaats van zes: zes ladderfilters met
  chorus en galm waren op een telefoon te zwaar. Negentien patches.
- 13 nieuwe tests (displays, frontlijst tegen de modules, standaardset,
  modulelijst, opnameknop, bankkeuze per patch).

### 2026-10-05 — Stemtoon A4 (A432): MIDI-IN `a4` in de firmware, persoonlijke instelling in de editor
- **Firmware** (`core/runtime/MidiIn`): control `a4` (Hz, 380–500, standaard
  440). Elke pitch-uitgang (`pitch`, `pitchK`) schuift log2(a4/440) V, dus
  alle V/Oct-oscillators gaan mee; A432 = −31,8 cent. Niet op `cv_bend`.
  Hosttest `midiin_a4_shifts_every_pitch_output_by_log2_of_the_ratio`
  (142 tests groen). Contract opnieuw gedumpt (fw 0.5.94 + `a4`). Niet op
  hardware gebouwd; de wasm van MIDI-IN is niet opnieuw gebouwd (geen
  wasi-sdk hier), zie FW-13.
- **Editor**: chip **A = …** in de kop naast ▶ Sim en MIDI (`sim/TuningChip.tsx`,
  `sim/tuning.ts`): persoonlijk, voor elke patch, onthouden in de browser;
  "A = patch" volgt de nieuwe A4-knop op het MIDI-IN-paneel. De simulator
  telt de offset op bij elke pitch-kabel uit MIDI-IN (één constant signaal
  op de ingang) en bij het klavier-gemak, en stuurt `a4` bewust niet naar de
  wasm. De Teensy krijgt per patch een controlPoke `a4` op elke MIDI-IN
  (vluchtig tot er een apparaatinstelling is). Catalogus bijgewerkt. 2 tests.

### 2026-10-04 — Speelmodus op de telefoon: wielen, pedalen, patchkeuze, https (editor, geen nieuwe firmware)
- **Schermtoetsenbord compleet voor alle MIDI-IN-ingangen** (`sim/ScreenKeys.tsx`,
  `sim/screenKeysLayout.ts`, `FrontKeys.tsx`): pitchbend- en modwiel naast de
  toetsen (bend veert terug, mod blijft staan → CC 1); **Sust**-knop (CC 64:
  tikken = vastzetten, vasthouden = tijdelijk) en een pedaalschuif op de
  eerste CC van de MIDI-IN-module (`sim/midiInCc.ts`, standaard CC 74).
  Schuiven over de toetsen blijft kiesbaar: noot (glissando), aftertouch
  of bend. Octaaf en schuifkeuze worden onthouden.
- **Stereopaar als één knop.** Twee gelijke mono-modules op L en R (zie
  `edits.findTwin`) staan op het front als één knop en worden samen gestuurd
  (`setPatchControl(…, { twins: true })`); in de patcher blijven ze los.
  Het automatische front zet ook de karakterschakelaar (type, mode, model,
  engine …) erop, zodat de E-piano zijn Tine/Reed-keuze toont.
- **Speelmodus**: een patchkeuzelijst in de werkbalk als het project meer
  patches heeft, en "◂ Speelmodus" vooraan in de tabbalk om terug te komen na
  "Binnenkijken ▸". Zonder patch biedt de Front-tab de voorbeelden, "Project
  openen" en de pool (`demoSeeds.ts`), ook op de telefoon. Rechtsklikmenu:
  "Op het huidige front (Auto wordt bewaard)" als er nog geen bewaard front
  is.
- **Geluid en MIDI op de telefoon via het netwerk.** AudioWorklet (de
  wasm-modules) en Web MIDI werken alleen in een secure context (https of
  localhost); via `http://<ip>:5173` kreeg de telefoon "AudioWorkletNode is
  only available in a secure context". Nieuw `npm run dev:https`
  (`vite.config.https.ts`, `@vitejs/plugin-basic-ssl`, zelfondertekend
  certificaat); de editor toont boven de werkbalk één oranje regel met de
  uitweg (`secureContext.ts`) en de MIDI-fout benoemt de oorzaak. Uitleg in
  `editor/README.md` ("Telefoon: geluid en MIDI alleen via https").
- **Telefoon, derde ronde.** Schuiven zijn te pakken: een 8 mm breed
  grijpvlak over de hele baan, en met een vinger springt de dop naar de
  vinger (absoluut; met de muis blijft het relatief slepen). Letters op het
  front anderhalf keer zo groot op een smal scherm (`ModulePanel`
  `textScale`, alle labels en kopjes). Staande schuiven stonden half boven
  hun tegel (`frontLayout`: midden op top + 3 + len/2). Werkbalk van het
  toetsenbord compacter (past liggend op één regel): kortere pedaalschuif
  zonder cijfer, "wisselen/buigen". **⏹ Panic**: alle noten uit, ook een
  hangende (`AudioEngine.allNotesOff`, CC 123 naar elke MIDI-IN, gates laag,
  toetsenstapel leeg; het klavier vergeet zijn vingers). Op volledig scherm
  staat de patchkeuze bovenin het podium; in de speelmodus niet meer dubbel.
- **Schermtoetsenbord, tweede ronde** (`sim/ScreenKeys.tsx`,
  `sim/screenKeysLayout.ts`, `FrontKeys.tsx`): octaaf − en + links en rechts
  boven het klavier (de C-labels tonen het octaaf), daartussen Sustain, de
  pedaalschuif, "opzij: noot wisselen/buigen" en, in de buigstand, "over N
  toetsen" (hoeveel toetsbreedtes opzij het volle bendbereik is; 1–12,
  onthouden). Pitch- en modwiel zo breed als een toets. **⇕ Lange toetsen**
  (150 i.p.v. 90): meer weg voor aanslag en aftertouch, onthouden.
  **Volledig scherm** (Fullscreen API) in twee standen: ⛶ front +
  toetsenbord, 🎹 alleen het klavier over de volle breedte, liggend
  (oriëntatie vergrendeld waar de telefoon dat toelaat); wisselen kan
  binnen volledig scherm, ✕ gaat eruit. **⊡ Terug naar alles in beeld**: zodra de pagina
  op de telefoon ingezoomd is staat er linksboven één knopje om de zoom
  terug te zetten (het toetsenbord zelf laat knijpen niet toe, dus anders
  kwam je er niet meer uit). 1 test extra.
- **Standaardset bij de eerste start** (`demoSeeds.standardProject`,
  `store.freshStart`): wie de editor voor het eerst opent (niets bewaard in
  de browser) begint met de negen voorbeeldpatches uit de Front-tab als
  project "Standaardset", E-piano actief, in plaats van "Er is nog geen
  patch". De patchkeuzelijst (speelmodus en Front-tab, `PatchSelect.tsx`)
  heeft onderaan de groep "Voorbeeld toevoegen" met dezelfde negen, zodat je
  er na de eerste keuze altijd bij terugkomt. 2 tests.
- **Knoppen draaien op de telefoon** (`ModulePanel.tsx`, `taper.ts`): met
  een vinger draai je een knop als een schroefje: de vinger loopt in een boog
  om het midden en de wijzer volgt (een hele wijzerslag van 270° is de hele
  taper; verder van het midden is fijner). Met de muis blijft het op en neer
  slepen. Het scrollen van de pagina wordt bij knoppen en schuiven
  tegengehouden met een niet-passieve `touchstart`/`touchmove`-listener;
  `touch-action: none` op een SVG-groep bleek op Samsung/Chrome niet genoeg.
  Geen tik-oplichting meer op paneel en schermtoetsenbord
  (`-webkit-tap-highlight-color`): dat was het "flikkeren" bij elke toets.
  3 tests op de hoekrekening.
- **Bewaren in de speelmodus.** "● Bewaar" (zodra er iets gewijzigd is) en
  "Bewaar als…" staan nu ook in de werkbalk van de speelmodus; de patcher-kop
  en de speelmodus delen één implementatie (`PatchSave.tsx`). Terug en A/B
  blijven achter "Binnenkijken" (plan §9, besluit 8).
- **"Op het front zetten" plaatst bij de eigen module** (`fronts.addToFront`):
  na de laatste knop van dezelfde module, of met een eigen kopje vóór de
  jacks. Voorheen kwam de Type-schakelaar van de E-piano achteraan, in de
  tegel van MMB OUT. 2 tests.
- **Wit scherm op Windows/macOS opgelost**: `frontPanel.ts` naast
  `FrontPanel.tsx` botste op een hoofdletterongevoelig bestandssysteem
  (Vite probeerde `.ts` vóór `.tsx`); hernoemd naar `frontLayout.ts`, en
  `filenames.test.ts` bewaakt dat geen twee modulenamen in één map alleen in
  hoofdletters verschillen.

### 2026-10-04 — Patch-front stap 4 en 6: vrij schikken, hoes voor de pool (editor + Imprint)
- **Vrij schikken** (stap 4): een item kan een eigen plek op het paneel
  krijgen (`pos` in mm); het raster blijft voor de rest. In de bewerker:
  vinkje "Vrij schikken (slepen op het paneel)" legt een laag met grepen
  over het paneel, slepen zet de plek; "Alles terug in het raster" wist de
  plekken. Het paneel groeit mee naar beneden.
- **Hoes voor de patch-pool** (stap 6): bij ⤴ Voorstellen gaat het front
  (het eerste bewaarde, anders Auto) als `<naam>.front.svg` mee naar de
  library (`frontSvg.ts`); Imprint bewaart het als `front` op het item en
  toont het op `/patches/<slug>` en als kaartbeeld in de lijsten
  (Imprint-changelog, Unreleased). 📚 Pool toont het ook bij elke patch.
- **Automatisch front, volgorde van modules**: eerst het audiopad (bron,
  filter, effect, VCA, uit), dan envelopes, dan LFO's en de rest; een
  receptpatch gaf anders LFO en envelopes vóór de VCO en het filter.

### 2026-10-04 — Patch-front stap 3b: AI-frontrecept (editor, geen nieuwe firmware)
- **Deterministisch eerst, AI als terugval.** Twee nieuwe tools in het
  receptraamwerk (`recipe/tools.ts`, dus ook in de MCP-server):
  `get_front_candidates` (per module de speelbare controls in volgorde van
  belang met label en stand, de jacks, de bestaande fronts en het
  automatische front) en `propose_front` (naam, uitleg, kolommen, items
  met module en control/poort als id of woord). `frontRecipe.ts` zet het
  voorstel om: woorden oplossen, onbekende items weglaten met een
  waarschuwing, front met dezelfde naam vervangen, `frontIssues` als
  sluitstuk. Nieuw commando `front` in `recipe/parse.ts`/`commands.ts`.
- **Knop "✨ AI-front"** in de Front-tab met een vrije wens als tekst;
  gebruikt het AI-profiel van de commandoregel (Ctrl+K → ⚙). Het voorstel
  landt als gewone bewerking: undo en de bewaarcyclus werken erop, en je
  schaaft daarna bij in de bewerker. 4 tests.

### 2026-10-04 — Patch-front stap 3: op front zetten, bewerken, bewaarcyclus, spelermodus (editor, geen nieuwe firmware)
- **Op front zetten.** Rechtsklik op een knop of jack in het Rack of de
  Patcher opent een menu met de fronts van de patch (vinkje = staat erop;
  klik zet erop of haalt eraf), "Nieuw front met dit item" en "Nieuw front
  uit Auto, met dit item" (`FrontMenu.tsx`; `ModulePanel` kreeg
  `onControlContextMenu`/`onPortContextMenu`). In de eigenschappen van een
  module (rack-inspector en patcher) staat daarnaast een blok **Front (deze
  patch)** met een vinkje per knop en jack (`FrontFields.tsx`).
- **Bewerken in de Front-tab.** Een opgeslagen front heeft een bewerker:
  naam, uitleg, kolommen, kopjes, en per item label, groot/klein, omhoog/
  omlaag en weghalen; "+ Leeg front" naast "Auto bewaren als front".
- **Bewaarcyclus.** `fronts` hoort nu bij de bewaarde velden
  (`recipe/saved.ts`): een frontwijziging maakt de patch vuil, Bewaar legt
  hem vast, Terug en Vergelijk werken ook op het front. Undo/redo werkte al.
- **Spelermodus.** De editor opent standaard **dicht**: alleen het front van
  de actieve patch met audio-start en MIDI-monitor, en een knop
  **Binnenkijken ▸** die de hele editor opent; **◂ Dicht** sluit hem weer.
  De keuze wordt onthouden (`mb.front.open` in de browser). `?front=<id>`
  kiest het front bij het openen. Rationale: zonder login ben je geen
  expert (doc/plans/patch-front.md §9).
- **Schermtoetsenbord dat ook op een telefoon werkt** (`sim/ScreenKeys.tsx`,
  `sim/screenKeysLayout.ts`): het toetsengebied is een eigen zone met
  `touch-action: none` (een scheve tik of een glijdende vinger schuift of
  zoomt de pagina niet), zonder tekstselectie en lang-druk-menu; pointer-
  events met capture op het hele klavier, één noot per vinger, glijden
  wisselt de noot, meerdere vingers zijn meerdere noten, aanslag uit de
  plek op de toets (laag = hard). De Simulatie-tab gebruikt hem nu ook.
  Onder het front staat hij altijd (`FrontKeys.tsx`): speelt rechtstreeks
  op de engine, los van de gekozen MIDI-bron, en de eerste aanslag start de
  simulator. Het front schaalt mee op een smal scherm. Op een geëmuleerde
  iPhone nagelopen: scheve veeg over een toets = één noot, geen scroll.
  **Schuiven na de aanslag** (Marks vraag): omhoog = aftertouch, per noot
  (poly pressure) én als kanaaldruk, 127 na 60 % van de toetshoogte; opzij
  = naar keuze de noot wisselen (glijden, standaard) of **buigen** (één
  toetsbreedte = het volle bendbereik, loslaten zet terug). Keuze "opzij:"
  naast de octaafknoppen, onthouden onder het front.

### 2026-10-03 — Patch-front: datamodel en één schrijfpad voor controls (editor, geen nieuwe firmware)
- **`Patch.fronts`** (`types.ts`): een front is een benoemde, geordende
  selectie van controls en poorten van de patch met label, grootte,
  deelbereik en rasterbreedte; waarden blijven in `controlState`. Items naar
  verdwenen modules, controls of poorten worden gesnoeid bij laden
  (`normaliseV2`), bij `removeModule` en bij `replaceModule`; een
  patch-snapshot neemt fronts mee en hernoemt de module-ids. Nog geen
  weergave of Front-tab (stap 2 en 3). `fronts.ts`: `frontIssues`,
  `addToFront`, `removeFromFront`; 8 tests. Zie
  [plans/patch-front.md](plans/patch-front.md).
- **Front-tab en virtueel paneel** (`frontLayout.ts`, `FrontPanel.tsx`,
  `FrontTab.tsx`): een front wordt een tijdelijk moduletype met de echte
  controldefinities en een rasterlayout (kolommen, groepskopjes, jacks
  onderaan), getekend door het bestaande `ModulePanel`; draaien gaat via
  `setPatchControl`, live waarden komen als overlay terug. Een patch zonder
  front krijgt een **automatisch front**: gelabelde controls (groot), controls
  met een surface-binding, de PADS/FADERS/KNOBS-modules, aangevuld tot acht
  knoppen in signaalvolgorde (bronnen eerst, poly-followers weg), plus de
  AUDIO IN-uitgangen en onverbonden audio-ingangen als jacks. Welke twee
  knoppen per module (`rankKnobs`): eerst de `playable`-controls uit de
  receptcatalogus, dan controls die van hun standaardwaarde afwijken, dan de
  paneelvolgorde. Elke groep krijgt een subtiele tegel op het paneel
  (2026-10-04, na Marks eerste blik). De tab
  **Front** (tussen Patches en Patcher) toont de fronts van de actieve
  patch naast Auto, met "Auto bewaren als front" en "Front verwijderen".
  Nog geen "Op front zetten" in rack en patcher en geen spelermodus (stap 3).
  7 tests.
- **`setPatchControl`** (`setPatchControl.ts`): het recept "poly-fan-out,
  live naar de Teensy, `controlState` bijwerken" stond drie keer
  uitgeschreven (patcher-knop, eigenschappenpaneel, surface-bridge) en staat
  nu één keer. Bijvangst: de patcher-knop volgde `polyOverrides` niet en de
  surface-bridge stuurde ook niet-scalaire waarden; beide nu gelijk. 5 tests.

### 2026-10-02 — Tube: buizenoverdrive (gitaarversterker en studiobuis)
- **`tp_mmb_tube`** (effect, 10 HP, stereo): triodetrappen met roosterstroom,
  bias-verschuiving (blocking) en vier keer overbemonsterd. **Amp**: twee
  trappen, toonstack Fender/Marshall/Vox met Bass/Mid/Treble, eindtrap met
  Sag en Presence, kastsimulatie (Cab). **Studio**: één trap, vooral de
  tweede harmonische, uitgangstrafo, niveau ongeveer gelijk over Drive.
  Bias, Mix (droog pad in fase), Level, Drv+ (CV). Demo: Solo ▾ → String +
  TUBE. Zie [plans/tube.md](plans/tube.md).

### 2026-10-02 — E-piano: rustiger bel, dempers en sustainpedaal
- **Bel**: helemaal open lag hij even luid als de grondtoon en klonk 250 ms;
  nu werkt de knop kwadratisch, ligt hij helemaal open ~9 dB onder de
  grondtoon, groeit hij met de aanslag (~5 dB meer bij hard spelen), klinkt
  hij 80 ms op C4 (korter naar boven) en valt hij weg waar hij boven 15 kHz
  zou komen (geen terugvouwen bij hoge noten).
- **Damper** (control `damper`): hoe snel de demper een losgelaten toets
  stilt, van geen dempers (0) tot ~15 ms (1). **Sust** (`sustain`, gate):
  het sustainpedaal; losgelaten toetsen klinken vrij uit tot het pedaal
  omhoog gaat. In Poly ▾ → E-piano ×12 zit CC64 via MIDI-IN CC2 op Sust.

### 2026-10-02 — Synthex: polyfone stem naar de Elka Synthex (firmware gebouwd, nog geen nieuw versienummer)
- **Synthex** (`tp_mmb_synthex`): acht stemmen naar het schema van de Elka
  Synthex: twee oscillatoren per stem (ramp/square/pulse, voetmaat, transpose,
  detune, sync, ring), ruis, menger in 16 stappen, het vierpolige
  OTA-multimodefilter (LP/BP/HP), twee ADSR's, LFO met routing, glide en
  chorus; joystick als bend en filter-CV. Demo: Poly ▾ → Synthex ×8. Split,
  Double en de sequencer van het origineel ontbreken nog. Zie
  [synthex](plans/synthex.md).

### 2026-10-02 — Percuter: acht 8-bit drumkanalen (firmware gebouwd, nog geen nieuw versienummer)
- **Percuter** (`tp_mmb_percuter`): acht kanalen naar de Dynacord Percuter;
  kanaal k speelt slot k van een gewone samplebank, zonder interpolatie, op
  8 bit en op de samplefrequentie van de cartridge. Per kanaal trigger,
  velocity, volume, pan, verval, stemming en een losse uitgang; globaal
  stemming, pitchpedaal (V/Oct) en een filter dat je uit kunt zetten.
- `tools/mmb-wasm/percuter-to-mmbs.mjs` zet EPROM-dumps (8-bit unsigned PCM)
  om naar een bank. Zie [percuter](plans/percuter.md).

### 2026-10-02 — Ritmebox met de CR-78-presets (firmware gebouwd, nog geen nieuw versienummer)
- **Rhythm** (`tp_mmb_rhythm`): ritmebox op de berekende CR-78-stemmen, met
  15 ritmes overgenomen uit de CR-78 Service Notes (Rock 1–4, Disco 1–2,
  Waltz, Shuffle, Slow rock, Swing, Foxtrot, Tango, Boogie, Enka, Bossa
  nova), elk met A- en B-maat. Variatie A/B/A+B, start/stop met knop of
  puls, externe tel met triolen, accent, groepsvolumes, uitgangen voor stap,
  maat en accent. Rock 4 en Disco onzeker; Samba, Mambo, Cha-cha, Beguine,
  Rhumba en de fill-ins ontbreken nog. Demo: Solo ▾ → Ritmebox. Zie
  [ritmebox](plans/ritmebox.md).

### 2026-10-02 — Modulatorpakket en klassiekers: zestien modules (firmware gebouwd, nog geen nieuw versienummer)
Uit een doorlichting van de collectie ([analyse](plans/modulecollectie-analyse-2026-10.md)): de
CV-modulatoren waren het dunst, en de West Coast-kant, een orgel en een paar
klassieke schakelingen ontbraken.
- **CV-pakket** (firmware-`CvModule`, 1 kHz; de simulator draait de klasse zelf):
  **Clock** (`tp_mmb_clock`: delingen uit één fase, swing, maatzaag),
  **Euclid** (`tp_mmb_euclid`: drie kanalen, Fill-CV), **Turing**
  (`tp_mmb_turing`: schuifregister-lus die langzaam verandert), **Branches**
  (`tp_mmb_branches`: Bernoulli-gate, eigen code), **Chaos** (`tp_mmb_chaos`:
  Lorenz/Rössler/Thomas), **LFO-8** (`tp_mmb_lfo8`: acht verwante LFO's op één
  knop), **Slope** (`tp_mmb_slope`: functiegenerator met rise/fall, kromming,
  cycle, EOR/EOC), **Logic** (`tp_mmb_logic`: min/max, AND/OR/XOR,
  vergelijker, gelijkrichter) en de firmwarekant van **S&H** (`tp_mmb_sh`; het
  paneel bestond al, de simulator speelt hem nu ook).
- **Folder** (`tp_mmb_folder`): West Coast-wavefolder, drie vouwvormen (Sine,
  Tri, de vijf cellen van de Buchla 259), 4× overbemonsterd.
- **LPG** (`tp_mmb_lpg`): low-pass gate met vactrol-gedrag en ping.
- **Drive** (`tp_mmb_drive`): overdrive, distortion en fuzz naar drie
  pedaalfamilies.
- **Freq shift** (`tp_mmb_freqshift`): frequency shifter naar Bode, twee
  zijbanden als uitgang, feedback.
- **Acid** (`tp_mmb_acid`): basstem naar de TB-303 met accent en slide als
  gate-ingangen.
- **Rungler** (`tp_mmb_rungler`): chaotische stem naar de Benjolin van Rob
  Hordijk; de rungler is ook een CV-uitgang.
- **Organ** (`tp_mmb_organ`): tonewheel-orgel met negen trekstangen, twaalf
  toetsen, foldback, key click, percussie, lek en scanner-vibrato; hoort voor
  de ROTARY.
- Demo's: Solo ▾ → Acid jam, West Coast, Rungler; Poly ▾ → Organ ×12.
- Nieuw gereedschap voor volgende modules: `KernelStream.h` (Teensy) en
  `tools/mmb-wasm/kernel_host.h` (wasm) voor kernels met één interface,
  `mmb_dsp/oversample.h`, en `sim/wasmTestHost.ts` voor wasm-tests.
- **Tweede ronde, zelfde dag**: **SEM** (`tp_mmb_sem`: 12 dB state-variable,
  Mode traploos van laagdoorlaat via notch naar hoogdoorlaat, bandpass
  apart), **Complex** (`tp_mmb_complex`: complex-oscillator naar de 259 met
  FM-, AM- en timbre-index), **Wah** (`tp_mmb_wah`: pedaal, auto-wah op en
  neer, LFO; type Wah of een klinkerfilter), **Ensemble**
  (`tp_mmb_ensemble`: driefasig string-machine-chorus) en **E-piano**
  (`tp_mmb_epiano`: tine of reed voor een pickup, twaalf toetsen, stereo
  tremolo). Demo's: Solo ▾ → Buchla-stem, SEM sweep; Poly ▾ → E-piano ×12.
- **Testbediening**: **Pads** (`tp_mmb_pads`: vier grote drukknoppen met
  gate en trigger, latch per knop), **Faders** (`tp_mmb_faders`) en **Knobs**
  (`tp_mmb_knobs`): vier schuiven of draaiknoppen als CV-bron, met bereik en
  slew. Een momentary knop op een paneel is nu hoog zolang je hem indrukt
  (minstens 100 ms) in plaats van een vaste puls van 100 ms, en kan groot.
- Contract 108 modules (was 84) na de testbediening; eerder in de ronde 105; 86 nieuwe wasm-tests en acht C++-checks op
  vier samplefrequenties. Niet geflasht en niet door een mens beluisterd.

### 2026-10-02 — Vijf onderzoeksmodules en Material Bridge-herstel (firmware gebouwd, nog geen nieuw versienummer)
- **Material Bridge** (`tp_mmb_material_bridge`): de koppeling schaalt nu met
  de grondtoon, zodat V/Oct het hele spectrum transponeert (voorheen lagen de
  modi bij Couple 0,65 op 60 en 891 Hz voor een C4). `Memory` stuurt alleen
  nog het hysteretische brugcontact; de stressdemping is de nieuwe control
  `fatigue`. De demo is een zacht-hard-zacht-frase met drie RMS-gematchte
  takes. Zie [material-bridge-handover](plans/material-bridge-handover.md).
- **Scanned** (`tp_mmb_scanned`): scanned synthesis, een massa-veerring van 64
  punten als levende golftabel; aanslag, aftertouch-druk, audio-in.
- **Reservoir** (`tp_mmb_reservoir`, CV): resource-coupled synthesis, een
  eindige herstellende bron voor vier stemmen; met tweestemmige demo.
- **GENDYN** (`tp_mmb_gendyn`): gestemde dynamische stochastische synthese
  (Xenakis), per noot reproduceerbaar via Seed.
- **Excitable** (`tp_mmb_excitable`): raster van prikkelbare cellen met twee
  pacemakers; subharmonieken uit de refractaire tijd.
- **Tape strip** (`tp_mmb_tapestrip`): Mellotron-mechanica om de bank van de
  sampler. Per toets een bandje van 1 tot 8 s dat na loslaten terugspoelt en
  bij snel herhalen verder speelt waar het staat; kopcontact, motorbelasting,
  wow/flutter, slijtage. Gelusde samples blijven klinken tot het bandje op
  is. Nieuwe banken `gu-flute`, `gu-recorder`, `gu-strings`.
- `tools/mmb-wasm/sf2-to-mmbs.mjs` werkt nu ook op Windows (esbuild via de
  JS-API).
- Alles op dezelfde C++-kern in wasm en firmware; contract 84 modules. Niet
  geflasht en niet door een mens beluisterd op het moment van schrijven, op
  de Tape strip in de simulator na. Zie
  [nieuwe-synthesemodules-handover](plans/nieuwe-synthesemodules-handover.md).

### fw 0.5.94 — ZANG: banknamen op het paneel, banken bewaard in de browser (2026-09-30)
- De Teensy meldt in de status de namen van de lyricbanken op de kaart
  (`lyricNames`, uit de kop van elke `/mmb/lyrics/NN.mmbl`); het ZANG-paneel
  toont nummer en naam in een strook, zoals de sampler.
- Editor: lyricbanken die je naar de simulator stuurt worden in de browser
  bewaard (IndexedDB, per nummer 0–15) en bij de eerste ZANG-module weer
  geladen. De patch bevat alleen het banknummer; het bestand `.mmbl` is wat
  je bewaart. Zonder Teensy toont de strook de naam uit de simulator.
- **Eén knop, één nummer.** "→ Bank NN" zet de bank in de simulator én, als
  de Teensy verbonden is, op de SD-kaart. Het nummer neemt bij openen de
  stand van de Bank-knop in de patch over; een tabel toont per nummer wat de
  simulator en de kaart hebben, met ≠ als dat verschilt.
- **Een `.mmbl` opnieuw bewerken.** Openen maakt er weer opnames van, per
  woord één, met de grenzen en lussen uit de bank: naam, tekst, volgorde,
  grenzen en lus zijn te veranderen en de bank is opnieuw te sturen.
- **De lus horen.** Klik op de groene balk of op een lettergreep-chip: de lus
  speelt anderhalve seconde zoals ZANG hem aanhoudt (heen en weer door de
  kern, dezelfde grains als de kern), op de gesproken toonhoogte.

### fw 0.5.93 — Review-fixes: verdwenen kabels, dubbele ids, Brass, VCO, audio-fan-in; sim: parkeerpool (2026-09-30)
Aanleiding: de externe review
[code-review-firmware-wasm-2026-09-29.md](code-review-firmware-wasm-2026-09-29.md)
(GPT Astra), plus een melding uit de PATCHES-sessie. Van de vijf
review-bevindingen waren er drie al bekend; de twee nieuwe zaten in de
lifecycle-laag.
- **Kabel weg = ingang op 0.** De CV-bridge schrijft alleen bij een
  verandering, dus na het lostrekken van een kabel (of een patchwissel) bleef
  de laatste waarde staan: een filter dat open bleef hangen, een envelope in
  sustain. `CvGraph::build()` meldt nu elke ingang die zijn kabel kwijt is
  (`Module::onCvDisconnected`, standaard 0 V / gate laag) en past daarna de
  knoppen van die module opnieuw toe — nodig omdat veel `_cv`-ingangen de
  knop *vervangen* in plaats van optellen. Gevolg: een `voct`-kabel
  lostrekken zet de toon op C4, zoals bij een module die nooit een kabel had.
- **Dubbele module-id in een config** maakte een tweede module aan die niet
  in de map paste en werd vernietigd — precies de AudioStream-vernietiging
  waar de retire-pool tegen bestaat. Wordt nu overgeslagen en gelogd.
- **Audio-fan-in.** Meer audiokabels op één ingang (acht stemmen
  rechtstreeks op OUT) speelden op de Teensy alleen de eerste:
  `AudioConnection` is first-source-wins. `AudioGraph` groepeert de kabels
  per ingang en zet bij meer dan één bron een verborgen `AudioMixer4`
  (gain 1, cascade boven vier) ertussen — sommeren zoals de sim. De mixers
  leven in een pool die nooit wordt vernietigd. Gevonden door PATCHES in
  "8× DX7 + VIBE".
- **Brass** verloor de Timbre-knop bij elke nieuwe toon (`setFrequency()`
  zet de lipspanning terug): `applyControlChanges()` na `setPitch()` en
  `noteOn()`. **VCO** Coarse/Fine herstemmen direct (was: pas bij de
  volgende V/Oct-schrijf), firmware én `vco_wasm.cc`. **Warps** `coarse`
  gooide de V/Oct weg tot de volgende CV-schrijf.
- **Simulator: parkeerpool voor worklet-nodes.** Elke herbouw van de patch
  maakte alle wasm-instanties opnieuw; de audiothread ruimde de oude niet
  op, en na een paar patchwissels viel elke nieuwe om ("Cannot allocate
  Wasm memory for new instance", alleen herladen hielp). Nodes worden nu
  geparkeerd en hergebruikt, met het geheugen van dezelfde instantie
  teruggezet naar het beginbeeld; daarvoor een eigen `sbrk()` in
  `mmb_abi.h` (anders groeide de heap per reset verder — alle wasm
  herbouwd). Verder: één compilatie per type op de hoofdthread, opvang van
  fouten in `process()` met verse instantie, en de echte foutmelding in de
  statusbalk. Zie [tools/mmb-wasm/README.md](../tools/mmb-wasm/README.md).
- Nog open uit de review: Elements' `blow_in`/`strike_in` doen op hardware
  niets (bekend sinds juni), STK vernietigt het oude instrument binnen de
  audio-fence, VCF `cv_amt`-default fw 2 / wasm 1, CI draait geen tests.
- Tests: editor 759 (5 nieuw). Firmware gebouwd; hardwaretest van de vier
  punten hierboven volgt bij het flashen.

### 2026-09-30 — Zang: tekst laten inspreken en grenzen verslepen (editor, geen nieuwe firmware)
- **🗣 Laat inspreken** in het Zang-venster: typ `zon-ne-tje`, kies een stem
  en een tempo, en de tekst wordt uitgesproken door Piper. De dienst
  ([tools/piper-tts](../tools/piper-tts/README.md)) stuurt per foneem het
  begin en de lengte mee; daaruit komen de lettergreepgrenzen, verdeeld
  zoals je ze typt. De grens tussen "zon" en "ne", die in de golfvorm niet
  te zien is, valt daarmee precies. Vier regels tekst met twee stemmen: alle
  21 lettergrepen goed, elk met een klinkerkern.
- **Golfvorm met versleepbare grenzen** per opname: slepen verschuift (buren
  binnen een woord delen hun grens), dubbelklik splitst, shift-klik voegt
  samen, klik speelt het vak af. De groene balk is de klinker die
  aangehouden wordt. De analyse draait opnieuw bij loslaten.
- **Seed "Koor zingt jouw woorden"** (Solo-menu): ZANG als modulator van de
  Warps-vocoder, het koor als drager. ZANG heeft zelf geen draaggolf (PSOLA
  speelt de opname af); via de vocoder zingt het koor wat ZANG articuleert.
- **Loop-zoeker voor de klinkerkern**, zoals bij de sampler: niet langer "het
  langste luide stuk", maar de vier tot twaalf perioden waarin de golfvorm
  het meest gelijk blijft (elke periode op zijn opvolger én de eerste op de
  laatste), vlak van volume, liefst luid. Aanhouden was "lalala" doordat de
  kern een hele dalende klinker besloeg; gemeten op "ja" ging de modulatie
  tijdens het aanhouden van 5,9 naar 0,9 dB. Een krakerige kern (gelijkenis
  onder 80 % of gesproken onder 75 Hz, zoals Franks laatste "slaap") krijgt
  in het venster "⚠ lus": daar helpt alleen opnieuw inspreken.
- **Lus-zoeker, tweede ronde.** De lus begint pas een paar perioden ná de
  aanzet en ligt liefst rond het midden van de klinker: met de eerste versie
  bleef "ja" in de j hangen en klonk aanhouden als "ie". Volume mag binnen de
  lus zakken (tremolo hoort bij zingen); vorm moet gelijk blijven. De groene
  balk in de golfvorm is nu zelf te verslepen aan zijn uiteinden.
- **Banken in de simulator.** De Bank-knop van ZANG deed in de simulator
  niets: er was één slot. Nu zestien, en 🎤 Zang zet de bank in het nummer
  dat in het venster staat. Het display op het paneel toont de lettergreep
  die aan de beurt is (telemetrie), en de knop heet Start; de modes heten
  Vast, Door en Door+terug.
- **Sprekerkeuze** voor het meerstemmige MLS-model (52 sprekers); twee extra
  vrouwenstemmen (`mls_5809`, `mls_7432`, lagere kwaliteit) in de README,
  met de gemeten toonhoogtes.
- De spraakdienst draait lokaal: `tools\piper-tts\start.cmd` (venv en
  stemmen in `tools/piper-tts/`, buiten git), in de editor ⚙ → eigen
  computer. Uitrollen op de VPS staat beschreven in de README, maar is nog
  niet gedaan.
- Piper is GPL-3.0 en draait als los programma; de vier gekozen stemmen
  hebben een CC0-dataset. Tests: editor 740.

### fw 0.5.92 — ZANG: woorden zingen met PSOLA (2026-09-29)
- **Nieuwe module ZANG** (`tp_mmb_zang`): ingesproken lettergrepen op de
  noten die je speelt. PSOLA knipt de opname in grains van twee stemperioden
  rond vooraf bepaalde *pitch marks* en plakt ze op de gevraagde afstand
  terug: andere toonhoogte, zelfde klinkerkleur. Zolang de gate open is loopt
  de stem heen en weer door de klinkerkern; bij loslaten speelt de
  slotmedeklinker uit. Acht stem-cellen zoals de sampler. Knoppen: Bank,
  Lettergr., Mode (vast / volgende per aanslag / idem met terugkeer na 2 s
  stilte), Speed, Formant (klinkerkleur los van de toonhoogte), Att, Rel,
  Coarse, Fine, Level. Ingangen: Syl, Next, Reset, Formant, Bend. Een akkoord
  deelt één lettergreep. Plan: [plans/zingende-stemmen.md](plans/zingende-stemmen.md).
- **Lyricbank `.mmbl`** (`mmb_dsp/lyric_bank.h`): lettergrepen, hun marks en
  klinkerkern, 22 kHz mono, ~44 KB per seconde. Op de Teensy in
  `/mmb/lyrics/NN.mmbl`, in één keer naar PSRAM, met eigen opslag naast de
  sampler. Upload over het bestaande `bankPut` met `"kind":"lyric"`
  (`bank_put.py` ziet het aan de magic; in de editor de knop ⤒ Teensy).
- **Analyse in de editor** (`editor/src/modular-mb/lyric/`): toonhoogte
  volgens het recept van Praat (kandidaten per frame, beste pad), pitch
  marks op de pulsen en onderling uitgelijnd op golfvorm, lettergreepgrenzen
  uit de energie tussen 500 en 2000 Hz, klinkerkern, niveau per lettergreep
  gelijkgetrokken. Venster **🎤 Zang**: opnemen of wav's kiezen, lettergrepen
  intypen (`zon-ne-tje`), naar simulator, bestand of Teensy. Seed
  **🎤 Zingende stem ×8** in het Poly-menu.
- Gemeten. Wasm: toonhoogte binnen 20 cent van C3 tot C5 bij een stem van
  125 Hz, klinker houdt 3 s aan, formant verschuift het spectrum en niet de
  toonhoogte. Teensy, bank van 21 lettergrepen (Windows-stem Frank): 18
  noten binnen 6 cent, twee binnen 25 cent (korte kernen, en de meting rekent
  in hele samples), één lettergreep zonder klinkerkern; cpu 12 % met drie
  stemmen tegen 11,6 % zonder. Tests: editor 729 (13 nieuw), contract 77
  modules.
- Bekende grenzen: de automatische lettergreepgrenzen zijn een schatting
  (twee klinkers met een `n` ertussen hebben geen dal); grenzen verschuiven
  in de editor en tekst inspreken met Piper zijn de volgende stappen.

### fw 0.5.91 — AUDIO IN, en een Warps-vocoder die het doet (2026-09-29)
- **Nieuwe module AUDIO IN** (`tp_mmb_audioin`): de USB-audio die de pc naar
  het afspeelapparaat "Teensy MIDI/Audio" stuurt (`AudioInputUSB`) als bron
  in de patch — `out_l`/`out_r`, `level` 0..2, `mono` (L+R naar beide,
  standaard aan). Een headset-microfoon gaat erin via *Naar dit apparaat
  luisteren*; zie [teensy-aan-de-pc.md §5](teensy-aan-de-pc.md). In de
  simulator is het de microfoon van de browser (getUserMedia, rauw: zonder
  echo-onderdrukking en AGC); het Simulatie-paneel toont welke ingang open
  staat. Lusproef op de hardware: 440/660 Hz met piek 0,5 erin komt met piek
  0,5 terug, en `mono` geeft beide tonen even sterk op L.
- **Warps: drie fouten die samen de vocoder onbruikbaar maakten.**
  (1) *Algo-schaal.* De knop loopt 0..8, de kern wil 0..1; de module gaf 0..8
  ongeschaald door. Alles vanaf 1 was daardoor dezelfde bevroren vocoder en
  de tussenliggende algoritmes (fold, ringmod, XOR, comparator) waren alleen
  met een bijna-dichte knop te bereiken. Nu ÷8: 0 crossfade · 1 fold ·
  2 analoge ringmod · 3 digitale ringmod · 4 XOR · 5 comparator · 6–8
  vocoder, met de positie als release (6 snel, 8 bevroren).
  **Bestaande patches met Warps klinken hierdoor anders** — ze doen nu wat
  het paneel zegt. (2) *Blokgrootte.* De filterbank decimeert ÷3 en ÷12 en
  rekent alleen goed op veelvouden van 12; de firmware voerde halve blokken
  van 64 aan en de vocoder gaf op de Teensy NaN, dus exacte stilte. Nu een
  FIFO in brokken van 60 (1,4 ms vertraging); de wasm rekent ook op 60.
  (3) *Shape.* In de vocoder bestaat alleen shape 1..3; 4 en 5 wezen buiten
  de oscillatortabel (de wasm crashte erop). De module klemt shape daar op 3.
- **Seeds "Koor zingt woorden" en "Koor zingt jouw stem"** (Solo-menu): de
  sampler (Concert Choir, bank 5, acht stemmen) is de drager van de vocoder;
  de modulator is Plaits' spraak-engine (een woord per aanslag) of AUDIO IN
  (je eigen stem). De bestaande Warps-vocoder-demo staat nu op algo 6,2.
- Gemeten op de Teensy: beide seeds klinken (piek 0,69); cpu 55 % met Plaits
  als modulator, 28 % met AUDIO IN. Tests: editor 713, contract 76 modules.

### fw 0.5.90 — Plaits: engine-nummering gecorrigeerd, 24 engines (2026-09-29)
- De gevendorde Plaits is firmware 1.2 met **24 engines**, en die registreert
  de acht nieuwe engines vóór de klassieke zestien. De module gaf `engine`
  rechtstreeks door als index in die lijst, maar klemde op 15 en de editor
  beschreef de oude 16-lijst. Gevolg: alles stond acht plaatsen verschoven
  ("7 = Speech" was Chiptune, "0 = VA" was VA+VCF), Speech zat op 15, en
  Swarm t/m Hi-hat (16–23) waren onbereikbaar.
- Fix: control en knop lopen nu tot 23; de nummering blijft de
  registratievolgorde, dus **bestaande patches klinken ongewijzigd** — alleen
  de labels kloppen voortaan. Volledige lijst in `PlaitsModule.h` en op het
  paneel: 0 VA+VCF · 1 Phase distortion · 2/3/4 6-op FM · 5 Wave terrain ·
  6 String machine · 7 Chiptune · 8 VA · 9 Waveshape · 10 FM · 11 Grain ·
  12 Additive · 13 Wavetable · 14 Chord · 15 Speech · 16 Swarm · 17 Noise ·
  18 Particle · 19 String · 20 Modal · 21 Bass drum · 22 Snare · 23 Hi-hat.
- De demo's "generatieve jam" en "vocoder" gebruikten engine 11 in de
  veronderstelling dat dat String was; het is Grain. Nummers ongewijzigd
  gelaten (zo klonken ze al), commentaar en knoptekst aangepast.
- Speech (15) gebruiken: Trig gepatcht (anders stilte), V/Oct voor de
  toonhoogte; Harmonics kiest het model (0–0,33 klinkers formant→SAM→LPC,
  0,33–0,45 LPC-fonemen, daarboven vijf TI-woordbanken), Morph de klinker of
  het woord, Timbre de formantverschuiving. Lang aanhouden: Harmonics ≈ 0,3.
- Zelfde fix in `tools/mmb-wasm/plaits_wasm.cc`; wasm herbouwd; editor 708.

### fw 0.5.88 — SID: EXT IN per chip, SID-klanken in de Presets (2026-09-28)
- EXT IN per chip: `ext_in` (chip 1), `ext_2`, `ext_3`, `ext_4`, elk door het
  filter van zijn eigen chip — een stereobron op Ext 1+2 (SIDs = 2) of quad op
  1–4; met Spread komt het ook weer over het stereobeeld uit.
- Twaalf SID-klanken als factory-module-presets (**Presets → module**): voor de
  SID Hubbard-bas, Pulse-lead, Tri+saw dun (6581), Akkoordbel (ring),
  Noise-snare, PWM-strings, Resonante bandpass; voor de SID 3-osc Sync-lead,
  Ringbel, Dikke bas, Orgel en Tune-kit (Split). Ze zetten alleen knoppen, niet
  het aantal chips of de kabels. Test: elke knop bestaat en valt binnen bereik.
- Tests: core `sid_multi_ext_per_chip` (137), wasm EXT per chip; editor 655.

### fw 0.5.87 — SID: noise-combinaties overbelastten, seeds met een oude SID bleven stil (2026-09-28)
- **Noise + een andere golfvorm legde de Teensy stil.** Voor noise-combinaties
  was er geen tabel, dus het bitlijn-model rekende elk sample opnieuw: pulse+
  noise 4,6×, noise+saw+tri 12× zo duur (pc, 4 chips). De seed staat op pulse,
  dus noise aanzetten gaf meteen pulse+noise; met 12 stemmen ging de audio ver
  over 100 % en kwam niet terug. Noise-combinaties rekenen nu als zuivere AND
  (de ruis sterft er toch snel in uit); alle combinaties kosten nu ongeveer
  wat pulse kost.
- De chips van één SID-module delen hun combined-waveform-tabellen (max. 32 KB
  i.p.v. 128 KB heap); lukt een tabel niet, dan rekent de chip zonder verder.
- **In de sim bleven SID ×6/×12 stil** in een project met de oude SID-definitie:
  de seeds haalden de modules alleen op als ze ontbraken en legden kabels naar
  cellen en uitgangen die die definitie niet kende. De SID-seeds werken de
  interne modules nu altijd eerst bij (zoals Internals).
- **Gemeten op de Teensy** (SID ×12, 12 noten): pulse+noise 47 %, noise 45 %,
  noise+saw+tri 48 %, daarna pulse 36 % — geen uitval meer.

### fw 0.5.86 — SID: 1–4 chips in één module, stereo (2026-09-28)
- `tp_mmb_sid` wordt `mmb_dsp::SidMulti`: knop **SIDs** (1–4) en 12
  stem-cellen; cel 1–3 = chip 1, 4–6 = chip 2, enzovoort, elk een eigen
  filter (dual/triple-SID). Geen poly×poly nodig: één module, één PolyGroup.
  Met SIDs = 1 klinkt alles als voorheen.
- Uitgangen: **Mono** (som, met limiter), **L/R** (chips over het beeld met
  **Spread**, balans-panning: één chip op L/R = mono) en **S1–S4** (elke chip
  apart, om zelf te mengen). EXT IN gaat door het filter van chip 1.
- Paneel 20 HP (cel-jacks in twee blokken van zes, uitgangskolom rechts).
  Seeds Poly ▾ → SID ×6 / ×9 / ×12 (2/3/4 chips, stereo); de SID ×3-seed gaat
  nu ook via L/R.
- SID 3-osc accepteert alleen cel 1–3 (cellOf met maximum).
- Tests: core `sid_multi_cells_chips_and_stereo` (136), wasm chips/stereo,
  seed ×12; editor 648.
- **Gemeten op de Teensy** (SID ×12, aangehouden): 1 noot 18,0 %, 6 noten
  24,5 %, 12 noten 36,3 % — een spelende chip ~6 %.

### fw 0.5.85 — SID sneller: stille chips overslaan, oscillator zonder doubles (2026-09-28)
- Een chip met alle envelopes op nul rekent alleen nog fase, envelope-teller,
  het uitklinken van het filter en de DC-blokker (pc: 34 → 8 ns/sample).
- Oscillator als 32-bit integer-fase, stap per sample bij het schrijven van
  het frequentieregister, 64-bit vergelijkingen en float-tijdstippen voor de
  BLEP; zonder sync exact acc + inc (geen drift). Envelope-cyclusteller in
  float. Core-tests 135 groen, ook de bit-exacte LFSR-referentie.
- **Gemeten op de Teensy** (aangehouden noten, hele patch):
  | | 0.5.84 | 0.5.85 |
  |---|---|---|
  | SID 3-osc ×4, 1 noot | ~50 % | 14,7 % |
  | SID 3-osc ×4, 4 noten | 50,2 % | 34,4 % |
  | SID 3-osc lead | 13,2 % | 9,4 % |
  | SID ×3, akkoord | 12,5 % | 9,0 % |
  Een actieve chip ~8 % (was ~12 %), een stille bijna niets. De
  "nul-gaten" van teensy_live in deze opnamen zijn langzame nuldoorgangen
  van een lage gefilterde golf, geen uitval.

### fw 0.5.84 — SID 3-osc: instellingen per stem, Stack/Split (2026-09-28)
- **`tp_mmb_sid3`** (Sid3Module.h, sid3_wasm): dezelfde engine als de SID,
  een ander paneel (28 HP, drie stemrijen zoals een C64-tracker): per stem
  golfvormen, PW, Ring, Sync, A/D/S/R, Coarse, Fine en Filt; gedeeld Combo,
  Vol, Level en het filter (Cutoff, Res, LP/BP/HP, Chip, Curve), met Bend,
  PW+, Cut+ en Ext.
- **Stack** (standaard): V/Oct 1 en Gate 1 sturen alle drie de stemmen, elk
  verstemd met eigen Coarse/Fine — drie oscillatoren op één noot; ring en
  sync krijgen een vast interval. **Split**: elke stem een eigen V/Oct/Gate.
- Geen cel-module: polyfoon = meerdere SID 3-osc's in een PolyGroup, elke
  noot een eigen chip met eigen filter. Seeds Poly ▾ → **SID 3-osc lead**
  (mono) en **SID 3-osc ×4**.
- `mmb_dsp::SidSynth` is intern per stem; de setters zonder stemnummer zetten
  alle drie (de SID ×3 gedraagt zich als voorheen).
- Tests: core `sid_synth_stack_and_split` (135), wasm-namen en Stack/Split,
  seed-tests (mono en ×4); editor 646.
- **Gemeten op de Teensy**: lead 13,2 % cpu (hele patch), ×4 **50,2 %** —
  één chip kost ~10–12 %. Optimalisatie (stille chips overslaan, minder
  double-rekenwerk per sample) staat open.

### fw 0.5.83 — SID: 6581-model voor filter en uitgang (2026-09-28)
- Schakelaar **Chip 6581/8580** (standaard 6581) kiest het model van filter
  en uitgang; knop **Curve** (0..1) voor de spreiding tussen 6581-exemplaren.
- 6581-filter: cutoff op een S-curve (reg 0 ≈ 220 Hz, 200 ≈ 330 Hz, 1024
  ≈ 6,2 kHz, 2047 ≈ 16 kHz bij curve 0,5), resonantie tot Q ≈ 2,1, zachte
  begrenzing op de ingang en de bandpass-toestand (3e harmonische 2,7 % bij
  een hard signaal; 8580: 0).
- 6581-uitgang: DC per stem (doffe tik bij aanslaan en loslaten) en een
  DC-term in de volume-DAC (volume-klik, de digi-truc: stap 0,30). De
  DC-blokker staat bij Init en bij een modelwissel meteen goed, dus geen tik
  bij het laden van een patch.
- Alle 6581-parameters op het oor, niet gemeten. Core-tests 134, editor 640.
- **Gemeten op de Teensy** (saw C3, cutoff 700, res 15): 6581 klankzwaartepunt
  1,0 kHz en piek 0,39 (donkerder, resonantie begrensd) tegen 8580 2,1 kHz en
  0,63; DC 0; cpu hele patch 12,5 %.

### fw 0.5.82 — SID: filter, 8580-model (2026-09-28)
- `mmb_dsp::SidChip` krijgt het filter: een 2-polig state-variable filter
  (ZDF/TPT, 12 dB/oct) met LP/BP/HP combineerbaar zoals op de chip (LP+HP =
  notch; zonder mode is wat erdoor gaat stil). Cutoff = 11-bit register,
  bij de 8580 vrijwel lineair ~30 Hz … ~12 kHz; resonantie 16 stappen tot
  Q ≈ 4, geen zelfoscillatie. Mapping op het oor, niet gemeten.
  Cutoffsprongen ~1 ms gladgestreken. Routing per stem (FILT 1–3) en EXT IN
  (FILT EX); 3OFF alleen op het directe pad.
- Module: knoppen **Filt**, **Cutoff** (0..2047), **Res** (0..15), **LP/BP/HP**;
  ingangen **Cut+** (0..1 = het hele bereik) en **Ext** (EXT IN, altijd door
  het filter). Paneel 16 HP (filterkolom rechts). Seed SID ×3: lowpass,
  cutoff 700, res 8.
- Tests: mapping, LP/HP, resonantie (5,7× op de cutoff), notch, EXT IN
  (core-tests 129); wasm: lowpass en EXT IN.
- **Gemeten op de Teensy** (saw C3, cutoff 60 ≈ 381 Hz): grondtoon 0,99×,
  10e harmonische −21 dB (12 dB/oct over 1,8 oct); res 15 geeft 5,5× op de
  cutoff (pc-kern 5,7×). Cpu hele patch 12,1 %.

### fw 0.5.81 — SID: combined waveforms als bitlijn-model + Combo-knop (2026-09-28)
- Combined waveforms zijn geen zuivere AND meer maar een eigen
  bitlijn-model (`SidChip::combinedModel`): elke uitgangsbit is een gewogen
  stemming van de gekozen golfvorm-bits eromheen, een 0 trekt harder dan een
  1, een hoge puls trekt zwak mee, met een zachte drempel (een half omlaag
  getrokken lijn geeft de DAC een halve bijdrage). Tabellen per combinatie,
  gebouwd buiten de audio-interrupt.
- Knop **Combo** (0..10) met de chips gemarkeerd op de schaal: 0 = zuivere
  AND, **8580** (4), **6581** (7, standaard), 10 = nog zwakker. Parameters
  gekozen met een rooster op niveaudoelen, **niet gemeten aan een chip**:
  tri+saw 57 % / 34 %, tri+pulse 82 % / 45 % van de AND bij 8580 / 6581.
  Knop-ticks kunnen nu een tekst dragen (`ticks.labels`).
- Noise in een combinatie sterft uit: de uitgang schrijft terug in de LFSR.
  Bij een golfvormwissel met noise geeft de module even de test-bit, zodat
  de ruis terugkomt.
- **Gemeten op de Teensy** (tri+pulse, C3): ac 0,160 (combo 0) → 0,135
  (8580) → 0,073 (6581), DC 0.
- Tests: exact AND bij 0, dalend niveau over de knop, noise sterft uit en
  komt terug (core-tests 125).

### fw 0.5.80 — SID: DC-blokker op de uitgang (2026-09-28)
- `mmb_dsp::SidChip` krijgt een eerste-orde hoogdoorlaat op 10 Hz aan de
  uitgang: de rol van de koppelcondensator op de C64. Combined waveforms
  (tri+pulse) liggen het grootste deel van de periode op de bodem van de DAC
  en gaven een gelijkspanning tot −0,875 die met de PWM meezwaaide.
- **Gemeten op de Teensy** (tri+pulse, C3, LFO op PW): DC binnen ±0,007
  (was −0,035…−0,15); het meezwaaiende niveau blijft (ac 0,09 ↔ 0,20).
  De breukentest telt de flanken van het pulsraampje (pc-kern 258/s,
  Teensy 230/s): golfvorm, geen haperingen.
- Test `sid_dc_blocker_centres_combined_waveforms`.

### fw 0.5.79 — SID (6581/8580): eigen emulatie, stap 1–3 (2026-09-28)
- **`tp_mmb_sid`** (`mmb_dsp/sid.h`): de C64-chip als eigen, clean-room
  emulatie op registerniveau (geen reSID-code; plan `doc/plans/sid.md`).
  Drie stemmen met 24-bit oscillator, tri/saw/pulse/noise (23-bit LFSR),
  combinaties als AND (benadering), ring-mod en hard sync; PolyBLEP op elke
  sprong op zijn exacte tijdstip. ADSR cycle-exact met de periodetabel, het
  exponentiële verval en de 15-bit rate-teller, dus mét ADSR-bug. 4-bit
  volume en 3OFF. **Nog zonder filter.**
- Multi-module met drie stem-cellen (`voct_k`/`gate_k`), gedeelde knoppen
  (golfvorm-schakelaars, PW + PW-CV, ring, sync, A/D/S/R in registerwaarden
  0..15, coarse/fine, volume, level); wasm voor de sim. Seed
  **Poly ▾ → 🕹️ SID ×3 (C64)**: pulse met LFO-PWM.
- Tests: `test_sid.cpp` in de core-tests (toonhoogte, pulsbreedte, LFSR
  tegen referentie, ADSR-tijden, ADSR-bug, sync, ring, aliasing),
  `wasmPorts.test.ts` (namen, toonhoogte, release, akkoord); contract 74 modules.
- **Gemeten op de Teensy** (seed, akkoord + loopje): C-E-G = 261,4 / 329,4 /
  391,6 Hz, A4 = 439,6 Hz; cpu 10,7 % voor de hele patch, usbQ zonder overruns.

### fw 0.5.78 — Rotary (Leslie-stijl), shimmer, korrel-harmonizer, Lamp age (2026-09-25)
- **Rotary** (`tp_mmb_rotary`, `mmb_dsp/leslie.h`): hoorn (hoog) en trommel
  (laag, scheiding 800 Hz, LR4), elk met eigen motor en traagheid (hoorn
  ~0,8 s op / 1,2 s af, trommel ~4 / 5,5 s; `inertia` schaalt), trommel
  iets trager dan de hoorn. Doppler (±0,44 ms), richting (volume + klank),
  kastreflectie, twee microfoons (`spread`). Bijgeluiden (`noise`): lucht
  van de hoorn (∝ snelheid²), motorbrom en -gerommel, relais-tik bij
  omschakelen. Buizenvoorversterker (`drive`). **Slow én Fast instelbaar**
  (ELKA-stijl, standaard 0,8 / 6,7 Hz), Brake, gate `fast` op de flank.
- **Shimmer** (`tp_mmb_shimmer`, `shimmer.h`): plaatgalm met een
  korrel-shifter in de lus (+12/+7/+19/+24/−12), tone-filter, en een rem op
  de lusversterking (envelope-volger) zodat de wolk niet wegloopt. Pool van
  de heap met onRetire/onReuse (FW-13).
- **Harmonizer: korrelstand** (`algo` Heads/Grains, `jitter`). `pitch_shift.h`
  herschreven rond één gedeelde vertragingslijn (`ShiftLine`) met
  `HeadShifter` en `GrainShifter` erop: geheugen blijft 32 KB.
- **Vibe:** `lamp` heet nu `lamp_age` ("Lamp age").
- **Bijvangst — plaatgalm te hard:** de zeven taps × 0,6 lieten een
  aangehouden toon van 0,3 boven 1 uitkomen (ook in REVERB van fw 0.5.72).
  Nu `kPlateOut` 0,2: 0,3 in → ~0,35 uit.
- Contract 73 modules; Solo ▾: DX7 + Rotary, Rings + Shimmer;
  `wasmNewFx.test.ts` 22 tests (o.a. slow/fast/ELKA-snelheid, traagheid,
  gate, octaaf in de shimmer-staart, korrels +12).
- **Gemeten op de Teensy** (VCO A4): rotary AM 0,79 Hz slow, 6,70 Hz fast,
  4,51 Hz met Fast op 4,5; ~12 % CPU. Shimmer piek 0,39, ~17 % CPU.
  Korrel-harmonizer: kwint en octaaf aanwezig.

### fw 0.5.74–0.5.77 — FW-13: geparkeerde modules hergebruiken, buffers los, echo's naar PSRAM (2026-09-25)
- **Probleem:** een module die uit een nieuwe config verdwijnt kan niet weg
  terwijl de audio-motor draait (de Teensy Audio Library heeft een vaste
  lijst zonder afmelden), dus werd hij voorgoed geparkeerd. Na een paar
  pushes met zware modules was de heap op (`heapFree 0`, `retired 20`) en
  werd een nieuwe STK-stem stil.
- **Hergebruik per type** (`ProjectRuntime::applyConfig`): eerst parkeren
  wat niet terugkomt, dán aanmaken — en een nieuwe module van een type dat
  al geparkeerd staat krijgt die instantie terug onder de nieuwe id
  (`Module::rebindId`, `onReuse`). De kast bevat zo nooit meer van een type
  dan er ooit tegelijk nodig was. Log: `runtime: created=… reused=…`.
- **Buffers los tijdens het parkeren** (`Module::onRetire/onReuse`): tape
  echo, stereo tape, digitale echo, galm en STK geven hun grote buffers /
  hun instrument vrij en krijgen bij hergebruik een verse (wissel met de
  audio-interrupt uit).
- **Editor stuurt alle knoppen mee** (`buildConfigPayload`, ook de
  standaardwaarden): een hergebruikte module (of een gedeelde module bij een
  patch-wissel) hield anders de standen van zijn vorige leven. Kost < 1 KB
  (16-stemmige seed 29,6 → 30,3 KB). Test `configPayload.test.ts`.
- **STK:** hetzelfde instrument wordt niet meer bij elke push opnieuw
  gebouwd (tweemaal het geheugen), en een mislukte bouw treft alleen dat
  instrument — STK's globale OOM-vlag liet anders álle STK-stemmen zwijgen
  tot een herstart.
- **Echo-banden naar PSRAM** (`FxMem.h`): tape/stereo tape/digitale echo
  worden op volgorde gelezen, dus de PSRAM-cache vangt ze op (stereo tape
  6,6 % CPU). De galm blijft op de heap (veel verspreide taps). De sampler
  laat 1,5 MB PSRAM vrij (`kFxReservePsram`).
- **Gemeten op de Teensy**, tien pushes achter elkaar met telkens nieuwe
  id's (STK, STK + stereo tape, VCO + galm, VCO + ringmod door elkaar):
  elke push klinkt, kast ≤ 3, heap blijft 213–233 KB vrij, geen
  allocatiefouten. Vóór: tweede STK-push stil.
- Open (FW-13 stap 3): modules écht uit de audio-lijst halen en vrijgeven.

### fw 0.5.73 — Vibe: univibe-familie + lichte vibrato (2026-09-25)
- **`tp_mmb_vibe`** (`mmb_dsp/vibe.h`): vier fasedraai-trappen met de
  univibe-condensatoren (15 nF, 220 nF, 470 pF, 4,7 nF), zodat de notches
  wijd verspreid liggen; één lamp met LDR-traagheid (licht aan ~6 ms, uit
  ~60 ms, helderheid ≈ stroom²) → de scheve, kloppende sweep. `lamp` regelt
  hoeveel van dat karakter (0 = nette sinus). Modes Chorus (droog + nat),
  Vibrato (alleen nat) en Light (zuivere vertragingslijn-vibrato 0,5–6 ms).
  Speed/Intensity met CV. Mono in → stereo uit.
- Solo ▾: DX7 + Vibe. `wasmNewFx.test.ts` 17 tests; contract 71 modules.
- **Gemeten op de Teensy** (VCO A4 + Vibe, chorus-stand, 1,6 Hz): de
  880-Hz-lijn golft een factor 11 op 1,7 Hz.

### fw 0.5.72 — Effectenbatch 2: harmonizer, plaat/veergalm, tremolo, stereo phaser (2026-09-25)
- **Harmonizer** (`tp_mmb_harmonizer`, `mmb_dsp/pitch_shift.h`): twee stemmen
  met elk een twee-koppen-shifter (semi ±24, cents, V/Oct-ingang 1 V = 12 st),
  stem A links / B rechts (`spread`), feedback (shimmer), `window` 8–120 ms.
  Het venster wordt **pitch-synchroon** gelegd: een nuldoorgangs-tracker
  meet de periode en het venster wordt een *even* aantal periodes, zodat de
  twee koppen (een half venster uit elkaar) in fase kruisfaden — zonder dat
  zat er een tremolo op de warble-frequentie (25 Hz bij +12 st en 40 ms;
  op 220 Hz kwam er geen 440 uit, alleen zijbanden 415/465). Op akkoorden/
  ruis valt hij terug op het kale venster.
- **Reverb** (`tp_mmb_reverb`, `reverb.h`): Plate = Dattorro-tank (input-
  diffusie, gemoduleerde all-passes, vier vertragingen in een acht, demping,
  zeven taps per kant); Spring = twee veren met acht dispersieve all-passes
  in een feedbacklus (de "boing"), ingangs-bandpass en modulatie. Pool van
  ~44 k floats (175 KB) van de heap.
- **Tremolo** (`tp_mmb_tremolo`, `tremolo.h`): Amp (bias, asymmetrisch),
  Opto (fotocel: snel op, traag terug), Harm (brownface: laag/hoog bij 800 Hz
  in tegenfase), Pan (auto-panner); sin/tri/sqr, `shape`, `level` tot ×2.
- **Stereo phaser** (`tp_mmb_stereo_phaser`, `stereo_phaser.h`): twee
  Phaser-cascades, `spread` = LFO-fasehoek; `Phaser` kreeg `set_phase()`.
- Contract op 70 modules; Solo ▾: Plaits + Harmonizer, Rings + Plate,
  STK + Spring, DX7 + Tremolo, Plaits + Stereo phaser. `seedSoloVoicePatch`
  kent nu `monoIn` (mono in, stereo uit). `wasmNewFx.test.ts`: 15 tests.
- **Gemeten op de Teensy** (VCO A4 + effect): harmonizer kwint 659 Hz links,
  octaaf+5 ct 882 Hz rechts; plaat L≠R 0,40 rms; tremolo-envelope op 5 Hz.
  Eerste harmonizer-meting was stil omdat de seed `in_l` bekabelde en de
  module alleen `in` kende — nu beide.

### fw 0.5.71 — Effectenbatch: stereo tape, digitale echo, BBD-chorus, ringmod, octaver (2026-09-25)
- **Stereo tape echo** (`tp_mmb_stereo_tape_echo`, `mmb_dsp/stereo_tape_echo.h`):
  twee TapeEcho-sporen, `ratio` = R-tijd/L-tijd, `cross` = natte waarde van
  het ene spoor de schrijfkop van het andere in (cross 1 + fbk 0 =
  ping-pong); wow/flutter van R een kwartslag verschoven. `TapeEcho::Process`
  kreeg een `cross`-argument en `wet()`/`set_mod_phase()`; het mono-echo is
  onveranderd.
- **Vintage digitale echo** (`tp_mmb_digital_echo`, `digital_echo.h`): µ-law-
  companderende converter van `bits` breed, `band` met zero-order-hold op
  2 × band (de aliasing van toen), sinus-modulatie op de leeskop, twee sporen
  met ratio en cross.
- **BBD-chorus/flanger** (`tp_mmb_bbd_chorus`, `bbd_chorus.h`): driehoek-LFO op
  0,5–40 ms, in-/uitgangs-LP (`tone`), compander + klokruis (`age`), `spread`
  = LFO-fasehoek tussen L en R, feedback ±0,95. Mono in → stereo uit.
- **Ringmodulator** (`tp_mmb_ringmod`, `ring_mod.h`): eigen oscillator (freq ×
  2^voct, sin/tri/sqr) of `carrier`-ingang; Clean = product, Diode =
  vier-diodenring (schakelend, dode zone `bias`, draaggolf-lek).
- **Octaver** (`tp_mmb_octaver`, `octaver.h`): OC-2-flip-flop f/2 en f/4 ×
  envelope, `tone`-afronding, Octavia-`up`; CV op de drie niveaus.
- Alle vijf: firmware + wasm + paneel + contract (66 modules); Solo ▾ heeft
  vijf nieuwe combinaties; `wasmNewFx.test.ts` (10 tests: som/verschiltoon,
  f/2 en f/4, cross-echo op R, ratio 1,5, 8 vs 16 bit, stereo-spread).
- **Gemeten op de Teensy** (STK/VCO + effect via de echte solo-seed-config):
  stereo tape: echo L op 0,32 s, R op 0,48 s (ratio 1,5), cross-echo op R op
  0,8 s; ringmod 330 Hz op A4: 770 en 110 Hz naast 440, lek op 330; octaver:
  220 Hz (0,44) boven 440 (0,20) en 110 (0,18).
- **Bijvangst, open (FW-13):** een tweede config-push met een STK-stem maakt
  de Teensy stil: `heapFree 0`, `retired 20`. Verdwenen instanties gaan in
  een "retired"-pool die nooit vrijkomt (AudioStream-lifetime); twee
  STK-instanties passen niet. De editor houdt id's stabiel (optimizer), maar
  elke nieuwe seed/recept-push lekt. Voor metingen: reboot (flash) tussen
  pushes.
- **Wave-tekenaar gefixt (editor):** de modal koos standaard het interne
  prototype van Draw-VCO/Morph-WT (uit `seedInternals`, in geen enkele
  patch) als doel — daarom hoorde je niets veranderen. Nu alleen geplaatste
  modules, die van de actieve patch eerst, en bij een PolyGroup alle
  stemmen. Morph-WT: USER-frames werken nu ook in de simulator
  (`morphwt_wasm.cc` blob-slot = frame, zoals `wslot` op de Teensy).
- **Wavetable-import (editor):** knop "📂 .wav wavetable" in de tekenmodal:
  een Serum-stijl bestand (frames van 2048 samples achter elkaar, of 256,
  of één cyclus) wordt in acht gelijk verdeelde frames geknipt, elk naar
  256 punten herbemonsterd en in USER-frame 0..7 van de Morph-WT gezet —
  in de sim via blob-slots, op de Teensy via `wslot`-poke + `wavetable`
  per frame. Bank op Usr, Morph draaien. Draw-VCO krijgt het eerste frame.
  Daarmee is de wavetable-hoek eindelijk gevuld: WT-VCO (6 vaste banken),
  Morph-WT (4 banken + USER, morph-CV) en eigen tabellen uit een bestand.

### wasm — 8 MB per instantie was de "worklet-processor gecrasht" (2026-09-25)
- **Oorzaak** (bevinding in `doc/plans/patch-recept.md`): `build.sh` gaf elke
  module `--initial-memory=8 MB` zonder bovengrens, en sinds stap 6 is élke
  module in een patch een eigen wasm-instantie: 4 stemmen = 29 instanties =
  232 MB in de audio-thread, ×2 tijdens een herbouw → Chrome:
  `Cannot allocate Wasm memory for new instance`.
- **Fix:** geen vaste beginmaat (linker: data + stack, 320–768 KB per
  module) en `--max-memory` 32 MB per module; de sampler 2 GB (banken in
  het wasm-geheugen). Alle 53 modules herbouwd; dezelfde patch reserveert
  nu ~20 MB. Statische data is klein (grootste: Elements 373 KB).
- **Gevolg:** het geheugen groeit nu tijdens het spelen (malloc →
  `memory.grow`), dus views over `memory.buffer` moeten per blok opnieuw
  gepakt worden. De worklet deed dat al; `wasmStkSound.test.ts` (STK
  alloceert per model bij note-on) nu ook. 492 tests groen.

### fw 0.5.70 — Aftertouch en release-velocity uit MIDI-in (MPE stap 1) (2026-09-24)
- **MidiIn `press`/`pressK`** (0..1): channel pressure (`0xD0`, Keystep Pro)
  zet alle stemmen, poly pressure (`0xA0`, Osmose klassiek) alleen de stem
  met die toets; een nieuwe noot begint op de actuele channel pressure.
  **`rel`/`relK`**: release-velocity van de laatste note-off op die stem
  (`0x80` d2), gelatcht; niet gemeld (velocity-0-note-off) leest als 64.
  Master-poorten volgen de eerste gegate stem, zoals `vel`; polyExpand
  waaiert ze uit (`eventKind: 'voice'`).
- **Alle vier de paden**: `usbMIDI.setHandleAfterTouchChannel/Poly` in
  `main.cpp`; link-brug `{"type":"press","note":N|-1,"val":V}`; wasm
  `mmb_midi` routeert `0xD0`/`0xA0` en geeft de note-off-velocity door;
  editor `MidiSource` kent `pressure`/`polyPressure` en `release` op
  `noteOff`, `AudioEngine.pressure()`, Teensy-link-modal bridge.
- **Gemeten** op de Teensy (piano-bank 01, `press → sampler.bend`, A4):
  440 → 883 Hz via `0xD0`, `0xA0` en de link (scratch `live/press_test.py`).
- **Valkuil (gevonden op het apparaat):** de CvGraph routeert alleen poorten
  die `outputPortKind()` aanmeldt; de wasm-host leest `readCvPort` direct,
  dus de sim werkte al terwijl de Teensy niets deed. Nu een core-test op
  `outputPortKind("press"/"rel"/…)` — bij elke nieuwe MidiIn-poort beide
  plekken. Core-tests draaien met CMake (MSVC, `-C Debug`) in de scratchpad.
- **Seeds (editor, zelfde dag):** Poly ▾ Sampler-seeds krijgen LFO × druk
  (mult) + pitch-wheel (sum) → de gedeelde `bend`: aftertouch = vibrato op
  alle stemmen. Nieuw menu-item **"4-stemmig + aftertouch → filter"**
  (`seedPolyVoicePatch(…, { aftertouch: true })`): `press` op de c-ingang
  van de sum-CvMath vóór het filter, gain 1,5. Opt-in, omdat de
  recipe-compiler de standaard poly-seed spiegelt. Beide gemeten op de
  Teensy (scratch `live/seed_press_test.py`): sampler-piek 440 Hz gaat bij
  druk van 100 % naar 31 % energie binnen ±2 Hz (zijbanden = vibrato); het
  spectrale zwaartepunt van de VCO-stem stijgt van 973 naar 1180 Hz.
- Open observatie: de eerste meetreeks ná een flash komt −15 dB binnen
  (1716 vs 9573 LSB), daarna normaal — USB-audio of sampler, nog uitzoeken.

### fw 0.5.69 — Pitch bend: twee paden, gemeten op de Teensy (2026-09-24)
- **MidiIn `bendPitch`** (schakelaar B→P, standaard uit): de bend-wheel wordt
  per stem in `pitch`/`pitchK` gevouwen (`voicePitchV`), zodat een patch
  zonder aparte bend-kabel — en een PolyGroup — gewoon buigt. `cv_bend` blijft
  ernaast bestaan. Per stem gehouden met het oog op MPE (bend per kanaal =
  per stem), zie `doc/plans/mpe.md`.
- **Sampler `bend`-ingang** (gedeelde CV, V/Oct) bovenop de V/Oct van élke
  cel: `MidiIn.Bend → Bend` of een LFO voor vibrato. De nootkeuze bij gate-op
  blijft op de kale `voct_k` (bend is modulatie, kiest geen andere zone).
  Firmware `SamplerStream::setBend` (past ook lopende noten aan), wasm
  `sampler_wasm.cc` (`IN_BEND`), paneel + seed (Poly ▾ Sampler bekabelt
  `cv_bend → bend`).
- **Gemeten** op de Teensy met piano-bank 01, A4, `bendRange` 12, bend
  maximaal: 440 → 883 Hz via beide paden (scratch `live/bend_test.py`:
  FFT-grondtoon vóór/na). Editor: `wasmSamplerBend.test.ts` (1 V = octaaf,
  losse jack doet niets) en een `bendPitch`-test in `wasmPorts.test.ts`.
- Bijvangst: `midiin_wasm.cc` had een eigen control-tabel die `bendPitch`
  moest leren — die tabel is niet uit `MidiIn.cpp` afgeleid.

### fw 0.5.68 — Upload via de editor gaf ruis: status-poll zat in de bytestroom (2026-09-24)
- **Oorzaak:** de editor pollt elke 2 s `getStatus`; tijdens een bank-upload
  is de poort een rauwe bytestroom, dus die JSON-regel belandde ín het
  bankbestand en verschoof alle sample-offsets (ruis, af en toe een stukje
  piano). Het CLI-script deed niets tussendoor en werkte wel.
- **Editor:** tijdens `sendBank` staat de link op slot: de poll is uit en
  `writeLine` weigert (MIDI/pokes worden dan niet gestuurd); daarna gaat de
  poll weer aan.
- **Firmware: CRC32.** De grootte alleen zegt niets (de Teensy leest precies
  `size` bytes, dus die klopt altijd — een verstoorde upload werd in de
  eerste versie van deze fix nog geaccepteerd). Nu stuurt de editor (en
  `bank_put.py`) een CRC32 mee in `bankPut`; de Teensy telt hem mee tijdens
  het ontvangen en verwerpt bij verschil (log "CRC klopt niet"). Daarna ook
  nog de vormcontrole (magic, tabellen, datalengte). Bewezen: een upload met
  één regel ertussen → verworpen, de gave → speelt.
- **Grenzen omhoog:** 256 samples / 512 zones per bank (was 64/256, de sim
  had al 256/512): de vleugel `ydp-grand.mmbs` (121 samples, 150 zones,
  115 MB, 22 minuten audio) laadt nu — in 7,6 s over de link (15 MB/s), en
  streamt met 5,2 MB koppen en 0 underruns.
- Banken die met 0.5.67 via de editor zijn gestuurd, opnieuw sturen.
- **Groot getest, synthetisch:** `tools/teensy-live/bank_synth.py` maakt een
  bank waarvan elk sample een deterministische ruisreeks is (eigen seed),
  stuurt hem en meet. Bank van **949 MB** (120 samples × 47 s stereo): upload
  in 58 s (16,7 MB/s), koppen automatisch naar 281 ms (budget), 8 stemmen
  30 s spelen = 109 MB van de kaart, **0 underruns**, traagste leesbeurt
  3,7 ms. Bewijs zonder pc-audio: de zelftest speelt een noot op het apparaat
  (`{"type":"selfTest","bank":N,"play":{"note":72,"samples":220500}}`) en
  geeft een CRC32 van de int16-uitgang; die is voor drie noten (5 s, 4,7 s
  gestreamd) **identiek** aan de CRC die de pc uit dezelfde ruisreeks
  berekent. (Via de USB-opname zie je een residu van −31 dB dat lineair
  groeit binnen een noot: dat is de float32-afronding van MIDI-noot → V/oct
  → halve tonen, 0,5 ppm toonhoogte, onhoorbaar; op noten met exacte V/oct
  (60, 72, 48) is de uitgang bit-gelijk.)
- **Grens:** 4 GB per bank (32-bit grootte en offsets), 256 samples, 512
  zones, kaart exFAT.

### fw 0.5.67 — Banken uploaden via de link, zonder de kaart eruit te halen (2026-09-24)
- **`bankPut`**: `{"type":"bankPut","bank":N,"size":S}` → de Teensy opent
  `/mmb/banks/NN.part` (vooraf gereserveerd), bevestigt, en leest daarna
  precies S bytes **binair** van de poort naar de kaart (geen base64, geen
  JSON-heap; Web Serial/USB doet de flow control). Elke 256 KB een
  `bankProgress`, na de laatste byte `.part` → `NN.mmbs` (de oude gaat weg),
  de kaart wordt opnieuw geïnventariseerd en een geladen bank herlaadt. Vijf
  seconden zonder bytes = afbreken en opruimen. **`bankDelete`** haalt een
  bank weg.
- **Editor:** in 🎹 Multisample naast "⤓ .mmbs opslaan" nu **⤒ naar Teensy**
  met een bankkeuze (toont de namen die op de kaart staan); voortgang in de
  statusregel. Alleen actief met een verbonden Teensy-link.
- **CLI:** `tools/teensy-live/bank_put.py <bestand.mmbs> <bank>`, `--list`,
  `--delete <bank>`.
- Gemeten: 1,8 MB in 0,9 s; de vleugel `ydp-grand-2laags.mmbs` (61 MB) in
  4,8 s (12,7 MB/s). Die past niet in PSRAM en **streamt** meteen (fw 0.5.66):
  60 samples, 708 s audio, koppen 500 ms = 2,6 MB resident, 0 underruns bij
  het spelen met 8 stemmen.

— Sampler streamt van de SD-kaart: banken groter dan het geheugen (2026-09-24)
- **Wat:** een `.mmbs`-bank hoeft niet meer in PSRAM te passen. Elk sample
  krijgt een **kop** in PSRAM (standaard 0,5 s, minder als de bank groot is);
  de rest leest de hoofdlus per stem vooruit van de kaart in een ringbuffer
  (16.384 frames ≈ 370 ms). De audio-ISR leest kop of ring, nooit de kaart.
  Past de hele bank, dan blijft alles resident en verandert er niets. Zo
  wordt de bankgrootte de kaart (64 GB) in plaats van 8 MB.
- **Hoe:** de stem volgt één monotone index in *afspeelvolgorde*; loop-wraps
  en het sample-einde zitten in de vuller (`streamNext`/`streamCommit` in
  `mmb_dsp/sample_player.h`), dus de ISR ziet nooit een bestand. Korte loops
  (één periode, zoals een E-piano uit een SoundFont) worden één keer gelezen
  en in de ring uitgerold — anders kostte elke omloop een leesbeurt en was
  de vuller trager dan afspelen. Leesbeurten sector-uitgelijnd (DMA), 4096
  frames per beurt, de stem met de kleinste voorsprong eerst.
- **Bewezen:** natief (clang) en op de Teensy zelf: de zelftest speelt het
  scenario resident en gestreamd met een kop van 20 ms en vergelijkt sample
  voor sample — **0 verschillen** over 176.400 samples, 0 underruns
  (`{"type":"selfTest","bank":0,"stream":true,"headMs":20}`). Live met de
  Rhodes-bank (8 stemmen, kop geforceerd op 20/50/100 ms): 0 underruns op
  1×, 2× (+1 oct) én 4× (+2 oct) leestempo; traagste leesbeurt 1,5 ms.
- **Grens:** een gestreamde LOOP_SUSTAIN-zone speelt na note-off nog de al
  gevulde loopframes (hooguit één ring) voordat de staart begint. Quad-
  samples streamen niet (ring is stereo) en blijven heel resident.
- **Link:** `{"type":"samplerHead","ms":N,"force":bool}` zet de koplengte
  (force = ook streamen als de bank past; voor test en afstelling). Status:
  `smp` = {stream, headMs, chunks, kb, under, maxUs, leadMin, svc}.
- Geen editor-wijziging nodig; de sim blijft alles-resident (byte-gelijk).
  `tools/teensy-live` toont `smp` en de `[sampler]`-regels uit het log.

— Para EQ: vierbands parametrisch in SSL/API-stijl (2026-09-24)
- **PARA EQ** (`tp_mmb_para_eq`, 14 HP), stap 2 van het EQ-plan; kern
  `mmb_dsp/param_eq.h` op de gedeelde biquads. LF (30–450 Hz) en HF (1,5–16
  kHz) schakelbaar bell/shelf, LMF (200 Hz–2 kHz) en HMF (600 Hz–7 kHz) met
  Q 0,4–4, alle ±15 dB; HPF (12 dB/oct, links = uit) en LPF (rechts = uit);
  **Prop.Q** = de Amerikaanse stand: Q loopt mee met de gain (0,4× bij 0 dB
  → 1× bij ±15). Schoon, geen verzadiging; Output, Bypass. Alle knoppen
  glijden in ~5 ms en de filters worden alleen herberekend als er iets
  beweegt.
- Gemeten op de Teensy met een zaagtand: LF shelf +10 op 100 Hz → +8,4 dB op
  65 Hz; HMF +12 op 2,5 kHz → +11,9 dB; Prop.Q bij +3 dB: breed (+2,4 … +2,9
  over 1,5–3 kHz); LPF 5 kHz → −3 / −14,5 / −30 dB op 5 / 10 / 16 kHz. CPU
  ~4 % mono. Tests `wasmParaEq.test.ts` (6); 312 groen.
- Seed: **Plaits + Para EQ** (Solo-menu): smile-curve met Prop.Q aan.

— Console EQ in Britse klasse-A-stijl (2026-09-24)
- **CONSOLE EQ** (`tp_mmb_console_eq`, 10 HP), stap 1 van het EQ-plan
  (`doc/plans/vintage-eq.md`); kern `mmb_dsp/console_eq.h`, dezelfde in de
  firmware en als wasm in de sim. Nieuw ook `mmb_dsp/biquad.h`: de RBJ-
  filters als gedeelde bouwstenen voor alle EQ's.
- Zoals het apparaat (1073): **HPF** uit/50/80/160/300 Hz met 18 dB/oct,
  **Low** shelf 35/60/110/220 Hz ±16 dB met een lichte bult bij de knik (de
  inductor), **Mid** bell 360 Hz–7,2 kHz ±18 dB met een Q die licht meeloopt
  met de gain, **High** shelf 12 kHz ±16 dB. **Color** = klasse-A/
  transformatorkleur, **Output**, **Bypass**. Versterkingen glijden in ~5 ms.
- Gemeten op de Teensy met een zaagtand-VCO door de EQ (harmonischen
  vergeleken met vlak): Mid +12 op 3,2 kHz → +11,9 dB; High +10 → +9,9 dB op
  16 kHz; HPF 300 → −5 / −13 / −22 / −42 dB op 327 / 196 / 131 / 65 Hz. CPU
  +10 % op een stereo-keten. Tests `wasmConsoleEq.test.ts` (6); 303 groen.
- Seed: **Rings + Console EQ** in het Solo-menu.
- Meetnotitie: `usbQ` telt één over- en één underrun bij het openen van de
  opname-stream (de pc begint pas te trekken); tijdens de opname 0/0. Met
  "Listen to this device" aan blijft de stream open en zie je ook die ene
  niet.

— Diodebrug-compressor in Neve-33609-stijl (2026-09-23)
- **DIODE COMP** (`tp_mmb_diode_comp`, 10 HP), FW-FX-3 stap 6; kern
  `mmb_dsp/diode_comp.h`, dezelfde in de firmware en als wasm in de sim.
- Diodes zijn symmetrisch: vooral **oneven** harmonischen (3e, 5e), anders
  dan de buis (even) en de FET (gemengd). De vervorming groeit lineair mee met
  de gain reduction; **Color** schaalt haar (dubbel bemonsterd, alleen het
  vervormingsdeel). Eerst kwadratisch meegroeiend, maar dan scheelde Color 0
  tegen 2 op de Teensy maar 1 dB in het hoog; nu 11 dB.
- Ratio 1,5 / 2 / 3 / 4 / 6 met een zachte knie, Attack Fast (2 ms) / Slow
  (10 ms), Release 0,1 / 0,4 / 0,8 / 1,5 s en **A1/A2** (programma-afhankelijk:
  40 of 150 ms naast een trage envelope die in 5 s loslaat), Threshold,
  Makeup, Mix, Bypass, GR.
- Gemeten op de Teensy (A/B met bypass, uitgelijnd): helling uit/in 0,77 bij
  drempel −28 en 4:1; CPU +3,6 %. Tests `wasmDiodeComp.test.ts` (5): ratio's,
  oneven overheerst (3e ruim boven de 2e) en groeit met het ingrijpen, A1,
  Bypass, hoog vlak, ±1.
- Seed: **DX7 + Diode comp** in het Solo-menu.
- Meet-valkuil: de eerste run na het flashen laadt de sampler zijn bank nog
  van de SD; de eerste seconden zijn dan veel te zacht. Neem een referentie
  pas op na een opwarmrun.

— VCA-bus, Vari-mu en Program EQ; hoog-verlies in FET/Opto hersteld (2026-09-23)
- **Fout hersteld (FET, Opto):** het "dubbel bemonsteren" van de vervorming
  middelde ook het schone signaal, en dat is een laagdoorlaat: −0,4 dB op
  5 kHz en ~−4 dB op 16 kHz, óók met Color 0. Nu wordt alleen het
  vervormingsdeel (kromme − rechte lijn) gemiddeld; het schone signaal gaat
  onaangeroerd door. Regressietests op 1/8/16 kHz in alle compressortests.
- **VCA-BUS** (`tp_mmb_bus_comp`, 10 HP, SSL-G-stijl): feed-forward en schoon;
  vaste standen Attack 0,1–30 ms, Release 0,1–1,2 s en **Auto** (een snelle
  envelope voor losse pieken en een trage die alleen bij aanhoudend luid
  materiaal groeit), Ratio 2/4/10, Threshold, Makeup, **SC HPF** (laag uit de
  detector, niet op het origineel), Mix, Bypass, GR.
- **VARI-MU** (`tp_mmb_varimu_comp`, 10 HP, Fairchild-stijl): geen vaste ratio
  (GR = over²/(over + 8 dB): een paar dB boven de drempel rond 2:1, 20 dB
  erboven ~12:1), Time 1–6 (5 en 6 programma-afhankelijk, loslaten in 10 of
  25 s), **Mode LR of M/S** (lateral/vertical zoals de 670), buisvervorming
  die meegroeit (Color), Input, Threshold, Output, Mix, Bypass, GR.
- **PROGRAM EQ** (`tp_mmb_program_eq`, 12 HP, Pultec-EQP-1A-stijl): laag
  20/30/60/100 Hz met aparte Boost (tot +13,5 dB) en Atten (tot −10 dB, begint
  ~3× hoger en zachter) — beide open = de **Pultec-truc** (op 60 Hz: +4,6 dB op
  30 Hz, −6,8 dB rond 120 Hz); hoge Boost-bell 3–16 kHz met Bandwidth, hoge
  Atten-shelf 5/10/20 kHz, buistrap (Color), Output, Bypass. Knoppen 0–10;
  versterkingen glijden in ~5 ms zodat draaien niet ritst.
- Kernen `mmb_dsp/bus_comp.h`, `varimu_comp.h`, `program_eq.h`; firmware- en
  wasm-wrappers uit één sjabloon. Tests: `wasmBusComp`, `wasmVariMuComp`,
  `wasmProgramEq` (18) plus de regressietests; 280 groen.
- Gemeten op de Teensy (A/B met bypass, zelfde noten, uitgelijnd met
  `tools/teensy-live/compare_ab.py`): VCA-bus helling uit/in 0,97 (drempel
  −20) tot 0,74 (−30); mastering-keten EQ → Vari-mu 0,85. CPU: sampler + EQ +
  Vari-mu 33 %.
- Seeds: **Sampler ×8 + EQ + Vari-mu** (Poly ▾, een mastering-keten), en in
  Solo ▾ **Plaits + VCA-bus**, **Elements + Vari-mu**, **STK + Program EQ**.
  De sampler-seed neemt nu een willekeurige effectketen.
- Valkuil bij het meten: een config-push met dezelfde module-id hergebruikt de
  instantie, dus een eerder gepoke `bypass=1` blijft staan.

— Opto-compressor in LA-2A-stijl (2026-09-22)
- Nieuwe module **OPTO COMP** (`tp_mmb_opto_comp`, 8 HP), stap 2 van FW-FX-3.
  Kern `mmb_dsp/opto_comp.h`, dezelfde in de firmware en als wasm in de sim.
- **De lichtcel is het karakter:** de gain reduction komt uit twee envelopes
  die elk de helft leveren. Na een piek is de snelle helft in ~60 ms weg, de
  trage sijpelt er in seconden uit. En hoe langer en harder de cel werkte, hoe
  trager dat gaat (~0,8 → 12 s, via een lopend gemiddelde over 3 s). Daarom
  ademt hij mee in plaats van te pompen.
- **Twee knoppen, zoals het apparaat:** Peak Reduction (drempel 0 → −45 dBFS)
  en Gain. Attack (10 ms) en release liggen vast. Mode: Comp (~3:1, brede
  knie) of Limit. Verder Color (buisverzadiging, dubbel bemonsterd), Mix,
  Bypass en GR als CV-uitgang; stereo gekoppeld.
- Gemeten op de Teensy (sampler → OPTO → Out, dezelfde noten): spreiding van
  het niveau 20,7 dB in bypass, 15,4 dB bij Peak 55 en 8,3 dB bij Peak 80.
  CPU 26% (was 29% vóór het wegnemen van een `exp` per sample; ook FET rekent
  dB→lineair nu met `exp` in plaats van `pow`).
- Tests `wasmOptoComp.test.ts`: ratio in Comp en Limit, Peak Reduction, het
  loslaten in twee fasen, het geheugen van de cel, Color, Bypass en ±1.
- Seed: **Rings + Opto comp** in het Solo-menu (mono).

— FET COMP: Color-knop en dubbel bemonsterde vervorming (2026-09-22)
- Terugkoppeling na het luisteren: "de compressie is aangenaam, maar ik hoor
  weinig karakter". Gemeten klopt dat half: bij 441 Hz zit er 0,7 % vervorming
  bij lichte compressie, 5 % bij stevige, 9 % bij 20:1 en 15 % met alle
  knoppen. Op materiaal dat zelf al rijk is (Rhodes) valt dat weg, zeker als
  de gecomprimeerde kant ook nog luider staat.
- **`color`** (0–2, standaard 1; niet op het origineel) schaalt de
  FET-vervorming: 0 = 0,2 % (schoon), 1 = zoals gemeten, 2 = 27 %.
- De kromme rekent nu **dubbel bemonsterd**, anders vouwen de boventonen bij
  veel Color terug: op Color 2 blijft het terugvouwen op −56 dB. Kosten op de
  Teensy: 19 % CPU bij Color 0, 26 % bij Color 2.
- Paneel: Mix en Color onder elkaar rechts, GR-uitgang bij de jacks.

### fw 0.5.59 — FET COMP: Bypass om met/zonder te vergelijken (2026-09-22)
- **Bypass** (schakelaar, standaard uit): het signaal gaat ongemoeid door,
  terwijl de detector doorloopt zodat terugschakelen niet knalt. Mix op 0 gaf
  ook het droge signaal, maar dan schakel je tegelijk het uitgangsniveau weg.
- Gemeten op de Teensy (seed-patch, Input +12, Ratio 4): bypass aan = spreiding
  20,5 dB, uit = 9,7 dB, en de gecomprimeerde kant is 4,2 dB luider. Voor een
  eerlijke A/B dus Output ~4 dB lager zetten.
- Editor: de schakelaar met meer dan drie standen groeit mee in hoogte en zet
  de actieve stand vet (vijf standen in 6 mm was onleesbaar); Ratio leest nu
  4:1 … All. Nieuwe seeds: **Sampler ×8 auto-wah + FET** (Poly ▾) en
  **DX7 + FET comp** (Solo ▾, mono).

### fw 0.5.58 — FET-compressor in 1176-stijl (2026-09-22)
- Nieuwe module **FET COMP** (`tp_mmb_fet_comp`, 8 HP), stap 1 van de vintage
  compressors (FW-FX-3, `doc/plans/vintage-compressors.md`). De kern is
  `mmb_dsp/fet_comp.h`, dezelfde in de firmware en als wasm in de sim.
- Zoals het apparaat: vaste drempel en sturen met **Input**, **Output**,
  **Attack/Release 1–7** (7 = snelst: 800 → 20 µs en 1100 → 50 ms), **Ratio**
  4/8/12/20 en **All** (alle knoppen: drempel lager, harder dan 20:1, de
  transiënt knalt erdoor, veel meer vervorming). FET-vervorming (asymmetrische
  tanh, even en oneven harmonischen) die meegroeit met de gain reduction,
  zachte uitgangsbegrenzing, **Mix** voor parallelle compressie, **GR** als
  CV-uitgang. Stereo gekoppeld; alleen L = mono op beide uitgangen.
- Feed-forward in plaats van feedback: een digitale feedbacklus met 20 µs
  aanval en ratio 20 oscilleert.
- Gemeten op de Teensy (sampler → FET → Out, Input +12, Ratio 4): spreiding
  van het niveau per 100 ms van 20 naar 4,9 dB; CPU +7,5%. Tests:
  `wasmFetComp.test.ts` (ratio's, All, aanval, vervorming, Mix, ±1).

### fw 0.5.57 — Limiter op de sampler: geen digitale overdrive meer bij resonantie (2026-09-22)
- **Waarom:** een zingende MS-20 blijft per stem rond de ±1, en een paar
  stemmen samen komen daar ruim boven. De sampler knipte die som hard af op
  ±1, vóór de omzetting naar 16 bits, dus ook vóór Out-level. Level omlaag
  hielp niet: dat is het ingangsniveau van het filter, en de resonantie zingt
  even hard door. In de opname van 09:06 zaten duizenden samples plat op het
  plafond (Teensy op 0,85 = ±1 × Out-level 0,85, en de sim op 1,0).
- **`limit`** (nieuwe schakelaar, standaard **Aan**): een gekoppelde
  piek-limiter op de som (attack 0,5 ms, release 150 ms, drempel 0,8), met
  daarachter een zachte begrenzing (lineair tot 0,8, daarboven een tanh-bocht
  naar 1). **Uit** = het oude harde knippen. De kern is `mmb_dsp/limiter.h`,
  dezelfde in de firmware en de sampler-wasm van de sim.
- Gemeten op de Teensy (q 0,9, dezelfde noten): platte toppen van 11.538
  naar 0, piek 0,834 in plaats van 0,850 plat. Simtest:
  `wasmSamplerLimit.test.ts`.
- Bestaande projecten krijgen de schakelaar via **Seed internals**.
- Nog te bekijken: de breuken die overblijven zitten op noot-aanslagen en
  stem-steals. Die waren er zonder limiter ook, maar vielen toen weg in de
  platgeknipte stukken.

### fw 0.5.56 — Geen tikken meer bij zware patches: de pc bepaalt het audiotempo (2026-09-22)
- **Oorzaak van de MS-20-tikken in de sampler** (~5 per seconde op de Teensy,
  nul in de sim): niet het filter. De USB-uitgang van de Teensy-core houdt
  maar twee blokken van 128 samples vast; de pc haalt er per milliseconde 44
  of 45 af, op zijn eigen klok. De core startte de audiocyclus op een eigen
  timer. Waar de wachtrij tussen die twee klokken komt te liggen, is toeval
  bij het opstarten. Gemeten lag hij tegen de bovenrand (84–128 van de 128
  plekken), en bij de kleinste vertraging aan de USB-kant gooide de core een
  heel blok weg: een sprong in de golfvorm. Met de MS-20 (~50% CPU) 67
  weggegooide blokken in 12 s, zonder filter of met de SVF 3.
- **Oplossing** (`UsbQueueProbe`): de firmware neemt de update-
  verantwoordelijkheid over vóór `AudioMemory()`, zodat de core zijn timer
  niet start. Een timer kijkt elke ~181 µs naar de wachtrij en start een
  cyclus zodra er ≤ 96 samples in staan. De wachtrij blijft zo tussen 52 en
  96, loopt niet over en niet leeg, en de samplerate volgt de pc. Staat er
  geen opname open, dan loopt de cyclus vrij op 2902 µs.
- Gemeten met dezelfde noten: MS-20 van ~90 breuken (tot 870σ) naar 0.
  `over`/`under` 0 over 30 s, ook op q 0,9.
- Status: `usbQ` (over, under, fillMin/Max, paced/free, periode).
- Test-harnas `tools/teensy-live/teensy_live.py` (noten uit een Teensy-log
  naspelen en de USB-audio opnemen), zie `doc/teensy-aan-de-pc.md` §4.
- Nog een opmerking: op q 0,9 zingt de MS-20 zelf en loopt per stem tegen de
  harde ±1-grens in de kernel. Dat is geluid, geen fout, en klinkt in de sim
  hetzelfde. Een zachte begrenzing (tanh) zou kunnen, maar dat is een
  klankkeuze.

### fw 0.5.55 — Zelftest van de sampler op het apparaat (diagnose, 2026-09-22)
- `{"type":"selfTest","bank":N}` speelt een vast MS-20/auto-wah-scenario op
  drie stemmen buiten de audioroutine om en telt breuken
  (`mmb_dsp/sampler_selftest.h`, dezelfde functie draait op de pc). De uitkomst
  is op de Teensy en de pc identiek (q 0,55/0,8/0,9: 3/70/53 breuken, zelfde
  ergste en eerste sample). Het rekenwerk van de ARM verschilt dus niet van de
  pc, en daarmee is de oorzaak buiten de DSP gezocht (zie 0.5.56).

### fw 0.5.54 — Auto-wah zonder tikken: env → cutoff binnen de sampler (2026-09-22)
- **Kabels van een module naar zichzelf** mogen voortaan door de module zelf
  worden afgehandeld, op audiotempo (`Module::routeInternally`). De CvGraph
  laat zo'n kabel dan liggen; voor alle andere modules verandert er niets.
- **De sampler doet dat voor `env_j → cutoff_k`**, en rekent zijn 128 samples
  in vier stukken van 32: per stuk de cutoff uit de follower en de
  filtercoëfficiënten opnieuw — zoals de sampler-wasm in de simulator. Via de
  CvGraph kwam die cutoff met trapjes van 2,9 ms binnen; een resonante MS-20
  maakte van elke trede een tik (~85 per seconde in de opname, de sim nul).
- Nog open, zelfde soort: een losse MS-20/VCF die door een andere module via
  de CvGraph gemoduleerd wordt, krijgt zijn CV nog per 128 samples.

### fw 0.5.53 — SD-kaart ook na koud opstarten (2026-09-22)
- **Opnieuw proberen.** Na een warme herstart (flashen) las de Teensy de kaart,
  na koud insteken niet: de firmware deed één `SD.begin` en bleef daarna "geen
  kaart" melden tot de volgende herstart. Nu tot 6 pogingen bij het opstarten
  (200 ms ertussen), en een tweede kans bij elke patch-push en bankwissel, zodat
  een later teruggestoken kaart zonder stekker eruit gevonden wordt.
- **In de status:** `sdTries`, `sdMs` en bij een mislukking `sdErr` (SdFat-
  foutcode). De editor toont "· poging 3" of "geen kaart (fout 0x17, 6×
  geprobeerd)".

### fw 0.5.52 — PSRAM, SD-kaart en banknamen in de status (2026-09-22)
- **De Teensy meldt wat hij heeft.** De status krijgt `psramMB` en een
  momentopname van de SD-kaart van bij het opstarten: `sdOk`, `sdFs` (64 =
  exFAT), `sdMB`, `sdBanks` (bitmasker) en `sdBankNames` (de naam uit de kop
  van elke `/mmb/banks/NN.mmbs`). De editor toont het in de statusbalk, en het
  sampler-paneel krijgt een displaystrookje met de naam van de gekozen bank.
- **exFAT werkt.** Getest met een Samsung Pro 64 GB zoals hij uit de verpakking
  komt: gelezen, `/mmb/banks` aangemaakt, 13 banken met naam gevonden.
- Eerste flash op de Teensy mét PSRAM (8 MB); de vorige had er geen.
- Opgeruimd: een echte NUL-byte in een char-literal in `Dx7Module.h` (git zag
  het bestand als binair, de compiler waarschuwde bij elke build).

### fw 0.5.51 — DX7 met glide (2026-09-21)
- **De klinkende DX7-noot volgt nu de V/Oct.** msfa kent de toonhoogte alleen
  bij de aanslag; `Dx7Module` zette de hele noot vast en gaf alleen de
  fractie (0…1 halve toon) door via de pitch-bend. Met glide staat V/Oct bij
  de aanslag nog op de vórige noot, dus de noot bleef daar hangen en zaagde er
  een halve toon omheen: verkeerde noten, octaafsprongen, vervorming. Nu draagt
  de bend het héle verschil tussen aangeslagen noot en huidige V/Oct (msfa telt
  hem op in het log-frequentiedomein, `values_` is een int — ±127 halve tonen
  past ruim). Gevonden door Teensy en simulator naast elkaar te beluisteren;
  de sim had dezelfde fout.

### fw 0.5.50 — Auto-wah die je hoort, en knoppen met een taper (2026-09-21)
- **`env_sens` op de samplercel.** De envelope-follower per stem meet gewoon
  het niveau van die stem, en een sample dat netjes onder vol staat blijft
  rond 0,15 hangen. Met `cv_amt` op vier octaven is dat nog geen halve, dus de
  multikabel `env_k → cutoff_k` deed wel iets maar hoorde je niet. Nieuwe
  gedeelde control `env_sens` (dB, −12…+36, standaard +12); dezelfde lift die
  de losse ENV FOLLOWER al had. Gemeten met de auto-wah-seed (MS-20, 300 Hz,
  Q 0,55): env-piek 0,16 → 0,63, spectraal zwaartepunt +7,4 halve tonen.
- **Follower zakte niet terug.** Een uitgestorven stem slaat `Process()` over,
  dus de follower zag de stilte ná de noot nooit: `env_k` bleef staan op de
  laatste waarde en hield het filter voorgoed een stukje open. Hij krijgt nu
  stilte te eten zolang hij boven nul staat.
- **`MidiMap::scale` kent drie curves.** `bool exp` is `enum class Curve
  {Lin, Exp, Log}` geworden, met dezelfde formules als de knoppen in de editor
  (`taper.ts`) en de bridge. 128 CC-stappen lineair is op een cutoff van
  300 Hz 6,5 halve toon per stap; met `Log` is het er overal 0,93. Bestaande
  configs met `"lin"`/`"exp"` doen exact wat ze deden.
- **Meegevlogen sinds de laatste flash (0.5.48):** de MS-20 klemt zijn uitgang
  vóór de int16-cast (was foldover bij zelf-oscillatie) en note-priority werkt
  — mono zakt bij loslaten terug naar een nog ingedrukte toets, zoals Yarns en
  Surge het doen. Beide veranderen hoe bestaande patches klinken; het
  luisterwerk staat in `doc/todo-2026-09-20-teensy-aan-de-kabel.md`.

### fw 0.5.49 — Envelope follower, 8 cellen en enkelvoudig (FW-CV-6) (2026-09-07)
- **FW-CV-6 — Envelope follower (`tp_mmb_env_follower`, `tp_mmb_env_follower_mono`).**
  Audio erin, stuurspanning eruit, plus een gate boven een drempel. Twee
  varianten uit dezelfde romp: 16 HP met acht cellen voor poly-werk naast de
  octa-modules, en 6 HP met één cel. Bij één cel heten de jacks kaal
  (`in`/`env`/`gate`); de `_1`-vorm blijft aanvaard, zodat een patch die van de
  8-cel versie komt niet stukloopt. Gedeelde controls `attack` (0,1–100 ms),
  `release` (5–1000 ms), `sens` (dB), `mode` (peak/RMS) en `thresh`; de gate
  heeft 25 % hysterese zodat een uitstervende staart niet klappert.
- **Gedeelde kern `mmb_dsp/env_follower.h`.** Header-only, samplerate-
  onafhankelijk; `EnvFollowerModule.h` en `tools/mmb-wasm/envfollower_wasm.cc`
  draaien letterlijk dezelfde code, dus sim en hardware kunnen niet uit elkaar
  lopen — hetzelfde patroon als `tape_echo.h` en `sample_player.h`.
- **RMS middelt eerst, dan pas de wortel.** Een asymmetrische attack/release
  op x² klimt naar de *piek* van de rimpel in plaats van naar het gemiddelde;
  dan meet "RMS" gewoon weer piek (een sinus van 0,5 las 0,47 in plaats van
  0,354). De RMS-tak middelt daarom symmetrisch over een vast venster van
  10 ms en trekt daarna de wortel, zodat de attack/release in beide modi in
  het amplitude-domein loopt en de tijden in beide standen hetzelfde betekenen.
- **Detectie op audiotempo, niet op de 1 kHz CV-tick.** Een aanslag van 2 ms
  zou anders door de mazen vallen. Het meten gebeurt in een eigen
  `AudioStream::update()`; `readCvPort()` leest alleen de laatste stand af en
  is vrij van bijwerkingen — nodig, want de CV-brug leest een bron één keer
  per *route*, en dat is niet noodzakelijk één keer per tick.
- **`EnvFollowerBase<Cells>` als template**, zodat de mono-variant écht één
  `AudioStream` heeft: de audiobibliotheek roept `update()` aan op elk levend
  stream-object, dus zeven ongebruikte cellen zouden elke blok 128 samples
  stilte staan verwerken.
- **Wasm: één bron, twee binaries.** `build.sh` compileert
  `envfollower_wasm.cc` nog een keer met `-DMMB_EF_CELLS=1`; `build()` kreeg
  daarvoor een optionele `EXTRA=`-vlaggenset. 67 KB / 1,2 % CPU tegen
  36 KB / 0,4 %.
- **Contract-gereedschap.** `contract_dump.py` `parse_module()` geeft nu een
  lijst terug — één header mag varianten bevatten die dezelfde romp delen
  (`EnvFollowerModule.h` is het enige bestand met meer dan één `kTypeId`).
  Overrides erbij voor de celgenummerde jacks van beide followers en voor de
  sampler (`voct_`/`gate_`/`vel_`/`cutoff_`/`env_`), die nog helemaal niet in
  het contract stond. Contract nu 52 modules.
- **Gemeten** via `tools/mmb-wasm/test.mjs`, beide varianten identiek: env-piek
  0,356 op een sinus van 0,5 (RMS = 0,354), peak-modus 0,493 bij 0,5 ms attack,
  één gate-flank, release valt netjes terug naar nul. `pio run -e teensy41`
  slaagt (RAM1 vrij 160 KB, RAM2 vrij 269 KB); nog niet op hardware gedraaid.
- Onderweg gerepareerd: de sampler-rooktest stuurde `voct`/`gate`/`vel` aan,
  maar die heten sinds de poly-ombouw `voct_1`/`gate_1`/`vel_1`. De test
  rapporteerde stilte (`peak 0.000`) zonder te falen; nu weer 0,293.

### fw 0.5.15 — AU-modulebatch (stereo-VCA, FM/WT/draw-VCO, echo/phaser/comb) & live control-sync (2026-06-02)
- **FW-LIVE-1 — live control-sync.** Knob-/control-edits in de editor gaan nu via
  een `controlPoke`-serieframe (`{type,mod,ctrl,v}`) direct naar de Teensy zonder
  volledige config-push. `ProjectRuntime::pokeControl()` past de control live toe
  (`setControl`) én persist't 'm in de actieve patch (`controlState`), zodat een
  latere volledige push een no-op is en patch-heractivatie hetzelfde getal
  herstelt. Geen ack (hot-path: een knob-drag spuugt een stroom frames). Editor:
  `sendControlPoke()` in `teensyLink.ts`, gekoppeld aan beide `setControl`-paden
  in `PatcherGraphPanel.tsx` (stuurt alleen scalairen).
- **FW-AU-1 — Stereo VCA (`tp_mmb_stereo_vca`).** Eén audio-in waaiert via een
  `AudioAmplifier` naar twee (L/R). `vol`+`pan` als CV; equal-power pan
  (`gainL=cos θ`, `gainR=sin θ`, `θ=(pan+1)·π/4`), pan-CV 0 = midden, −1 = links,
  +1 = rechts. Seed `mmbStereoVca()` (ST-VCA, 6 HP).
- **FW-AU-2 — CV op echo & phaser.** Echo (`tp_mmb_echo`, `EchoModule.h`):
  `AudioEffectDelay`-feedbacklus (max 500 ms) met CV op `time` (sec), `feedback`,
  `mix`. Phaser (`tp_mmb_phaser`, `PhaserModule.h`): custom 6-traps all-pass
  `AudioStream` met CV op `rate`/`depth`. Seeds `mmbEcho`/`mmbPhaser` met
  CV-poorten uitgebreid.
- **FW-AU-3 — Comb / resonator (`tp_mmb_comb`).** Getunede `AudioEffectDelay`-
  feedbacklus (0.2–50 ms), V/Oct-CV stemt de toonhoogte (0V=C4), `coarse`
  semitone-offset, CV op `feedback`/`mix`. Hoge feedback → gestemde resonator.
  Seed `mmbComb()` (COMB, 6 HP).
- **FW-AU-4 — FM-VCO (`tp_mmb_fm_vco`).** `AudioSynthWaveformModulated`; audio-FM-in
  moduleert de carrier, `fm_amt` = FM-diepte in octaven. Seed `mmbFmVco()`
  (FM-VCO, 8 HP).
- **FW-AU-5 — Wavetable-VCO (`tp_mmb_wt_vco`).** `AudioSynthWaveform` +
  `arbitraryWaveform`, 6 additief opgebouwde banks (saw/square/triangle/orgel/
  25%-pulse/vocaal-formant). Seed `mmbWtVco()` (WT-VCO, 8 HP).
- **FW-AU-6 — Draw-waveshape VCO (`tp_mmb_draw_vco`).** Arbitrary-table-oscillator;
  de editor pusht een single-cycle tabel via een nieuw `wavetable`-serieframe →
  `ProjectRuntime::setWaveform()` → RTTI-vrije `Module::setWaveformData()` (firmware
  resamplet naar 256 punten). Seed `mmbDrawVco()` (DRAW-VCO, 8 HP; teken-UI nog
  minimaal). Editor-helper `sendWaveform()`.
- **String & comp CV.** `tp_mmb_string` kreeg CV op `pluck`/`level`; `tp_mmb_comp`
  CV op `threshold`/`drive`. Seeds bijgewerkt.
- **AudioMemory 120 → 400** om de echo-/comb-delaylijnen te voeden (~1 audioblok
  per 2.9 ms delay). RAM2 ~122 KB in gebruik, ruim binnen budget.

### fw 0.5.14 — AudioModule-rename & mod-wheel-bridge (2026-06-02)
- **Refactor `AudioPortModule` → `AudioModule`.** De audio-basisklasse heet nu
  `mmb_link::AudioModule` (bestand `AudioModule.h`); alle 11 subclasses,
  `AudioGraph`/`CvGraph` en de doc-comments in `core/Module.h`/`CvBreakIn.h` mee
  hernoemd. De naam-clash met de oude, al geschrapte core `mb::runtime::AudioModule`
  was de enige reden dat dit eerder was uitgesteld. UML 07/08 + README's bijgewerkt.
- **Mod-wheel via de editor-bridge (bugfix).** De live MIDI-bridge
  (`TeensyLinkModal`) forwardde alleen note-on/off en pitch-bend; control-change
  (mod-wheel = CC1) viel weg. Toegevoegd: `sendMidiCC()` in `teensyLink.ts`, een
  `cc`-tak in de bridge-subscribe, een `{"type":"cc"}`-frame + `MidiCcHandler` in
  `TeensyLink.h`, en `onMidiCc()` in `main.cpp` dat naar de bestaande
  `handleControlChange()` (→ `cv_mod`/`cv_cc*`) routet. `WebMidiSource` emitte de
  `cc`-events al; alleen de doorgifte ontbrak.

### fw 0.5.13 — octa-osc, string, comp+drive & firmware-sequencer (2026-06-01)
- **Octa-osc VCO (FW-PM-1).** Nieuwe audio-module `tp_mmb_octa_vco`
  (`OctaVcoModule.h`): 8× `AudioSynthWaveform` die één control-set delen
  (wave/coarse/fine/level) plus een symmetrische `detune` (cents-spreiding voor
  dikke supersaw/unison). Per-cel `voct_1..8` in + `out_1..8` audio uit, plus een
  gedeelde `tune` V/Oct-offset. Editor-seed `mmbOctaVco()` (OCTA-VCO-S, 20 HP,
  multi-module met CellGroup count 8).
- **String-VCO (FW-AU-8).** `tp_mmb_string` (`StringModule.h`) wrapt
  `AudioSynthKarplusStrong` → `AudioAmplifier`. Een Gate rising-edge tokkelt de
  snaar op de V/Oct-pitch; `pluck` regelt de aanslag-helderheid, `level` de
  output. Editor-seed `mmbString()` (STRING, 6 HP). Eerste echte
  physical-modeling-stem in de firmware.
- **Compressor + overdrive (FW-FX-2).** De stock Teensy Audio-lib heeft géén
  compressor, dus `tp_mmb_comp` (`CompDriveModule.h`) bevat een custom
  `AudioEffectCompDrive` AudioStream: feed-forward peak-compressor
  (threshold/ratio/attack/release + makeup-gain) gevolgd door een tanh soft-clip
  overdrive (`drive`). Editor-seed `mmbComp()` (COMP, 6 HP).
- **Firmware-sequencer (FW-SQ-1).** Nieuwe host-testbare core-`CvModule`
  `tp_mmb_seq8` (`Seq16.h`/`Seq16.cpp`): 16 stappen semitone-offset, controls
  root/rate/gate/length + 3-standen run-switch (Free = vrije interne klok,
  Off = doorlus V+→CV / Run+→Gate, Gate = interne klok loopt alleen terwijl
  Run+ hoog is). Externe `clock`/`reset`-ingang neemt het stappen over zodra een
  klok-edge binnenkomt (interne rate wordt dan genegeerd). Uitgangen: V/Oct-`cv`,
  `gate_out` (gate-fractie per step) en `trig` (korte puls per step); `voct_in`
  transponeert. 8 nieuwe host-tests in `test_seq16.cpp`. De bestaande editor-
  `mmbSeq8()` matcht de port-/control-ids al.
- **Audio-lib verkenning (3 vragen).** Bevestigd in
  `framework-arduinoteensy/libraries/Audio`: géén los comb-filter (wél met
  `AudioEffectDelay`+feedback of `AudioEffectFlange` te bouwen — FW-AU-3);
  fourier-analyse on-device haalbaar via `AudioAnalyzeFFT1024`/`FFT256` +
  `analyze_notefreq`/`analyze_tonedetect` (FW-AU-7); physical modeling realistisch
  want de Teensy 4.1 (Cortex-M7 @ 600 MHz + FPU) is krachtiger dan MI Elements'
  STM32F4 (FW-AU-9). Notities bijgewerkt in BACKLOG.md.

### fw 0.5.12 — portamento + unison/spread (2026-06-01)
- **Portamento / glide (FW-1b).** `MidiInModule::tick()` is geen no-op meer: hij
  draait nu elke ~1 ms in de CV-loop (net als `Lfo`/`Ahdsr`) en schuift per stem
  `pitchV_` met constante snelheid naar de doelnoot. De `glide`/`portamento`-
  control geeft de tijd in **ms per octaaf** (0 = uit → directe sprong) en werkt
  zowel mono als poly. De eerste noot per stem snapt direct (geen sweep vanaf 0
  bij power-up, via `glidePrimed_`). `voicePitchV`/`pitch`/`pitchK` geven nu de
  geglede waarde. Core-tests `midiin_glide_off_is_instant` +
  `midiin_glide_ramps_toward_target`.
- **Unison + spread (ED-RV-9, firmware-helft).** Nieuwe `unison_`/`spreadCents_`.
  Bij unison aan stuurt één toets álle stemmen (last-note via de mono note-stack:
  `onNoteOn` broadcast naar `[0..voiceCount)`, `onNoteOff` valt terug op de
  stack-top of laat alle gates zakken). `spread` (centen, 0..200) waaiert de
  stemmen symmetrisch uit rond het midden via `spreadOffsetV(v)` → V/Oct-detune.
  Schakelen reset de held notes (zelfde policy als `legato`/`voiceCount`).
  Core-tests `midiin_unison_drives_all_voices` +
  `midiin_unison_spread_detunes_symmetrically`. *Nog open:* de browser-sim poly
  voice-allocatie (ED-RV-9 tweede helft).
- **Editor.** `mmbMidiIn()` krijgt op de vrije rij (y=66) een `Glide`-knop
  (ms/oct), een `Uni`-switch en een `Sprd`-knop (centen). `Uni`/`Sprd` worden
  grijs bij een monofone patch (`MIDIIN_MONO_DISABLED`). 99 core-tests groen.

### fw 0.5.11 — pitch-bend serial-bridge (2026-06-01)
- **Pitch-bend door de editor-bridge.** De serial-MIDI-bridge
  (`{"type":"midi",…}`) droeg alleen note-on/off; KeyStep-pitch-bend kwam dus
  niet door (VMPK wél, want die gaat direct naar de USB-MIDI-poort van de
  Teensy). Nieuw parallel `{"type":"bend"}`-pad: `WebMidiSource` emit nu
  `pitchBend`-events (status `0xe0`), `teensyLink.sendMidiBend` stuurt ze als
  JSON, en `TeensyLink.h` parst `bend` → `onMidiBend` → `handlePitchChange` →
  `midiIn.onPitchBend`.

### fw 0.5.10 — AHDSR retrigger + mono-legato + CC/bend-logging (2026-05-31)
- **AHDSR retrigger-modus (ED-RV-7, filter-wah-fix).** `Ahdsr` krijgt een
  `retrig_`-vlag (control-id `retrig`|`reset`). Aan = elke rising edge herstart
  de attack hard vanaf 0 (`phase_=Attack; phaseTicks_=0; value_=0`), zodat de
  filter-sweep op élke noot identiek is (consistente wah). Uit (default) =
  bestaande klik-onderdrukking (`phaseTicks_=value_*attackTicks_`), goed voor
  een amp-env. Lost „wah niet op elke noot” op: round-robin hergebruikte een
  stem waarvan de trage filter-env nog hoog in Release stond, en de
  klik-onderdrukking vervolgde dan hoog i.p.v. omhoog te vegen.
- **Mono-legato (FW-1 / ED-MI-2).** `MidiInModule` houdt bij mono+legato een
  note-stack bij (`monoStack_`, `monoPush`/`monoRemove`); actief alleen wanneer
  `voiceCount()==1 && legato_`. Overlappende note-on houdt de gate hoog (geen
  envelope-retrigger), verandert alleen de pitch; note-off valt terug op de
  vorige stack-noot tot de stack leeg is → dan pas gate laag. `setControl("legato")`
  schakelt het en reset de held notes bij omschakelen.
- **CC/pitch-bend serial-logging (ED-RV-8).** `handleControlChange`/
  `handlePitchChange` in `main.cpp` loggen nu `[midi] cc …` resp. `[midi] bend …`
  (waren stil; de keten zelf bestond al). Bend/mod hebben pas geluid als de
  patch `cv_bend`/`cv_mod` ook routet (poly-seed: `cv_bend → VCO tune`) én er
  opnieuw geflasht + geseed is.
- Core-tests `ahdsr_default_retrigger_continues_from_current_value`,
  `ahdsr_retrigger_mode_restarts_from_zero`,
  `midiin_mono_legato_holds_gate_and_falls_back`,
  `midiin_mono_legato_only_when_mono` (95 core-tests, 0 failed).
  `FwVersion.h` → `0.5.10`.

### fw 0.5.9 — MIDI-in modulatie-outputs (ED-MI-4) (2026-05-31)
- **`MidiInModule`** krijgt vier globale modulatie-CV's: `cv_mod` (mod-wheel
  CC1), `cv_bend` (pitch-bend in V/Oct, ±`bendRange` halve tonen), `cv_cc1`/
  `cv_cc2` (vrij kiesbare CC-nummers via `cc1Num`/`cc2Num`, defaults 74/71).
  Nieuwe sinks `onControlChange()` + `onPitchBend()`; `setControl` accepteert
  `cc1Num`/`cc2Num`/`bendRange`. `outputPortKind` declareert de poorten als Cv.
- **`main.cpp`** wiret `usbMIDI.setHandleControlChange`/`setHandlePitchChange`
  door naar elke runtime-`MidiInModule`.
- Unit-tests `midiin_modwheel_and_cc_outputs` + `midiin_pitchbend_output_scales_with_range`
  (91 core-tests, 0 failed). `FwVersion.h` → `0.5.9`.

### fw 0.5.8 — MIDI-in voice-stealing via config-push (2026-05-31)
- **`MidiInModule::setControl`** accepteert nu `"steal"` (0=oldest/1=lowest/
  2=highest) en zet daarmee `VoiceAllocator::setStealStrategy`; de index wordt
  geclamped op 0..2. `"priority"` en `"legato"` worden geaccepteerd maar nog
  niet uitgevoerd (FW-1). Nieuwe accessor `stealStrategy()` + unit-test
  `midiin_steal_control_sets_strategy` (89 core-tests, 0 failed).
- `FwVersion.h` → `0.5.8`. Sluit ED-MI-1/ED-MI-3 + FW-2.

### fw 0.5.7 — Mixer16 + 16-stemmige stress-test + UX (2026-05-31)
- **`Mixer16Module.h`** — 16-kanaals stereo mixer (`tp_mmb_mixer16`). Vier
  `AudioMixer4`-banken per stereo-kant (A=ch0-3, B=ch4-7, C=ch8-11,
  D=ch12-15) + een finale `AudioMixer4` als sub-mix. Equal-power pan.
- Geregistreerd in `RegisterAllModules.h`; `FwVersion.h` → `0.5.7`.
- Editor: `mmbMixer16()` (24 HP, 4 kolommen van 4), `seedPolyVoicePatch`
  ondersteunt nu N=16, sim-node voor mixer16, poly-dropdown `16-stemmig`.
- Editor UX: test-patch dropdowns (aantal noten 1-16, startnoot C-3..C4,
  tempo 30-240 bpm); poly-aware **Compact**-knop in Rack én Patcher;
  grid-layout in `seedPolyVoicePatch` (master op rij 0, followers in
  rij 1..N-1); MIDI-in Mode-switch leesbaarder (fontSize 1.1 → 1.6).

### fw 0.5.6 — Poly voice-patch + Mixer8 + CvMath (sessie jun 2026)
- `Mixer8Module.h` (8-kanaals stereo mixer), `seedPolyVoicePatch(1/2/4/8)`,
  Poly-dropdown, CvMath-node (velocity × envelope) in de sim.
- Voice-stealing bevestigd werkend op de Teensy bij N=8 (9e noot steelt
  correct). Zie `VoiceAllocator` (last-note priority, oldest-steal, ADR 0011).

### Firmware-kern (eerder)
- `VoiceAllocator` — N-stemmig, `StealStrategy` {Oldest, Lowest, Highest},
  last-note priority, drie-staten lifecycle (idle/held/releasing), ADR 0011.
- `MatrixRouter` — MIDI → voice-alloc → GateSet/CvSet, brief gate-off bij steal.
- Audio-modules: VCO, VCF, VCA, Mixer (4/8/16), Out. CvGraph/AudioGraph split.
- `TeensyLink` config-push, static 4-voice fallback-graph.

---

## Editor (Modular Music Brain)

> Volledige detail-notities per iteratie staan in de backup. Hieronder een
> beknopte samenvatting per release.

> Leeswijzer bij 0.6.0–0.7.5 (browser-simulatie, sampler, DX7, Snaarbank):
> [browser-instrumenten.md](browser-instrumenten.md).

| Release | Datum | Kern |
|---|---|---|
| editor | 2026-12-31 | **Pool: tijdperk `voor-1960`.** De as tijdperk heeft een woord erbij voor instrumenten van voor de synthesizer (Ondes Martenot, Mixtur-Trautonium); de knop staat in ⤴ Voorstellen. In de pool hebben "Zingende golven" en de drie Martenot- en Mixtur-voorstellen de tag gekregen. Alle openbare patches hebben nu een map, ook de vier VL-1-patches (Klassiekers). |
| editor | 2026-12-30 | **Pool: tags per as en de map mee.** ⤴ Voorstellen biedt de tags nu in vijf rijen aan: klank, techniek, stemmen, sfeer en tijdperk; een tag is `as/woord` (`sfeer/rustig`). De map van de patch gaat mee als `folder`: de pool deelt daarop in, tags zijn zoektermen. In 📚 Pool staat de map bij elke patch. In de pool zelf: veertien patches hebben een nieuwe titel gekregen (de adressen zijn gelijk gebleven) en 35 patches tags per as, met `tools/patch-library/rename.mts`. De mappen volgen als Imprint het veld kent. |
| editor | 2026-12-29 | **De getekende golf van een Draw-VCO blijft in de patch, en kan los als .wav bewaard worden.** Een tekening in 🖊 Golfvorm tekenen stond alleen in het geheugen van de pagina: na herladen, een andere patch of bewaren en openen speelde de Draw-VCO weer zijn standaardgolf. Nu staat de tekening (256 samples) in de patch onder de module (`moduleData.wave`; bij poly onder de master) en gaat hij mee in bewaren, export, de pool, de bounce en de plugin-config; simulator en Teensy krijgen hem op dezelfde weg als de golfvormen van de CMI. Opent de tekenaar op zo'n module, dan staat de bewaarde tekening op het canvas. Nieuwe knop **💾 als .wav**: één cyclus van 2048 samples, mono, 16 bit, weer in te laden met 📂 .wav wavetable en bruikbaar in andere wavetable-synths. De frames van een Morph-WT worden nog niet in de patch bewaard. Een morph tussen twee patches neemt tot halverwege de tekening van A, daarna die van B. Gemeten met de bounce (een blokgolf in de patch geeft de oneven boventonen); in de browser nog niet geprobeerd. Test: `drawWave.test.ts`. |
| editor | 2026-12-28 | **Een voorstel beoordelen en bijwerken vanuit de editor.** In 📚 Pool → Voorstellen heet de knop nu **⤵ Beoordelen**: de patch opent als nieuwe patch. Na het verbeteren biedt ⤴ Voorstellen aan dat voorstel bij te werken (zelfde adres in de pool, nieuwe inhoud, hoes en .syx), met een nieuwe demo als je er een opneemt; zonder nieuwe opname blijft de demo staan. Alleen bij een patch uit Voorstellen, en alleen voor de inzender (de server weigert een ander account). Nieuw: `updatePatch` in `sim/patchPool.ts`; `tools/patch-library/submit.mts` stuurt de map van `propose.mts` in als voorstellen (proefstand zonder `--send`). Niet met een echt token getest. |
| editor | 2026-12-28 | **Simulator: een groep losse modules naar de cellen van één module klopt nu per stem.** Een kabel van acht losse modules naar de acht cellen van een Octa-module (acht DX7's naar het Octa-VCF, of een envelope per stem) stuurde in de simulator alleen stem 1 naar alle cellen; de Teensy deed het al goed. Nu gaat stem v naar cel v, ook andersom (cellen naar losse modules). Patches met zo'n kabel klinken in de simulator daardoor anders dan voorheen, en gelijk aan de Teensy. |
| editor | 2026-12-09 | **FEEL-IT: een drummer die meespeelt** (proef, `?app=feelit`, voor de telefoon). De microfoon hoort een gitaar of piano; de pagina vindt tempo en tel, voorspelt de volgende tel en laat een CR-78 (dezelfde wasm-module, vooraf uitgerekend) meespelen. Rustig spel of een onduidelijke puls: alleen de hihat telt mee. Valt de speler stil, dan tikt de hihat twee maten door en is de drum bij de eerste aanslag terug. De één kiest hij zelf (laagste aanslag, akkoordwissel, accent; verhuist pas na een paar maten) en is aan te wijzen met **Tik op de 1**. Grenzen: koptelefoon met draad nodig (uit de speaker hoort hij zichzelf), invallen duurt 7 à 10 s, en de één raadt hij op een telefoonopname nog vaak verkeerd. Code in `editor/src/drummer/` (luisteraar zonder Web Audio, 12 tests); een opname met drum eroverheen: `npx tsx scripts/drummerRender.ts <opname.wav>`. **Meetlat** (2026-12-09): `npx tsx scripts/drummerEval.ts <map met GuitarSet>` meet tempo, tel en de één tegen 360 fragmenten akoestische gitaar met genoteerde maten ([GuitarSet](https://zenodo.org/record/3371780), CC BY 4.0, niet in de repo). Stand bij begeleidend spel (180 fragmenten): tempo goed in 67 % (was 47 %; nog 12 % half of dubbel), tel-F-maat 61 % bij goed tempo, 1/3 tegenover 2/4 goed in 56 % (toeval 50), de één in 29 % (toeval 25). Stijl raden uit de kenmerken van de luisteraar: ongeveer de helft goed bij vijf stijlen, te weinig om op te sturen. |
| editor | 2026-11-01 | **Naamdisplays kiezen zelf** ([ADR 0017](adr/0017-keuzedisplay.md), tweede stap; Marks wens na een proef in Logic). Elk display met een `lookup` (de voicenaam van de DX7, het ritme van de ritmebox, het Plaits-model, het Elements-programma, de CONV-IR, de FOF-lettergreep, de RATCHET-standen) opent bij een klik een lijst "nummer · naam"; ‹ › ernaast zetten één stap (alleen bij displays van 6 tekens of meer). Bij de DX7 staan alle 288 voices onder hun bank (ROM1A Master … USER); een keuze zet Bank en Program samen. Het schrijft naar de gebonden knop via `onControlChange`, dus ook op een front, in de speelmodus en in de plugin (slot-parameter). Op een front schrijft het display via zijn bind-sleutel (`frontLayout.ts`: `map` kent die nu ook). Nagelopen in Chromium op de speelmodus: DX7 poly ×8 (288 rijen, kiezen en ›) en de ritmebox (15 rijen, kiezen en ‹). |
| editor | 2026-10-30 | **Bank kiezen uit 64 met het bankstrookje** (SAMPLER, TAPE STRIP, PERCUTER; [ADR 0017 keuzedisplay](adr/0017-keuzedisplay.md)). Met 64 banken was de draaiknop te grof, en zonder muiswiel kwam je er niet. Nu opent een klik op het strookje een lijst "nummer · naam" (van de SD-kaart, de serverbank in de simulator of de plugin), en ‹ › aan de uiteinden zetten één bank verder of terug. Het schrijft via dezelfde weg als de knop. In de simulator staat "— laden…" achter de naam zolang de bank nog binnenkomt (`simBankLoading`), want de naam is er eerder dan het geluid. **Ook in de speelmodus:** op een front had de Bank-knop geen naam, en een kleine veeg sprong van 07 naar 40 (leeg, dus je hoorde niets veranderen). Nu zet het front het bankstrookje boven de Bank-knop van een sampler (`ControlPlacement.bankStrip`, frontLayout.ts), met dezelfde lijst en ‹ ›. **Bank 07 is nu Flute, 20 Shakuhachi** (omgedraaid, de fluit is belangrijker; `bank-index.mjs`). Op de SD-kaart van de Teensy nog niet: 07 en 20 met `bank_put.py` omzetten als hij terug is. |
| editor (freestyle) | 2026-10-27 | **Freestyle-machine: BASS als vijfde stem en de stijl Acid hop · 75.** De bas zat in de kick-stem (elke kick sloeg ook de 808-sub aan); nu KICK · SNARE · HATS · BASS · MOTIF (toetsen 1–5, telefoon 2×3 met FILL als zesde cel). Per stijl kiest `Style.bass` de kabels: `kick` (zoals het was) of `euclid`: `tp_mmb_euclid` op de zestiendenklok met reset per maat levert per sectie een slagpatroon, de bassequencer stapt per slag en zijn gate bepaalt de nootlengte. Vierde stijl **Acid hop** uit Marks Logic-opname (C mineur): de 303-figuur 3-3-3-3-2-2 — Euclid steps 14, fill 5 raakt 0·3·6·9·12·14 — met intro C E♭ C + rust, hook C E♭ C E♭ G, break alleen bas en hats; ACID-preset "acid bass opname". Autopilot kreeg mutes (`AUTO_MUTES`: bas weg in de laatste maat van frase 3, breakdown bas+hats in frase 8; wat de rapper zelf uitzet blijft uit). Gemeten in de browser (Playwright, beat-wav met alleen BASS, toonhoogtetracking): per maat C2 E♭2 C2 E♭2 A♭ G op 3-3-3-3-2-2 zestienden. 40 freestyle-tests, suite 1565 groen. Plan en bestandenkaart: [spinoffs/freestyle-machine/MOCKUP.md](../spinoffs/freestyle-machine/MOCKUP.md). **Na Marks eerste luisterbeurt:** het motief stak; nu op C5 (root 72, zoals zijn eigen EP-stoten in de referentie-MIDI) met zijn EPIANO-preset "ep opname" (tine, timbre 0,35, bell 0,29, decay 0,50, drive 0,40, tremolo 0,30 op 4,5 Hz, damper 0,60) en een REVERB-stand die zijn HALL-preset "ep-chamber-opname" benadert (size 0,5, damp 0,85, predelay 66 ms, mod 0,4, mix 0,30); `sound()` kent daarvoor drive/tremolo/trem_rate/damper en een `reverb`-vijftal per stijl. **Acid hop II · 78** (naast V1, uit [Marks referentie](../spinoffs/freestyle-machine/referenties/mmb-freestyle-01/README.md)): tweede basdeel G1 C2 G1 A♭1 G1 (hook), slotfiguur A♭ G E♭ C (break); de e-piano meerstemmig zoals hij speelde — `keys: 'chords'`: `tp_mmb_chord` (C4 mineur, in de break kwint) op stem 1–4, een tweede `tp_mmb_euclid` voor akkoord- (kanaal 1) en lijnslagen (kanaal 2 stapt de motiefsequencer op stem 5: stoten G5 C5, in de hook het neergebroken akkoord A♭5 G5 E♭5 D5 C5 G4 E♭4 D4 om de twee zestienden), sustainpedaal en padgate aan de Div-puls van de klok (16 zestienden, width 0,9: hoog tot vlak vóór de 1); Mellotron-fluit als `tp_mmb_tapestrip` op gu-flute (bank 07, één noot per maat uit een eigen Seq16 op `bar`, in de break E♭3 A♭3 G3 C3), via een KEYS-mixer de galm in. De pagina laadt de bank zelf (`ensureSamplerBank`, buiten de editor is er geen SamplerBankBar) en de patch zet `simBanks`. Het pad valt onder de MOTIF-knop. **Vraag en antwoord (A/B-maten):** Marks inzicht dat rap in regelparen denkt (één maat per regel) is een ontwerpprincipe geworden (MOCKUP.md §2): `Section.b` = de standen van de B-maat, `Performance` zet die op elke oneven maat en de A-waarden op de even maat (`abChanges`), het scherm toont A/B naast de maatteller. In Acid hop II: verse A C E♭ C E♭ A♭ G / B C E♭ C E♭ C + rust; hook A G1 C2 A♭1 G1 G1 A♭1 / B G1 C2 G1 A♭1 G1. E-piano iets zachter (KEYS-mixer 0,75). Daarna ook A/B in Acid hop V1 (bas: A naar A♭ G, B op de lange G; break B = C E♭ C en rust) en voor de e-piano in V2, uit Marks EP-MIDI: A het volle Cm-akkoord, B de kwint C+G; hook A de val, B een lange C4; break A kwint, B Cm. **Liedvorm** (besluit Mark, gangbaar in hiphop I V H V H B V H E): `Section.role` (intro/verse/hook/break/outro); intro één keer bij START, NEXT wisselt vers ⇄ hook (nog eens = annuleren), nieuwe knop **BREAK** (B, pedaal ▶▶ of ▶ vasthouden): één frase break, dan vanzelf de andere sectie (vers → break → hook); STOP = uittro op de volgende 1 (OUTRO-sectie in de acid hops, anders breakmateriaal; bas lang op de grondtoon, einde-fill in de laatste maat), nog eens vóór de uittro = de korte einde-fill, nog eens = stil; Autopilot plant elke achtste frase een echte break in plaats van de breakdown-mute; het scherm telt de maat binnen de sectie ("VERSE · bar 12"). Rondleiding 17 stappen; QUICKSTART mee. **Dark trap · 140** (zesde stijl, naar referentie 3 PRO8L3M "Molly": techniek, niet de noten; F♯ mineur, gevoeld 70): `bass: 'slide'`, de glijdende 808. EUCLID-kanaal 1 slaat een vast 3-van-4-raster ([4, 3, 2]), de bassequencer stapt per slag met een gate korter dan een zestiende (`slideBassRate(bpm)`, `tempoChanges` neemt hem mee bij TAP/±), en kanaal 2 (elke zestiende) stapt een tweede Seq16-rij die via `tp_mmb_logic` (gt) de Slide-ingang van ACID zet: hoog = de noot ligt door en de volgende slag glijdt erheen zonder aanslag, laag (op een stille zestiende) = los. Zo zijn drie slagen met verschillende noten een glijder (A1↘G♯1↘F♯1), dezelfde noot herhaald een liggende octaaf, en de rij zegt waar de bas ademt. CHORD volgt de padsequencer (`chordRoot: 'pad'`, F♯2) met Mellotron-strijkers (gu-strings, bank 3), pedaal twee maten in (Div 32). Gemeten in de browser (nuldoorgangen per 10 ms): aanslag op toon, de glijder loopt in twee zestienden door, rusten op 3, 11 en 15. Les: de slide-rij moet één blok ná de bas-gate aankomen (de kernel leest Slide vóór Gate), anders glijdt een nieuwe aanslag vanaf de oude toon; vandaar de klok uit EUCLID-kanaal 2 en de LOGIC-stap (vier kabels tegenover drie). Principe "glijdende 808 onder strakke drums" in MOCKUP §2. 45 freestyle-tests. **Tweede ronde na Marks luisterbeurt** (strijkers onherkenbaar, bas onhoorbaar op een telefoon, e-piano te braaf): de e-piano is eruit; de voorgrond is de SYNTHEX (`keys: 'riff'`, Mark gaf SID of Synthex op): korte harde stoten op het dubbele tresillo (toetsen-Euclid [16, 6, 0], de motiefsequencer stapt erop) op F♯3 met 16'-zaag eronder, door DRIVE → FET COMP (pompend) → STEREO PHASER (`keysFx: 'dirty'`); de Mellotron-strijkers een octaaf hoger als heel akkoord op vier strips (`padVoices: 'chord'`, CHORD op F♯3) met een eigen stem-niveau (`Style.levels`, `stemLevels()`); de 808 door DRIVE in de Dist-stand (`bassFx: 'drive'`): boventonen 139–323 Hz, gemeten 280–1100 Hz van −34 naar −13 dB, rusten blijven (korter: 50–65 ms). Synth en strijkers solo piek −14 dBFS (was −23). Nieuwe modules in elke freestyle-patch (alleen bekabeld waar de stijl het vraagt): Synthex, 2× Drive, FET comp, Stereo phaser. **Derde ronde:** 808 minder drive; strijkers vol open met meer galm (0,45) terwijl de synth via een nieuwe DRY-mixer droog naar de master gaat (mixer1 → DRY → mixer2, in elke stijl; de synth alleen bij `keys: 'riff'`); A/B in dichtheid en plaatsing: de B-maat dunner en een zestiende achter de tel (riff [16, 4, 1] = 1·5·9·13 met dalende lijn, 808 op het late tresillo [8, 3, 1] met zes slagen, rij los op 0·8·15), in elke sectie met een B. Hat-rolletjes niet gebouwd: dat vraagt een ratchet-sequencer (firmware, Marks besluit); met bestaande modules kan een vaste roll per maat via CLOCK ×3 (zestiendentriool op het gevoelde 70), een EUCLID-venster op ×4 en LOGIC and/or vóór de hat. **MIDI-export** (Mark bouwt de song verder in Logic): `songMidi.ts` rekent de song van een stijl uit tot een SMF type 1 (spoor per stem: KICK/SNARE/HATS op kanaal 10, BASS, KEYS met sustain, PAD; tempo, toonsoort en markers per sectie; liedvorm I V H V H B V H E; A/B-maten; fills in de laatste maat; de glijder als gebonden noten voor een mono-synth met glide). De Grids-kaart is in TypeScript geport en tegen de wasm-module gelegd (0 afwijkingen op 768 stappen). `npx tsx scripts/freestyleMidi.ts dark` → `spinoffs/freestyle-machine/midi/`, alle zes stijlen staan erin met een README voor Logic. **Hat-roffels in Dark trap** met de nieuwe RATCHET (fw 0.5.114): `hats: 'ratchet'` stuurt de Grids-hat door RATCHET (thru) naar een CR-78-hat die accent en toonsweep volgt; per sectie standen per zestiende (A: 3:2 op 14–15, hook A ook 6–7, hook B een vier op 15), de FILL zet Roll hoog via LOGIC (een maat zestiendentriolen), `fillRestore()` zet fill-knoppen buiten Grids terug. De MIDI-export rekent de roffels mee. Headless gemeten: fill-maat 24 slagen op 71 ms. |
| editor | 2026-10-02 | **Labels per control, per patch** (`Patch.controlLabels`, alleen editor; ook bij draaiknoppen en schuiven, daar als groene naam; plan voor de Teensy in [plans/control-labels.md](plans/control-labels.md)): de grote knoppen (PADS) hebben een display; de tekst zet je rechts in de eigenschappen onder *Tekst per knop (deze patch)* (Rack- en Patcher-tab), of met een dubbelklik op het display. Een control-waarde kan geen tekst zijn (en controls gaan naar de Teensy), dus de tekst staat los in de patch. De demo *Ritmebox (CR-78)* heeft 1 = Start/Stop, 2 = Restart. **Fixes:** de knop 🖊 Golfvorm tekenen gaf een wit scherm (een React-hook stond na de vroege `return` in `WaveDrawModal`); het label "×12 cellen" / "× N" van een polygroep staat nu boven het paneel in plaats van over de bediening. |
| editor | 2026-10-03 | **Patches-tab traag: elke klik op een patch kostte ~1,1 s.** Het venster *Optimaliseer* is altijd gemonteerd en rekende ook dicht bij elke projectwijziging `analyzeProject` uit, dat alle patches paarsgewijs vergelijkt (gemeten in Chromium met de patch-library van 103 patches / 1144 modules). Nu rekent het alleen als het venster open is (~100 ms per klik), en `diffPatches` bouwt de module-opzoektabel niet meer per paar opnieuw op (openen ~1 s → ~0,1 s). |
| editor (sim) | 2026-10-03 | **STK crashte ("detached ArrayBuffer", herstel 3× mislukt) en lekte geheugen.** De wasm-modules waren als *command* gelinkt: de linker zette om elke export een wrapper die vóór elke aanroep alle statische constructors draaide en erna de destructors. Bij STK maakte dat bij elke aanroep opnieuw geheugen aan (~30 bytes per `mmb_render`, ~1 MB per minuut, tot de grens van 32 MB), en het geheugen kon groeien midden in `mmb_input_connected`, waarna de worklet een verouderde view had. Nu gelinkt als *reactor* (`-mexec-model=reactor` in `build.sh`); `mmb_init` draait de constructors één keer, zoals de Teensy bij het opstarten. Alle wasm opnieuw gebouwd; geen enkele module groeit nog in rust. De worklet pakt de geheugenbuffer bovendien per ingang opnieuw. STK klinkt daardoor iets anders (dichter bij de firmware: Flute heeft een duidelijk sterkere grondtoon); de V/Oct-test meet nu de grondtoon in plaats van nuldoorgangen. **Open:** Bowed volgt de toonhoogte slecht (sterkste component ~515 Hz bij C4 én C5). |
| editor (sim) | 2026-10-02 | **Simulator: OUT en de mixers houden links en rechts gescheiden.** In `AudioEngine` was OUT één Gain voor `l` én `r`, en van de mixer werd alleen `out_l` aangesloten (die droeg de hele stereo-som). Gevolg: een stereo wasm-effect vlak vóór OUT (stereo bandecho, BBD-chorus, rotary, plaat) werd in de browser mono opgeteld en klonk tot 6 dB luider dan op de Teensy, en een stereo-effect achter een mixer kreeg links én rechts samen op `in_l` en niets op `in_r`. Nu zoals `OutModule.h`: OUT heeft twee mono-ingangen die samengevoegd worden (`Tone.Merge`), en de mixer splitst zijn som in een echte `out_l` en `out_r` (`Tone.Split`). Een bron op alleen `l` klinkt in de simulator nu ook alleen links, net als op de Teensy; in de bestaande patches geldt dat voor *SAMP vibraphone chorus comp* (alleen `varimu_comp.out_r → OUT.r`). Nagemeten in de browser (Playwright, opname via `MasterRecorder`): *hollow rhodes* had links en rechts sample-voor-sample gelijk, nu ~−41 dB verschilsignaal; gepande poly-stemmen (*DX7 poly ×8*, *808-jam*) meten hetzelfde als vóór de wijziging. `vitest src/modular-mb/sim`: 509 groen. |
| editor 0.8.4 | 2026-09-07 | **Opnameknop in de simulator.** Browsergeluid in een bestand krijgen vroeg op de Mac om BlackHole plus een apparaat met meerdere uitvoerkanalen, en dan een DAW ernaast: een omweg langs het luidsprekerpad, met twee klokken die uit elkaar lopen. **⏺ Opname** naast Start/Stop tapt nu de master-som af en levert bij Stop een 24-bits WAV met patchnaam en tijdstempel. (1) `sim/wavRecorder.ts` — `encodeWav()` (16/24-bits PCM en 32-bits float, met `fact`-chunk waar de spec dat wil) plus `MasterRecorder`, die de blokken van een AudioWorklet verzamelt. Bewust geen `MediaRecorder` (Opus is geen bron voor een samplerbank) en geen `ScriptProcessorNode` (draait op de hoofdthread, dus elke hapering in React wordt een gat in de opname). (2) `public/rec/tap-worklet.js` — kopieert, buffert tot 4096 frames, post als transferable. (3) `AudioEngine.recorderTap()` met een `recordBus` die met opzet een `build()` overleeft en niet in `dispose()` wordt opgeruimd: anders viel de opname stil zodra je tijdens het opnemen een kabel verlegde. (4) De afloopregel toont piek in dBFS en `⚠ overstuurd` — een zachte opname merk je anders pas als de bankimport er int16 van maakt en je drie bits kwijt bent. **Onderweg gerepareerd:** `new AudioWorkletNode(ctx.rawContext, …)` faalt met *"parameter 1 is not of type 'BaseAudioContext'"*, want Tone's `rawContext` kan de schil van standardized-audio-context zijn; het moet via `ctx.createAudioWorkletNode()`, zoals `WasmModule` al deed. Tests (node): WAV-kop en kanaalvolgorde teruggelezen met een eigen parser, klemmen bij +1,5 in plaats van omklappen, en de blokadministratie van de worklet onder een schil — 5120 frames erin, dezelfde oplopende reeks eruit, ook over de blokgrens heen. De audioketen zelf is in de browser met de hand nagelopen, niet geautomatiseerd. Zie [browser-instrumenten.md §9](browser-instrumenten.md#9-de-opnameknop). |
| editor 0.8.3 | 2026-09-07 | **Modules-tab: zoeken, sorteerbare kolommen en een Sim-kolom.** Met 52 interne types was een lijst op invoegvolgorde niet meer doorzoekbaar. Beide panes krijgen een zoekveld (spaties = AND), klikbare kolomkoppen met ▲▼, en een intern/extern-filter met teller; types matchen ook op `typeId`, want dat is wat de firmware, de wasm-bestandsnamen en de seed-functies gebruiken. Sorteren via `Intl.Collator` met `numeric`, zodat "Mixer 8" vóór "Mixer 16" komt. Alles zit in de view; de opgeslagen volgorde blijft ongemoeid. Daarnaast een **Sim-kolom**: speelt dit type in de simulator, en waarmee — `wasm` (dezelfde DSP als de Teensy) of `web-audio` (nagebouwd in Tone)? Die kennis zat verspreid door `AudioEngine.makeNode` (een wasm-set, een registry-lookup, een reeks `if (t.id === …)`); ze staat nu in `sim/simSupport.ts` en `makeNode` vraagt het bij zichzelf op — zegt `simSupportByKind` 'none', dan bouwt de engine niets, dus een type kan niet "speelt" heten en ondertussen stil zijn. Bewust géén veld op `ModuleType`: een opgeslagen vlaggetje gaat liegen zodra iemand een wasm bouwt of een runtimeklasse registreert. Diezelfde rem lost een stille bug op: **Grids** staat in categorie `sequencer` en die tak bouwde ongezien de 16-staps SEQ-16 met standaardwaarden — Grids heeft `bd`/`sd`/`hh`/`acc` in plaats van `cv`/`gate` en geen stapknoppen, dus die node stond nergens op aangesloten en tikte tóch elke 250 ms door; `isStepSequencer()` eist nu een `s1`-knop plus een `cv`-uitgang. Filter `sim: alles/speelt/stil`, het label rijdt mee in het zoekveld, en de type-editor toont de status met uitleg (en bij een externe module via welke interne proxy hij speelt — de RS-110 draait op `tp_mmb_vcf`). `simSupport.test.ts` legt niet vast wélke module speelt, maar dát het antwoord bekend is, en rapporteert de dekking: **33/52 interne modules spelen (15 wasm, 18 web-audio)**. |
| editor 0.8.2 / fw 0.5.49 | 2026-09-07 | **Envelope follower, 8 cellen en enkelvoudig.** Zie [fw 0.5.49](#fw-0549--envelope-follower-8-cellen-en-enkelvoudig-fw-cv-6-2026-09-07) voor de kern. Editorkant: panelen `mmbEnvFollower()` (ENV-FOLLOW-8, 16 HP, `role:'multi'` met CellGroup ×8) en `mmbEnvFollowerMono()` (ENV-FOLLOW, 6 HP), beide in `seedInternals`; `WasmModule.typeIds` uitgebreid met de twee wasm-modules, zodat de simulator dezelfde DSP draait als de Teensy. Typisch gebruik: sampler → `in`, `env` → cutoff-CV van een VCF. |
| editor 0.8.1 / fw | 2026-09-06 | **Filter in de cel, follower per stem, en de kernel-laag als de plek voor recursie.** (1) Twee nieuwe kernels in `mmb-dsp`: `svf.h` (TPT state-variable, LP/HP/BP) en `korg35.h` (de MS-20 uit `Ms20Module.h` losgetrokken: ZDF Sallen-Key, tanh-lus, 2× oversampling). `Ms20Module` en `VcfModule` zijn nu dunne schillen om die kernels — de VCF liep tot nu op Teensy's int16-`AudioFilterStateVariable` en heeft nu een float-filter met live `type`. (2) **Sampler**: per stem-kanaal een filterslot (`filter`: uit / SVF / MS-20 — letterlijk dezelfde klassen als de losse modules), gedeelde `cutoff`/`q`/`fmode`/`drive`/`cv_amt`/`env_rel`, cel-ingang `cutoff_k` en cel-uitgang `env_k` (`EnvFollower`, vóór het filter). De stem verlaat de module niet, dus stereo en quad blijven intact; auto-wah is de multikabel `env_k → cutoff_k`. Seed **Poly ▾ → Sampler ×8 auto-wah**. (3) Engine: `expandPolyForSim` vouwt nu ook cel-kabels uit (cel → cel = stem k → stem k, global → cel fan-out, cel → global genummerd/som), zodat één kabel op de master-cel in de sim alle stemmen bedient — zoals `polyExpand` dat voor de firmware doet. (4) **Firmware bouwt weer, en is gebouwd**: PlatformIO staat op deze Mac (`~/.platformio/penv/bin/pio`), `pio run -e teensy41` slaagt met alle sampler-, filter- en bankwijzigingen. Onderweg gevonden: `extern "C" __brkval` in een anonieme namespace (uit de PSRAM-commit) linkte niet — gehesen. Getest door de worklet: SVF 300 Hz brengt het spectrale zwaartepunt van 951 naar 376 Hz, MS-20 naar 295, `cutoff_1` = 1 opent naar 918 Hz, follower 0,07 → 0,37 → 0,18 over de aanslag. Nog niet op hardware gedraaid. |
| editor 0.8.0 → 0.8.1 | 2026-09-06 | **Zes fixes tussendoor, tijdens het samplen van bellen en een handpan.** (1) `c846175` **engine**: na de ombouw naar A/B hingen DX7-noten (note-off liep langs een mono-bewaking die alleen de laatste toets losliet) en zweeg de sampler (doelwit-lijsten bevatten stem-id's `mod#1`, de dispatch zocht ze op als module-id). (2) `2f26481` **import: Velocity (dB)** naast *Lagen/noot* — de import schreef `velTrack` nooit, dus een bank met één laag per noot reageerde niet op aanslag; nu 24 dB bij één laag, 6 dB bij meer. (3) `2ff34e6` **klok/bel**: toonhoogte als sterkste spectrale piek (`detectPeakPitch`, FFT 32k, parabolisch) in plaats van YIN's periode, die bij bellen een subharmonische vindt — de eerste bel stond een octaaf te laag, de vijfde 70 ct ernaast. (4) `b66e264` **T60 robuust**: bovenomhullende (lopend maximum 150 ms) tegen zwevingen, drempels boven de ruisvloer voor afgekapte opnames, en een ondergrens van 0,8 × segmentlengte — een geloopte bel met een foute T60 van 0,2 s was een tik. (5) `5a6bc2e` **handpan**: `pitchesRejectingDrone()` — de lichaamsresonantie die onder élke slag klinkt (≥ 60 % van de aanslagen) valt af, de noot is de laagste piek met een octaafpartner binnen 12 dB, en een zwakke zachte slag neemt de noot van zijn harde buur. Sela D Kurd leest nu D3 / Bb3 A3 C4 E4 G4 A4 F4 (+ C4 op de rand, D4 50 ct laag) en meet ~432 Hz. (6) `4461525` **BankHeader 44 bytes** → `name[28]`; firmware compileert weer (zie `doc/bug-bankheader-2026-09-06.md`); bestaande banken onbeschadigd, namen nu 27 tekens + nul. |
| editor 0.8.0 | 2026-09-06 | **Construct C weg: sampler → multi-module (B), DX7-simulatie → ×N (A).** Uitwerking van [uml/11-simulation-wasm.md](uml/11-simulation-wasm.md). (1) **Sampler** is een multi-module: `role: 'multi'`, CellGroup `voice` ×8 met `voct_k`/`gate_k`/`vel_k`, controls gedeeld, gemengde uitgangen. Firmware `SamplerModule.h` en `sampler_wasm.cc` hebben dezelfde portmap; de allocator is eruit — die zit in MIDI-in. Seed **Poly ▾ → Sampler ×8 (cellen)**: één SAMPLER, PolyGroup over zijn cellen. (2) **DX7** is een gewone `WasmModule`: `tools/mmb-wasm/dx7_wasm.cc` (mmb-ABI, één stem, blok 64), gebouwd door `build.sh dx7`; ROMs, USER-bank en edit-patch gaan als blobs (slots 0..7, 8, 9) met control `edit`. `dx7Host.ts` vervangt `Dx7.ts`; de browser-eigen worklet met 16 stemmen (`dx7-worklet.js`, `dx7.wasm`, `bundle-worklet.mjs`) is verwijderd — de JS-port blijft als referentie voor `test-core.mjs` en `compare.mjs`. (3) **Engine**: stem-id's `moduleId` (A) of `moduleId#k` (B); de wasm-stemtoewijzer bedient cel-poorten met suffix; `Dx7Node`, `polyNotes`, `mmb_note_on` en `WasmModule.polyTypeIds` weg. Nieuw generiek in `WasmModule`: `registerAssets()` (lader per type), `broadcastControl()` (control naar alle instanties, ook buiten de catalogus), `count()`. Getest door de worklet: akkoord op cel 1–3 = drie stemmen, gate_1 laag laat 2 en 3 staan, velocity per cel 0,13/0,71; DX7 E.PIANO 1 op 0 cent over drie octaven, edit-patch aan/uit hoorbaar. Firmware niet gebouwd (geen toolchain). |
| docs | 2026-09-06 | **Pas op de plaats — [uml/11-simulation-wasm.md](uml/11-simulation-wasm.md).** Het modulemodel (compositie leeft in de catalogus, firmware en wasm spiegelen op naam), de drie manieren van polyfonie — A: enkelvoudige module ×N via PolyGroup/polyExpand; B: multi-module met cellen (QUAD/OCTA); C: het note-instrument dat de simulator vandaag voor DX7 en sampler kreeg — en het oordeel: C is een sluiproute, de sampler hoort een multi-module met instelbaar N te zijn en de DX7-simulatie hoort ×N te worden zoals de firmware al is. Plus klassediagrammen van de wasm-laag en de tabel `Module` ↔ `mmb_abi`. |
| editor 0.7.10 | 2026-09-06 | **Sampler speelt akkoorden.** De kern had al acht stemmen met een allocator; de *aansluiting* was monofoon, want een gate-flank draagt maar één toonhoogte en note-off liet alle stemmen los (`noteOff(-1)`). De sampler-wasm exporteert nu `mmb_note_on`/`mmb_note_off`/`mmb_all_notes_off`/`mmb_poly_voices`, de generieke worklet geeft `note`-berichten door, en de engine stuurt zo'n module élke noot los — hetzelfde patroon als de DX7. Zodra er één noot via die weg binnenkomt laat de kern de gate-flank met rust, zodat een gate-kabel en een klavier elkaar niet afkappen; een sequencer loopt via dezelfde weg (`wasmNoteOn` routeert poly-modules door). `WasmModule.polyTypeIds` zegt welke modules dit kunnen — Elements en Rings zijn per instantie één stem, daar blijft een PolyGroup het antwoord. Getest door de worklet: akkoord C3-E3-G3 geeft drie klinkende grondtonen, note-off van één noot laat de andere twee staan (de losgelaten zakt 42 dB in de release), en tien noten op acht stemmen stelen netjes. |
| editor 0.7.9 | 2026-09-06 | **SoundFonts als samplebron.** (1) `sf2.ts` leest SF2: INFO/sdta/pdta, preset- en instrument-zones platgevouwen (bereiken snijden, generatoren tellen op), met key- en velocity-range, root, `pitchCorrection` + coarse/fine, `initialAttenuation` → gain, pan, loop-punten en `sampleModes` → loop-modus. In de editor via **⤒ .mmbs / .sf2** met een presetkiezer; op de opdrachtregel via `tools/mmb-wasm/sf2-to-mmbs.mjs`. (2) **Nieuw zone-veld `velTrack`** — velocity-gevoeligheid *binnen* een zone in dB, kwadratische kromme, 0 = uit. Nodig omdat SF2 de dynamiek aan een default modulator overlaat die wij niet nabouwen: zonder dit klonken alle vijf de lagen van een gesampelde vleugel even hard. Het veld zit in het padding-byte van `ZoneRecord`, dus 40 bytes per zone blijft staan en bestaande banken lezen als 0. Gemeten door de keten: 24 dB geeft −25,7 dBFS bij velocity 15 en −2,2 dBFS bij 127. (3) Wasm-sampler verruimd naar 256 sloten en 512 zones (was 32/128) — een geconverteerde SoundFont liep daar stil tegenaan. (4) `parseBank()` kopieert per slot in plaats van eerst het hele datablok; scheelt bij een bank van 113 MB een tussenkopie van dezelfde omvang. (5) `--vel-layers=n` dunt de lagen uit en de tool waarschuwt zodra een bank niet meer in 8 MB PSRAM past. Getest op twee SoundFonts: Vintage Dreams (4 samples, 8 zones, twee gedetuneerde lagen hard L/R gepand — vijf octaven binnen 1 cent) en de YDP-vleugel (121 samples, 150 zones, 5 lagen). De ~15 cent die die vleugel te hoog meet zit in de opname zelf: YIN leest hetzelfde getal rechtstreeks op het sample. |
| editor 0.7.8 | 2026-09-06 | **Velocity zichtbaar én hoorbaar.** (1) **Noot- en velocity-uitlezing** in het Simulatie-paneel: naam, MIDI-nummer, velocity 0–127 en een balkje met de zonegrenzen 42/85 erin, zodat je ziet of een zachte aanslag ook werkelijk zacht binnenkomt. (2) **Bugfix in de Elements-testbank.** De eerste aanslag na een parameterwissel gebruikte nog de vórige `strength` — Elements smoothet zijn CV-ingangen en de mallet vuurt op t=0 voordat de nieuwe waarde er is. Gevolg: de drie lagen van G3 kwamen uit op 0,86 / 0,28 / 0,78 (zacht hárder dan hard), dus tussen midden en hard hoorde je niets. `make-test-bank.mjs` laat de CV's nu 0,25 s inregelen vóór elke aanslag en controleert of de pieken oplopen; de lagen staan nu op −11/−4/0 dB (C3) tot −15/−7/0 dB (C4) en door de keten gemeten is de spreiding 20 dB op alle drie de noten. Voor een echte opname is het dezelfde regel: laat het instrument tot rust komen tussen de aanslagen. |
| editor 0.7.7 | 2026-09-06 | **Sampler speelbaar maken: `.mmbs` terug inlezen + solo-seed.** (1) `parseBank()` in `sampleBank.ts` — de tegenhanger van `buildBank()`, zodat een bewaarde bank (of een bank van de SD) weer in de simulator gaat. Round-trip op de Elements-testbank: byte-identiek, 1 980 964 bytes, 9 samples / 9 zones / 15,5 s stereo. (2) Knoppen **Testbank** (haalt `public/banks/elements.mmbs` en zet 'm rechtstreeks in de simulator, zonder analyse) en **⤒ .mmbs** in de Multisample-import. (3) **Solo ▾ → 🎧 Sampler (multisample)**: er was geen route naar een speelbare SAMPLER-patch; nu MidiIn → SAMPLER → OUT met één klik. Velocity komt via de ongekabelde `vel`-poort binnen, dus de velocity-zones werken meteen. |
| editor 0.7.6 | 2026-09-06 | **DX7-editor op de Roto-Control + routeringsfix.** (1) **`modulationTargets()` was fout**: hij gaf per modulator één bestemming terug, terwijl `FmCore::compute` de bussen sequentieel afloopt — élke latere operator die van die bus leest wordt gemoduleerd, tot iemand de bus overschrijft (schrijven zonder `OUT_BUS_ADD`). In algoritme 22 voedt OP6 dus OP3, OP4 én OP5, niet alleen OP5; in algoritme 16 wordt OP1 gemoduleerd door OP2, OP3 en OP5. Gecontroleerd tegen de algoritmes 1, 4, 5, 16, 22 en 32. `modulatorsOf()` erbij voor de omgekeerde richting. (2) **Niveau in dB naast elke output-level**, geport uit msfa's `Env::scaleoutlevel` (0,75 dB per stap) en tegen de wasm gemeten: level 90 = −6 dB, 50 = −36 dB, 35 = −47 dB, 0 = stil. Dat maakt zichtbaar waarom een operator die je naar 35 draait naast een drager op 99 verdwijnt. (3) **`dx7Roto.ts` — de editor op de Roto-Control.** Zes buttons kiezen de operator, de acht encoders tonen steeds díé operator, in vier pagina's (toon · envelope · globaal · toetsschaling). Elke knob krijgt in het setup-bestand zijn eigen `maxValue`, dus het apparaat stuurt 0–99 voor een level en 0–31 voor het algoritme en het display toont hetzelfde getal als de editor; schakelaars (mode, curve, LFO-golf) krijgen klikjes en standnamen. Kanaal 16, CC 20–51 voor de knoppen en 52–59 voor de buttons, zodat het Surface-paneel op kanaal 1 gewoon door kan draaien. Export als ROTO-SETUP-bestand, en de ringen draaien mee bij een voice- of operatorwissel. (4) `surfaceBridge`: `addCcTap()`/`sendCc()` — een rauwe CC-tap vóór de projectbindings, want 155 patchbytes passen niet in het model van één CC per module-control. Getest onder node: 128/128 CC↔patch round-trips, CC's uniek, labels binnen de acht tekens van het display. |
| editor 0.7.5 | 2026-09-06 | **DX7-patcheditor + documentatie-overzicht.** (1) **Edit-buffer** in beide DX7-kernen: `dx7_edit_ptr()`/`dx7_edit_enable()` in de wasm, `setEditPatch()` in de JS-port, `edit`-bericht in de worklet. Staat de buffer aan, dan overstemt die 156-byte uitgepakte patch de bank — zo hoort elke DX7-module in de patch meteen wat je bewerkt, zonder de bank aan te raken. Onder node getest op beide kernen (bank-voice "BRASS 1" → edit "TESTPATCH", piek 0,100). (2) **`dx7Patch.ts`** — het patchformaat los van UI en audio: packed 128 ↔ unpacked 156 (port van msfa's `patch.cc`), de 32 algoritmes met bus-/feedbackvlaggen, `algorithmRouting()`/`modulationTargets()` voor het diagram, `opRatio()` zoals het DX7-display rekent. Let op `opIndex = 6 - uiOp`: in een bulkdump is patch-index 0 gelijk aan OP6. Roundtrip over alle 256 factory-voices: 251 byte-identiek, de 5 afwijkingen zijn ongebruikte hoge bits in de ROM (osc-sync/curve-bytes) die msfa net zo goed wegmaskeert. (3) **`Dx7EditorModal.tsx`** (knop 🎛 DX7): algoritme, feedback, transpose, per operator level/mode/coarse/fine/detune/ratio + de 4 rates en 4 levels met envelope-schets, LFO-sectie, startpunt kiezen uit de 8 factory-ROMs, naam bewerken, klavier van twee octaven dat via `Dx7.preview()` direct hoorbaar is, en export als 32-voice `.syx` die ook in een echte DX7 laadt. (4) **Bugfix: maar één worklet per context.** Tone 15.1.22 bewaart in `Context.addAudioWorkletModule` één `_workletPromise` per context en negeert de URL, dus voor de tweede module wordt `addModule` nooit aangeroepen terwijl de `await` wél slaagt — wie het eerst kwam won, en de ander faalde met een onbekende processor (in de praktijk: eerst een Elements-patch gespeeld = DX7 stil, en omgekeerd). `runtime/audio/workletLoader.ts` gaat nu rechtstreeks naar `rawContext.audioWorklet` met een eigen cache per (context, URL). Daarbij: de statusregel in het Simulatie-paneel ververst zichzelf (stond anders op "worklet laden…" lang nadat hij klaar was) en toont het aantal actieve DX7-stemmen. (5) **[browser-instrumenten.md](browser-instrumenten.md)** — samenhangende leeswijzer bij het werk van 5 en 6 september: lagen, wat er uit de firmware kwam rollen, sampler, DX7 (incl. hoe de "grunge" meetbaar is), Snaarbank en wat open staat. |
| editor 0.7.4 | 2026-09-06 | **Snaarbank: tape echo, modulatiepad en telefoons als modulatievlak.** (1) **Tape echo** als vierde blok in de keten (`editor/public/snaarbank-worklet.html`): delay met feedback door een zachte verzadiger en laagdoorlaat, wow (0,7 Hz) en flutter (6,3 Hz) op de bandsnelheid, 60 ms–1,2 s exponentieel, CC 33–36. Effecten zijn nu blokken `{input, output, apply}` in een vaste `FX_ORDER`, zodat de keten herschikbaar is zonder patcher. (2) **Modulatiepad** voor trackpad, Wacom en aanraakscherm: vier bronnen (sleep-X, sleep-Y, twee-vinger scroll, pinch) met vrij te kiezen bestemming; scroll werkt bij zweven, dus zonder klikken terwijl de andere hand speelt. Terugveren gaat naar de waarde van vóór het aanraken; relatieve bronnen pakken de stand van hun bestemming op bij elke nieuwe veeg. Een pen wordt herkend en voegt een drukrij toe. (3) **modlink** (`editor/modlink/`, `public/pad-phone.html`, `public/modlink.js`): doorgeefluik als Vite-plugin dat telefoons als modulatievlak koppelt. CC-vormige berichten over websocket, drie aanraakpunten per toestel, meerdere toestellen tegelijk met elk een eigen bereik vanaf CC 40. Het toestel blijft dom; routering staat bij de host, die de bestemmingsnamen terugstuurt zodat het vlak toont wat elke as doet. Zie [ADR 0016](adr/0016-modulation-surfaces-over-cc.md) en [snaarbank-testlab.md](snaarbank-testlab.md). Onderweg gerepareerd: ontbrekende charset-declaratie, `hidden` dat het verloor van de display-regels van `.badge`/`.padrow`, en een verzadigingscurve die kleine signalen versterkte waardoor de echolus bij hoge feedback opliep. |
| editor 0.7.3 | 2026-09-06 | **Sampler-import: noten vooraf opgeven, stemreferentie, en een testopname.** (1) **Verwachte noten**: `parseNoteList()` leest "C1 C2 C3", "36,48,60" of "C1..C5/12"; `applyExpectedNotes()` legt ze per groep aanslagen vast. Bij inharmonisch materiaal (klokken, klankschalen, modale resonatoren) is dat betrouwbaarder dan detectie. (2) **Stemreferentie** A = 380–500 Hz met knoppen voor 432/440; noot-naamgeving en centen rekenen daarmee. Losse vinkjes voor "afwijking wegstemmen" en "naar A440" — uit gelaten behoudt bv. een op 432 gestemde klankschaal zijn eigen stemming. (3) `refinePitchNear()` hermeet met de zoekruimte ±6 halve tonen rond een bekende noot, en `safeTuneCents()` negeert afwijkingen boven een halve toon: die betekenen een verkeerd *gedetecteerde noot*, geen ontstemming. **Bugfix**: zonder die klem werd een octaaffout als −1126 cent stemcorrectie toegepast en speelde C3 op 28 Hz. (4) Bankformaat: magic `MMBS`, extensie **`.mmbs`** — de vierde letter van de extensie is gelijk aan de vierde magic-byte, zodat naam en inhoud niet uiteen kunnen lopen; `.mmbw` (wavetables) en `.mmbd` (DX7) zijn daarmee gereserveerd. (5) `make-test-bank.mjs` rendert met de Elements-wasm een testopname (C3/G3/C4 × 3 aanslagen, stereo) + de bijbehorende bank; knop **Testopname** in de import. Bevinding: bij geometry 0,42 ligt Elements' waargenomen toon 60–95 cent boven de nominale noot (uitgerekte partialen), bij geometry 0,25 exact 0 cent — echt gedrag, geen stemfout, en meteen een validatie van de toonhoogtemeting. Afspelen uit de bank klopt binnen 5 cent. |
| editor 0.7.2 | 2026-09-06 | **Multisampler: keymap, meerkanaals, en import uit één lange opname.** (1) Kern `mmb_dsp/sample_player.h` herschreven: keymap met key- én velocity-zones, 1–4 kanalen interleaved (loop-punten op frame-niveau, dus het stereobeeld springt niet door de naad), vier loop-modes incl. `loop_sustain` (loop tot note-off, daarna de staart), per zone root/tuneCents/gain/pan/decay/release; positie als int+frac zodat lange samples niet in float-precisie weglopen. (2) `.mmbs`-bankformaat (`mmb_dsp/sample_bank.h`): samples + keymap in één bestand, door de firmware zonder parser van SD naar PSRAM te lezen. (3) `SamplerModule.h` herschreven: 8 stemmen met allocator, 4 uitgangen, bank-index 0–15 → `/mmb/banks/NN.mmbs`; de chunked `sample`-serialupload is vervallen (SD is het transport). (4) Editor **🎹 Multisample-import**: één lange take (C1 zacht/midden/hard, C2 idem, …) wordt gesegmenteerd op stilte + onset, per aanslag toonhoogte met YIN, uitsterving in twee fasen (snelle val + trage naklank), velocity-lagen op attack-RMS, key-bereiken tot halverwege de buurnoot, periode-gesynchroniseerde loop-zoeker met nuldoorgang-snap en ingebakken gelijk-vermogen-crossfade, plus octaafcorrectie uit de oplopende speelvolgorde. Golfvorm met segmentmarkeringen, corrigeerbare tabel, → simulator of `.mmbs`. (5) Voorbeeldsamples gerenderd door de wasm-modules zelf. Tests (node): analyse 9/9 noten, lagen en octaafreparatie; end-to-end door de worklet 9/9 op toonhoogte, dynamiek en stereo, transponering exact 1,0595. Firmware niet op hardware gebouwd. |
| editor 0.7.1 | 2026-09-06 | **Poly-allocator voor wasm-PolyGroups + Sampler.** (1) Wasm-PolyGroups spelen polyfoon in de simulator: alle leden krijgen een node, kabels worden uitgevouwen zoals `polyExpand` (fan-out, genummerde mixer-ingangen, stem v → stem v) en een allocator verdeelt noten (zelfde noot → hertrigger, vrije stem, anders oudste stelen); knopstanden van de master waaieren uit. (2) **Sampler** (`tp_mmb_sampler`): kern `mmb_dsp/sample_player.h` (V/Oct via interpolatie, root, start/end, loop, one-shot/gate, attack/release); Teensy `SamplerModule.h` met `SampleBank` in PSRAM (`extmem_malloc`, heap-fallback) en SD-persistentie, serial-frame `sample` (chunks); editor 🎧 Sample-modal (decodeert naar mono 44,1 kHz int16, vult de wasm-sampler in de simulator en stuurt naar de Teensy). Firmware niet op hardware gebouwd. |
| editor 0.7.0 | 2026-09-06 | **Teensy-modules als wasm in de simulator.** (1) Generieke mmb-wasm ABI (`tools/mmb-wasm/mmb_abi.h`): per module een C-wrapper die de control-/poortafhandeling van `<X>Module.h` spiegelt; `build.sh` compileert de gevendorde MI-kernen met wasi-sdk (`-O3 -msimd128`) naar `editor/public/wasm/<typeId>.wasm`. Eén generieke AudioWorklet-host (`mmb-worklet.js`) leest poorten/controls uit de wasm, resamplet (audio lineair, cv/gate zero-order-hold) en mengt kabel- en klavierwaarden. Modules: Elements, Rings, Marbles, Stages, Peaks, Morph-WT, Clouds, Plaits, Tides, Warps. (2) Engine: node-soort `wasm` (`WasmModule.ts`, één Tone.Gain per poort); audio én cv/gate zijn signalen; MIDI-In/sequencer/klavier sturen voct/gate handmatig; wasm→wasm via één render-quantum DelayNode zodat lussen niet gedempt worden; PolyGroups spelen alleen de master. Krell-, 808-jam- en Warps-vocoder-seeds spelen in de browser. (3) **Tape echo** als nieuwe module (`tp_mmb_tape_echo`) op de header-only kern `firmware/lib/mmb-dsp/mmb_dsp/tape_echo.h` — één bron voor Teensy én browser; firmware-wrapper nog niet op hardware gebouwd. (4) Firmware-fix: `StagesModule` deelde de uitgang door 8, maar `SegmentGenerator` levert al 0..1 (Krell-VCA opende maar tot 12,5 %). (5) `voice.cc` (mi-elements): `const_cast` die clang eist. Docs: `tools/mmb-wasm/README.md`, `doc/Simulation.md §9`, backlog ED-SM-2..6, FW-FX-TAPE, FW-AU-SAMP. |
| editor 0.6.0 | 2026-09-05 | **Browser-simulatie: DX7, FM-VCO, Snaarbank.** (1) **DX7 (`tp_mmb_dx7`) in de simulator** met exact de msfa-kern van de Teensy: `tools/dx7-wasm` bouwt `dx7.wasm` (wasi-sdk), met daarnaast een regel-voor-regel JS-port (`dx7-core.js`) als fallback — sample-exact getest tegen de native kern (max verschil 1,5e-8, SNR 148 dB). AudioWorklet met 16-stemmige allocator, de 8 factory-ROMs (`roms.bin`), engine-node `dx7` die élke note-on/off krijgt. (2) **FM-VCO** in de simulator (`FmVco`-runtime, exponentiële FM via `osc.detune`, `fm_amt` in octaven zoals `AudioSynthWaveformModulated`) + FM-testpatch/-preset; een audio-kabel naar een VCO-ingang kwam in de engine voorheen nergens aan. (3) **Snaarbank** (`editor/public/snaarbank-worklet.html`): draagbare Elements-demo zonder Teensy — Karplus-Strong én een port van Elements' modale resonator (stiffness-LUT, q-formule, positie-cosinus, stereo-LFO), bow via banded waveguides + BowTable, particle-mallet, tape-echo, Web MIDI in/uit (Roto-feedback, dezelfde CC-map als app-elements), aftertouch-modulatie. Tag `editor/cortex/v0.6.0`. |
| iter-5.16 | 2026-05-31 | **Cel-expansie (ED-CG-2) + AHDSR-reset + legato-grijzen.** (1) `polyExpand.ts` flattent nu óók poly-groepen waarvan de leden *cellen* zijn (`kind:'cell'` op een `role:'multi'`-module): elk kabeleind wordt via `resolve()` herkend als `global`/`module`/`cell`/`follower`, en een master-celkabel waaiert uit naar de genummerde celpoorten (`voct_1..voct_N`, `out_1..out_N`) via `cellPortInfo` + `buildCellGroupMap`. Alle combinaties (global→cel, cel→global genummerd/sum, cel↔cel, cel↔module-groep) werken end-to-end naar de firmware. (2) **Visueel:** master-celpoorten renderen als vierkante poly-jacks met groep-kleur-ring, en de multi-module krijgt een `⊞ ×N cellen`-badge (`cellPolyMap` in `PatcherGraphPanel`). (3) AHDSR `Reset`-toggle op `mmbAhdsr()`; de filter-env in de poly-seed staat op `retrig:true` (consistente wah). (4) MIDI-IN `legato`-control wordt grijs zodra `voiceCount>1` (`MIDIIN_POLY_DISABLED`), spiegelbeeld van `steal` dat grijs wordt bij mono. Firmware-kant in fw 0.5.10. |
| iter-5.15 | 2026-05-31 | **MIDI-in/poly-kabel UI-fixes + rack-presets.** (1) Poly-bus-kabels: zelfde dikte als mono-kabels, met een dunne witte streep *in de lengte* (centre-stripe in `BendableEdge`, `data.poly`) i.p.v. een stippellijn — leest als een speciaal kabeltype. (2) `KnobControl.step` toegevoegd: knoppen met `step:1` (Ch, CC1#, CC2#, Bend) klikken naar gehele getallen, zowel bij slepen als in het Properties-paneel (geen `68,35…` meer). (3) MIDI-IN verbreed 12→14 HP en heringedeeld: CC1#/CC2# hebben nu elk een LED-display dat het gekozen CC-nummer toont; de 7 uitgangen staan in twee groepen (NOTE links: pitch/gate/vel · MOD rechts: mod/bend/cc1/cc2) binnen de paneelmarges i.p.v. over de rand. Bestaande patches houden hun oude MIDI-IN-visual tot ze opnieuw geseed worden. (4) CellGroup-box tekent nu rond de *volledige* cel-glyphs (`computeCellBoxes` rekent per-glyph extents met `JACK_R`/`KNOB_R` i.p.v. alleen centers), zodat de box niet meer binnen de jacks/knoppen valt. (5) MIDI-IN toont een **Voices**-LED-display (`bindTo:'voiceCount'`); bij mono (`voiceCount≤1`) wordt `steal` grijs/inactief gemaakt (`disabledControlIds` in `ModulePanel`). (6) Rack-inspector toont per module klikbare **Poorten**- en **Controls**-lijsten met inline detail (signaal, richting, CV-formaat, event-kind, celgroep, bereik / knob-stap, switch-posities, display-binding). (7) Patcher-poorten: per-poort vierkante poly-handle wanneer de poort echt poly is (`eventKind:'voice'` + `voiceCount>1`), anders rond. (8) `Port.cvFormat` (`analog`/`dcv12`/`dcv16`) toegevoegd met `CV_FORMAT_LABEL`; getoond in de rack-inspector en als tooltip-suffix in de patcher. (9) **Rack-presets**: nieuw preset-type (`RackPresetData` + `saveRackPreset`/`addRackToProject`) dat één rack incl. modules en voice-groups bewaart (zonder patches); eigen tab in `PresetsModal` met opslaan/laden/hernoemen/verwijderen. Laden voegt het rack met verse module-id's toe. (10) **VCO tune-ingang** (pitch-bend optie 2): `VcoModule` krijgt een aparte `tune`-CV-input die bij de hoofd-`voct` wordt opgeteld vóór de Hz-conversie (`recomputeHz`, `voct_`/`tune_` apart) zodat pitch-bend de noot-V/Oct niet overschrijft; editor-VCO heeft een `tune`-poort; de poly-test-patch bedraadt MIDI-IN `cv_bend` → VCO `tune`. *Firmware-versiebump volgt bij de eerstvolgende Teensy-build (host-core-tests raken `VcoModule` niet).* |
| iter-5.14 | 2026-05-31 | **CellGroups editor-rendering (ED-CG-1, deels)** — `ModulePanel` tekent nu per cel van een `role:'multi'`-module een gestippelde, gekleurde box met een `cel/N`-label (`computeCellBoxes`, afgeleid van `cellGroups`); niet-multi modules renderen ongewijzigd. Tweede voorbeeldmodule `mmbQuadMixerShared` (12 HP): 4 mix-cellen met elk een eigen audio-in + PAN-knop (per-cel control) maar één gedeelde VOLUME (shared control) → stereo-out. Demonstreert het per-cel-controls-geval naast de shared-controls quad-VCO. Nog open: cel-expansie in `polyExpand`, sim-routing en firmware-kant. |
| iter-5.13 | 2026-05-31 | **MIDI-in modulatie-outputs (ED-MI-4)** — module verbreed naar 12 HP met een NOTE-sectie (pitch/gate/vel, per stem) en een MOD-sectie (Mod = mod-wheel, Bend = pitch-bend in V/Oct, CC1/CC2 = vrij kiesbare CC's). Nieuwe controls `cc1Num`/`cc2Num` (CC-pickers, defaults 74/71) en `bendRange` (halve tonen). Firmware-kant in fw 0.5.9. De sim negeert de mod-poorten (geen mod-bron in de test-sequence). |
| iter-5.12 | 2026-05-31 | **MIDI-in opgeschoond (ED-MI-1/3)** — de dubbelzinnige `mode`-switch (`mono/legato/last`, met index 1 stiekem als "poly") vervangen door drie heldere controls: `priority` (last/low/high), `steal` (old/low/hi) en `legato` (off/on). Voicing volgt nu automatisch uit `voiceCount`; het `mode`-overload in `seedPolyVoicePatch` is weg. `steal` mapt 1-op-1 op firmware `StealStrategy` en gaat mee in de config-push (zie fw 0.5.8). Sim negeert deze controls (geen regressie). |
| iter-5.11 | 2026-05-31 | **Poly-UX (B3/B4/B5)** — Rack-rechtsklik "Maak poly-voicegroup ×N…" (dupliceert module N-1× in lagere rijen + bundelt tot PolyGroup); ingeklapte poly-weergave in Rack (master toont `label ×N`, followers verborgen, badge/context-menu om in/uit te klappen); Patcher poly- vs single-poort indicatie (poly-poort = klein vierkant + dunne groep-gekleurde ring). Poly-kabels/poorten/labels verfijnd: dunner (stroke 3.2 i.p.v. 5-7), kleinere labels (fontSize 9). Patcher-**Compact**-knop verwijderd (muteerde het rack — verwarrend); layout-compactie nu alleen in het Rack-scherm. |
| iter-5.10 | jun 2026 | **Presets** — patch- en module-presets (localStorage + JSON export/import), factory-presets, `PresetsModal`. |
| iter-5.9 | 2026-06-12 | SEQ Run 3-stand, MIDI-passthrough, selectie-fix, Length-stepper. |
| iter-5.8 | 2026-06-04 | Kabel-polish, properties-paneel (C1), rack-keyboardnav, SEQ-routing/trig (B1/B2/B3). |
| iter-5.7 | 2026 | Multi-bend kabels, undo/redo, SEQ-16 UI-polish. |
| iter-5.6 | 2026 | Bugfixes na 5.5. |
| iter-5.5 | 2026 | Effects (Noise/Phaser/Echo), 16-step SEQ (B4), step-LED's (B5), edge-buiger (A2), rack-drag (A1), live params (A5). |
| iter-5.2 | 2025 | Patcher UX, sequencer-stop, MIDI-In breakout. |
| iter-5.1 | 2026 | Patcher/Sim UX-feedback. |
| iter-5 | 2026 | Connection-following AudioEngine + standaard MMB-modules + Test-patch. |
| v0.3 iter-4 | 2026-05 | Audio-engine + MIDI-bronnen + duidelijker in/out. |
| v0.3 iter-3 | 2026-05 | Multi-rack patches, slider-bug, kabelvorm. |
| v0.3 iter-2 | 2026-05 | Internal-rack UI + CV-range editor. |
| v0.4 | 2026-05-19 | Drie-laags model (Category/Type/Module) + Rack + SVG-panelen. |
| v0.3 | 2026-05-19 | Categorieën uitbreidbaar, interne modules, sequencer-in-brain, simulatie-strategie. |
| v0.3 | 2026-05-18 | JSON export/import + project-metadata. |
| v0.2 | 2026-05-18 | Graph view, cable-types, MVC param-widget. |
| v0.1 | 2026-05-18 | Skeleton. |

---

## Hardware (onderzoek & beslissingen)

- **MIDI IN/OUT** — discreet ontwerp (6N138 opto, 2N3904 driver) vervangt de
  SparkFun-breakout. Schema `Images/schematics/midi-standalone.kicad_sch`. BOM bekend.
- **Brain-MCU** — ESP32-S3 **N32R16V** gekozen boven N16R8 (32 MB flash, 16 MB
  OPI-PSRAM, ~2× bandbreedte) voor de poly-synth CV-matrix.
- **Poly CV-out** — DAC8568 (16-bit, 8-kanaals, SPI) in evaluatie.
