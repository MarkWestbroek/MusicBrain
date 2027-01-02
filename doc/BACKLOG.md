# MusicBrain — Backlog

> Forward-looking werklijst, gegroepeerd per laag. Opgeleverde items staan in
> [RELEASE-LOG.md](RELEASE-LOG.md). Het requirements/ontwerp-document is
> [Requirements.md](Requirements.md).
>
> Prio: **1** = nu/binnenkort · **2** = gepland · **3** = later/onderzoek.
> Status: ⏳ open · 🔬 onderzoek · ✅ gedaan (verwijst naar release-log).

---

## 1. Editor (Modular Music Brain)

UX-voorstel (2026-09-30, nog te bespreken):
[Editor UX-aanbevelingen](plans/editor-ux-aanbevelingen.md).
Voorgestelde eerste stappen: modulevoorraad doorzoekbaar maken, bovenbalk
taakgericht groeperen en inspector verbeteren. Grote en lange schermen zijn
het uitgangspunt; prioriteiten en toetscriteria staan in het voorstel. Voor de
bovenbalk bestaat een klikbare, niet-mutende
[toolbarvergelijking](plans/toolbar-vergelijking.html).

### 1.1 Rack-scherm

| # | Prio | Status | Item |
|---|---|---|---|
| ED-RK-1 | — | ✅ | **B3 — Rechtsklik "maak poly-voicegroup ×N van dit moduletype".** Gedaan (iter-5.11): dupliceert de module N-1× in lagere rijen en bundelt master + followers tot een `PolyGroup`. |
| ED-RK-2a | — | ✅ | **B4 (deel 1) — Ingeklapte poly-weergave ("label ×N").** Gedaan (iter-5.11): master toont `label ×N`, followers verborgen, badge + context-menu om in/uit te klappen. |
| ED-RK-2b | 2 | ⏳ | **B4 (deel 2) — Same-type-adjacent autogrow-layout.** Nog open: bij groeien gelijke types automatisch naast elkaar schuiven. |
| ED-RK-3 | 2 | ⏳ | **C4 — Breakout dual-weergave** in intern + extern rack (zelfde fysieke object, twee kanten). Zie ADR 0009. |
| ED-RK-4 | — | ✅ | Poly grid-compact (master rij 0, followers rij 1..N-1) + poly-aware **Compact**-knop. Zie release fw 0.5.7. |

### 1.2 Patcher

| # | Prio | Status | Item |
|---|---|---|---|
| ED-PT-1 | — | ✅ | **B5 — Visuele indicatie single- vs poly-poort.** Gedaan (iter-5.11): poly-poort = vierkant + groep-gekleurde ring + tooltip; single-poort = ronde stip. (Poly-kabel-styling bestond al.) |
| ED-PT-2 | 2 | ⏳ | **C5 — Signaalpad-view (symbolisch):** ingedikte view die alleen actieve modules in logische signaalvolgorde toont, los van fysieke rackpositie. |
| ED-PT-3 | — | ✅ | Patcher **Compact**-knop is verwijderd: hij muteerde het rack (verwarrend). Layout-compactie gebeurt nu alleen via de **Compact**-knop in het Rack-scherm; nieuwe poly-patches worden al als grid geseed zodat er geen gat vóór de mixer ontstaat. |

### 1.3 Simulatie

