# mmb-wasm — Teensy-modules in de browser-simulator

De editor-simulator speelt de "zware" modules met **dezelfde DSP als de
Teensy**: de gevendorde C++-kernen uit `firmware/lib/mi-*` en
`firmware/app-elements/lib/mi-elements` worden met wasi-sdk naar
WebAssembly gecompileerd en draaien in een AudioWorklet.

| Module | typeId | Kern | Native rate / blok |
|---|---|---|---|
| Elements | `tp_mmb_elements` | mi-elements | 32 kHz / 16 |
| Rings | `tp_mmb_rings` | mi-rings | 48 kHz / 24 |
| Marbles | `tp_mmb_marbles` | mi-marbles | 1 kHz / 1 (CV-tick) |
| Stages | `tp_mmb_stages` | mi-stages | 1 kHz / 1 (CV-tick) |
| Peaks | `tp_mmb_peaks` | mi-peaks | 48 kHz / 32 |
| Morph-WT | `tp_mmb_morph_wt` | eigen (MorphWtModule.h) | 44,1 kHz / 32 |
| Clouds | `tp_mmb_clouds` | mi-clouds | 32 kHz / 32 |
| Plaits | `tp_mmb_plaits` | mi-plaits | 48 kHz / 24 |
| Tides | `tp_mmb_tides` | mi-tides (tides2) | 1 kHz / 1 (CV-tick) |
| Warps | `tp_mmb_warps` | mi-warps | 44,1 kHz / 32 |
| Sampler | `tp_mmb_sampler` | eigen (`mmb_dsp/sample_player.h`; keymap + 1–4 kanalen, samples via `mmb_blob_ptr/commit`, zones via `mmb_zone_set/count`) | 44,1 kHz / 32 |
| VCF | `tp_mmb_vcf` | eigen (`mmb_dsp/svf.h`, header-only — dezelfde kern als de Teensy-wrapper) | 44,1 kHz / 32 |
| MS-20 | `tp_mmb_ms20` | eigen (`mmb_dsp/korg35.h`, header-only — idem, mét tanh-clipper en 2x oversampling) | 44,1 kHz / 32 |
| STK-sound | `tp_mmb_stk_sound` | gevendorde STK (`firmware/lib/stk`, MIT) — negen physical-modelling stemmen, dezelfde bron als de firmware | 44,1 kHz / 32 |
| Tape echo | `tp_mmb_tape_echo` | eigen (`firmware/lib/mmb-dsp/mmb_dsp/tape_echo.h`, header-only — dezelfde kern als de Teensy-wrapper) | 44,1 kHz / 32 |
| Stereo tape echo | `tp_mmb_stereo_tape_echo` | eigen (`mmb_dsp/stereo_tape_echo.h`: twee TapeEcho-sporen, ratio, cross-feedback) | 44,1 kHz / 32 |
| Digital echo | `tp_mmb_digital_echo` | eigen (`mmb_dsp/digital_echo.h`: 12-bit compander, ZOH-bandbreedte, modulatie, stereo) | 44,1 kHz / 32 |
| BBD chorus | `tp_mmb_bbd_chorus` | eigen (`mmb_dsp/bbd_chorus.h`: emmertjes-LP, compander, klokruis, spread) | 44,1 kHz / 32 |
| Ring mod | `tp_mmb_ringmod` | eigen (`mmb_dsp/ring_mod.h`: clean/diode, eigen oscillator of carrier-ingang) | 44,1 kHz / 32 |
| Octaver | `tp_mmb_octaver` | eigen (`mmb_dsp/octaver.h`: OC-2-flip-flop f/2, f/4, Octavia-up) | 44,1 kHz / 32 |
| Harmonizer | `tp_mmb_harmonizer` | eigen (`mmb_dsp/pitch_shift.h`: twee twee-koppen-shifters, pitch-synchroon venster) | 44,1 kHz / 32 |
| Reverb | `tp_mmb_reverb` | eigen (`mmb_dsp/reverb.h`: Dattorro-plaat + dispersieve veren) | 44,1 kHz / 32 |
| Tremolo | `tp_mmb_tremolo` | eigen (`mmb_dsp/tremolo.h`: amp/opto/harmonic/pan) | 44,1 kHz / 32 |
| Stereo phaser | `tp_mmb_stereo_phaser` | eigen (`mmb_dsp/stereo_phaser.h` op `phaser.h`) | 44,1 kHz / 32 |
| Env-follower | `tp_mmb_env_follower` · `…_mono` | eigen (`firmware/lib/mmb-dsp/mmb_dsp/env_follower.h`, header-only — dezelfde kern als de Teensy-wrapper); audio in → cv + gate uit. Eén bron, twee binaries: `envfollower_wasm.cc` wordt ook met `-DMMB_EF_CELLS=1` gebouwd voor de enkelvoudige variant | 44,1 kHz / 32 |

