// De geschiedenis van het contract: de kopie in de editor loopt gelijk met de
// firmware, klopt met de moduletypes van de editor, en de patchcontrole volgt hem.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { CONTRACT_HISTORY, CONTRACT_VERSION, versionBefore, type ContractHistory } from './contractHistory';
import { checkPatch, repairPatch } from './patchCheck';
import { admitPatch, reviewProject } from './patchIntake';
import { seedEPianoPolyPatch } from './seedShowcase';
import { seedInternals } from './seedModules';
import { emptyModularProject, type ModularProject, type Patch } from './types';

const here = path.dirname(fileURLToPath(import.meta.url));
const contractPath = path.resolve(here, '../../../firmware/app-modular-brain/contract/module-types.json');

describe('contract-history.json', () => {
  it('loopt gelijk met het firmwarecontract (draai tools/contract_dump.py)', () => {
    if (!fs.existsSync(contractPath)) return;   // build zonder firmware/: niets te vergelijken
    const contract = JSON.parse(fs.readFileSync(contractPath, 'utf8')) as { firmwareVersion: string; modules: Record<string, Record<string, unknown>> };
    const want: Record<string, unknown> = {};
    for (const [id, m] of Object.entries(contract.modules)) {
      const h = Object.fromEntries(['renames', 'removed', 'remaps'].filter((k) => k in m).map((k) => [k, m[k]]));
      if (Object.keys(h).length) want[id] = h;
    }
    expect(CONTRACT_HISTORY.firmwareVersion).toBe(contract.firmwareVersion);
    expect(CONTRACT_HISTORY.modules).toEqual(want);
  });

  it('klopt met de moduletypes van de editor: doel bestaat, oude naam niet meer', () => {
    const types = seedInternals(emptyModularProject()).moduleTypes;
    for (const [typeId, h] of Object.entries(CONTRACT_HISTORY.modules)) {
      const t = types.find((x) => x.id === typeId);
      expect(t, typeId).toBeTruthy();
      const ids = { ports: new Set(t!.ports.map((p) => p.id)), controls: new Set(t!.controls.map((c) => c.id)) };
      for (const key of ['ports', 'controls'] as const) {
        for (const [from, to] of Object.entries(h.renames?.[key] ?? {})) {
          expect(ids[key].has(to), `${typeId}: ${key} ${to} (doel van ${from})`).toBe(true);
          expect(ids[key].has(from), `${typeId}: ${key} ${from} bestaat nog`).toBe(false);
          expect(h.renames?.[key]?.[to], `${typeId}: keten ${from} → ${to}`).toBeUndefined();
        }
        for (const from of Object.keys(h.removed?.[key] ?? {})) expect(ids[key].has(from), `${typeId}: ${key} ${from} bestaat nog`).toBe(false);
      }
      for (const r of h.remaps ?? []) {
        expect(!!r.control !== !!r.port, `${typeId}: remap met control of port, niet allebei`).toBe(true);
        if (r.control) expect(ids.controls.has(r.control), `${typeId}: remap op ${r.control}`).toBe(true);
        if (r.port) expect(ids.ports.has(r.port), `${typeId}: remap op poort ${r.port}`).toBe(true);
        expect(!!r.map || !!r.note, `${typeId}: remap ${r.control} zonder map of note`).toBe(true);
      }
    }
  });

  it('vergelijkt versies per deel als getal', () => {
    expect(versionBefore('0.5.78', '0.5.122')).toBe(true);
    expect(versionBefore('0.5.122', '0.5.122')).toBe(false);
    expect(versionBefore('0.6.0', '0.5.122')).toBe(false);
  });
});

// Een verzonnen geschiedenis op de e-piano, zodat de test niet afhangt van
// wat de firmware toevallig hernoemd heeft.
const HISTORY: ContractHistory = { firmwareVersion: '9.0.0', modules: { tp_mmb_epiano: {
  renames: { ports: { uit_links: 'out_l' }, controls: { klank: 'timbre' } },
  removed: { ports: { sync: '8.1.0' }, controls: { oud: '' } },
  remaps: [
    { control: 'type', since: '8.5.0', map: { '0': 1, '1': 0 } },
    { control: 'drive', since: '8.5.0', note: 'Drive is zachter geworden; luister en stel bij.' },
    { port: 'out_r', since: '8.5.0', note: 'De rechteruitgang is nu stiller.' },
    { port: 'sust', since: '8.5.0', note: 'Geen kabel, dus geen melding.' },
  ],
} } };

function old(): { p: ModularProject; patch: Patch; clean: Patch; ep: string; out: string } {
  const p = seedEPianoPolyPatch(seedInternals(emptyModularProject()));
  const clean = p.patches.find((x) => x.id === p.activePatchId)!;
  const of = (t: string) => p.modules.find((m) => m.typeId === t && clean.connections.some((c) => c.from.moduleId === m.id || c.to.moduleId === m.id))!.id;
  const ep = of('tp_mmb_epiano'), out = of('tp_mmb_out');
  const { timbre, ...rest } = clean.controlState[ep]!;
  const patch: Patch = { ...clean,
    connections: [
      ...clean.connections.map((c) => (c.from.moduleId === ep && c.from.portId === 'out_l' ? { ...c, from: { ...c.from, portId: 'uit_links' } } : c)),
      { id: 'ksync', from: { moduleId: ep, portId: 'sync' }, to: { moduleId: out, portId: 'r' } },
    ],
    controlState: { ...clean.controlState, [ep]: { ...rest, klank: timbre!, oud: 3, type: 0 } },
    controlLabels: { [ep]: { klank: 'Helder' } },
    fronts: [{ id: 'f1', name: 'Front', items: [
      { kind: 'control', moduleId: ep, controlId: 'klank' }, { kind: 'control', moduleId: ep, controlId: 'oud' },
      { kind: 'port', moduleId: ep, portId: 'uit_links' }] }] as Patch['fronts'],
  };
  return { p: { ...p, patches: p.patches.map((x) => (x.id === clean.id ? patch : x)) }, patch, clean, ep, out };
}

