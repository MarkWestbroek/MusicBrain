# Samplebanken (`.mmbs`)

Wat hier staat laadt de simulator rechtstreeks (**🎹 Multisample → ⤒ .mmbs**),
en gaat op de Teensy naar `/mmb/banks/NN.mmbs` op de SD-kaart — de `bank`-
control van de sampler kiest `NN`. Formaat: `firmware/lib/mmb-dsp/mmb_dsp/sample_bank.h`.

## In git

| Bank | Bron |
|---|---|
| `elements.mmbs` | eigen opname van de Elements-module; de **Testbank**-knop in de import haalt deze op |
| `church-organ.mmbs` | eigen synthetische testbank (4 samples) |
| `handdrum *.mmbs`, `small bells *.mmbs` | eigen opnames (Tomek's handpan, klankschalen), geïmporteerd uit `../sample-originals/` |
| `gu-*.mmbs` | 24 presets uit **GeneralUser GS 2.0.3** van S. Christian Collins |

GeneralUser GS is vrij te gebruiken en de licentie staat afgeleide banken toe
met naamsvermelding — vandaar dat deze wél in de repo mogen. Opnieuw maken:

```sh
curl -O https://raw.githubusercontent.com/mrbumpy409/GeneralUser-GS/main/GeneralUser-GS.sf2
node tools/mmb-wasm/sf2-to-mmbs.mjs GeneralUser-GS.sf2                     # de 287 presets
node tools/mmb-wasm/sf2-to-mmbs.mjs GeneralUser-GS.sf2 11 gu-vibraphone.mmbs --vel-track=24
```

De `--vel-track` per bank loopt van 10 dB (orgel, pads: daar valt de zachte
aanslag anders weg) tot 24 dB (aangeslagen instrumenten). Alle 24 blijven
binnen de firmware-limiet van 64 sloten en 256 zones, samen 14,3 MB.

`gu-flute`, `gu-recorder` en `gu-strings` (2026-10-02, `--vel-track=10`) zijn
erbij gekomen voor de **Tape strip** (`tp_mmb_tapestrip`): met `gu-choir` zijn
dat de drie klassieke Mellotron-banden (fluit, strijkers, koor) plus de
blokfluit. Het intro van Strawberry Fields Forever is de fluit-tape van de
Mellotron MkII: echte dwarsfluiten, door de band blokfluitachtig. Alle zones
in deze banken lussen tot note-off; de Tape strip maakt daar bandjes van
Length seconden van.

## Drumstel (bank 31)

`muldjord-kit.mmbs` is een akoestisch drumstel op de General MIDI-noten, met
aanslaglagen, afwisselende samples (round-robin) en een afkapgroep voor de
hihat (fw 0.5.134). De samples zijn de **MuldjordKit** van Lars Muldjord
(www.muldjord.com, DrumGizmo), in de stereomix die roberto@zenvoid.org voor
FreePats maakte; licentie **Creative Commons Attribution 4.0**. De bank is een
afgeleid werk onder dezelfde licentie: noem de makers als je hem doorgeeft.

Hij is 40 MB en staat daarom niet in git maar in de release (`banks.json`).
Opnieuw maken (ffmpeg op het pad):

```sh
# MuldjordKit-SFZ+FLAC van https://freepats.zenvoid.org/Percussion/acoustic-drum-kit.html uitpakken, dan:
node tools/mmb-wasm/muldjord-to-mmbs.mjs "<map>/MuldjordKit SFZ+FLAC-20201018"
node editor/scripts/bank-index.mjs
```

De patch "🥁 Drumstel (MuldjordKit)" (menu Poly) gebruikt deze bank.

## Elektronisch drumstel (bank 32)

`cr8000-kit.mmbs` zijn de veertien stemmen van onze eigen CR-8000-module op
de General MIDI-noten: elke stem los aangeslagen, één keer zonder en één keer
met accent (de accentlaag speelt vanaf velocity 96). De hihats delen een
afkapgroep. Geen samples van derden; de bank is 2 MB en staat in git.

```sh
node tools/mmb-wasm/cr8000-to-mmbs.mjs
node editor/scripts/bank-index.mjs
```

De patch "🥁 Elektronisch drumstel (CR-8000)" (menu Poly) gebruikt deze bank.

## CR-78 en VL-1 (banken 35 en 36)

`cr78-kit.mmbs` en `vl1-kit.mmbs` zijn de klanken van onze eigen CR-78- en
VL-RHYTHM-module op de General MIDI-noten, net als bank 32 gerenderd uit de
wasm. De CR-78 heeft een zachte en een accentlaag (vanaf velocity 96); de
VL-1 heeft één laag. Geen samples van derden; beide staan in git.

```sh
node tools/mmb-wasm/drumbox-to-mmbs.mjs
node editor/scripts/bank-index.mjs
```

De patches "🥁 Drumstel CR-78" en "🥁 Drumstel VL-1" (menu Poly) gebruiken ze.

## Funkgitaar en basgitaar (banken 37 en 38)

`funk-guitar.mmbs` (18 MB) en `bass-guitar.mmbs` (20 MB) komen uit twee vrije
samplesets van Karoryfer Samples, beide CC0:

| Bank | Bron | Wat eruit gebruikt is |
|---|---|---|
| 37 funkgitaar | [Black And Green Guitars](https://github.com/sfzinstruments/karoryfer.black-and-green-guitars), de groene Gretsch | `Samples/green/stac` (rr1 tot rr3) en `Samples/green/ord` (mf rr1, f rr1 en rr2), elke tweede halve toon van e3 tot d7 |
| 38 basgitaar | [Black And Blue Basses](https://github.com/sfzinstruments/karoryfer.black-and-blue-basses), de zwarte bas | `Samples/darkblack/reg` (mp en f, rr1 en rr2) en `Samples/darkblack/ghost` (f, rr1 en rr2), elke kleine terts van b1 tot d5 |

De bestandsnamen van Karoryfer tellen het octaaf zo dat e3 = MIDI 40. Zet de
losse wav-bestanden in `<bronmap>/green` en `<bronmap>/bass` en bouw:

```sh
node tools/mmb-wasm/guitar-to-mmbs.mjs <bronmap>
node editor/scripts/bank-index.mjs
```

De speelwijze hangt aan de aanslag. Gitaar: tot velocity 39 de dode tik (uit
de staccato-opname gemaakt: alleen de inzet), 40 tot 89 staccato, vanaf 90
doorklinkend (twee lagen); de doorklinkende noot dempt af bij loslaten. Bas:
tot 35 een dode noot, 36 tot 95 en vanaf 96 geplukt. Waar een laag twee
opnames heeft wisselen die af. De opnames staan niet precies op 440 Hz en een
hard geplukte snaar begint tot 20 cent te hoog; het script meet per noot en per
laag de afwijking in de eerste halve seconde en zet die als `tuneCents` in de
zone. De banken zijn te groot voor git en staan als
bijlage bij de GitHub-release `banks`.

De patches "🎸 Funkgitaar" (met STRUM) en "🎸 Basgitaar" (menu Poly) gebruiken ze.

## Blazers (banken 39 tot 42)

`trumpet.mmbs` (12 MB), `alto-sax.mmbs` (21 MB), `trombone.mmbs` (17 MB) en
`horn-section.mmbs` (20 MB, stereo) komen uit twee vrije samplesets, beide CC0:

| Bank | Bron | Wat eruit gebruikt is |
|---|---|---|
| 39 trompet | [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE) (Versilian Studios) | `Brass/Trumpet/sus` (v1 en v3) en `Brass/Trumpet/stac` (v2 en v3, rr1 en rr2) |
| 40 altsax | [Weresax](https://github.com/sfzinstruments/karoryfer.weresax) (Karoryfer Samples) | `Samples/alto`, de condensatormicrofoon: p (rr1) en f (rr1 en rr2), elke tweede halve toon van db2 tot g4 |
| 41 trombone | VSCO 2 Community Edition | `Brass/Tenor Trombone/sus` (v1 tot v3) en `/stac` (v3 en v4, rr1 en rr2), `Brass/OldTrombone/Fall` |
| 42 sectie | de drie hierboven | per kleine terts gemengd: trompet en sax op de noot, trombone een octaaf lager |

VSCO telt de octaven zo dat C3 = MIDI 60, Weresax zo dat db2 = MIDI 49. Zet de
losse wav-bestanden in `<bronmap>/trumpet`, `<bronmap>/trombone` en
`<bronmap>/sax` (in de VSCO-namen `#` vervangen door `s`: `As3` voor `A#3`) en
bouw:

```sh
node tools/mmb-wasm/winds-to-mmbs.mjs <bronmap>
node editor/scripts/bank-index.mjs
```

De speelwijze hangt aan de aanslag: tot velocity 103 een aangehouden noot
(hooguit vijf seconden, loslaten dempt af) in de sterktes van de opname, vanaf
104 een korte stoot die uitspeelt, met twee opnames die afwisselen. De altsax
heeft geen staccato-opnames; de stoot is daar de inzet van de harde noot
(0,25 s). De trombone heeft falls op de toetsen 79 tot 101, drie octaven boven
de noot waar de fall op begint; de octaven in de bestandsnamen van de falls
kloppen niet overal, de noten in het script zijn gemeten. Per opnamepunt en per
laag meet het script de afwijking van 440 Hz in de eerste halve seconde en zet
die als `tuneCents` in de zone.

De sectiebank is vooraf gemengd (trompet iets links, trombone iets rechts, sax
en trombone 5 en 9 ms na de trompet), zodat één sampler de hele sectie speelt.
De banken zijn te groot voor git en staan als bijlage bij de GitHub-release
`banks`.

De patches "🎺 Blazerssectie", "🎺 Trompet", "🎷 Altsax" en "🎺 Trombone" (menu
Poly) gebruiken ze.

## Houtblazers, hoorn en tuba (banken 43 tot 48)

Alle zes uit [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE)
(Versilian Studios, CC0), gemaakt met `tools/mmb-wasm/woodwinds-to-mmbs.mjs`:

| Bank | Bestand | Noten opgenomen | Wat eruit gebruikt is |
|---|---|---|---|
| 43 fluit | `flute.mmbs` (10 MB) | 60–96 | `Woodwinds/Flute/susNV` (v1; C3 en E3 v3), `susvib`, `stac` (v2 en v3) |
| 44 klarinet | `clarinet.mmbs` (16 MB) | 50–89 | `Woodwinds/Clarinet/susLong` (v1 tot v3), `stac` (v2 en v3) |
| 45 hobo | `oboe.mmbs` (10 MB) | 58–89 | `Woodwinds/Oboe/Sus` (v1), `Vib` (v3), `Stacc` (v1 en v2) |
| 46 fagot | `bassoon.mmbs` (13 MB) | 34–75 | `Woodwinds/Bassoon/sus` en `stac` (v1 en v2) |
| 47 hoorn | `french-horn.mmbs` (15 MB) | 33–77 | `Brass/F Horn/sus` (v1 tot v4), `stac` (v1 tot v3) |
| 48 tuba | `tuba.mmbs` (11 MB) | 29–62 | `Brass/Tuba/sus` (v2 en v3), `stac` (v1 en v2, drie of vier opnames) |

Zet de submappen in `<bronmap>/flute`, `clarinet`, `oboe`, `bassoon`, `horn` en
`tuba` (`#` in de namen vervangen door `s`) en bouw:

```sh
node tools/mmb-wasm/woodwinds-to-mmbs.mjs <bronmap>   # --only flute,horn voor een deel
node editor/scripts/bank-index.mjs
```

De speelwijze is die van de banken 39 tot 41: tot velocity 103 een aangehouden
noot, vanaf 104 een stoot. Bij fluit en hobo is zacht zonder en hard met
vibrato. Bijzonderheden van de bron:

- Niet elke noot is in elke sterkte opgenomen; dan staat in die laag de
  sterkte ernaast. De hoorn heeft op D5 en F5 maar één sterkte.
- Tussen C4 (60) en D5 (74) is de hoorn alleen gedempt opgenomen; daar reikt
  een open opname tot zeven halve tonen.
- De aangehouden hoorn op noot 43 begint in elke sterkte ruim een halve toon te
  laag en is weggelaten.
- De klarinetopname die `Fs5` heet klinkt als F5 (noot 89) en staat daar.
- Onder A4 (69) heeft de fluit geen staccato: de stoot is daar de inzet van een
  aangehouden noot.

Gestemd wordt op 0,6 tot 1,6 s na de inzet (stoten op de eerste halve seconde, elke opname apart),
en onder de halve grondtoon zit een hoogdoorlaat tegen kamergerommel. De banken
staan bij de GitHub-release `banks`. De patches "🎶 Fluit", "🎶 Klarinet",
"🎶 Hobo", "🎶 Fagot", "📯 Hoorn" en "📯 Tuba" (menu Poly) gebruiken ze.

## Strijkers en klavecimbel (banken 49 tot 55)

De strijkers komen uit [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE),
het klavecimbel uit [VCSL](https://github.com/sgossner/VCSL); allebei van
Versilian Studios, CC0. Gemaakt met `tools/mmb-wasm/strings-to-mmbs.mjs`:

| Bank | Bestand | Noten opgenomen | Wat eruit gebruikt is |
|---|---|---|---|
| 49 violen | `violins.mmbs` (13 MB) | 55–86 | `Strings/Violin Section/susVib`, `Spic` |
| 50 altviolen | `violas.mmbs` (13 MB) | 48–86 | `Strings/Viola Section/susvib`, `spic` |
| 51 celli | `celli.mmbs` (15 MB) | 36–77 | `Strings/Cello Section/susvib`, `spic` |
| 52 contrabas | `double-bass.mmbs` (17 MB) | 28–59 | `Strings/Solo Contrabass/SusVib` (E1 uit `SusNV`), `Spic` |
| 53 strijkersgroep | `string-section.mmbs` (32 MB, stereo) | 29–89 | de vier hierboven, per grote terts gemengd |
| 54 soloviool | `solo-violin.mmbs` (18 MB) | 55–96 | `Strings/Solo Violin/Arco Vib`, `spic` |
| 55 klavecimbel | `harpsichord.mmbs` (23 MB) | 30–84 | `Harpsichord, Flemish/Sustains/Low` en `High` |

Zet de submappen in `<bronmap>` zoals bovenin het script staat (`#` in de namen
vervangen door `s`) en bouw:

```sh
node tools/mmb-wasm/strings-to-mmbs.mjs <bronmap>   # --only violins,celli voor een deel
node editor/scripts/bank-index.mjs
```

- **Aanslag** (strijkers): tot velocity 69 zacht gestreken, tot 103 hard, vanaf
  104 een korte streek met twee opnames die afwisselen (vanaf 116 de harde).
- **Lus**: een gestreken noot klinkt door tot je loslaat. De overgang is 0,6 s
  bij een groep en 0,12 s bij de soloviool en de contrabas.
- **Afgevlakt**: langzaam op- en afzwellen in de opname is grotendeels
  weggeregeld, anders golft de lus. De zachte opnames zwellen in één tot drie
  seconden aan; de sample begint pas op een derde van de sterkte.
- **Stemming**: gestreken noten op 0,6 tot 3,6 s na de inzet, korte streken op
  hun boventonen, elke opname apart.
- **Namen**: de aangehouden soloviool heet in de bron een octaaf te hoog
  (`G4` klinkt als noot 55).
- **Klavecimbel**: tot velocity 103 het achtvoetsregister, vanaf 104 met het
  viervoets erbij. De loslaatgeluiden van de bron zitten er niet in, want de
  sampler speelt niets af bij loslaten.

De banken staan bij de GitHub-release `banks`. De patches "🎻 Strijkersgroep",
"🎻 Violen", "🎻 Altviolen", "🎻 Celli", "🎻 Contrabas (gestreken)", "🎻 Soloviool"
en "🎹 Klavecimbel" (menu Poly) gebruiken ze.

## Wereldpercussie (banken 33 en 34)

`world-percussion.mmbs` (bank 33) is Latijnse en kleine percussie op de
General MIDI-noten; `world-handdrums.mmbs` (bank 34) zijn handtrommels:
darbuka, lijsttrommels, cajon, bobobo, spleettrommel en tabla. Met
aanslaglagen en afwisselende opnames waar de bron die heeft. De notenlijst
staat in het omzetscript en in de beschrijving van de patches
"🪘 Wereldpercussie" en "🪘 Handtrommels" (menu Poly).

De samples komen uit vier sets die alle onder **CC0** staan (geen
naamsvermelding verplicht; we noemen ze toch):

| Map | Bron |
|---|---|
| `vcsl/` | Versilian Community Sample Library, Versilian Studios: <https://github.com/sgossner/VCSL> |
| `gogodze/` | Gogodze Phu Vol I, Karoryfer Lecolds: <https://github.com/sfzinstruments/karoryfer.gogodze-phu-vol-i> |
| `freepats/` | World Percussion 2020-09-05, FreePats (Xavimart, Gonzalo, Roberto): <https://freepats.zenvoid.org/Percussion/world-and-rare-percussion.html> |
| `sonicpi/` | de `tabla_*.flac` uit Sonic Pi (`etc/samples`), van Freesound: <https://github.com/sonic-pi-net/sonic-pi> |

Ze zijn 19 en 33 MB en staan daarom niet in git maar in de release
(`banks.json`). Opnieuw maken (ffmpeg op het pad), met de vier sets in de
submappen hierboven:

```sh
node tools/mmb-wasm/world-to-mmbs.mjs <bronmap>
node editor/scripts/bank-index.mjs
```

## Niet in git

Grote of niet-herverdeelbare banken blijven buiten git; `.gitignore` laat alleen de
bovenstaande door. Grote banken die wél herverdeeld mogen worden, hangen als
bijlage aan de GitHub-release `banks` en staan in `editor/banks.json`:
`npm run banks` haalt ze hierheen, `npm run banks:publish -- <bestand>` voegt er
een toe (zie `doc/editor-deploy.md`). Zo staat de YDP-vleugel (FreePats, CC0) er niet in: 118 MB
is meer dan GitHub per bestand toestaat. Terughalen:

```sh
# YDP Grand Piano, bv. via FreePats; daarna:
node tools/mmb-wasm/sf2-to-mmbs.mjs ydp-grand.sf2 0 ydp-grand-2laags.mmbs --vel-layers=2
```