**Kies het blok klein.** De worklet buffert één blok invoer vooruit voordat
hij begint (anders rendert hij samples waarvan de invoer nog niet binnen is),
dus een groot blok kost alleen maar latency. 32 is de gangbare keuze voor
44,1 kHz. Smooth't de kern zijn parameters per `Prepare()`-aanroep, houd die
dan wél op de Teensy-cadans van 128 samples — de twee filters doen dat met
een tellertje (`kPrepareEvery`), anders regelt een sweep vier keer zo snel in
als op de hardware.

Daarmee spelen o.a. de **Krell**- en **808-jam**-seeds in de browser.
(De DX7 heeft zijn eigen worklet, zie `tools/dx7-wasm`.)

## Bounce: een hele patch naar wav

`bounce.mts` rendert een patch met een MIDI-bestand naar wav, zonder browser:
zie [README-bounce.md](README-bounce.md).

## Hoe het werkt

```
tools/mmb-wasm/<naam>_wasm.cc   spiegel van firmware/app-modular-brain/src/<X>Module.h:
                                controls → DSP-struct, cv/gate-poorten, flankdetectie
tools/mmb-wasm/mmb_abi.h        de C-ABI die elke module exporteert (poorten,
                                controls, render) — de host leest alles uit de wasm
editor/public/wasm/<typeId>.wasm  gebouwd door build.sh (wasi-sdk)
editor/public/wasm/mmb-worklet.js generieke AudioWorklet-host: resampling
                                  (audio lineair, cv/gate zero-order-hold),
                                  kabel- en klavierwaarden per ingang
editor/src/modular-mb/runtime/audio/WasmModule.ts  runtime-klasse: één
                                  Tone.Gain per poort, berichten naar de worklet
editor/src/modular-mb/sim/AudioEngine.ts  node-soort 'wasm': audio én cv/gate
                                  zijn signalen; MIDI-In/sequencer/klavier sturen
                                  voct/gate als handmatige waarde
```

Conventies (gelijk aan de firmware-CvGraph): voct in volt rond C4 (MIDI 60
= 0 V), Marbles' X in ±5 V, parameter-CV's 0..1, gate ≥ 0,5 = hoog, audio ±1.
Parameter-CV's overschrijven de knop alleen zolang de poort verbonden is.

**Interpolatie: cubic voor audio, zero-order-hold voor cv en gate.** Lineair
interpoleren is goedkoop maar het is tegelijk een lowpass én een aliasbron.
Gemeten op 44,1 → 48 kHz, met een zaagtand van 220 Hz en zuivere tonen:

| | 220 Hz | 2 kHz | 5 kHz | demping op 8 kHz | demping op 15 kHz |
|---|---|---|---|---|---|
| lineair | 89 dB | 50 dB | 34 dB | −0,95 dB | −3,44 dB |
| cubic (4 taps) | 138 dB | 79 dB | 49 dB | −0,16 dB | −1,65 dB |
| Kaiser-sinc (65 taps) | — | 82 dB | 74 dB | 0,00 dB | 0,00 dB |

De sinc wint in het middengebied nog eens 60 dB, maar dat vuil zit onder de
−110 dB en daarmee ruim onder de gemeten hoorbaarheidsdrempels; de vier taps
van de cubic pakken het deel dat je werkelijk hoort. Een echte polyfase-FIR
(bijvoorbeeld die van Alexander Walch in `newdigate/teensy-audio-x86-stubs`)
is dus voorlopig niet nodig. Gates blijven zero-order-hold: een
geïnterpoleerde flank is geen flank meer.

De host loopt met opzet één render-quantum (of twee, bij een groot blok)
achter op de invoer. Zonder die voorsprong klemt de invoer-resampling op de
laatst binnengekomen sample en bevriest de staart van elk blok: hoorbaar als
korrel en overstuur, en meetbaar als een 220 Hz-sinus met meer vuil dan
signaal. Die meting staat als test in
`editor/src/modular-mb/sim/wasmWorklet.test.ts` (SNR > 40 dB; vóór de fix
16 dB, erna 84).