| # | Prio | Status | Item |
|---|---|---|---|
| ED-SM-MB-1 | - | ✅ | **Material Bridge-prototype (2026-09-30).** Vier gekoppelde resonatoren, twee aanslagpunten/stereo-pickups, hysteretische brug en stress-CV. Gedeelde C++-DSP voor wasm en Teensy, paneel en velocitygevoelige Solo-seed. Builds en 286 integratietests slagen; passiviteit op vier samplerates getoetst. Zie [model en meetresultaten](plans/state-graph-synthesis.md#material-bridge-eerste-uitvoerbare-proef-2026-09-30). |
| ED-SM-MB-2 | 2 | 🔬 | **Material Bridge: stemming en demo hersteld (2026-10-01); blinde luisterproef open.** Koppeling schaalt nu met de grondtoon (V/Oct transponeert zuiver; moduskaart gemeten), Memory (brugcontact) en Fatigue (stressdemping) zijn gescheiden, demo is een zacht-hard-zacht-frase waarin de brug breekt en herstelt (18 % van de speeltijd gebroken i.p.v. 94 %). Drie RMS-gematchte takes: Memory uit / alleen brug / brug + vermoeiing. Zie [handover](plans/material-bridge-handover.md). |
| ED-SM-NEW-1 | 2 | 🔬 | **Vijf onderzoeksmodules gebouwd (2026-10-02), luisteroordeel open.** `tp_mmb_scanned` (scanned synthesis), `tp_mmb_reservoir` (resource-coupled, CV) met tweestemmige demo, `tp_mmb_gendyn` (GENDYN), `tp_mmb_excitable` (excitable media) en `tp_mmb_tapestrip` (Mellotron-mechanica om de samplerbank: bandje per toets, veerterugloop met geheugen, kopcontact, motor, wow/flutter, slijtage). Zelfde recept als Material Bridge; 354 tests, C++-invarianten op vier samplerates, Teensy-build slaagt, niet geflasht. Zie [overdracht](plans/nieuwe-synthesemodules-handover.md). |
| ED-SM-MB-3 | - | ✅ | **Material Bridge: expressieve CV-besturing (stap 2).** `coupling_cv`/`pickup_cv` tellen begrensd bij de knop op; gedeelde 10-ms smoothing. Paneel, wrappers en firmwarecontract bijgewerkt. CV/sanitizing/disconnect, passiviteit en smoothing op vier samplerates bij 32/128-blokken getest. 300 wasm-/contracttests en editor-/Teensy-builds slagen; geen hardwareflash of timingpariteitsclaim. |
| ED-SM-MB-4 | 3 | 🔬 | **Material Bridge: stemming en Teensy-metingen (stap 3).** Effect van koppeling op grondtoon meten, eventueel tonale verankering onderzoeken; CPU/interruptbudget, triggers en langdurige stabiliteit op hardware toetsen. Prototype is gebouwd, maar nog niet geflasht of muzikaal gevalideerd. Geen groter netwerk of FPGA-port zonder onderbouwing. Zie het [overdrachtsdocument met werkvolgorde en go/stop-criteria](plans/material-bridge-handover.md). |
| ED-SM-1 | 3 | ✅ | **A4 — Latency toets→geluid.** 2026-12-25: van ~45 naar ~20 ms op een computer (kortere geluidsbuffer, schakelaar Reactie snel/veilig in de Simulatie-tab), knoppen van 120 naar 30 ms; `sim/audioLatency.ts`. Telefoon staat op veilig en is niet gemeten. |
| ED-SM-2 | — | ✅ | **Teensy-modules als wasm in de simulator (2026-09-06).** DX7 (msfa) en Elements, Rings, Marbles, Stages, Peaks, Morph-WT, Clouds, Plaits, Tides, Warps en Tape-echo draaien in AudioWorklets op dezelfde C++-kern als de firmware (`tools/dx7-wasm`, `tools/mmb-wasm`, generieke mmb-wasm ABI). Krell-, 808-jam- en Warps-vocoder-seeds spelen in de browser. Zie release-log editor 0.7.0. |
| ED-SM-3 | — | ✅ | **Polyfonie in de simulator (wasm-PolyGroups, 2026-09-06).** Engine bouwt alle leden, vouwt kabels uit als `polyExpand` en verdeelt noten met een allocator (hertrigger / vrije stem / oudste stelen). Tone-VCO-groepen blijven mono. Oorspronkelijk: De engine-note-dispatch is mono; wasm-nodes zijn intern poly (DX7, 16 stemmen) of spelen alleen de PolyGroup-master. Nodig: stem-allocatie per PolyGroup in `AudioEngine` (N wasm-nodes, round-robin/steal zoals de firmware). |
| ED-SM-4 | — | ✅ | **wasm-gates → Tone-ADSR en wasm-CV → Tone-VCO.** Vervallen door [parity-stap 6](sim-firmware-parity-plan.md): VCO, FM-VCO, VCA, AHDSR, cvmath, seq8 en MIDI-In draaien sinds 2026-09-24 zelf als wasm, dus gates en CV zijn gewone signalen. Oorspronkelijk: envelopes en VCO-pitch werden per JS-aanroep aangestuurd, niet per signaal; Marbles.t1 → ADSR.gate en Marbles.x1 → VCO.voct werken daarom nog niet. Opties: flankdetector in de worklet die `postMessage` doet, of ADSR/VCO ook als wasm-module. |
| ED-SM-5 | 3 | 🔬 | **Elements-CPU in wasm.** ~33 % van één core per stem (-O3 -msimd128; Rings 23 %). Onderzoek: resonator-lus vectoriseren, of meerdere stemmen in één worklet. |
| ED-SM-7 | 2 | ⏳ | **Sample-analyse tegen echt materiaal.** Getest op kunstmatige takes (9/9) en op een Elements-take (`make-test-bank.mjs`). Bevestigd: bij inharmonisch materiaal (Elements geometry 0,42, klokken, klankschalen) zit vrije YIN er octaven naast — daarom de velden *verwachte noten* + *stemreferentie* en `refinePitchNear()`, dat rond een bekende noot hermeet. Nog open: vleugel, tubular bells, klankschalen met echte microfoons. |
| ED-SM-9 | 2 | ⏳ | **Loop-detectie op inharmonisch materiaal.** De periode-gesynchroniseerde zoeker werkt op harmonische klanken (kwaliteit 0,98 op de testtake). Bij klokken/schalen bestaat er geen periode; daar valt hij terug op grof rasteren met lange loops. Beoordelen op echt materiaal en eventueel een lange crossfade forceren. |
| ED-SM-8 | 3 | 🔬 | **De-enveloperen bij loops.** Voor gelooped materiaal wordt de gemeten decay nu als envelope opgelegd, maar de loop zelf draagt nog zijn eigen (dalende) verloop. Vlak dat weg in het loop-gebied bij de import, dan klopt het verloop exact. |
| ED-SM-6 | — | ✅ | **USER-bank/.syx en wavetables ook naar de browser.** Gedaan 2026-12-24: een 32-voice .syx is Bank 8 in de simulator (`dx7UserBank.ts`), bewaard in de browser, met de voicenamen op het paneel; laden via Klank ▾ → DX7 → ⤒ USER-bank of de Teensy-modal (werkt nu ook zonder Teensy). De wavetable-helft (Draw-VCO, Morph-WT) deed de wave-tekenaar al. |
| ED-SM-10 | 2 | ⏳ | **Knopbewegingen als automation in de opname** (plan [`plans/automation.md`](plans/automation.md); stap 1 t/m 3 gebouwd 2026-10-12 (vastleggen, afspelen, sporen, tonen) en stap 4 (bewerken in de MIDI-speler) op 2026-12-24, zie RELEASE-LOG; open: alleen ED-SM-12; feature request Mark, 2026-10-11: "dat zou eigenlijk in de opname moeten landen, als een soort automation-data, zoals in Logic"). Een take is nu wav + mid + patch.json; de .mid heeft alleen noten. Opnemen kan op één plek: elke knopwijziging loopt al via `setPatchControl` (het ene schrijfpad), dus daar tijdens ⏺ (tijd, module, control, waarde) vastleggen. Opslaan als eigen spoor naast de .mid (bv. `.auto.json`), of in de .mid als CC waar een MIDI-binding bestaat en anders als SysEx/meta-event. Afspelen (sporen/overdub, take opnieuw laten klinken) via hetzelfde pad. Ook de knoptour en een Roto-Control (ED-CS) leveren zo automation. |
| ED-SM-11 | 2 | 🔬 | **Gaten van 8,6 ms in takes van de Teensy** (2026-10-11): in Marks take van de Ladder ×6 drie gaten van drie audioblokken; met dezelfde patch, dezelfde noten én knopbewegingen via de link (elke 20 ms naar alle stemmen) op de Teensy gemeten: 55 % cpu, geen onderloop, geen gaten. Vermoedelijk de opnameroute in de browser (USB-audio van de Teensy opgenomen). Nagaan: hoort Mark ze live ook? Anders de recorder in de browser doorlichten. |
| ED-SM-12 | 3 | ⏳ | **Automation van niet-gebonden knoppen als lane in Reaper/Logic** (uit ED-SM-10, Mark 2026-10-12: "nog niet"). Nu staan alleen knoppen met een MIDI-binding als CC in de .mid; de rest alleen in de `.auto.json`. Hiervoor zouden alle opgenomen knoppen aan vaste CC-nummers moeten (of een Reaper-envelope-export). |
| ED-BN-1 | 2 | 🔬 | **Bounce: patch + .mid naar wav zonder browser** (Mark 2026-12-25, voor de filmmuziek). Gebouwd 2026-12-25: `tools/mmb-wasm/bounce.mts` (CLI), MCP-tool `render_patch`, vergelijking met de engine in Chrome (`bounce-vergelijk.mts`); twaalf patches gemeten: negen bit-gelijk, twee op de laatste bit na (mixer met meer dan twee kanalen), één niet (CS-80 koper, −88 dB), zie [`tools/mmb-wasm/README-bounce.md`](../tools/mmb-wasm/README-bounce.md). **Open:** (1) de optelvolgorde van een mixer in Chrome uitzoeken, dan kan ook CS-80 koper bit-gelijk; (2) ~~het songbestand meenemen~~ ✅ 2026-12-30 (`song-bounce.mts`, MCP `render_song`; knopbewegingen `.auto.json` ✅ 2026-12-25); (3) ~~lyricbank van ZANG en USER-bank van de DX7 als bestand meegeven~~ ✅ 2026-12-29 (`--lyric`, `--dx7-user`); (4) mp3; (5) op de server (vraagt Node op de VPS en Marks akkoord); (6) ~~sporen per stem~~ ✅ 2026-12-30 (één wav per spoor van een song). |

### 1.4 MIDI-in & note-gedrag

| # | Prio | Status | Item |
|---|---|---|---|
| ED-MI-1 | 1 | ✅ | **Mode-switch opgeschoond.** De dubbelzinnige `mode`-switch (`mono/legato/last`, met index 1 hergebruikt als "poly") is vervangen door drie heldere controls: `priority` (note-priority last/low/high), `steal` (poly voice-stealing old/low/hi) en `legato` (off/on). Voicing volgt automatisch uit `voiceCount`; het oude `mode`-overload in `seedPolyVoicePatch` is weg. |
| ED-MI-2 | 1 | ✅ | **Legato echt implementeren.** Firmware-gedrag gebouwd (zie FW-1, iter-5.16): mono note-stack, gate blijft hoog op overlappende noot (geen envelope-retrigger), terugval op vorige noot bij note-off. De `legato`-control schakelt het en wordt grijs bij `voiceCount>1`. Editor-sim legato (Tone.js) staat nog open — apart op te pakken indien gewenst (firmware is leidend). |
| ED-MI-3 | 1 | ✅ | **Voice-stealing strategie kiesbaar.** De `steal`-control (old/low/hi) mapt 1-op-1 op firmware `StealStrategy {Oldest, Lowest, Highest}` en wordt via de config-push doorgegeven (`setControl("steal", index)`). Zie §5 en FW-2. |
| ED-MI-5 | 1 | ✅ | **Stemtoon A4 (A432).** Persoonlijke instelling in de kop (chip "A = patch / 440 / 432 / 415 / 442 / 443 / anders…", `sim/tuning.ts`, onthouden in de browser); de simulator telt log2(a4/440) V op bij elke pitch-kabel uit MIDI-IN en bij het klavier-gemak, de Teensy krijgt een controlPoke `a4` op elke MIDI-IN van de actieve patch (vluchtig, zie FW-13). "A = patch" volgt de A4-knop op het MIDI-IN-paneel. 2026-10-05. |
| ED-MI-4 | 1 | ✅ | **B1 — Modulatie-CV-outputs uit MIDI-in:** extra poorten `cv_mod` (mod-wheel CC1), `cv_bend` (pitch-bend, V/Oct, bereik via `bendRange`-knop in halve tonen) en `cv_cc1`/`cv_cc2` (vrij kiesbare CC-nummers via `cc1Num`/`cc2Num`-knoppen). Firmware: `MidiInModule::onControlChange`/`onPitchBend` + `setControl` voor cc-nummers/bereik, USB-MIDI handlers in `main.cpp`. Editor: module verbreed naar 12 HP met NOTE- en MOD-secties. Sim negeert de mod-poorten (geen mod-bron in de sim). Unit-tests `midiin_modwheel_and_cc_outputs` + `midiin_pitchbend_output_scales_with_range`. |

### 1.5 Intra-module meervoudigheid (C — groter ontwerp, deels klaar)

| # | Prio | Status | Item |
|---|---|---|---|
| ED-CG-1 | 2 | ⏳ | **CellGroups binnen één module.** Quad-VCO met één poly-kabel (N=4), mixer met per-kanaal pan + gedeelde volume. Scaffolding bestaat al (`CellGroup`-type, `Port.cellGroupId`, `role:'multi'`, voorbeeld `mmbQuadVcoShared`). **aanvulling agent:** *Editor-kant deels af — `ModulePanel` tekent nu per-cel een gestippelde box met `cel/N`-label (`computeCellBoxes`, rekent per-glyph extents zodat de box rond de volledige jacks/knoppen valt i.p.v. erbinnen), en er is een tweede voorbeeld `mmbQuadMixerShared` (per-cel pan + gedeelde volume) dat het per-cel-controls-geval toont naast de shared-controls quad-VCO. Resterend werk staat nu als losse items ED-CG-2 t/m ED-CG-4 + FW-PM-4.* |
| ED-CG-2 | 2 | ✅ | **Cel-expansie in `polyExpand`.** ~~Vandaag flattent `polyExpand.ts` alleen poly-*groepen van losse modules*~~ **Gedaan (iter-5.16):** `polyExpand.ts` resolvet nu elk kabeleind via `resolve()` naar `global` / `module` (heel-module-master) / `cell` (master-celpoort) / `follower`. Een master-kabel naar een celgroep (`kind:'cell'`) waaiert uit naar de genummerde celpoorten (`voct_1..voct_N`, `out_1..out_N`) via `cellPortInfo` (strip `_<n>`-suffix, match tegen `cellGroup.portIds`) + `buildCellGroupMap` (keyed `${moduleId}:${cellGroupId}`). Alle vier de combinaties (global→cel, cel→global genummerd/sum, cel↔cel, cel↔module-groep) werken. **Visueel:** master-celpoorten renderen als vierkante poly-jacks met groep-kleur-ring en de multi-module krijgt een `⊞ ×N cellen`-badge (`cellPolyMap` in `PatcherGraphPanel`). |
| ED-CG-3 | 2 | ⏳ | **Sim-routing voor multi-modules.** De browser-sim (`sim/AudioEngine.ts`) bouwt per module-instance één audio-node. Een `role:'multi'`-module met N cellen heeft N onafhankelijke signaalpaden (N osc's, N mix-cellen…) en moet dus N interne sim-nodes krijgen met de genummerde celpoorten als in/uitgangen, zodat de quad-VCO/quad-mixer hoorbaar werkt in de sim (nu klinkt alleen cel 1, of niets). Hangt samen met ED-CG-2 (zelfde celpoort-nummering). |
| ED-CG-4 | 3 | ⏳ | **Eén vierkante poly-poort per celgroep** i.p.v. N losse ronde poorten in de patcher (architectuur). De N celpoorten worden dan één poly-bus-poort die intern naar `_1.._N` expandeert — sluit aan op ED-CG-2. |

### 1.6 Persistentie & algemeen

| # | Prio | Status | Item |
|---|---|---|---|
| ED-GN-1 | 3 | ⏳ | **D1 — Centrale opslag:** REST-API (Node/Express) + SQLite op de Plesk-host; GET/PUT project-JSON per gebruiker; JWT-auth. |
| ED-GN-2 | 3 | ⏳ | **D2 — Gebruikersbeheer + sync.** Nodig voor externe Effect-switcher-tester. |
| ED-GN-3 | 2 | ✅ | **Rack-presets.** Nieuw preset-type (`RackPresetData`) bewaart één compleet rack incl. modules + voice-groups (zonder patches/kabels). Eigen tab in `PresetsModal`; laden (`addRackToProject`) voegt het rack met verse module-id's toe aan het project. |

### 1.7 Design-review fixes (UI/inspector — agent-batch)

| # | Prio | Status | Item |
|---|---|---|---|
| ED-RV-1 | 2 | ✅ | **Poly-kabel = centre-stripe i.p.v. stippel.** Poly-bus-kabels zelfde dikte als mono, met een dunne witte streep in de lengte (`BendableEdge` `data.poly`). |
| ED-RV-2 | 2 | ✅ | **MIDI-IN voices-display + steal grijzen.** `voicesDisp`-LED (`bindTo:'voiceCount'`); bij mono (`voiceCount≤1`) wordt `steal` inactief gemaakt via `disabledControlIds` in `ModulePanel`. |
| ED-RV-3 | 2 | ✅ | **Rack-inspector poorten/controls.** Per module klikbare **Poorten**- en **Controls**-lijsten met inline detail (signaal, richting, CV-formaat, event-kind, celgroep, bereik / knob-stap, switch-posities, display-binding). |
| ED-RV-4 | 2 | ✅ | **Per-poort vierkante poly-handle** in de patcher wanneer de poort echt poly is (`eventKind:'voice'` + `voiceCount>1`), anders rond. |
| ED-RV-5 | 2 | ✅ | **`Port.cvFormat`** (`analog`/`dcv12`/`dcv16`) + `CV_FORMAT_LABEL`; getoond in de rack-inspector en als patcher-tooltip-suffix. |
| ED-RV-6 | 3 | ✅ | **VCO eigen tune-CV-ingang** (pitch-bend zonder de hoofd-V/Oct te overschrijven). `VcoModule` heeft nu een `tune`-CV-input die bij `voct` wordt opgeteld vóór de Hz-conversie (`recomputeHz()`, `voct_`+`tune_` apart bewaard); editor-VCO heeft een `tune`-poort; de poly-test-patch bedraadt MIDI-IN `cv_bend` → VCO `tune` (globaal → group fan-out, dus elke stem). Octa-osc/quad-osc krijgen dezelfde tune-ingang zodra ze bestaan (FW-PM-1). |
| ED-RV-7 | 2 | ✅ | **AHDSR retrigger-modus (filter-wah-fix).** Diagnose van „wah niet op elke noot”: bij round-robin voice-allocatie wordt een stem hergebruikt terwijl zijn (trage/lange) filter-envelope nog in Release op een hoge waarde staat. `Ahdsr::setGate` retriggert dan vanaf de *huidige* waarde (klik-onderdrukking: `phaseTicks_ = value_*attackTicks_`), dus de attack „vervolgt” hoog i.p.v. omhoog te vegen → geen hoorbare wah. **Gedaan (iter-5.16):** per-envelope `retrig`/`reset`-toggle (`Ahdsr::retrig_`, control-id `retrig`|`reset`). Aan = elke rising edge herstart attack vanaf 0 (consistente sweep, filter-wah); uit = huidig klikvrij gedrag (amp-env). Default uit; de filter-env (`envFlt`) in de poly-seed staat op aan. Editor: `Reset`-toggle op `mmbAhdsr()`. Core-tests `ahdsr_default_retrigger_continues_from_current_value` + `ahdsr_retrigger_mode_restarts_from_zero`. |
| ED-RV-8 | 2 | ✅ | **CC/pitch-bend serial-logging.** `handleControlChange`/`handlePitchChange` in `main.cpp` hadden geen `Serial.printf` (i.t.t. note-on/off), dus de gebruiker zag pitch-bend/mod-wheel/CC níét in de log — terwijl de hele keten (`onControlChange`/`onPitchBend` → `readCvPort` `cv_mod`/`cv_bend`/`cv_cc*` → `tickBridge` elke 1 ms) al bestond. Nu loggen ze `[midi] cc …` resp. `[midi] bend …`. **Let op:** bend/mod hebben pas hoorbaar effect als de patch `cv_bend`/`cv_mod` ook ergens naartoe routet (de poly-seed bedraadt `cv_bend → VCO tune`, ED-RV-6) én de Teensy opnieuw geflasht + de patch opnieuw geseed is. |
| ED-RV-9 | — | ✅ | **Unison/spread + sim voice-allocatie (idee uit brondump #6).** Gedaan (2026-12-31): in de simulator gemeten (test `wasmMidiUnison`, bounce: vier stemmen op één toets, zweving met spreiding) en het recept-werkwoord `unison` erbij (Ctrl+K, AI, MCP `set_unison`). Luisteroordeel open. Oorspronkelijke tekst: Eén toets → N stemmen met detune-spread (unison) i.p.v. N losse noten; plus een volwaardige polyfone voice-allocatie in de browser-sim (nu speelt alleen de master-stem `in1`, zie SIM-LIMITATION). **Firmware-helft gedaan (iter-5.17):** `MidiInModule` heeft nu `unison_` + `spreadCents_`. Bij `unison` aan stuurt één toets álle stemmen (last-note via de mono note-stack: `onNoteOn` broadcast naar `[0..voiceCount)`, `onNoteOff` valt terug op de stack-top of laat alle gates zakken). `spread` (centen, 0..200) waaiert de stemmen symmetrisch uit rond het midden via `spreadOffsetV(v)` → V/Oct-detune op `voicePitchV`/`pitch`/`pitchK`. Editor: `Uni`-switch + `Sprd`-knop op `mmbMidiIn()` (rij y=66), grijs bij mono (`MIDIIN_MONO_DISABLED`). Core-tests `midiin_unison_drives_all_voices` + `midiin_unison_spread_detunes_symmetrically`. ~~**Nog open:** controleren of unison/spread ook in de browser-sim werkt.~~ (De poly voice-allocatie in de sim zelf is gedaan: ED-SM-3, 2026-09-06; sinds parity-stap 6 draait MIDI-In als wasm en doet de firmwareklasse het stemgedrag.) |
| ED-RV-10 | 2 | ✅ | **Mod-wheel (CC) via de editor-MIDI-bridge.** De live bridge (`TeensyLinkModal`) forwardde alleen note-on/off + pitch-bend; control-change (mod-wheel = CC1) viel weg, dus `cv_mod` bewoog niet bij spelen via de editor. Toegevoegd: `sendMidiCC()` (`teensyLink.ts`), `cc`-tak in de bridge-subscribe, `{"type":"cc"}`-frame + `MidiCcHandler`/`onMidiCc_` in `TeensyLink.h`, en `onMidiCc()` in `main.cpp` → bestaande `handleControlChange()` (→ `cv_mod`/`cv_cc*`). `WebMidiSource` emitte de `cc`-events al. fw 0.5.14. |

### 1.8 Patch-front en Reflex-pedalen (voorstellen 2026-10-03)

| # | Prio | Status | Item |
|---|---|---|---|
| ED-FR-1 | 1 | 🟡 | **Patch-front (black-box-kant van een patch).** Overdracht: [plans/patch-front-handover.md](plans/patch-front-handover.md). Speelmodus op de telefoon (toetsenbord, volledig scherm, panic, bewaren, standaardset) en stemtoon ✅ 2026-10-05. Stap 0–3 ✅ (2026-10-03/04: `Patch.fronts`, snoeien, `setPatchControl`, virtueel paneel, automatisch front, Front-tab met bewerker, rechtsklik "Op front zetten", bewaarcyclus, spelermodus); Schermtoetsenbord onder het front, ook op de telefoon (touch-action none, glijden, meerdere vingers) ✅ 2026-10-04. AI-frontrecept (3b: tools `get_front_candidates`/`propose_front`, knop ✨ AI-front) ✅ 2026-10-04. Vrij schikken (4) en `front.svg` voor de pool (6, met Imprint) ✅ 2026-10-04. Bewaren/Bewaar als in de speelmodus ✅ 2026-10-04. Open: signaalstroom-lijnen (4b, na ED-FL-1), macro's (5), front → bindings en labels op de Teensy (7), A/B-morph in de speelmodus (plan §9.8). `Patch.fronts[]`: benoemde selectie van controls en poorten met label en rasterlayout; waarden blijven in `controlState`. Front-tab, spelermodus, automatisch front voor patches zonder front, `front.svg` voor de pool. Voorstel: [plans/patch-front.md](plans/patch-front.md). |
| ED-ST-1 | 1 | 🔬 | **Editor-structuur.** Patchcontrole bij elke binnenkomst (controleren, deterministisch repareren met hernoemingen uit de firmware (✅ stap 6, 2026-12-24), AI voor de rest (✅ stap 7, 2026-12-24, nog niet met een echt model geprobeerd)); één patchcatalogus en patchkiezer (vervangt Poly ▾, Solo ▾, Stress ▾, seedknoppen, 📚 Pool); één transportbalk in beide modi (♩ TAP en ≣ Sporen ook na Binnenkijken; ✅ stap 2, 2026-12-24) met een vaste plaatsingstabel voor telefoon, desktop en volledig scherm; editors bij het moduletype (Page 4, DX7, Wave; ✅ stap 4, 2026-12-24). Plan: [plans/editor-structuur.md](plans/editor-structuur.md); vijf besluiten open (§8). |
| ED-RX-1 | 2 | 🔬 | **Reflex: pedaalcatalogus, klanksimulatie en FX LOOP naar Cortex.** Dun pedaalmodel in Reflex (~30 pedalen) met alleen een `sim`-verwijzing naar de wasm-kern van een bestaande effectmodule; Reflex-keten als synthetisch project door de `AudioEngine`; `midiProgram`/`midiCcOut` in de editor (MVP eerste gebruiker); `tp_mmb_fx_loop`; audio-I/O-kaart als hardwarestap. Voorstel: [plans/pedaalsimulatie-effect-switcher.md](plans/pedaalsimulatie-effect-switcher.md). |
| ED-FL-1 | 2 | 🔬 | **Signaalstroom per module (flow) in het contract.** Klein declaratief blokschema per moduletype (units + edges, controls en poorten per unit), als `// flow:`-regels in de firmware-headers, geparseerd door `contract_dump.py`; mermaid in de catalogus, blokschema in de inspector, afgeleide patchgraaf voor front en signaalpad-view (ED-PT-2). Voorstel: [plans/module-signaalstroom.md](plans/module-signaalstroom.md). |

---

## 2. Firmware (brain-software)

### 2.1 Note-gedrag & polyfonie

| # | Prio | Status | Item |
|---|---|---|---|
| FW-1 | 1 | ✅ | **Legato-gedrag** (mono): nieuwe noot bij nog-ingedrukte vorige → pitch-CV glijdt door zónder de envelope te hertriggeren (gate blijft hoog). **Gedaan (iter-5.16):** `MidiInModule` houdt bij mono+legato een note-stack bij (`monoStack_`, `monoPush`/`monoRemove`). Actief alleen wanneer `voiceCount()==1 && legato_` (`monoLegatoActive()`). Note-on terwijl een noot klinkt: gate blijft hoog (geen rising edge → envelopes hertriggeren niet), alleen `currentNote_[0]` (pitch) verandert. Note-off van de bovenste noot valt terug op de vorige stack-noot (gate hoog) tot de stack leeg is → gate laag. De `legato`-control schakelt dit (`setControl("legato")`, reset bij omschakelen). **Editor:** `legato`-control wordt grijs zodra `voiceCount>1` (`MIDIIN_POLY_DISABLED` in `PatcherGraphPanel`), spiegelbeeld van `steal` dat grijs wordt bij mono. Portamento-glide nog niet (apart, optioneel). Core-tests `midiin_mono_legato_holds_gate_and_falls_back` + `midiin_mono_legato_only_when_mono`. |
| FW-2 | 1 | ✅ | **Steal-strategie via config-push** instelbaar (Oldest/Lowest/Highest), gekoppeld aan de editor-control (ED-MI-3). `MidiInModule::setControl("steal", idx)` zet `VoiceAllocator::setStealStrategy`; index wordt geclamped op 0..2. Unit-test `midiin_steal_control_sets_strategy`. |
| FW-1b | 1 | ✅ | **Portamento / glide** (iter-5.17): echte pitch-glide bovenop legato. `MidiInModule` heeft nu een `tick()` (geen no-op meer; draait elke ~1 ms in de CV-loop, net als Lfo/Ahdsr) die per stem `pitchV_` met constante snelheid naar de doelnoot schuift. `glide`/`portamento`-control = tijd in **ms per octaaf** (0 = uit → directe sprong); werkt mono én poly. Eerste noot per stem snapt (geen sweep vanaf 0 bij power-up, `glidePrimed_`). `voicePitchV`/`pitch`/`pitchK` geven nu de geglede waarde. Editor: `Glide`-knop op `mmbMidiIn()` (rij y=66). Core-tests `midiin_glide_off_is_instant` + `midiin_glide_ramps_toward_target`. |
| FW-9 | — | ✅ | Mixer16 (`tp_mmb_mixer16`) + N=16. Zie release fw 0.5.7. |
| FW-10 | 1 | ✅ | **Hertrigger-flank per stem** — opgelost in fw 0.5.112 (gate twee tikken laag na steal en bij mono zonder legato; Mark hoorde het als "geen wah met sustain", 2026-10-13). Zowel voice-stealing als een nieuwe mono-noot zet `gate_[idx]` laag en binnen dezelfde aanroep weer hoog; de CvGraph bemonstert op 1 kHz en ziet die flank dus nooit — de envelope slaat niet opnieuw aan. Dezelfde klasse fout als de gate-collaps in de browser-sim (daar opgelost: gate laag, aanslag één blok later). Nodig: een retrigger-puls per stem die de CvGraph één tick laag houdt. Raakt de CvGraph, dus met oren erbij doen — zie `doc/todo-2026-09-20-teensy-aan-de-kabel.md`. |
| FW-12 | 2 | 🟡 | **MPE (Expressive E Osmose).** Verkenning in `doc/plans/mpe.md`. **Stap 1 ✅ (fw 0.5.70):** `press`/`pressK` (`0xD0`/`0xA0`) en `rel`/`relK` (release-velocity) door alle vier de paden, gemeten op de Teensy. Stap 2 `mpe`-schakelaar met kanaal-per-stem, per-kanaal bend/slide (`slideK`), `bendRange` tot 96, stap 3 Osmose eraan (via de pc; geen USB-host in de firmware). fw 0.5.69 heeft de bend al per stem in `voicePitchV` klaargezet (`bendPitch`). |
| FW-13 | 2 | 🟡 | **Stemtoon in MIDI-IN** (2026-10-05): control `a4` (Hz, 380–500, standaard 440) schuift elke pitch-uitgang log2(a4/440) V (A432 = −31,8 cent), niet `cv_bend`; hosttest. **Open:** (1) `tools/mmb-wasm/build.sh midiin` draaien zodat de wasm de knop ook kent (de simulator past hem nu zelf toe en stuurt `a4` bewust niet naar de wasm); (2) apparaatinstelling in EEPROM zodat de persoonlijke stemtoon van de speler de bank overleeft (nu een controlPoke uit de editor per patch); (3) flashen en op hardware stemmen. |
| FW-11 | 2 | ✅ | **Note-priority (PRIO).** `MidiInModule::monoWinner()` kiest last/low/high; mono én unison gebruiken hem. Hoorde eerder bij FW-1 als "accepted by the editor but not yet acted on". Trok meteen een ouder probleem recht: de monofone tak liep via de VoiceAllocator, die alleen klinkende noten kent, dus bij het loslaten van de bovenste toets viel de gate in plaats van terug te zakken naar een nog ingedrukte toets. Regels overgenomen uit Mutable Yarns (`note_by_priority`) en Surge (`releaseNotePostHoldCheck`). Core-tests `midiin_mono_priority_high_ignores_lower_keys`, `..._low_follows_the_lowest_key`, `midiin_unison_follows_the_priority_too`; de bestaande `midiin_mono_noteon_raises_gate_and_sets_pitch` legde het oude gedrag vast en is bijgewerkt. |

### 2.2 Standaard interne poly-modules (naast voice-groups)

Brondump gebruiker (idee), nagenoeg ongewijzigd overgenomen:

- Er is al de **quad-osc**. Eigenlijk is ook een **octa-osc** logischer met
  poly 8, die qua performance al wel goed lijkt te werken.
- **Werkt de quad-osc eigenlijk al in de firmware?**
  > **aanvulling agent:** *Nee. De quad-VCO bestaat momenteel alléén als
  > editor-scaffolding (`mmbQuadVcoShared`, `CellGroup`-type, `role:'multi'`).
  > Er is géén firmware-module voor; de firmware kent alleen losse VCO/VCF/VCA.
  > Zie ook ED-CG-1 (CellGroups) — dat is de editor-kant van ditzelfde idee.*
- **Octa-VCF en octa-VCA** zijn dan een logisch vervolg. Het maakt niet echt
  verschil voor de hoeveelheid werk die de Teensy heeft (denk ik), en ook de
  patches moeten worden uitgepakt naar N virtuele kabels tussen alles, maar het
  configureert wat makkelijker. Het komt ook overeen met wat ik in hardware wil
  gaan maken: een hardware-eurorack-module met een dCV-connectie die wél losse
  CV in/uit heeft, maar slechts **1 set globale controllers**.

| # | Prio | Status | Item |
|---|---|---|---|
| FW-PM-1 | 2 | ✅ | **Octa-osc VCO** — interne module met 8 detunable oscillatoren (`AudioSynthWaveform`); performance lijkt haalbaar bij poly 8. Firmware `tp_mmb_octa_vco` (`OctaVcoModule.h`): 8 cellen die wave/coarse/fine/level + een symmetrische `detune` (cents-spreiding) delen; per-cel `voct_1..8` in + `out_1..8` audio uit; gedeelde `tune` V/Oct-offset. Editor-seed `mmbOctaVco()` (OCTA-VCO-S, 20 HP, multi-module met CellGroup count 8). fw 0.5.13. |
| FW-PM-2 | 2 | ✅ | **Octa-VCF** — firmware `tp_mmb_octa_vcf` (`OctaVcfModule.h`): 8× SVF met gedeelde cutoff/res/CV-diepte/type; per cel in_N/cv_N/out_N + gedeelde cv-ingang. Paneel OCTA-VCF-S (20HP, CellGroup). fw 0.5.39. |
| FW-PM-3 | 2 | ✅ | **Octa-VCA** — firmware `tp_mmb_octa_vca` (`OctaVcaModule.h`): 8× multiply-VCA, per cel in_N/cv_N/out_N, gedeelde level. Paneel OCTA-VCA-S (16HP, CellGroup). fw 0.5.39. |
| FW-PM-4 | 2 | ⏳ | **aanvulling agent:** *Firmware-kant van CellGroups: één module-instance die intern N cellen draait en de patch-expand naar N virtuele kabels afhandelt (tegenhanger van ED-CG-1). Sluit aan op de hardware-dCV-module met 1 set globale controllers.* |

### 2.3 Audio-modules / geluidsbronnen

- **Multisampler (`tp_mmb_sampler`) — gebouwd 2026-09-06, op hardware verifiëren** (⏳ prio 1).
  Kern `mmb_dsp/sample_player.h`: keymap met key- én velocity-zones, 1–4 kanalen
  (interleaved, loop-punten op frame-niveau), vier loop-modes incl. `loop_sustain`,
  per zone root/tune/gain/pan/decay/release. `SamplerModule.h` laadt een `.mmbs`-bank
  (`mmb_dsp/sample_bank.h`) van SD naar PSRAM (`extmem_malloc`, heap-fallback) en
  speelt 8 stemmen. Editor: 🎹 Multisample-import (segmentatie, YIN, decay-fit,
  loop-zoeker, velocity-lagen) schrijft de `.mmbs`. **Nog te doen op hardware:**
  PlatformIO-build, `SD.begin(BUILTIN_SDCARD)` en `extmem_malloc` verifiëren, en de
  bank-index-conventie `/mmb/banks/NN.mmbs` uitproberen. Oorspronkelijke notitie: Eerst de
  opslagvraag: RAM op de Teensy (≤ ~100 KB vrij ≈ 1 s mono int16), de PSRAM-pads
  van de 4.1 (8–16 MB, chip solderen) of SD. Voorstel daarna: mono int16-sample per
  instantie, V/Oct + gate, start/end/loop/reverse, upload via een serial-frame zoals
  `dx7bank` (chunked), en dezelfde kern als wasm in de simulator (mmb-dsp-patroon van
  de tape echo). Clouds dekt intussen "live sampling" (freeze + korrels).

Brondump gebruiker (idee), nagenoeg ongewijzigd overgenomen:

- **Stereo VCA.**
- **Phaser en echo CV-ingangen.**
- **Comb-filter met CV-ingang** (om handmatig een phaser te maken) → indien niet
  bestaat, zelf bouwen. Ook een goed experiment om niet álles via de audio-lib
  te doen.
- **Meer VCO's:**
    - **FM**,
    - **wavetable**,
    - **draw waveshape** (zelf een golfvorm tekenen),
    - **fourier shaper** (analyseer een bestaand geluid met fourier-analyse en
      geef het verloop van de boventonen schematisch weer — ik denk dat de
      Fairlight ongeveer dat deed, o.a.) → een soort additieve synthese → heeft
      misschien de **FPGA-sidecar** nodig,
    - **string** (uit de audio-lib, ken ik niet, leuk om te wrappen),
    - **wat MI Elements ongeveer doet: physical modeling.** Wellicht ook te zwaar
      voor de Teensy, die toch geen DSP heeft? MI Elements gebruikt een ARM
      STM32 M7 meen ik.

| # | Prio | Status | Item |
|---|---|---|---|
| FW-AU-1 | 2 | ✅ | **Stereo VCA.** Firmware `tp_mmb_stereo_vca` (`StereoVcaModule.h`): één audio-in waaiert via een `AudioAmplifier` naar twee `AudioAmplifier`s (L/R). `vol`+`pan` als CV; equal-power pan-wet (`gainL=cos θ`, `gainR=sin θ`, `θ=(pan+1)·π/4`), pan-CV 0 = midden, −1 = links, +1 = rechts. Editor-seed `mmbStereoVca()` (ST-VCA, 6 HP). fw 0.5.15. |
| FW-AU-2 | 2 | ✅ | **CV-ingangen op phaser en echo** (rate/depth/delaytime stuurbaar). Echo `tp_mmb_echo` (`EchoModule.h`): `AudioEffectDelay`-feedbacklus (max 500 ms) met CV op `time` (sec), `feedback`, `mix`. Phaser `tp_mmb_phaser` (`PhaserModule.h`): custom 6-traps all-pass `AudioStream` met CV op `rate`/`depth`. Seeds `mmbEcho`/`mmbPhaser` uitgebreid met CV-poorten. fw 0.5.15. |
| FW-AU-3 | 3 | ✅ | **Comb-filter / resonator met CV-ingang.** Firmware `tp_mmb_comb` (`CombModule.h`): getunede `AudioEffectDelay`-feedbacklus (0.2–50 ms), V/Oct-CV stemt de toonhoogte (0V=C4), `coarse` semitone-offset, CV op `feedback`/`mix`. Hoge feedback → gestemde resonator. Editor-seed `mmbComb()` (COMB, 6 HP). fw 0.5.15. |
| FW-AU-4 | 2 | ✅ | **FM-VCO.** Firmware `tp_mmb_fm_vco` (`FmVcoModule.h`): wrapt `AudioSynthWaveformModulated`; audio-FM-in moduleert de carrier-frequentie, `fm_amt` = FM-diepte in octaven. Editor-seed `mmbFmVco()` (FM-VCO, 8 HP). fw 0.5.15. |
| FW-AU-5 | 2 | ✅ | **Wavetable-VCO.** Firmware `tp_mmb_wt_vco` (`WtVcoModule.h`): `AudioSynthWaveform` met `arbitraryWaveform`, 6 additief opgebouwde banks (saw/square/triangle/orgel/25%-pulse/vocaal-formant), `bank` selecteert. Editor-seed `mmbWtVco()` (WT-VCO, 8 HP). fw 0.5.15. |
| FW-AU-6 | 3 | ✅ | **Draw-waveshape VCO.** Firmware `tp_mmb_draw_vco` (`DrawVcoModule.h`): `AudioSynthWaveform` arbitrary-table; editor pusht een single-cycle tabel via het `wavetable`-serieframe (zie FW-LIVE-1), firmware resamplet naar 256 punten via RTTI-vrije `Module::setWaveformData()`. Editor-seed `mmbDrawVco()` (DRAW-VCO, 8 HP; teken-UI nog minimaal). fw 0.5.15. |
| FW-AU-7 | 3 | 🔬 | **Fourier-shaper VCO** — *2026-10-10: in de editor gedaan als UIT SAMPLE op Page 4 van de CMI-stem ([plans/fairlight.md](plans/fairlight.md) §6); on-device analyse blijft open.* — fourier-analyse van bestaand geluid, boventoon-verloop schematisch (Fairlight-achtig, additieve synthese); mogelijk FPGA-sidecar nodig. *Onderzoek: haalbaar op de Teensy zelf — de Audio-lib heeft `AudioAnalyzeFFT1024`/`FFT256`, `analyze_notefreq` en `analyze_tonedetect`. Een bestaand instrument-sample kan dus on-device op harmonische inhoud geanalyseerd worden.* |
| FW-AU-8 | 3 | ✅ | **String-VCO** — Karplus-Strong / string-object uit de audio-lib wrappen. Firmware `tp_mmb_string` (`StringModule.h`) wrapt `AudioSynthKarplusStrong` → `AudioAmplifier`; Gate rising-edge tokkelt op de V/Oct-pitch, `pluck` regelt de aanslag-helderheid, `level` de output. `pluck` en `level` ook als CV-ingang (fw 0.5.15). Editor-seed `mmbString()` (STRING, 6 HP). fw 0.5.13. |
| FW-AU-9 | 3 | 🔬 | **Physical-modeling-VCO** (MI-Elements-achtig); mogelijk te zwaar voor Teensy (geen DSP); MI Elements gebruikt ARM STM32 M7. *Onderzoek: Teensy 4.1 = Cortex-M7 @ 600 MHz mét FPU — krachtiger dan MI Elements' STM32F4 (M4 @ 168 MHz). Karplus-Strong (FW-AU-8) is al een simpel physical model; modale/Elements-achtige synthese is haalbaar voor een beperkt aantal stemmen. De M7 heeft de headroom die hier eerder als ontbrekend werd ingeschat.* |
| FW-AU-17 | 2 | ✅ | **FOF-VOICE zangoscillator.** `tp_mmb_fof`: gedeelde header-only kern met vijf formantresonatoren; continue `A-E-I-O-U`-morf, tone, aspiratie en vibrato. Asymmetrische glottale bron met `Voice`-control; vanaf 2026-10-01 ook velocitygevoelig volume/fonatie met behouden release en een `pressure`-ingang (doorlopende expressie: −6 dB vloer, meer aspiratie, zachtere sluiting; ongepatcht sample-exact de oude stem; na luisterronde 1 herbalanceerd naar minder volume en meer klank). CV op alle expressieknoppen (`vowel`, `breath`, `vibrato`, `voice`) en een `*_amt`-attenuator per CV-ingang; vibrato tot een halve toon. Fonemenmotor met 46 lettergrepen (`syl` 0-45 + `syl_cv`, `next`/`reset`-stapingangen, display): doo, da, de hele Vader Jacob, na/hee/djoed, Olifantje in het bos met synthetische plosieven (locus-vergelijkingen, voice bar, diffuse burst, F0-dip), nasalen, fricatieven, l/r/j/w, tweeklanken en slotmedeklinkers bij het loslaten; intrinsieke toonhoogte/niveau/adem per klinker aan de kaakopening; klinkertabel, duren en de medeklinkerspectra (huig-r, ch/g met 16-18 Hz schraap, lage v, ui-verloop) gekalibreerd op pim (`render-fof-syllables.mjs` + `formant-compare.py`); paneel 16 HP. Zes luisterrondes verwerkt. Dezelfde kern draait via wasm en als Teensy `AudioStream`. Mono-seed onder `Poly` verbindt velocity en vernieuwt oude FOF-definities. Audioregressies, acht gerichte editorcontracttests en Teensy-build slagen. Meetmatrix (`tools/mmb-wasm/render-fof-matrix.mjs`): aliasing ≤ −52 dB tot 880 Hz, −34 dB bij 1760 Hz met Voice 0. Luistertest op oor en Teensy-proef volgen. Zie [stem-als-instrument](plans/stem-als-instrument.md) en [fof-voice-overdracht](plans/fof-voice-overdracht.md). |
| FW-LIVE-1 | 2 | ✅ | **Live control-sync.** Knob-/control-wijzigingen in de editor gaan via een `controlPoke`-serieframe (`{type,mod,ctrl,v}`) direct naar de Teensy zonder volledige config-push: `ProjectRuntime::pokeControl()` past de control live toe (via `setControl`) én persist't 'm in de actieve patch (`controlState`), zodat een latere volledige push een no-op is. Hot-path (geen ack). Ook nieuw: `wavetable`-frame + `ProjectRuntime::setWaveform()` voor FW-AU-6. Editor: `sendControlPoke()`/`sendWaveform()` in `teensyLink.ts`, gekoppeld aan beide `setControl`-paden in `PatcherGraphPanel.tsx`. fw 0.5.15. |

### 2.4 Effecten

- **Tape echo (`tp_mmb_tape_echo`) — op hardware verifiëren** (⏳ prio 1, gebouwd
  2026-09-06). Header-only kern `firmware/lib/mmb-dsp/mmb_dsp/tape_echo.h` (int16-band
  1 s ≈ 96 KB heap, wow/flutter, verzadiger, toon-LP, HP tegen DC, feedback tot 1,1);
  `TapeEchoModule.h` + registratie in `RegisterAllModules.h` + `lib_deps mmb-dsp`. De
  kern is via de wasm-build gecompileerd en getest (repeats 0,43 → 0,24 → 0,14 bij
  fbk 0,6); de AudioStream-wrapper is nog **niet** met PlatformIO gebouwd/geflasht.

Brondump gebruiker (idee), nagenoeg ongewijzigd overgenomen:

- **Stereo echo met CV-aansturing.**
- **Compressor met lichte overdrive** (buizen-emulatie).
- **…** (lijst open).

| # | Prio | Status | Item |
|---|---|---|---|
| FW-FX-1 | 2 | 🟡 | **Stereo echo met CV-aansturing** (delaytime/feedback via CV, tap-tempo). De stereo-echo's met CV op tijd, feedback en mix bestonden al (STEREO TAPE ECHO, DIGITAL ECHO, fw 0.5.71). **2027-01-01 (fw 0.5.138): tempo-sync en tap tempo op de DIGITAL ECHO** (Sync met nootwaarden, Tempo volgt de patch, Clk-ingang; gedeelde kern `mmb_dsp/tempo_sync.h`). **Fw 0.5.140: hetzelfde op de STEREO TAPE ECHO**, die een te lange nootwaarde halveert (band van één seconde). **Fw 0.5.141: dat halveren ook op de DIGITAL ECHO.** **Open:** luisteren, flashen. |
| FW-FX-2 | 3 | ✅ | **Compressor met lichte overdrive** (buizen-emulatie); basis `AudioEffectCompressor` + saturatie. *De stock Audio-lib heeft géén compressor*, dus firmware `tp_mmb_comp` (`CompDriveModule.h`) bevat een custom `AudioEffectCompDrive` AudioStream: feed-forward peak-compressor (threshold/ratio/attack/release/makeup) gevolgd door een tanh soft-clip overdrive (`drive`). CV-ingangen op `threshold` en `drive` (fw 0.5.15). Editor-seed `mmbComp()` (COMP, 6 HP). fw 0.5.13. |
| FW-FX-4 | 2 | ✅ | **Effectenbatch 2026-09-25 (fw 0.5.71):** stereo tape echo met cross-feedback, vintage digitale echo (12-bit, modulatie, stereo), BBD-chorus/flanger (mono → stereo), ringmodulator (clean/diode, externe carrier) en analoge octaver (OC-2-flip-flop, CV op de niveaus). Kernels in `mmb_dsp`, wasm-spiegels, panelen, Solo ▾-combinaties; op de Teensy gemeten. **Batch 2 (fw 0.5.72):** harmonizer (twee stemmen, pitch-synchroon venster, V/Oct), plaat/veergalm (Dattorro + dispersieve veren), tremolo (amp/opto/harmonic/pan), stereo phaser. **Batch 3 (fw 0.5.73/0.5.78):** vibe (univibe-familie), rotary (Leslie-stijl, instelbare snelheden), shimmer, korrelstand in de harmonizer. Open ideeën: gated reverb. |
| FW-13 | 1 | 🟡 | **Stap 1+2 ✅ (fw 0.5.74–0.5.77):** hergebruik per type, buffers los tijdens parkeren, editor stuurt alle knoppen mee, STK-OOM per instrument, echo's naar PSRAM — tien pushes achter elkaar klinken, heap stabiel. **Open, stap 3:** modules écht uit de AudioStream-lijst halen en vrijgeven (en onRetire/onReuse voor Clouds/Rings/Elements/Plaits/sampler). Oorspronkelijk: **Retired-pool lekt: tweede config-push met STK = stilte.** `ProjectRuntime::applyConfig` zet verdwenen instanties in een pool die nooit vrijkomt (AudioStream-lifetime); na één re-push met nieuwe id's is `heapFree` 0 en blijft de nieuwe STK-stem stil (`retired 20`). De editor-optimizer houdt id's stabiel, maar elke seed/recept-push met nieuwe id's lekt. Fix-richting: instanties echt vrijgeven na een quiesce (disconnect, één audioblok wachten, dan delete buiten de ISR), of een vaste pool per type hergebruiken. Gezien 2026-09-25 bij het meten van de effectenbatch. |
| FW-FX-3 | 3 | 🔨 | **Emulaties van beroemde compressors** (plan: [`doc/plans/vintage-compressors.md`](plans/vintage-compressors.md); FET, Opto, VCA-bus, Vari-mu, Program EQ en Diodebrug gebouwd in fw 0.5.58–0.5.63; nog open: inregelen op het oor). EQ-spoor: [`doc/plans/vintage-eq.md`](plans/vintage-eq.md), Console EQ (fw 0.5.64) en Para EQ (fw 0.5.65) klaar; Air/Tilt open, bv. een FET-type (1176: snel, agressief, all-buttons), opto (LA-2A: traag, programma-afhankelijk), VCA-bus (SSL: strak, lijm) en variable-mu (Fairchild: buizen). Als modi of losse modules naast `tp_mmb_comp`. De kern in `mmb_dsp`, zodat de sim meedoet. Let op: een compressor ná een module kan wat die module al hard op ±1 afknipte niet herstellen (16 bits tussen modules), daarom zit de limiter van de sampler (fw 0.5.57, `mmb_dsp/limiter.h`) in de sampler zelf. |

### 2.5 Sequencer

Brondump gebruiker (idee), nagenoeg ongewijzigd overgenomen:

- De **sequencer ook bouwen in de firmware**.
- **Nadenken over hoe een sequencer poly werkt.**

| # | Prio | Status | Item |
|---|---|---|---|
| FW-SQ-1 | 2 | ✅ | **Sequencer in firmware** (nu alleen editor/sim). Core-`CvModule` `tp_mmb_seq8` (`Seq16.h`/`Seq16.cpp`, host-testbaar): 16 stappen semitone-offset, root/rate/gate/length/run-modi (Free/Off/Gate), interne 1 kHz-klok óf externe `clock`/`reset`-ingang, V/Oct-`cv` + `gate_out` + `trig` uit, `voct_in` transpose. 8 host-tests in `test_seq16.cpp`. Editor `mmbSeq8()` bestond al en matcht de port-/control-ids. fw 0.5.13. |
| FW-SQ-2 | 2 | 🔬 | **Poly-sequencer-ontwerp** — hoe werkt een step-sequencer N-stemmig; integratie met PolyGroup-expand. |

### 2.6 Modulatoren en klassiekers (doorlichting 2026-10-02)

Uit [`doc/plans/modulecollectie-analyse-2026-10.md`](plans/modulecollectie-analyse-2026-10.md): wat er aan CV-modulatoren, synthese en effecten miste.

| # | Prio | Status | Item |
|---|---|---|---|
| FW-CV-7 | 2 | 🟡 | **CV-pakket**: Clock, Euclid, Turing, Branches, Chaos, LFO-8, Slope, Logic en de firmwarekant van S&H. Gebouwd en getest in wasm (2026-10-02), Teensy-build slaagt. **Open:** luisteren, flashen, panelen in de browser nalopen. |
| FW-AU-18 | 2 | 🟡 | **West Coast en klassiekers**: Folder, LPG, Drive, Freq shift, Acid, Rungler, Organ. Gebouwd en getest in wasm (2026-10-02). **Open:** luisteroordeel (vooral het orgel voor de Rotary), CPU op de Teensy (Organ met alles open; de 4× oversampling van Folder en Drive). |
| FW-CV-8 | 2 | 🟡 | **Arpeggiator** (`tp_mmb_arp`) gebouwd (fw 0.5.96, 2026-10-07): hoort zelf de toetsen, Up/Down/Up-Down/Random/Played, 1–4 octaven, tempo of externe klok, latch. **Open:** flashen en luisteren; per-stem-uitgangen (poly-arp) en een arp die een PolyGroup vasthoudt. |
| FW-CV-9 | 2 | 🟡 | **Tempo: MIDI-clock en tap tempo.** Editorkant gebouwd (2026-10-09, `doc/plans/tempo.md`): één tempo per patch, alle tempoknoppen volgen, ♩ TAP, MIDI-clock volgen (live), song met sporen is de baas. **Open:** de brain volgt MIDI-clock zelf (zonder editor, met Start/Stop) en tempo uitsturen als MIDI-clock. |
| FW-CV-10 | 3 | ⏳ | **Meer modulatoren**: CV-recorder/looper, sequentiële schakelaar, burst/ratchet, toonhoogtevolger (audio → V/Oct). **Gebouwd 2026-12-29 (fw 0.5.131): toonhoogtevolger** als PITCH (`tp_mmb_pitch`, YIN). Open: proberen met een stem en een snaar via AUDIO IN, rekentijd op de Teensy. |
| FW-AU-19 | 3 | 🟡 | **Tweede ronde emulaties**: complex-oscillator (`tp_mmb_complex`), SEM-filter (`tp_mmb_sem`), wah met klinkerstand (`tp_mmb_wah`), ensemble (`tp_mmb_ensemble`) en elektrische piano (`tp_mmb_epiano`). Gebouwd en getest in wasm (2026-10-02), Teensy-build slaagt. **Open:** luisteroordeel, vooral de E-piano (verhouding grondtoon/octaaf/bel) en aliasing bij hard gespeelde hoge noten. |
| FW-AU-20 | 3 | ⏳ | **Volgende emulaties**: karakterfilters (Steiner-Parker, Wasp, Polivoks), de resten van de 808/909 (clap, toms, cowbell), hall-galm (FDN), gated reverb. **Gebouwd 2027-01-01 (fw 0.5.139): de drie karakterfilters** als één module CHARACTER (`tp_mmb_charvcf`, Model-knop); modellen naar het principe, niet geijkt. Open: luisteren, ijken naast opnames of schema's (Circuit Studio), aliasing meten, rekentijd op de Teensy. **808-resten (2027-01-01): clap, toms en koebel zitten al in de CR-8000** (808-schakelingen volgens de Service Notes, elk met een eigen gate-ingang); wat nog kan is een losse 808-drum met Tune/Decay/Tone per stem, zoals de CR-78-module. De hall-galm bestaat (HALL, fw 0.5.113); gated reverb is open. **Gebouwd 2026-12-28 (fw 0.5.128): Casio VL-1** als VL-TONE en VL-RHYTHM, naar de open emulatie van PolyValens. Open: luisteren, ijken tegen een echt apparaat (pulsbreedtes, envelope-tijden, toonhoogte van Po/Pi, vibrato/tremolo), rekentijd op de Teensy. **Gebouwd 2026-12-29 (fw 0.5.129): Roland CR-8000** als ritmebox (`tp_mmb_cr8000`), stemmen naar de afregeltabel van de Service Notes. Open: luisteren, de filters uit het schema overnemen, de ritmes van het origineel (ROM), rekentijd op de Teensy. **Gebouwd 2026-12-29 (fw 0.5.130): Casio CZ** als stem met phase distortion (`tp_mmb_cz`), twee lijnen, acht golfvormen. Open: luisteren, ijken tegen een echte CZ, de envelopes in acht stappen, rekentijd op de Teensy. **Gebouwd 2026-12-29 (fw 0.5.132): AY-3-8910 / YM2149** als `tp_mmb_ay` (drie blokgolven, ruis, envelope, Buzz). Open: luisteren, vergelijken met een echte chip of een bekende emulatie, rekentijd op de Teensy. |
| FW-AU-22 | 2 | 🟡 | **Synthex** (`tp_mmb_synthex`) gebouwd (2026-10-02). **Open:** Split/Double, de 4-sporensequencer, karakter afstemmen op een echte Synthex of opname, flashen. Zie [`doc/plans/synthex.md`](plans/synthex.md). |
| FW-AU-23 | 3 | 🟡 | **Tube** (`tp_mmb_tube`) gebouwd (2026-10-02): buizenoverdrive met een Amp-stand (twee triodes, Fender/Marshall/Vox-stack, eindtrap met sag, kast) en een Studio-stand (één triode, trafo). **Open:** luisteren, eigen kast-IR, flashen. Zie [`doc/plans/tube.md`](plans/tube.md). |
| ED-LBL-1 | 3 | 🟡 | **Labels per control** (`Patch.controlLabels`): editorkant gebouwd (2026-10-03). **Open:** labels in de config-payload naar de Teensy, `Module::setLabel`, tonen op een fysieke PADS-kaart of surface-display. Zie [`doc/plans/control-labels.md`](plans/control-labels.md). |
| FW-AU-21 | 2 | 🟡 | **Percuter** (`tp_mmb_percuter`) gebouwd (2026-10-02). **Open:** echte cartridges omzetten en luisteren, demopatch met een echte bank, flashen. Zie [`doc/plans/percuter.md`](plans/percuter.md). |
| FW-SQ-3 | 2 | 🟡 | **Ritmebox** (`tp_mmb_rhythm`): 15 CR-78-ritmes gebouwd (2026-10-02). **2027-01-01 (fw 0.5.137): Samba, Mambo, Cha-cha, Beguine en Rhumba erbij** uit een scherpere scan (20 ritmes). **Fw 0.5.140: de zeven fill-ins** (Fill, Every, Fill!-knop en -ingang). **Open:** Rhumba controleren (claves en accenten zijn een aanname), luisteren, flashen, Rock 4/Disco controleren, Elka-ritmes (ROM-uitlezing of op het gehoor). Zie [`doc/plans/ritmebox.md`](plans/ritmebox.md). |
| ED-BK-1 | 2 | 🔬 | **Bank-store**: banken krijgen een uuid en revisie, de patch verwijst naar de bank in plaats van naar het nummer, meer dan 16 plekken. Voorstel met drie open besluiten: [`doc/plans/bank-store.md`](plans/bank-store.md). |
| FW-CV-11 | 2 | ✅ | **Testbediening**: Pads, Faders, Knobs (2026-10-02). |
| FW-AU-24 | 2 | ⏳ | **Aliasing rest** (uit [`dsp-check-2026-10.md`](dsp-check-2026-10.md) §5, 2026-10-11): (1) ~~**Ladder** boven Drive 1~~: gedaan in fw 0.5.103, eigen kern `mmb_dsp/ladder.h` (Drive 4: −35 → −115 dB); de grootste bron was een 16-bit-uitgang die boven ±1 omklapte. (2) ~~**Tube Amp op vol**~~: gedaan in fw 0.5.125 (−38 → −69 dB; de hele keten binnen één oversampler, ADAA zonder bibliotheekaanroepen). (3) ~~**Fuzz**~~: gedaan in fw 0.5.125 (−44 → −61 dB; laagdoorlaat tussen de trappen). **Open:** rekentijd van Tube en Drive op de Teensy meten (`bench`), zie [`dsp-check-2026-10.md`](dsp-check-2026-10.md) §9. (4) **MS-20** oscilleert alleen met drive, en dan een kwint te laag: beluisteren en vergelijken met Circuit Studio. De test `sim/wasmAlias.test.ts` heeft de grenzen. |
| FW-MOD-1 | 2 | ⏳ | **Knoppen en poorten die niet doen wat het paneel zegt** (gevonden bij het schrijven van de modulepagina's, 2026-10-12; de sitetekst beschrijft het echte gedrag, correcties in `editor/site/modules/site-modules.json`). ~~**VCA**: Gain en Resp deden niets~~ — opgelost in fw 0.5.108 (Gain + CV, Lin/Exp). ~~**VCO**~~ FM werkt, Sync weg (fw 0.5.109). ~~**Stages**~~ labels R/S/H/A en Rate werken (fw 0.5.109); EOC is hoog tijdens segment 1 (zo beschreven). ~~**LFO**~~ Gate op het paneel (fw 0.5.109). ~~**CV-ingangen met "+"**~~ tellen op (fw 0.5.110). ~~**OUT**-tekst, **Elements reverb**-uitleg, **Clock**/patchtempo (overal 20–300) en **COMP** T+/D+ (telden niet op)~~ — opgelost 2026-12-24 (fw 0.5.123). ~~OUT met alleen L gepatcht~~: L is doorverbonden naar R (fw 0.5.124, besluit Mark 2026-12-24). Ook in de plugins (`PatchEngine.h`, gemeten). **Open:** dezelfde regel in de offline-render (`tools/mmb-wasm/offline-host.mjs`). **DX7**: licentie van de ingebouwde fabrieksbanken (.syx) nagaan vóór publicatie elders. |
| FW-BEADS-1 | 2 | ⏳ | **Beads: delaystand te zwaar op de Teensy** (gemeten 2026-10-13, fw 0.5.112): korrels 9–17 %, wavetable 14 %, maar de delaystand (Size helemaal open) 54–58 % (Tape+ 29 %), ongeacht Density, feedback of hoe ver terug hij leest. Op de pc kosten delay en korrels precies even veel (native timing), dus het zit in de Teensy: verdacht zijn de PSRAM (opnamebuffer, 768 KB) en de code in QSPI-flash (`.text.mmbdsp`). Uitzoeken met `bench`, eventueel de multitap-code naar ITCM of een kleinere buffer in RAM2 voor de delaystand. |
| FW-EL-5 | 3 | ⏳ | **Losse 5× Elements-firmware weer bouwbaar** (Mark 2026-10-12: "moeten we een keer apart kijken, misschien terug naar 4×"). De huidige broncode (`firmware/app-elements`) past niet meer: `firmware/core` is sinds juni gegroeid, RAM1 komt 32 KB tekort bij 5 stemmen. Wat er op die Teensy staat (fw 0.5.5) bouwt alleen vanaf commit `4418c66` (zo op 2026-10-12 teruggezet). Opties: terug naar 4 stemmen, of de app los van de gedeelde core linken / buffers naar RAM2. De patchbank (19 programma's) is gered in `sounds/Elements/`; let op dat een nieuwe build dezelfde `BankFile`-layout houdt, anders schrijft `PatchBank::begin` een lege bank. |
| ED-PNL-1 | 3 | ⏳ | **Ingangen die de firmware heeft maar het paneel niet** (audit 2026-10-12, na Elements in fw 0.5.111): ~~Clouds Mix CV en Pitch CV~~ (op het paneel, 2026-10-12), ~~Plaits Level CV, Peaks Accent CV~~ (op het paneel, 2026-12-24), ~~Compressor Threshold CV~~ (stond al op het paneel als T+; telt sinds fw 0.5.123 op bij de knop, ook in de wasm). ~~CV-ingangen die de originelen van Rings, Plaits en Clouds wel hebben en wij niet~~ nagelopen 2026-12-30: Rings FM, Plaits FM en Model erbij (fw 0.5.133, nog niet geflasht); Clouds was compleet. **Open:** de audio-ingang van Rings op de Teensy (de wasm heeft hem; de firmware moet 44,1 naar 48 kHz omrekenen en dat is zonder Teensy niet te meten). |
| ED-PNL-2 | 3 | ⏳ | **Paneelweergave: origineel / dag / nacht** (Mark 2026-10-12: "een dag en nacht stand of 'origineel' of donker stand komt nog wel een keer"). Bv. Elements op zijn crème MI-paneel naast de donkere MMB-weergave. |
| FW-SA-1 | 2 | ⏳ | **Zelfstandig spelen: patches op de SD-kaart** (genoteerd 2026-10-11, Marks vraag). De Teensy bewaart na het uitzetten niets behalve de sample- en lyricbanken (`/mmb/banks`, `/mmb/lyrics`): patches, knopstanden en de CMI-golfvormen komen bij elke start van de editor. Voor spelen zonder pc moeten de patches op de kaart, **en de CMI-tabellen erbij** (de Teensy kan geen golfvormen uit een Page 4-profiel rekenen): per patch de uitgerekende tabel (~8 KB per CMI-stem), of de hele CMI-bank (32 tabellen, ~270 KB) om op de Teensy zelf van klank te wisselen (knop of program change). Zie [`plans/fairlight.md`](plans/fairlight.md) §8. |
| ED-RC-1 | 3 | ✅ | **Receptcatalogus bijgewerkt** (2026-12-24, zie RELEASE-LOG): alle interne modules staan in `recipe/catalog.ts` met korte naam, soort en zoekwoorden; `recipe/catalog.test.ts` eist dat een nieuwe module erin komt. |

---

## 3. Hardware — brain

| # | Prio | Status | Item |
|---|---|---|---|
| HB-1 | 2 | 🔬 | **Bus-keuze brain ↔ breakouts:** SPI vs CAN vs UTP. Voorlopige voorkeur SPI (snel, één bus); CAN/UTP als alternatief. CV is traag genoeg, latency moet wel strak. |
| HB-2 | 2 | 🔬 | **Reken-platform definitief:** Teensy 4.1 als audio/CV-brain vs RPi/sterker. Teensy bewezen voor N=8 audio; CV-matrix kan apart. |
| HB-3 | 1 | ✅ | **MCU-keuze:** ESP32-S3 **N32R16V** (32 MB flash, 16 MB OPI-PSRAM). Zie release-log. |
| HB-4 | 2 | 🔬 | **Poly CV-out DAC:** DAC8568 (16-bit, 8-kanaals, SPI) — evaluatie afronden, BOOST-eval. |
| HB-5 | 3 | 🔬 | **Effectenkaart voor zware galm (CONV lang/true stereo, Cloud Seed volledig).** Als de Teensy (PSRAM-bandbreedte) de grens is: een tweede rekenbord op de bus met een audioverbinding (I2S/TDM, nog niet in de busspec). Kandidaten: Daisy Seed (STM32H750, 64 MB SDRAM, ~€30, zelfde werkwijze), Raspberry Pi CM/Pi 5 (Linux, alles kan; latentie alleen op het natte pad, booten en SD als nadelen), FPGA (ervaring in het project; sterk in veel kanalen en routering met vaste latentie, minder voor lange convolutie zonder snel extern geheugen). Eerst CONV op de Teensy meten (doc/plans/conv-reverb.md). |

---

## 4. Hardware — modules

| # | Prio | Status | Item |
|---|---|---|---|
| HM-1 | 1 | ✅ | **Standalone MIDI IN/OUT** — discreet schema (6N138 + 2N3904), BOM bekend. Zie release-log. |
| HM-2 | 2 | ⏳ | **Analoge VCF** (CEM3320 of AS3320) + **VCA-breakout**; firmware-support als externe module-types. |
| HM-3 | 3 | ⏳ | **Analoge octa-osc** breakout (hardware-tegenhanger van FW-PM-1). |
| HM-4 | 3 | 💡 | **Analoge FX-kaarten** (verkenning 2026-09-24: [`doc/plans/analoge-fx-verkenning.md`](plans/analoge-fx-verkenning.md)): Console EQ met VCA-gestuurde gains en geschakelde frequenties; hybride compressor-kaart (VCA/FET/opto/diodebrug als gain-element) met een lokale sub-brain met FPU (RP2350 of STM32G4) die de `mmb_dsp`-detector draait; Pultec met gyrators. Eerst breadboard-avond voor de sub-brain. |
| HM-4 | 2 | ⏳ | **CV-breakout-boards** (DAC8568-based) — meerdere CV/gate-uitgangen per board, via de brain-bus. Sluit aan op de dCV-module met losse CV-in/uit maar 1 set globale controllers (zie 2.2). |

---

## 5. Begripsverheldering (legato / last / voice-stealing)

Gevraagd door de gebruiker; vastgelegd zodat de items hierboven kloppen.

- **Mono** — elke noot zet nieuwe pitch-CV én hertriggert de envelope (nieuwe gate-puls). Eén stem.
- **Legato** — een nieuwe noot terwijl een vorige *nog ingedrukt* is: pitch-CV
  glijdt naar de nieuwe noot **zonder** de envelope te hertriggeren (gate blijft
  hoog). Typisch voor blazers/strijkers. **Status: nog NIET gebouwd** — het label
  staat op de Mode-switch, maar er is geen gedrag in editor-sim of firmware
  (zie ED-MI-2 / FW-1).
- **Last** — *monofone* note-priority: bij meerdere ingedrukte toetsen volgt de
  synth altijd de **laatst aangeslagen** noot (tegenover "low" = laagste of
  "high" = hoogste). Bij loslaten valt hij terug op de nog-ingedrukte noot die
  daarvóór klonk. Gaat dus alléén over mono met meerdere toetsen.
- **Voice-stealing** (polyfonie) — wélke klinkende stem wordt afgepakt als alle
  N stemmen bezet zijn en er een nieuwe noot komt. De firmware-`VoiceAllocator`
  kan al **Oldest / Lowest / Highest** (last-note priority bij release,
  oldest-steal als default), maar dit is in de editor **niet kiesbaar of
  doorpushbaar** (zie ED-MI-3 / FW-2).

## 6. Panels & telemetrie (sessie 2026-07-06)

- **ED-P-1 — Panels los exporteren/importeren.** ✅ (0.5.42-sessie) `panelIO.ts` + Panels-toolbarmenu, mmb-panel.v1 (ModuleType+visual); import upgradet in-place.
- **ED-P-1b (oorspronkelijk):** ↓ Exporteer pakt nu het hele
  project; gewenst: één paneel (ModuleType + visual) als los JSON-bestand
  exporteren/importeren, richting een `panels/`-bibliotheek. Panels zijn
  logisch 1→* t.o.v. ModuleType (zie doc/architecture/mmb-moduletype-panel.puml).
- **ED-P-2 — VU/clip-meter.** ✅ (0.5.42-sessie) bargraph in de status-strip (buiten de patcher-renderer). Echte meter óp het OUT-paneel-SVG blijft open (patcher-renderer + live telemetrie).
- **ED-P-2b (oorspronkelijk):** outPeak staat al in de strip
  (met CLIP-indicatie ≥0.999); een echte meter op het paneel zelf vraagt
  live telemetrie-doorvoer naar de panel-renderer. Meenemen in de
  UI-designsessie (kabels/knoppen-bedienbaarheid).
- **ED-P-3 — `minFirmwareVersion` op Panel.** Waarschuwing bij verbinden als
  het paneel meer belooft dan de aangesloten firmware levert (koppelt aan de
  contract-keten en de fw-X.Y.Z-tags).
