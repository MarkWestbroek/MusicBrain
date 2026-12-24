// AI-voorstel bij de patchcontrole: de vraag, het voorstel en het toepassen (fetch gemockt).

import { describe, expect, it } from 'vitest';

import type { ContractHistory } from './contractHistory';
import { checkPatch, repairPatch, type Finding } from './patchCheck';
import { applyRepair, askRepair, repairCandidates, repairPrompt } from './patchRepairAi';
import type { LlmSettings } from './recipe/llm';
import { seedEPianoPolyPatch } from './seedShowcase';
import { seedInternals } from './seedModules';
import { emptyModularProject, type ModularProject, type Patch } from './types';

const S: LlmSettings = { endpoint: 'https://x/chat', model: 'm', apiKey: 'k', mode: 'tools' };

function fakeApi(turns: unknown[]): { fetchFn: typeof fetch; sent: Record<string, unknown>[] } {
  const sent: Record<string, unknown>[] = [];
  let i = 0;
  const fetchFn = (async (_url: string | URL | Request, init?: RequestInit) => {
    sent.push(JSON.parse(String(init?.body)));
    const message = turns[Math.min(i, turns.length - 1)];
    i += 1;
    return new Response(JSON.stringify({ choices: [{ message }] }), { status: 200 });
  }) as typeof fetch;
  return { fetchFn, sent };
}
const call = (name: string, args: unknown, id = 'c1') => ({ role: 'assistant', content: null,
  tool_calls: [{ id, type: 'function', function: { name, arguments: JSON.stringify(args) } }] });

// De e-piano verloor in deze verzonnen geschiedenis zijn uitgang `mono`; de kabel liep naar OUT l.
const HISTORY: ContractHistory = { firmwareVersion: '9.0.0', modules: { tp_mmb_epiano: { removed: { ports: { mono: '8.1.0' } } } } };

function broken(): { p: ModularProject; patch: Patch; findings: Finding[]; ep: string; out: string } {
  const p0 = seedEPianoPolyPatch(seedInternals(emptyModularProject()));
  const clean = p0.patches.find((x) => x.id === p0.activePatchId)!;
  const of = (t: string) => p0.modules.find((m) => m.typeId === t && clean.connections.some((c) => c.from.moduleId === m.id || c.to.moduleId === m.id))!.id;
  const ep = of('tp_mmb_epiano'), out = of('tp_mmb_out');
  // De linkerkabel liep in de oude patch uit `mono`.
  const old: Patch = { ...clean, connections: clean.connections.map((c) => (c.from.moduleId === ep && c.from.portId === 'out_l' ? { ...c, id: 'kmono', from: { ...c.from, portId: 'mono' } } : c)) };
  const withOld = { ...p0, patches: p0.patches.map((x) => (x.id === clean.id ? old : x)) };
  const findings = checkPatch(old, withOld, { history: HISTORY, savedWith: '8.0.0' });
  const patch = repairPatch(old, findings);
  // Een andere patch is actief: het voorstel moet toch op deze patch landen.
  const p = { ...withOld, patches: withOld.patches.map((x) => (x.id === clean.id ? patch : x)), activePatchId: 'iets_anders' };
  return { p, patch, findings, ep, out };
}

describe('AI-voorstel bij de patchcontrole', () => {
  it('kiest de bevindingen waar een voorstel zin heeft, met wat er verloren ging', () => {
    const { findings, ep, out } = broken();
    const c = repairCandidates(findings);
    expect(c.map((f) => f.kind)).toEqual(['removed']);
    const text = repairPrompt('E-piano', findings);
    expect(text).toContain('[al gedaan]');
    expect(text).toContain(`de kabel liep van ${ep}.mono naar ${out}.`);
    // Een waarde terug in zijn bereik of een hernoeming vraagt geen voorstel.
    expect(repairCandidates([{ kind: 'out-of-range', severity: 'fix', message: 'x' }, { kind: 'renamed', severity: 'fix', message: 'y' },
      { kind: 'unknown-control', severity: 'info', message: 'z' }])).toEqual([]);
  });

  it('vraagt het model, en past het goedgekeurde voorstel toe op de juiste patch', async () => {
    const { p, patch, findings, ep, out } = broken();
    const lost = findings.find((f) => f.kind === 'removed')!;
    const toPort = /naar \S+\.(\w+)/.exec(lost.detail!)![1]!;
    const api = fakeApi([
      call('connect_ports', { from: { module: ep, port: 'out_l' }, to: { module: out, port: toPort } }),
      { role: 'assistant', content: 'De linkeruitgang neemt de plek van de oude mono-uitgang in.' },
    ]);
    const r = await askRepair(p, patch.id, findings, S, api.fetchFn);
    expect(r.commands).toHaveLength(1);
    expect(r.explanation).toMatch(/linkeruitgang/);
    // De vraag noemt de patch en de bevinding.
    const user = (api.sent[0]!.messages as { role: string; content: string }[]).find((m) => m.role === 'user')!.content;
    expect(user).toContain(patch.name);
    expect(user).toContain('mono bestaat niet meer');
    // Vragen verandert niets; toepassen wel, op de bedoelde patch.
    expect(p.patches.find((x) => x.id === patch.id)).toBe(patch);
    const next = applyRepair(p, r);
    const fixed = next.patches.find((x) => x.id === patch.id)!;
    expect(fixed.connections.some((c) => c.from.moduleId === ep && c.from.portId === 'out_l' && c.to.moduleId === out && c.to.portId === toPort)).toBe(true);
    expect(next.activePatchId).toBe(patch.id);
    expect(checkPatch(fixed, next)).toEqual([]);
  });

  it('geen voorstel: alleen de uitleg komt terug', async () => {
    const { p, patch, findings } = broken();
    const api = fakeApi([{ role: 'assistant', content: 'Er is geen poort met dezelfde functie.' }]);
    const r = await askRepair(p, patch.id, findings, S, api.fetchFn);
    expect(r.commands).toEqual([]);
    expect(r.summary).toBe('');
    expect(r.explanation).toMatch(/geen poort/);
  });
});