Wasm→wasm-kabels lopen via een DelayNode van één render-quantum (~2,7 ms):
Web Audio dempt anders elke lus (Stages.eoc → eigen gate, Marbles ↔ Stages).

**Parkeerpool (sinds 2026-09-30).** Elke module is een eigen wasm-instantie
met eigen geheugen, en elke herbouw van de patch (kabel erbij, patchwissel)
maakte ze allemaal opnieuw. De audiothread ruimde de oude niet op, en na een
paar wisselingen viel elke nieuwe om: `Out of memory: Cannot allocate Wasm
memory for new instance` — alleen herladen hielp. Nu doet `WasmModule` wat
de retire-pool in de firmware doet: een weggegooide node gaat geparkeerd
een pool in (per type + poortlijst, max 16), en de volgende module van dat
type krijgt hem terug met bericht `reset`. De worklet zet dan het geheugen
van *dezelfde* instantie terug naar het beginbeeld (kopie van data + lege
BSS, genomen vóór `mmb_init`) en roept `mmb_init()` opnieuw; de hoofdthread
stuurt daarna controls, kabels en blobs. Daarvoor heeft `mmb_abi.h` een
eigen `sbrk()`: die van wasi-libc begint na zo'n reset bovenop het oude
einde van het geheugen, waardoor de heap per reset verder ratelde (STK
~0,4 MB, de sampler een hele bank); de eigen versie deelt eerst het al
bijgegroeide stuk boven `__heap_end` opnieuw uit. De wasm wordt bovendien
één keer per type gecompileerd op de hoofdthread (`WebAssembly.compile`) en
als `Module` aan de worklet gegeven. Gooit `process()` toch een fout (een
trap, een detached buffer), dan vangt de worklet die, begint met een verse
instantie en meldt `crashed`; na acht keer geeft hij op en vervangt
`WasmModule` de node (max drie keer). Tests: `wasmWorklet.test.ts`.

## Bouwen en testen

```sh
tools/mmb-wasm/build.sh            # alles → editor/public/wasm/*.wasm
tools/mmb-wasm/build.sh rings      # één module
node tools/mmb-wasm/test.mjs       # rooktest: poorten, pieken, flanken, CPU
node tools/mmb-wasm/test-analysis.mjs   # sample-analyse op een kunstmatige take
node tools/mmb-wasm/test-sampler.mjs    # take → keymap → sampler, end-to-end
node tools/mmb-wasm/render-samples.mjs   # voorbeeldsamples renderen
node tools/mmb-wasm/render-fof-matrix.mjs [map]  # FOF: luister-/aliasingmatrix, report.json + wav's (default tmp)
node tools/mmb-wasm/render-fof-syllables.mjs [map]  # FOF: alle lettergrepen als wav + Piper-referentie (dienst op 127.0.0.1:8788)
python tools/mmb-wasm/formant-compare.py [map]      # FOF tegenover Piper: LPC-formanten, F0, foneemduren → report.md
node tools/mmb-wasm/make-test-bank.mjs   # testopname (Elements) + .mmbs-bank
node tools/mmb-wasm/render-omnium-dienstverlening.mjs [map]  # muziek Omnium-animatie (97 s) → wav/mp3/ogg op -18 LUFS (ffmpeg)
```

`offline-host.mjs` is een kleine Node-host voor muziek buiten de browser:
modules laden, per blok ingangen zetten, cubic resamplen naar 48 kHz, wav
schrijven. Daarmee is ook de Omnium-muziek gemaakt (zie het script).

`test-analysis.mjs` en `test-sampler.mjs` bundelen `sampleAnalysis.ts` met
esbuild, zodat de analyse zonder browser te testen is. `make-test-bank.mjs`
rendert met de Elements-wasm een "opname" (C3/G3/C4 × zacht/midden/hard,
stereo, stiltes ertussen) naar `editor/public/samples/elements-take.wav` en
bouwt daar een `.mmbs` van — te openen met de knop **Testopname** in de
Multisample-import.

Let op bij die take: Elements staat op geometry 0,42 en dan liggen de
partialen uitgerekt, waardoor de waargenomen toon 60–95 cent boven de
nominale noot ligt (bij geometry 0,25 klopt Elements exact, tot op 0 cent).
Dat is echt gedrag van het model, geen stemfout — en precies waarom je bij
inharmonisch materiaal de noten van tevoren opgeeft in plaats van ze te
laten detecteren.

