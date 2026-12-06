# Productvideo Cortex: wat er al gemaakt is

Stand: 30 november 2026. Gemaakt op 1 oktober 2026 in de Imprint-repo
(`D:\Git\Web\Imprint-engine`), naar aanleiding van de website-actualisatie
([imprint-website-actualisatie-2026-09.md](imprint-website-actualisatie-2026-09.md)).
Sindsdien is er niets meer aan veranderd.

## Doel

Mark wil laten zien hoe een MusicBrain-hardware-unit er uiteindelijk uitziet:
busboard, insteekkaarten, panelfronten (jack8 enz.) en frontpaneel die
langzaam in elkaar worden gestoken, met MusicBrain-muziek eronder. De unit past
in een Eurorack-kast of staat op zichzelf.

Er zijn twee routes gebouwd. Beide gebruiken dezelfde choreografie.

| Route | Wat | Status |
|---|---|---|
| **B: interactief op de site** | De unit zet zichzelf in 3D in elkaar op https://musicbrain.nl/cortex. Bezoekers kunnen afspelen, pauzeren, door de tijdlijn schuiven en rondkijken. | **Live** sinds 1 oktober 2026 |
| **A: mp4-video** | Een Blender-render van dezelfde scène, met de muziek eronder gemengd door ffmpeg. | Script klaar, preview gerenderd. **De definitieve render wacht op de muziek.** |

## Gemeenschappelijke bron

- **De choreografie** staat als widget-config op de pagina `cortex` van de site.
  Lokaal staat die in `sites/musicbrain/content/pages/cortex.json`, live via
  `GET https://musicbrain.nl/api/content/pages/cortex`.
- **Per onderdeel** staan erin: board-spec, eindpositie in mm, oriëntatie,
  waar het vandaan komt en wanneer het beweegt. De coördinaten volgen
  [mechanics/MusicBrainAssembly.FCMacro](mechanics/MusicBrainAssembly.FCMacro):
  x naar rechts, y diepte vanaf de paneelvoorkant, z omhoog.
- **De 3D-modellen** zijn de eigen KiCad-GLB's van de borden, dezelfde als
  achter de "3D"-tab op de site. Ze komen uit de board-specs
  (`assets.model3d`).
- **Het frontpaneel** wordt geëxtrudeerd uit
  [mechanics/frontpanel-v3.svg](mechanics/frontpanel-v3.svg), gaten
  inbegrepen. Display, MIDI-DIN, USB-C, drukknoppen, knoppen en audiobussen
  worden uit dezelfde tekening opgebouwd. Daarvoor zijn geen KiCad-modellen.

Inhoud van de scène, in 24 seconden opbouw plus 8 seconden stilstand:

1. Busboard v3.1 met de Teensy 4.1.
2. Zes kaarten in de slots 1–6: ADC8, GateIn8, Pot-Riser, I2C-Riser, DAC8, Gate8.
3. Zes fronten: jack8 viermaal, pot8front en enc5front.
4. Het frontpaneel van 48 HP met de accessoires.
5. De Eurorack-rails.

## Paneelbesluit (1 oktober 2026)

Tijdens het bouwen bleek dat de busboard en het paneelconcept v1 niet op
elkaar passen. Op het busboard zitten de slots in het midden, gemeten op
48,3 + 20,32·i mm vanaf de bordrand. Paneelconcept v1 zette de kolommen rechts
(84–184 mm), met jack/pot-rijen op 12,6 mm. De echte borden hebben rijen op
13,75 mm.

Mark koos voor een paneel van **48 HP dat breder is dan de print**. Het
busboard is niet opnieuw ontworpen.

- Het busboard begint op x = 35,7 en de kolommen staan precies boven de slots.
- De console met display, MIDI en USB-C-host staat links, zonder print erachter.
- De codec-audio (IN 6 + TUNE, OUT 8) staat rechts op het hoofdpaneel. Het
  losse audiofront van 8 HP vervalt daardoor.

Vastgelegd in [mechanics/MusicBrainAssembly.md](mechanics/MusicBrainAssembly.md),
commit `6f7ea2f`. Als alternatief is
[mechanics/frontpanel-sketch-40hp-portrait.svg](mechanics/frontpanel-sketch-40hp-portrait.svg)
bewaard: 40 HP met een staand display.

## Route B: de widget op de site (Imprint)