describe('patchcontrole volgt het contract', () => {
  it('zet hernoemde poorten en knoppen om, overal waar de patch ze noemt', () => {
    const { p, patch, clean, ep } = old();
    const f = checkPatch(patch, p, { history: HISTORY, savedWith: '8.0.0' });
    expect(f.filter((x) => x.kind === 'renamed').map((x) => `${x.what} ${x.from}>${x.to}`).sort()).toEqual(['control klank>timbre', 'port uit_links>out_l']);
    expect(f.some((x) => x.kind === 'missing-port' || x.kind === 'unknown-control' || x.kind === 'front-target')).toBe(false);
    const fixed = repairPatch(patch, f);
    expect(fixed.connections.filter((c) => c.id !== 'ksync')).toEqual(clean.connections);
    expect(fixed.controlState[ep]!.timbre).toBe(clean.controlState[ep]!.timbre);
    expect('klank' in fixed.controlState[ep]!).toBe(false);
    expect(fixed.controlLabels).toEqual({ [ep]: { timbre: 'Helder' } });
    expect(fixed.fronts![0]!.items).toEqual([
      { kind: 'control', moduleId: ep, controlId: 'timbre' }, { kind: 'port', moduleId: ep, portId: 'out_l' }]);
  });

  it('haalt verdwenen poorten en knoppen weg, met de reden', () => {
    const { p, patch, ep } = old();
    const f = checkPatch(patch, p, { history: HISTORY, savedWith: '8.0.0' });
    const gone = f.filter((x) => x.kind === 'removed');
    expect(gone.map((x) => `${x.what} ${x.from}`).sort()).toEqual(['control oud', 'port sync']);
    expect(gone.find((x) => x.what === 'port')!.message).toMatch(/sinds firmware 8\.1\.0/);
    const fixed = repairPatch(patch, f);
    expect(fixed.connections.some((c) => c.id === 'ksync')).toBe(false);
    expect('oud' in fixed.controlState[ep]!).toBe(false);
  });

  it('rekent een waarde om als de patch van vóór de wijziging is, en maar één keer', () => {
    const { p, patch, ep } = old();
    const f = checkPatch(patch, p, { history: HISTORY, savedWith: '8.0.0' });
    const fixed = repairPatch(patch, f);
    expect(fixed.controlState[ep]!.type).toBe(1);
    expect(f.find((x) => x.kind === 'value-changed' && x.controlId === 'drive')!.severity).toBe('ask');
    // Bewaard met het nieuwe contract: niets meer te doen.
    expect(checkPatch(fixed, p, { history: HISTORY, savedWith: '9.0.0' })).toEqual([]);
  });

  it('meldt alleen, zonder om te rekenen, als onbekend is waarmee de patch bewaard is', () => {
    const { p, patch, ep } = old();
    const f = checkPatch(patch, p, { history: HISTORY, savedWith: null });
    const values = f.filter((x) => x.kind === 'value-changed');
    expect(values.filter((x) => x.controlId).map((x) => [x.controlId, x.severity]).sort()).toEqual([['drive', 'ask'], ['type', 'ask']]);
    // Een poort met een andere werking: alleen gemeld als er een kabel op zit.
    expect(values.filter((x) => !x.controlId).map((x) => x.message)).toEqual([expect.stringMatching(/rechteruitgang is nu stiller/)]);
    expect(repairPatch(patch, f).controlState[ep]!.type).toBe(0);
  });

  it('laat een verse seed met rust (de echte geschiedenis, het contract van nu)', () => {
    const p = seedEPianoPolyPatch(seedInternals(emptyModularProject()));
    expect(checkPatch(p.patches[0]!, p)).toEqual([]);
  });
});

describe('de stempel van het contract', () => {
  it('reviewProject zet de versie op het project, en doet daarna niets meer', () => {
    const p = seedEPianoPolyPatch(seedInternals(emptyModularProject()));
    const once = reviewProject(p, 'test');
    expect(once.project.contractVersion).toBe(CONTRACT_VERSION);
    expect(once.project.patches).toBe(p.patches);
    const twice = reviewProject(once.project, 'test');
    expect(twice.project).toBe(once.project);
  });

  it('een binnengekomen patch houdt zijn eigen stempel niet over', () => {
    const p0 = reviewProject(seedEPianoPolyPatch(seedInternals(emptyModularProject())), 'test').project;
    const id = p0.activePatchId!;
    const p = { ...p0, patches: p0.patches.map((x) => (x.id === id ? { ...x, contractVersion: '' } : x)) };
    const r = admitPatch(p, id, 'test');
    expect(r.project.patches.find((x) => x.id === id)!.contractVersion).toBeUndefined();
  });
});
