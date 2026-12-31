#!/usr/bin/env python3
"""Contract-dump: firmware -> module-types.json (firmware is leidend).

Leest per firmware-module (app-modular-brain/src/*.h en core-runtime-headers
plus hun .cpp's) welke poort- en control-ids de code accepteert, en schrijft
dat als JSON-contract naar firmware/app-modular-brain/contract/.

De editor-CI (editor: `npm test`, zie contract.test.ts) valideert panelen en
seed-patches tegen dit bestand. Regenereer + commit dit bestand bij elke
firmware-wijziging aan poorten of controls:

    python tools/contract_dump.py

Herkenning is tekstueel maar op vaste idiomen:
  - `kTypeId = "tp_..."`
  - `portId == "x"`             (in/outputPortKind, audioPort-lookups)
  - `cvPortIs(portId, "x")`     (accepteert x en x_cv)
  - `controlId == "x"`
Hernoemingen en verwijderingen (ED-ST-1 stap 6) staan als commentaar in de
header, zodat de editor oude patches kan omzetten in plaats van een kabel of
stand weg te gooien. Ze veranderen de binary niet. Een regel geldt voor alle
typeId's in het bestand, of met `[tp_...]` voor één type:
  - `contract-rename: port|control oud -> nieuw [since 0.5.78]`
  - `contract-removed: port|control naam [since 0.5.109]`
  - `contract-remap: control naam since 0.5.90 map 0:8,1:9`
  - `contract-remap: control naam since 0.5.122 note "Eén zin voor de speler."`
  - `contract-remap: port naam since 0.5.123 note "…"` (een poort die anders
    is gaan werken; alleen met note)
In het contract: `renames`, `removed` (waarde = fw-versie of ""), `remaps`;
alleen aanwezig als er iets in staat. `since` bij een rename staat in
`renamesSince`. Dezelfde drie velden gaan ook naar
`editor/contract-history.json`, voor de patchcontrole in de app. Een remap met `map` rekent de editor alleen om voor een patch
die zijn contractversie kent; een `note` wordt alleen gemeld.

Modules met een genegeerde controlId-parameter (één-control-modules) staan in
OVERRIDES. Houd die lijst bij als zo'n module echt gaat dispatchen.
"""
from __future__ import annotations

import glob
import io
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(ROOT, "firmware", "app-modular-brain")
CORE_INC = os.path.join(ROOT, "firmware", "core", "include", "mb", "runtime")
CORE_SRC = os.path.join(ROOT, "firmware", "core", "src", "runtime")
OUT_PATH = os.path.join(APP, "contract", "module-types.json")

# setControl negeert de controlId (één-control-modules), of parseert
# genummerde ids via char-indexing ("volN", "sN", "voct_N") die de
# tekstherkenning niet ziet: vul het contract hier met de hand aan.
#   implemented: control-ids die de firmware echt toepast
#   ignored:     control-ids die het paneel kent maar de firmware (nog) negeert
#   ports:       extra geaccepteerde poort-ids (genummerde reeksen)
def _rng(prefix: str, n: int, sep: str = "") -> list[str]:
    return [f"{prefix}{sep}{i}" for i in range(1, n + 1)]

_ELEMENTS_CV = ["bow_timbre", "blow_meta", "blow_timbre", "strike_meta", "strike_timbre",
                "damping", "geometry", "position", "brightness", "space"]

