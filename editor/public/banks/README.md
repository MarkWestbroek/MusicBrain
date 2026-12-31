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