wasi-sdk: https://github.com/WebAssembly/wasi-sdk/releases, uitgepakt in
`~/.wasi-sdk/` (of `$WASI_SDK`) — macos, linux of windows, `build.sh` pakt de
nieuwste die er staat. Op Windows draait `build.sh` onder Git Bash en heet de
compiler `clang++.exe`; de losse `wasi-sysroot`-download volstaat daar niet
(geen libc++-headers), je hebt de volledige SDK nodig. De MI-libs dragen elk een stmlib-subset;
wat een lib mist vindt de build in de andere (zoals de firmware-LDF).
`shim/avr/pgmspace.h` maakt `FLASHMEM`/`PROGMEM` leeg.

## Material Bridge (2026-09-30)

`tp_mmb_material_bridge` gebruikt de gedeelde kernel
`firmware/lib/mmb-dsp/mmb_dsp/material_bridge.h`: vier energiegekoppelde
resonatoren, een hysteretisch brugcontact, twee aanslagpunten en stereo-pickups.
Native rate/blok: 44,1 kHz/32. De kernel bevat 156 bytes toestand en geen heap.
`coupling_cv` en `pickup_cv` tellen begrensd bij de knop op; beide gebruiken
samplegebaseerde 10-ms smoothing, zonder pitch-glide of vertraagde gate/reset.

```sh
tools/mmb-wasm/build.sh materialbridge
tools/mmb-wasm/bitcheck/check.sh materialbridge
node tools/mmb-wasm/render-material-bridge.mjs editor/public/material-bridge-ab
```