OVERRIDES: dict[str, dict[str, list[str]]] = {
    "tp_mmb_out":    {"implemented": ["level"], "ignored": []},
    "tp_mmb_echo":   {"implemented": [], "ignored": ["tempo_sync"]},
    "tp_mmb_midiin": {"implemented": [], "ignored": ["priority"]},   # FW-1: accepted, not yet acted on
    "tp_mmb_seq8":   {"implemented": _rng("s", 16), "ignored": []},  # Seq16.cpp substr(1)-parsing
    "tp_mmb_mixer":   {"implemented": _rng("vol", 4) + _rng("pan", 4), "ignored": []},
    "tp_mmb_mixer8":  {"implemented": _rng("vol", 8) + _rng("pan", 8), "ignored": [],
                       "ports": _rng("in", 8)},
    "tp_mmb_mixer16": {"implemented": _rng("vol", 16) + _rng("pan", 16), "ignored": [],
                       "ports": _rng("in", 16)},
    "tp_mmb_octa_vco": {"implemented": [], "ignored": [],
                        "ports": _rng("voct_", 8) + _rng("out_", 8)},
    "tp_mmb_octa_vcf": {"implemented": [], "ignored": [],
                        "ports": _rng("in_", 8) + _rng("cv_", 8) + _rng("out_", 8)},
    "tp_mmb_octa_vca": {"implemented": [], "ignored": [],
                        "ports": _rng("in_", 8) + _rng("cv_", 8) + _rng("out_", 8)},
    "tp_mmb_stages": {"implemented": _rng("t", 6) + _rng("s", 6) + _rng("type", 6), "ignored": []},
    "tp_mmb_env_follower": {"implemented": [], "ignored": [],
                            "ports": _rng("in_", 8) + _rng("env_", 8) + _rng("gate_", 8)},
    # Mono-variant: kale jacks (EnvFollowerBase accepteert bij Cells==1 zowel
    # `in` als `in_1`); alleen de kale namen staan op het paneel.
    "tp_mmb_env_follower_mono": {"implemented": [], "ignored": [],
                                 "ports": ["in", "env", "gate"]},
    # Sampler: 8 stemmen met char-geïndexeerde jacks (voiceIndex(), zie
    # SamplerModule.h) — dezelfde blinde vlek als de octa-modules.
    "tp_mmb_sampler": {"implemented": [], "ignored": [],
                       "ports": _rng("voct_", 8) + _rng("gate_", 8) + _rng("vel_", 8)
                                + _rng("cutoff_", 8) + _rng("env_", 8)},
    # Tape strip (Mellotron-mechanica): 8 stem-cellen via SamplerModule::cellOf().
    "tp_mmb_tapestrip": {"implemented": [], "ignored": [],
                         "ports": _rng("voct_", 8) + _rng("gate_", 8) + _rng("vel_", 8)},
    # Zang: 8 stem-cellen via SamplerModule::cellOf().
    "tp_mmb_zang": {"implemented": [], "ignored": [],
                    "ports": _rng("voct_", 8) + _rng("gate_", 8) + _rng("vel_", 8)},
    # SID: 3 stem-cellen, zelfde cellOf()-idioom als de sampler.
    "tp_mmb_sid": {"implemented": [], "ignored": [],
                   "ports": _rng("voct_", 12) + _rng("gate_", 12) + _rng("sid_", 4)
                            + ["ext_2", "ext_3", "ext_4"]},
    # SID 3-osc: per-stem-controls `<naam>_<k>` via voiceOf() — tekstueel
    # onzichtbaar, dus hier uitgeschreven.
    # Tonewheel-orgel: 12 toets-cellen via OrganModule::cellOf().
    "tp_mmb_organ": {"implemented": [], "ignored": [],
                     "ports": _rng("voct_", 12) + _rng("gate_", 12)},
    # Elektrische piano: 12 stem-cellen via EPianoModule::cellOf().
    "tp_mmb_epiano": {"implemented": [], "ignored": [],
                      "ports": _rng("voct_", 12) + _rng("gate_", 12) + _rng("vel_", 12)},
    # Percuter: genummerde kanalen via PercuterModule::numbered().
    "tp_mmb_percuter": {"implemented": _rng("level_", 8) + _rng("pan_", 8) + _rng("decay_", 8) + _rng("tune_", 8),
                        "ignored": [],
                        "ports": _rng("trig_", 8) + _rng("vel_", 8) + _rng("out_", 8)},
    # Synthex: 8 stem-cellen via SynthexModule::cellOf().
    "tp_mmb_synthex": {"implemented": [], "ignored": [],
                       "ports": _rng("voct_", 8) + _rng("gate_", 8)},
    # Elements: de tien CV-parameters met attenuverter staan in een tabel
    # (mmb_dsp/elements_cv.h, fw 0.5.111): knop, `<knop>_amt` en `<knop>_cv`.
    # `program`: de editor zet bij een keuze de knoppen zelf (modulePrograms.ts).
    "tp_mmb_elements": {"implemented": _ELEMENTS_CV + [f"{k}_amt" for k in _ELEMENTS_CV], "ignored": ["program"],
                        "ports": [f"{k}_cv" for k in _ELEMENTS_CV]},
    # Ratchet: stap-standen `a_N` / `b_N` via char-parsing in setControl.
    "tp_mmb_ratchet": {"implemented": _rng("a_", 16) + _rng("b_", 16), "ignored": []},
    # Strum: acht cellen, poort-id's via cell()-parsing in StrumModule.h.
    "tp_mmb_strum": {"implemented": [], "ignored": [],
                     "ports": _rng("voct_", 8) + _rng("gate_", 8) + _rng("vel_", 8) + _rng("gout_", 8) + _rng("vout_", 8)},
    "tp_mmb_sid3": {"implemented": [f"{n}_{k}" for n in ("tri", "saw", "pulse", "noise", "pw", "ring", "sync",
                                                         "attack", "decay", "sustain", "release",
                                                         "coarse", "fine", "filt") for k in (1, 2, 3)],
                    "ignored": [],
                    "ports": _rng("voct_", 3) + _rng("gate_", 3)},
}


