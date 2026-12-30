# ADR 0018 – Van MIT naar EUPL-1.2

## Status
Besloten door Mark Westbroek (2026-12-30). Vervangt het licentiedeel van
[ADR 0007](0007-licensing.md).

## Context
MusicBrain stond sinds de eerste publicatie onder de MIT-licentie. Die staat
toe dat iemand de code neemt, in een gesloten product stopt en onder een
andere naam verkoopt; alleen naamsvermelding is verplicht. Dat past niet bij
de bedoeling van het project: de code is open als uitnodiging om samen aan
iets te werken, niet als grondstof voor een gesloten product van een ander.

## Besluit
- **Eigen code** (firmware, DSP-kernen, editor, gereedschap, documentatie)
  valt vanaf dit besluit onder de **European Union Public Licence 1.2**
  (EUPL-1.2); de tekst staat in [LICENSE](../../LICENSE). Wie de code aanpast
  en verspreidt, of als dienst aanbiedt, deelt zijn wijzigingen onder
  dezelfde licentie.
- **Wat al gepubliceerd is, blijft MIT.** Alles tot en met commit `9f29360a`
  (2026-12-30) is onder MIT uitgebracht en blijft voor die versies onder MIT
  bruikbaar; de tekst staat in [LICENSES/MIT.txt](../../LICENSES/MIT.txt).
- **Code van anderen houdt haar eigen licentie**: de ports van Mutable
  Instruments (MIT), de STK, de Teensy-bibliotheken en de overige
  meegeleverde onderdelen. Hun copyright- en licentieregels blijven staan.
- **Onze wijzigingen in de code van Mutable Instruments blijven MIT**, ook na
  dit besluit, zodat anderen die de originele code gebruiken ze kunnen
  overnemen (zoals de stabiliteitsfix in de Elements-resonator). Het gaat om
  wijzigingen in de gevendorde bestanden zelf. Eigen bestanden eromheen, zoals
  de modulewrappers en `beads_host.h`, vallen onder de EUPL-1.2.
- **Hardware** blijft voorlopig onder MIT
  ([hardware/LICENSE.md](../../hardware/LICENSE.md)).
- **Rechthebbende** is Mark Westbroek. Hij kan zijn eigen code daarnaast
  onder andere voorwaarden uitgeven, bijvoorbeeld in een plugin die met een
  JUCE-licentie gesloten wordt verkocht.

## Nog open
- Hardware: CERN-OHL-S v2, gesloten, of schema's open en productiebestanden
  gesloten.
- Welke modules open blijven en welke in een besloten repo komen. Een module
  die in deze repo staat, is open; de plugin eromheen is alleen een schil.
- Een bijdragersverklaring (CLA), zodat bijdragen van anderen het uitgeven
  onder andere voorwaarden niet blokkeren. Advies: voeg tot die er is geen
  bijdragen van anderen samen.
- De licentieregel op de modulepagina's (`editor/site/modules/`) en in het
  marketingmateriaal (`doc/marketing/`) is bijgewerkt in de repo
  (2026-12-30); de pagina's op musicbrain.nl moeten nog opnieuw
  gepubliceerd worden.
- Merkregistratie van de naam MusicBrain.

## Gevolgen
- GPL-code is niet langer uitgesloten op licentiegronden (de EUPL is
  verenigbaar met GPL en AGPL), maar zou het gesloten uitgeven van plugins
  wel blokkeren. De regel om GPL-code te mijden blijft daarom staan.
- De EUPL is geen hardwarelicentie; daarom een aparte keuze voor de hardware.