De tweede opdracht is hier een **invariantentest**, geen vergelijking met
een oude implementatie: passiviteit bij parameterwissels, hysterese,
herstel, energiebegrenzing en reset op vier samplerates. De bestaande
`editor/src/modular-mb/sim/wasmPorts.test.ts` bevat zestien gedragstests.
De invariantentest toetst ook de smoothingcurve bij 32/128-sample updates
en passiviteit tijdens CV-sprongen. De derde opdracht gebruikt de echte
demoseed en sequencer-wasm voor twee 20-s stereo-WAV's, met dezelfde stimuli
en een vaste RMS-gain per take. Hij controleert reproduceerbaarheid, gates,
herstel en clipping en schrijft meetwaarden/hashes naar `report.json`.
Zonder uitvoermap wordt de OS-tempmap gebruikt. Dit is geen blinde of
perceptueel LUFS-gematchte luisterbeoordeling.
Zie [het prototypeplan](../../doc/plans/state-graph-synthesis.md#material-bridge-eerste-uitvoerbare-proef-2026-09-30)
voor bediening, gate-timingverschillen en nog open hardwaremetingen.

## Vijf onderzoeksmodules (2026-10-02)

Zelfde recept als Material Bridge (gedeelde kern in `mmb_dsp/`, wasm- en
Teensy-wrapper, invariantentest op vier samplerates, paneel, Solo-seed):

| typeId | Kern | Techniek | Rate/blok |
|---|---|---|---|
| `tp_mmb_scanned` | `scanned_string.h` (620 B) | Scanned synthesis: massa-veerring van 64 punten als levende golftabel | 44,1 kHz/32 |
| `tp_mmb_reservoir` | `reservoir.h` (64 B) | Resource-coupled: gedeelde herstellende bron voor vier stemmen (CV, via cvhost) | 1 kHz/1 |
| `tp_mmb_gendyn` | `gendyn.h` (272 B) | GENDYN: gestemde dynamische stochastische synthese | 44,1 kHz/32 |
| `tp_mmb_excitable` | `excitable.h` (2424 B) | Excitable media: 16x16 prikkelbare cellen, twee pacemakers, twee pickups | 44,1 kHz/32 |
| `tp_mmb_tapestrip` | `tape_strip.h` (1452 B) + `sample_player.h` | Mellotron-mechanica om de samplerbank: bandje per toets, veerterugloop, kopcontact, motor, wow/flutter, slijtage; zelfde blob/zone-exports als de sampler | 44,1 kHz/32 |

```sh
tools/mmb-wasm/build.sh scanned      # idem reservoir, gendyn, excitable
tools/mmb-wasm/bitcheck/check.sh scanned
```

Model, metingen en open punten: [doc/plans/nieuwe-synthesemodules-handover.md](../../doc/plans/nieuwe-synthesemodules-handover.md).

## Een module toevoegen

1. `tools/mmb-wasm/<naam>_wasm.cc`: kopieer de control- en poortafhandeling
   uit `<X>Module.h` (zonder `AudioStream`); vul `MMB_INPUTS/OUTPUTS/CONTROLS`,
   `mmb_setup/mmb_on_control/mmb_process`.
2. `build.sh`: één `build`-regel met de .cc-bronnen.
3. `WasmModule.typeIds` (editor): typeId toevoegen. Klaar — de engine, de
   worklet en de patcher weten verder niets module-specifieks.

Vier valkuilen bij stap 3. **Houd globals plat.** Deze binaries linken met
`-nostartfiles` en `--no-entry`, dus er draait geen startup-code en de
machinerie achter globals met een constructor of destructor is onbetrouwbaar:
een globale `std::unique_ptr` in de STK-wrapper stond na `mmb_init()` weer op
null en de module zweeg, terwijl dezelfde constructie in een lokale variabele
wél werkte. Gebruik een platte struct of een rauwe pointer. Wissel je typeIds terwijl de dev-server draait,
dan botst de hot-reload op de registry (die weigert een tweede factory op
hetzelfde typeId) en krijg je daarna vage worklet-fouten uit een half
geladen engine: even hard herladen (Ctrl+Shift+R). Draaide de module eerst op een Tone-klasse, haal dan
haar `registry.register(...)` weg: de registry weigert een tweede factory op
hetzelfde typeId en gooit al bij het laden van de editor (zo ging het bij de VCF
en de MS-20). En registreer het typeId pas als de `.wasm` er is — zonder binair
valt de runtime niet terug op Tone, de module wordt dan stil.

## Samplerate: `mmb_set_rate` (2026-10-27)

Een module rekent standaard op `MMB_NATIVE_RATE`, zoals de Teensy. Voor de
plugin op 96 kHz ([plugin-patches.md](../../doc/plans/plugin-patches.md) §9)
kan een wrapper aangeven dat hij elke rate aankan:

- `#define MMB_RATE_FLEX 1` vóór de include, en in `mmb_setup()` de rate uit
  `mmb_rate()` halen in plaats van `MMB_NATIVE_RATE` (`kernel_host.h` doet
  dat al).
- De gastheer roept vóór `mmb_init` `mmb_set_rate(r)` aan. Het antwoord is
  de rate waarop de module echt rekent; zonder de vlag blijft dat
  `MMB_NATIVE_RATE`, en daarna telt een nieuwe vraag niet meer.
  `mmb_native_rate()` geeft dezelfde waarde.
- De browser roept het niet aan: de simulator blijft op de rate van de Teensy.
- Geef een module de vlag pas als haar buffers met de rate meegroeien (geen
  delay- of galmlijnen van vaste lengte in samples). Niet voor de MI-ports
  (32/48 kHz afgestemd) en de `teensy_waveform.h`-oscillatoren.
- Eerste flex-module: LADDER. Test: `editor/src/modular-mb/sim/wasmRate.test.ts`
  (zelfde doorlaat op 44,1 en 96 kHz).

## Bus-frames: SPI en I2C per blok (2026-12-12)

Besluit van Mark (via Omnium, simulatieplan §5.1 en §8 vraag 5): een module
die kaarten op de busboard aanstuurt, levert per render-blok de uitgaande
SPI- en I2C-transacties. Het chipmodel dat de bytes uitlegt (AD5754,
74HCT595, MCP23017, …) leeft in Omnium, niet hier.

- `#define MMB_BUS 1` vóór `#include "mmb_abi.h"`, en `"$HERE/hal"` plus
  `firmware/lib/mb-bus-cards/src` in de include-lijst van `build.sh`. De
  kaartdrivers (`MbDac8.h`, `MbGate8.h`, `MbEnc4.h`, …) compileren dan
  **ongewijzigd**: `hal/Arduino.h`, `hal/SPI.h` en `hal/Wire.h` zijn de
  host-HAL. Een CS-lijn van de busboard die laag gaat opent een SPI-frame,
  hoog sluit hem; `Wire.beginTransmission`…`endTransmission` is een
  I2C-frame; LDAC en CONVST naar laag en ADC_RESET naar hoog zijn
  strobe-frames.
- Formaat (versie 1): een bytestroom met per frame 6 bytes kop — `kind`
  (0 SPI, 1 I2C, 2 strobe), `bus`, `sel` (CS-lijn 1..8, I2C-adres of
  strobelijn), `mode` (SPI-modus, of 1 = repeated start bij I2C), `len`
  (uint16 LE) — dan de bytes. Exports: `mmb_bus_version`, `mmb_bus_ptr`,
  `mmb_bus_bytes`, `mmb_bus_frames`, `mmb_bus_dropped`. Details in
  `mmb_abi.h`.
- Per blok: na een `mmb_render` staat alles wat sinds de vorige render
  geschreven is, ook wat `mmb_setup()` (de `begin()`-frames van de kaarten)
  of een control tussen twee blokken schreef. Buffer 4 KB per blok
  (`MMB_BUS_CAPACITY`); wat niet past telt `mmb_bus_dropped`.
- Alleen uitgaand: MISO, `Wire.read()` en `digitalReadFast()` geven 0.
  Geen tijdstempel binnen het blok; de worklet geeft per frame wel `at`
  mee, de native sample waarop het blok begon.
- Worklet: bericht `{t:'bus', frames, dropped}`, één per render-quantum en
  alleen als er frames waren. `WasmModule.onBus` per instantie en
  `WasmModule.tapBus(fn)` voor alle modules (type `WasmBusFrame`).
- Modules zonder `MMB_BUS` veranderen niet: geen exports, geen buffer.
- Testmodule `tp_mmb_busprobe` (`busprobe_wasm.cc`, bouwen met
  `build.sh busprobe`, binary in `test-bin/`, niet in de catalogus): DAC8
  op slot 1, GATE8 op slot 2, ENC4 op 0x20. Test:
  `editor/src/modular-mb/sim/wasmBus.test.ts`, met de bytes uit de
  datasheets.
- Nog niet aangesloten: `offline-host.mjs` en de native gastheer van de
  plugin (`AbiPlugin`) lezen de lijst niet; er is nog geen catalogusmodule
  met `MMB_BUS`.

## Afwijkingen van de Teensy

- PolyGroups spelen polyfoon: de engine bouwt alle leden, vouwt de kabels uit zoals
  `polyExpand` (fan-out, `in1→in1..inN`, stem v → stem v) en verdeelt noten met een
  allocator (zelfde noot → hertrigger, vrije stem, anders oudste stelen). Sinds
  2026-09-20 geldt dat ook voor PolyGroups van Tone-modules: die delen één
  toewijzer op stem-*index*, zodat stem v van de VCO-groep bij stem v van de
  filter- en envelopegroep hoort. Zie `editor/src/modular-mb/sim/polySim.ts`.
- Gates van wasm-modules kunnen Tone-envelopes (ADSR-module) niet triggeren
  en wasm-CV kan de Tone-VCO's niet stemmen (die worden per JS-aanroep
  aangestuurd, niet per signaal); wasm→wasm, wasm→VCA/VCF-cv en
  LFO/ADSR/sequencer/MIDI-In→wasm werken wel. Marbles → Plaits/Morph-WT/
  Rings/Elements is dus de route voor generatieve patches.