_KIND = {"port": "ports", "control": "controls"}
_TAG = r'contract-%s(?:\[(?P<type>[\w]+)\])?:\s*'
_RE_RENAME = re.compile(_TAG % "rename" + r'(?P<kind>port|control)\s+(?P<old>\w+)\s*->\s*(?P<new>\w+)'
                        r'(?:\s+since\s+(?P<since>[\d.]+))?')
_RE_REMOVED = re.compile(_TAG % "removed" + r'(?P<kind>port|control)\s+(?P<name>\w+)'
                         r'(?:\s+since\s+(?P<since>[\d.]+))?')
_RE_REMAP = re.compile(_TAG % "remap" + r'(?P<kind>port|control)\s+(?P<name>\w+)\s+since\s+(?P<since>[\d.]+)\s+'
                       r'(?:map\s+(?P<map>[-\d.:,\s]+?)\s*$|note\s+"(?P<note>[^"]+)")', re.M)


class ContractError(Exception):
    pass


def _num(x: str):
    f = float(x)
    return int(f) if f == int(f) else f


def parse_history(text: str, tid: str, ports: list[str], controls: list[str]) -> dict:
    """De contract-rename/-removed/-remap-regels voor één typeId, gecontroleerd."""
    have = {"ports": set(ports), "controls": set(controls)}
    renames: dict[str, dict[str, str]] = {}
    since: dict[str, dict[str, str]] = {}
    removed: dict[str, dict[str, str]] = {}
    remaps: list[dict] = []

    def mine(m) -> bool:
        return m.group("type") in (None, tid)

    for m in filter(mine, _RE_RENAME.finditer(text)):
        k, old, new = _KIND[m.group("kind")], m.group("old"), m.group("new")
        if new not in have[k]:
            raise ContractError(f"{tid}: rename {old} -> {new}: {new} bestaat niet als {m.group('kind')}")
        if old in have[k]:
            raise ContractError(f"{tid}: rename {old} -> {new}: {old} bestaat nog")
        if old in renames.get(k, {}):
            raise ContractError(f"{tid}: {old} twee keer hernoemd")
        renames.setdefault(k, {})[old] = new
        if m.group("since"):
            since.setdefault(k, {})[old] = m.group("since")
    for k, table in renames.items():
        for old, new in table.items():
            if new in table:
                raise ContractError(f"{tid}: keten {old} -> {new} -> {table[new]}; wijs direct naar de laatste naam")
    for m in filter(mine, _RE_REMOVED.finditer(text)):
        k, name = _KIND[m.group("kind")], m.group("name")
        if name in have[k]:
            raise ContractError(f"{tid}: removed {name}: bestaat nog als {m.group('kind')}")
        if name in renames.get(k, {}):
            raise ContractError(f"{tid}: {name} is zowel hernoemd als verwijderd")
        removed.setdefault(k, {})[name] = m.group("since") or ""
    for m in filter(mine, _RE_REMAP.finditer(text)):
        kind, name = m.group("kind"), m.group("name")
        if name not in have[_KIND[kind]]:
            raise ContractError(f"{tid}: remap {name}: geen {kind}")
        entry: dict = {kind: name, "since": m.group("since")}
        if m.group("note"):
            entry["note"] = m.group("note")
        elif kind == "port":
            raise ContractError(f"{tid}: remap port {name}: een poort kan alleen een note hebben")
        else:
            pairs = [p.split(":") for p in m.group("map").replace(" ", "").split(",") if p]
            if not pairs or any(len(p) != 2 for p in pairs):
                raise ContractError(f"{tid}: remap {name}: map moet a:b,c:d zijn")
            entry["map"] = {str(_num(a)): _num(b) for a, b in pairs}
        remaps.append(entry)

    out: dict = {}
    if renames:
        out["renames"] = renames
    if since:
        out["renamesSince"] = since
    if removed:
        out["removed"] = removed
    if remaps:
        out["remaps"] = remaps
    return out