- **Widget:** `assembly` in `sites/musicbrain/src/widgets/registry.ts`. Het
  client-eiland is `sites/musicbrain/src/components/assembly-scene.tsx`,
  gebouwd op three.js.
- **Afspelen:** na de opbouw blijft de unit 8 seconden staan (`hold`). Alleen
  de camera draait door. Daarna gaat de unit in 1,5 seconde weer uit elkaar en
  begint de lus opnieuw.
- **Muziek:** het veld `audio` is er, maar nog leeg. Het geluid start alleen
  als de bezoeker op Play klikt.
- **Documentatie:** voor redacteuren in `docs/handleiding.md`, technisch in
  `docs/architecture.md` §3.

## Route A: de Blender-render (Imprint)

- **Script:** `scripts/assembly-render/render_assembly.py`, met een README
  ernaast. Het leest dezelfde page-config, haalt GLB's en paneel-SVG van de
  site en past dezelfde plaatsingsregels toe. Frames worden als PNG gerenderd
  (Eevee); ffmpeg maakt er een mp4 van en mengt de muziek eronder. De muziek
  krijgt een fade-in van 1 s en een fade-out over de laatste 2 s.
- **Gereedschap op Marks desktop:**
  - Blender 5.2: `C:\Program Files\Blender Foundation\Blender 5.2\`
  - FreeCAD 1.1.4: `%LOCALAPPDATA%\Programs\FreeCAD 1.1\`
  - ffmpeg
- **Preview** (`out/assembly-preview.mp4` in de Imprint-repo):
  - 1280×720, 30 fps, 32 s, zonder geluid
  - de bijbehorende `.blend` staat ernaast
- **Definitieve render,** zodra de muziek er is:

  ```
  "C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" -b -P scripts/assembly-render/render_assembly.py -- --quality final --audio "<pad naar take.wav>" --out out/cortex-assembly
  ```

  Dat levert 1080p met 64 samples op, in ongeveer 15–20 minuten. Met `--hold`
  verander je de stilstand aan het eind.
- **Timing voor de muziek:**
  - 0–24 s: opbouw
  - ~20,6–23 s: het paneel klikt erop
  - 22,5–24 s: de rails
  - 24–32 s: de complete unit, alleen de camera draait

## Nog open

**Aan de MusicBrain-kant:**

- **Muziek:** Mark speelt een stuk filmmuziek in. Daarna volgen de definitieve
  render, de video op de site (`video`-widget onder de animatie op `/cortex`)
  en eventueel YouTube.
- **Pot8-Front en Enc5-Front:** de KiCad-modellen hebben geen as of knop. Op
  het paneel zie je nu nep-knoppen uit de paneeltekening. Een 3D-model met as
  aan de footprints hangen en opnieuw publiceren lost dat op; de site hoeft
  niets te doen.
  Tussenoplossing (proef, 6 december 2026): in de Imprint-repo bouwt
  `scripts/assembly-render/panel-forma.mjs` met Forma (npm `forma-3d`) het
  hele frontpaneel uit dezelfde paneel-SVG als één GLB. Pots en encoders
  krijgen daarin een as en een knop met afgeronde rand en wijzer. Uitleg in de
  README in die map. Widget en Blender-render gebruiken dat model nog niet;
  dat staat als open punt in de backlog van Imprint.
- **Enc5-encoders:** in het GLB staan ze op −33, +21 en +43,6 mm vanaf het
  bordmidden. Dat is niet de steek van 17,6 mm uit de paneeltekening. Leg dit
  tegen de echte PCB.
- **FreeCAD-macro:** `MusicBrainAssembly.FCMacro` moet naar het paneelbesluit:
  `main_hp=48`, busboard-offset 35,7, kolommen op de slots en het audiofront
  weg. Ook het fontpad (`FONT_FILE`) is nog een macOS-pad.
- **Busboard-spec v3.1:** de tekst verwijst naar `audio-aanlanding-v3.svg`.
  Dat bestand is niet als asset meegepubliceerd en geeft op de site een 404.
  Neem het mee bij de volgende `publish_board.py`.

**Aan de Imprint-kant:**

- **Diepte van de kaarten:** de kaartpinnen eindigen ongeveer 3 mm vóór de
  busboard-sockets. Dat is één getal in de choreografie (`at`-diepte, nu 37,1)
  en kan in de studio worden bijgesteld.