- CPU per instantie (node, -O3 -msimd128): Elements ~33 %, Rings ~23 %, de rest ≤ 2 %.
- STK-sound: acht van de negen modellen klinken op hun defaults. **Brass** heeft
  zijn lipspanning (de Timbre-knop) omhoog nodig voordat hij gaat buzzen, net
  als een echte koperspeler. **BandedWG** blijft stil: bij dat model is CC#2
  bowPressure in plaats van timbre, en de knop-naar-CC-mapping komt uit
  `StkSoundModule` — op de Teensy is dat dus net zo. Een eigen preset- of
  strike-position-knop zou dat model openen.
- Let op de volgorde in een wrapper: bij sommige STK-modellen herberekent
  `setFrequency()` juist de parameter die een controlChange zet (Brass stemt
  zijn lipspanning op de toon af). Zet de controls dus ná de toonhoogte, anders
  wint de pitch elk blok en doet de knop niets.

## Polyfonie: twee constructen, geen derde

Een wasm-module is óf **één stem per instantie** (Elements, Rings, DX7 —
polyfonie is een PolyGroup ×N, de engine maakt N instanties) óf een
**multi-module met cellen** (de sampler: `voct_1..8`, `gate_1..8`,
`vel_1..8`, één bank gedeeld). In beide gevallen zit de stemtoewijzer in de
engine (als spiegel van MIDI-in + polyExpand op de Teensy), nooit in de
wrapper. Een wrapper doet per gate-ingang flankdetectie en verder niets slims.
Zie `doc/uml/11-simulation-wasm.md`.

De DX7 (`dx7_wasm.cc`) krijgt zijn banken als blobs: slots 0..7 = factory-ROMs,
8 = USER, 9 = edit-patch van de patcheditor, met control `edit` als aan/uit.