def parse_module(header: str, extra_sources: list[str]) -> list[dict]:
    """Alle modules in één header.

    Meestal één klasse per bestand, maar een header mag varianten bevatten die
    dezelfde romp delen (EnvFollowerModule.h: 8 cellen en 1 cel). De gescrapete
    poorten/controls zijn dan per definitie die van het hele bestand — waar dat
    te grof is, zet OVERRIDES de poortlijst per typeId recht.
    """
    text = io.open(header, encoding="utf-8", errors="replace").read()
    type_ids = re.findall(r'kTypeId\s*=\s*"([^"]+)"', text)
    if not type_ids:
        return []
    for src in extra_sources:
        text += io.open(src, encoding="utf-8", errors="replace").read()

    ports: set[str] = set()
    for x in re.findall(r'portId\s*==\s*"([^"]+)"', text):
        ports.add(x)
    for x in re.findall(r'cvPortIs\w*\(\s*portId\s*,\s*"([^"]+)"', text):
        ports.add(x)
        ports.add(x + "_cv")
    controls = sorted(set(re.findall(r'controlId\s*==\s*"([^"]+)"', text)))

    source = os.path.relpath(header, ROOT).replace(os.sep, "/")
    return [{
        "typeId": tid,
        "source": source,
        "ports": sorted(ports),
        "controls": controls,
        "_text": text,      # voor parse_history, na OVERRIDES; niet in de json
    } for tid in type_ids]


def main() -> int:
    fw_version = "unknown"
    ver_h = os.path.join(APP, "src", "FwVersion.h")
    vm = re.search(r'"([\d.]+)"', io.open(ver_h, encoding="utf-8").read())
    if vm:
        fw_version = vm.group(1)

    modules: dict[str, dict] = {}
    headers = sorted(glob.glob(os.path.join(APP, "src", "*.h")))
    headers += sorted(glob.glob(os.path.join(CORE_INC, "*.h")))
    for h in headers:
        stem = os.path.splitext(os.path.basename(h))[0]
        extra = [p for p in (os.path.join(CORE_SRC, stem + ".cpp"),) if os.path.exists(p)]
        for mod in parse_module(h, extra):
            tid = mod["typeId"]
            if ov := OVERRIDES.get(tid):
                mod["controls"] = sorted(set(mod["controls"]) | set(ov["implemented"]))
                mod["controlsIgnored"] = sorted(ov["ignored"])
                mod["ports"] = sorted(set(mod["ports"]) | set(ov.get("ports", [])))
            try:
                mod.update(parse_history(mod.pop("_text"), tid, mod["ports"], mod["controls"]))
            except ContractError as e:
                print(f"contract: FOUT {e}", file=sys.stderr)
                return 1
            if tid in modules:
                # Zelfde typeId in meerdere headers (hoort niet): eerste wint, meld het.
                print(f"  waarschuwing: {tid} dubbel ({modules[tid]['source']} en {mod['source']})",
                      file=sys.stderr)
                continue
            modules[tid] = mod

    contract = {
        "$comment": "GEGENEREERD door tools/contract_dump.py — niet met de hand bewerken. "
                    "Poort-ids zijn letterlijk wat de firmware accepteert (aliassen als "
                    "out/out_l en naam/naam_cv staan er dus allebei in).",
        "firmwareVersion": fw_version,
        "modules": {tid: modules[tid] for tid in sorted(modules)},
    }
    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    with io.open(OUT_PATH, "w", encoding="utf-8", newline="\n") as f:
        json.dump(contract, f, indent=2, ensure_ascii=False)
        f.write("\n")
    # Kopie van alleen de versie binnen editor/: de live build draait in een
    # container die alleen editor/ ziet (geen git, geen firmware/), en heeft de
    # contractversie nodig voor `requires` van gedeelde patches (patch-pool).
    ver_path = os.path.join(ROOT, "editor", "contract-version.json")
    with io.open(ver_path, "w", encoding="utf-8", newline="\n") as f:
        json.dump({"$comment": "GEGENEREERD door tools/contract_dump.py",
                   "firmwareVersion": fw_version}, f, indent=2, ensure_ascii=False)
        f.write("\n")
    # Kopie van alleen de geschiedenis binnen editor/: de patchcontrole in de
    # app zet oude patches om en kan niet buiten editor/ importeren.
    # `renamesSince` gaat niet mee. De test contractHistory.test.ts eist dat
    # deze kopie gelijk loopt met het contract.
    hist = {tid: {k: m[k] for k in ("renames", "removed", "remaps") if k in m}
            for tid, m in contract["modules"].items()}
    hist_path = os.path.join(ROOT, "editor", "contract-history.json")
    with io.open(hist_path, "w", encoding="utf-8", newline="\n") as f:
        json.dump({"$comment": "GEGENEREERD door tools/contract_dump.py: de hernoemingen, verwijderingen "
                               "en waardeveranderingen uit "
                               "firmware/app-modular-brain/contract/module-types.json",
                   "firmwareVersion": fw_version,
                   "modules": {tid: h for tid, h in hist.items() if h}}, f, indent=2, ensure_ascii=False)
        f.write("\n")
    print(f"contract: {len(modules)} modules -> {os.path.relpath(OUT_PATH, ROOT)} "
          f"(fw {fw_version})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
