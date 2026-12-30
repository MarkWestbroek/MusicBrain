# Bounce: een patch en noten naar wav, zonder browser

`bounce.mts` rendert een patch met een MIDI-bestand naar een stereo wav. Het
rekent zo snel als de processor gaat (gemeten: 12 tot 100 keer realtime) en
geeft bij dezelfde invoer altijd dezelfde uitvoer.

Het klinkt als de simulator van de editor, omdat het dezelfde onderdelen
gebruikt: de wasm-modules uit `editor/public/wasm`, de worklet-code
`mmb-worklet.js` zelf, de graaf-uitvouwer `sim/simGraph.ts`, de bankparser, de
CMI-tabellen en de weg waarlangs de editor een pool-patch binnenhaalt. Alleen
het doorgeven van signalen is nagebouwd uit `sim/AudioEngine.ts`: kabels
optellen, één render-quantum vertraging op elke kabel tussen twee modules, de
mixers, OUT en het mastervolume van 0,7.

## Gebruik

Vanuit de repo-root:

```powershell
node tools/mmb-mcp/node_modules/tsx/dist/cli.mjs tools/mmb-wasm/bounce.mts `
  --patch synthex-8 --midi in.mid --out uit.wav
```

| Optie | Betekenis |
|---|---|
| `--patch` | Slug uit de pool op musicbrain.nl, pad naar een json (export, pool-bestand of de `patch.json` van een take), url, of `catalog:<label>` voor een voorbeeld uit de catalogus |
| `--midi` | Een .mid, type 0 of 1. Alle kanalen gaan naar MIDI-In, net als in de editor. Programmawissels tellen niet mee. |
| `--auto` | De knopbewegingen van een take (`.auto.json`). Weggelaten: het bestand met dezelfde naam naast de .mid, als dat er is. `--auto none` laat ze weg. |
| `--out` | De wav die geschreven wordt |
| `--sr` | Samplerate, standaard 48000. De modules rekenen op 44100; op 44100 wordt er niets omgerekend. |
| `--tail` | Seconden uitklank na de laatste noot, standaard 3 |
| `--seconds` | Vaste lengte in plaats van laatste noot plus uitklank |
| `--set` | Een knop overschrijven: `module.control=waarde`. Module is een id, een type (`dx7` of `tp_mmb_dx7`) of een naam. Mag vaker. Voorbeeld: `--set sampler.bank=27` |
| `--bank` | Een bankbestand uit `editor/public/banks` in plaats van wat de patch vraagt |
| `--lyric` | Een lyricbank van ZANG (`.mmbl`): `--lyric liedje.mmbl`, of `--lyric 3=liedje.mmbl` voor banknummer 3. Zonder nummer: de bank die de patch vraagt. Mag vaker |
| `--dx7-user` | De USER-bank van de DX7 (bank 8): een `.syx` met 32 voices. Zet de DX7 er zelf op met `--set dx7.bank=8` als de patch dat niet al doet |
| `--format` | `f32` (standaard, zonder clipping), `i24` of `i16` |

De uitvoer op het scherm is json: lengte, piek, snelheid, welke bank en ROMs
geladen zijn, wat de patchcontrole herstelde en de waarschuwingen. Lees de
waarschuwingen: een bank die ontbreekt of een stille uitvoer staat daar.

Het niveau is dat van de editor (OUT-knop maal 0,7) en wordt niet
genormaliseerd.

## Knopbewegingen

Een take uit de editor heeft naast de .mid vaak een `.auto.json`. De bounce
speelt die mee zoals de MIDI-speler: modules worden teruggevonden op id of op
type en volgnummer, hernoemde knoppen op hun nieuwe naam, en een knop gaat naar
alle stemmen. Een CC-lane in de .mid die dezelfde beweging draagt telt niet
dubbel. In het verslag staat onder `automation` welk bestand het was en hoeveel
standen elke knop kreeg; een knop zonder plek op de patch staat bij de
waarschuwingen.

- OUT en volume en pan van een mixer glijden in 20 ms naar hun nieuwe stand en
  beginnen 10 ms na de beweging, net als in de editor.
- De stemtoon (A4) en het aantal stemmen van MIDI-In bewegen niet mee; de
  bounce meldt het.
- Na het einde van de take blijft de laatste stand staan tijdens de uitklank.
  De MIDI-speler zet de knoppen dan terug op de patch.

Nagemeten (2026-12-25) met twee opnames van de 6-stemmige ladder-filter van
12 oktober, tegen de wav die de editor toen opnam. Mediaan van het verschil per
venster van 85 ms:

| Take | Helderheid met | zonder | Niveau met | zonder |
|---|---|---|---|---|
| 37 s, vier knoppen, 621 standen | 0,08 octaaf | 0,54 octaaf | 0,27 dB | 0,60 dB |
| 22 s, cutoff, 355 standen | 0,03 octaaf | 0,51 octaaf | 0,12 dB | 0,46 dB |

Helderheid is het zwaartepunt van het spectrum.

## Morph-patches

Een morph-patch met een bron op de MORPH-module (mod wheel, aftertouch, een
LFO, elke andere CV) beweegt in de bounce mee: per render-quantum volgen de
kabelgewichten en de gemorphte knoppen de stand die de module uitrekent. Het
mod wheel en de druk komen uit de .mid. De patch hoeft A en B niet bij zich
te hebben; hij draagt zelf wat er beweegt (`morph` op de kabels en
`morph.controls`). Een morph die vóór 2026-12-28 is bewaard heeft die
tabellen niet: de bounce rendert hem dan op de stand van de schuif en meldt
dat.

Verschil met de editor: daar gaan de gewichten om de 25 ms en glijdt de gain
in 20 ms; hier per quantum (2,9 ms) zonder glijden. Een morph met sturing is
dus niet bit-gelijk aan een opname uit de browser.

## Een hele song per spoor

`song-bounce.mts` neemt een songbestand uit ≣ Sporen (`.mmbsong.zip`, of de
uitgepakte map) en schrijft per spoor een wav:

```powershell
node tools/mmb-mcp/node_modules/tsx/dist/cli.mjs tools/mmb-wasm/song-bounce.mts lied.mmbsong.zip --out stems --mix
```

| Optie | Betekenis |
|---|---|
| `--out <map>` | waar de wavs komen: `<n>-<naam>.wav` per spoor |
| `--mix` | ook `<naam>-mix.wav`, met volume, pan en mute zoals ≣ Sporen |
| `--only 1,3` | alleen deze sporen |
| `--sr`, `--tail`, `--format` | als bij de bounce van één patch; `--tail` telt vanaf het eind van de song |
| `--lyric`, `--dx7-user`, `--bank` | gelden voor elk spoor dat ze nodig heeft |

Elk spoor wordt opnieuw gerenderd uit wat het zelf bewaart: de patch, de
MIDI en de knopbewegingen. De sporen zijn even lang en beginnen gelijk, dus
ze passen zo onder elkaar in een DAW. Volume, pan en mute van het spoor
zitten niet in de losse wavs, alleen in de mix.

Een spoor zonder patch of zonder noten (een microfoonopname, of een song
uit `song-pack.mts` zonder `patch`) kan niet opnieuw gerenderd worden. Daar
gaat de opname zelf mee; een FLAC-opname vraagt ffmpeg. Het antwoord noemt
per spoor of het een `bounce` of de `opname` is. Wijkt de samplerate van
zo'n opname af van `--sr`, dan wordt hij los geschreven en niet gemixt; er
wordt niets omgerekend.

De bounce is een schone render, niet de opname van toen: een noot valt op
een heel blok van 2,7 ms en niet waar je hem precies speelde.

## Als MCP-tool

De MusicBrain-MCP (`tools/mmb-mcp`) heeft de tool `render_patch` met dezelfde
opties. Zonder `patch` rendert hij de actieve patch van het werkproject.
Noten kunnen ook zonder .mid, als lijst `notes` met begin, noot en duur.
`render_song` doet de bounce per spoor van een songbestand.

## Wat er niet in zit

- AUDIO IN: er is geen microfoon, de ingang is stil.
- Getekende golven: die staan in de browser en niet in de patch.
- De lyricbank van ZANG en de USER-bank van de DX7 staan ook in de browser.
  Geef ze als bestand mee met `--lyric` en `--dx7-user` (de `.mmbl` die je
  in het zangvenster bewaart, de `.syx` die je in de DX7-editor laadt).
  Zonder bestand zwijgt ZANG en meldt de uitvoer dat onder `waarschuwingen`.
- De bankkeuze die je in je eigen browser maakte. De bounce neemt wat de
  patch vraagt (`simBanks`) en anders de standaardindeling in
  `banks/index.json`. Gebruik `--bank` of `--set sampler.bank=…` als je een
  andere wilt.
- `dx7/roms.bin` staat niet in git. Zonder dat bestand speelt de DX7 zijn
  ingebouwde klank; de bounce meldt dat.

## Tests

```powershell
node tools/mmb-mcp/node_modules/tsx/dist/cli.mjs --test tools/mmb-wasm/bounce.test.mts
node tools/mmb-mcp/node_modules/tsx/dist/cli.mjs --test tools/mmb-wasm/song-bounce.test.mts
cd tools/mmb-mcp; node smoke.mjs     # ook render_patch
```

## Meten of het gelijk is aan de editor

`bounce-vergelijk.mts` speelt dezelfde patch en hetzelfde akkoord in de echte
engine in Chrome en in de bounce, en vergelijkt monster voor monster. Het
vraagt een dev-server van de editor en Playwright met Chrome:

```powershell
cd editor; npx vite --port 5199 --strictPort
node tools/mmb-mcp/node_modules/tsx/dist/cli.mjs tools/mmb-wasm/bounce-vergelijk.mts
```

Een patch telt als gelijk als het verschil onder −100 dB blijft.

De browser is zelf niet op het monster herhaalbaar. Een noot geldt vanaf het
eerstvolgende quantum van 128 frames (3 ms), en dat valt de ene keer een of
twee quanta later dan de andere. Bij meer noten tegelijk komen ze soms over
twee quanta verdeeld aan. Het script zoekt rond de gemeten tijden en probeert
elke patch tot drie keer; één meting die op het monster klopt, bewijst dat de
bounce hetzelfde rekent. Het akkoord heeft nooit meer noten dan de patch
stemmen heeft, want welke stem gestolen wordt hangt van diezelfde aankomst af.
De bounce zelf zet elke noot op de eerstvolgende quantumgrens.

### Gemeten op 2026-12-25

Akkoord van 1,5 s, 44,1 kHz. "Bit-gelijk" = elk monster hetzelfde getal.

| Patch | Wat het dekt | Uitkomst |
|---|---|---|
| Synthex ×8 (catalogus) | acht stemmen in één module | bit-gelijk |
| mellotron-fluit-8 | tape-strip op de bank van de sampler | bit-gelijk |
| fairlight-cmi | golftabel uit de patch, reverb | bit-gelijk |
| martenot-diffuseur | MARTENOT door DIFFUSEUR | bit-gelijk |
| sid-piano-at-vibrato | SID met LFO (klavier-gemak) | bit-gelijk |
| e-piano-12 | twaalf stemmen | bit-gelijk |
| choir-eq-comp-at-2 | sampler, EQ, compressor, LFO | bit-gelijk |
| sampler-8-auto-wah-fet-warm-pad | sampler, filter per stem, FET-compressor | bit-gelijk |
| axel-f-lead | losse modules, mixer met twee kanalen, EQ, echo | bit-gelijk |
| dx7-8 | DX7 met fabrieksbanken, mixer met acht kanalen | gelijk, −141 dB |
| 6-stemmig-ladder-filter | losse VCO, AHDSR, VCA, ladder per stem, mixer 8 | gelijk, −142 dB (zes noten, in de derde poging) |
| cs-80-koper-4 | losse modules, mixer met vier kanalen, chorus, reverb | niet gelijk; op zijn best −88 dB |

Waar het niet bit-gelijk is, zit een mixer met meer dan twee kanalen in de
patch. Chrome telt de kanalen van zo'n mixer in een volgorde op die niet
vastligt; de bounce doet het van kanaal 1 naar boven. Dat scheelt de laatste
bit van een 32-bits getal (rond −141 dB). Een effect met terugkoppeling
erachter (chorus, reverb, een EQ op lage frequenties) maakt daar ander
afrondingsruis van, tot rond −88 dB. Dat de volgorde de oorzaak is, is afgeleid
en niet nagemeten: met twee kanalen (axel-f-lead) is de uitkomst bit-gelijk, en
de afronding van volume en pan is in Chrome nagemeten en overgenomen.

Patches met veel modules (de ladder-patch heeft er 48) kloppen niet in elke
poging: de noten komen in de browser dan vaker verspreid aan dan het
zoekvenster dekt.

Alle 27 patches uit de publieke pool renderen met geluid en zonder fout.

### Wat het meten opleverde

- Een fout in de bounce zelf: de vertraging op een kabel tussen twee modules
  hing af van de volgorde waarin ze gerekend werden (één of twee quanta). In
  de editor is het altijd één. Hersteld; daarna klopte de SID-patch met LFO.
- De afronding van de mixer (volume, pan) en van OUT en master, zoals Chrome
  het doet.
