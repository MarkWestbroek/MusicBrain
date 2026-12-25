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
| `--out` | De wav die geschreven wordt |
| `--sr` | Samplerate, standaard 48000. De modules rekenen op 44100; op 44100 wordt er niets omgerekend. |
| `--tail` | Seconden uitklank na de laatste noot, standaard 3 |
| `--seconds` | Vaste lengte in plaats van laatste noot plus uitklank |
| `--set` | Een knop overschrijven: `module.control=waarde`. Module is een id, een type (`dx7` of `tp_mmb_dx7`) of een naam. Mag vaker. Voorbeeld: `--set sampler.bank=27` |
| `--bank` | Een bankbestand uit `editor/public/banks` in plaats van wat de patch vraagt |
| `--format` | `f32` (standaard, zonder clipping), `i24` of `i16` |

De uitvoer op het scherm is json: lengte, piek, snelheid, welke bank en ROMs
geladen zijn, wat de patchcontrole herstelde en de waarschuwingen. Lees de
waarschuwingen: een bank die ontbreekt of een stille uitvoer staat daar.

Het niveau is dat van de editor (OUT-knop maal 0,7) en wordt niet
genormaliseerd.

## Als MCP-tool

De MusicBrain-MCP (`tools/mmb-mcp`) heeft de tool `render_patch` met dezelfde
opties. Zonder `patch` rendert hij de actieve patch van het werkproject.
Noten kunnen ook zonder .mid, als lijst `notes` met begin, noot en duur.

## Wat er niet in zit

- AUDIO IN: er is geen microfoon, de ingang is stil.
- De lyricbank van ZANG, de USER-bank van de DX7 en getekende golven: die
  staan in de browser en niet in de patch.
- De bankkeuze die je in je eigen browser maakte. De bounce neemt wat de
  patch vraagt (`simBanks`) en anders de standaardindeling in
  `banks/index.json`. Gebruik `--bank` of `--set sampler.bank=…` als je een
  andere wilt.
- Automation (`.auto.json`) en het songbestand.
- `dx7/roms.bin` staat niet in git. Zonder dat bestand speelt de DX7 zijn
  ingebouwde klank; de bounce meldt dat.

## Tests

```powershell
node tools/mmb-mcp/node_modules/tsx/dist/cli.mjs --test tools/mmb-wasm/bounce.test.mts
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

Een patch telt als gelijk als het verschil onder −100 dB blijft; in de
praktijk is het rond −147 dB, de afronding van 32-bits getallen.

De browser is zelf niet op het monster herhaalbaar. Berichten (noten, het
klavier-gemak) gelden vanaf een quantum van 128 frames dat een of twee later
kan vallen, en de modules komen niet allemaal in hetzelfde quantum tot leven.
Een vrijlopende LFO loopt daardoor in de browser soms 3 ms voor op de rest.
Het script zoekt die verschuivingen en meldt ze; de bounce zelf start alle
modules tegelijk en zet elke noot op de eerstvolgende quantumgrens.

### Gemeten op 2026-12-25

Akkoord van acht noten, 1,5 s vast, 44,1 kHz.

| Patch | Wat het dekt | Uitkomst |
|---|---|---|
| Synthex ×8 (catalogus) | acht stemmen in één module | gelijk, −147 dB |
| mellotron-fluit-8 | tape-strip op de bank van de sampler | gelijk, −147 dB |
| dx7-8 | DX7 met fabrieksbanken, mixer 8 | gelijk, −140 dB |
| fairlight-cmi | golftabel uit de patch, reverb | gelijk, −148 dB |
| martenot-diffuseur | MARTENOT door DIFFUSEUR | gelijk, −148 dB |
| sid-piano-at-vibrato | SID met LFO | gelijk, −147 dB, LFO één quantum eerder |
| choir-eq-comp-at-2 | sampler, EQ, compressor, LFO | aanslag gelijk (−149 dB); bij het loslaten −68 dB |
| 6-stemmig-ladder-filter | losse VCO, AHDSR, VCA, ladder per stem | niet gelijk gekregen, zie hieronder |

Bij het koor is het verschil na het loslaten klein en niet verklaard; het
ligt voor de hand dat de acht noten in de browser over twee quanta verdeeld
losgelaten zijn, maar dat is niet nagemeten.

Bij de ladder-patch staan 48 modules in de patch, elk met een eigen
startmoment in de browser, waaronder vrijlopende VCO's. Per type een
verschuiving zoeken was niet genoeg. Of het verschil alleen uit die
startmomenten komt, is niet bewezen.

Alle 27 patches uit de publieke pool renderen met geluid en zonder fout.
