// AI-voorstel bij de patchcontrole (ED-ST-1 stap 7): wat de controle niet
// zeker kan herstellen, wordt een voorstel. Het model krijgt de bevindingen
// van één patch en kijkt zelf in de patch met de leestools van de
// receptlaag; wat het voorstelt zijn gewone receptbewerkingen. Niets landt
// zonder goedkeuring (IntakeNotice), en toepassen is één bewerking met undo.

import type { Finding, FindingKind } from './patchCheck';
import { runCommands } from './recipe/commands';
import { askAi, loadLlmSettings, type LlmSettings } from './recipe/llm';
import type { Command } from './recipe/parse';
import type { ModularProject } from './types';

/** Bevindingen waar een voorstel zin heeft: er vraagt iets een besluit, of
 *  er is een kabel of knop weggehaald waar de patch iets mee bedoelde. Een
 *  waarde terug in zijn bereik of een hernoeming is af. */
const WORTH: ReadonlySet<FindingKind> = new Set<FindingKind>([
  'unknown-type', 'port-direction', 'value-changed', 'missing-port', 'removed']);

export function repairCandidates(findings: readonly Finding[]): Finding[] {
  return findings.filter((f) => f.severity !== 'info' && WORTH.has(f.kind));
}

/** De vraag aan het model, in het Nederlands zoals de rest van de receptlaag. */
export function repairPrompt(patchName: string, findings: readonly Finding[]): string {
  const lines = repairCandidates(findings).map((f) =>
    `- ${f.severity === 'fix' ? '[al gedaan]' : '[open]'} ${f.message}${f.detail ? ` (${f.detail})` : ''}`);
  return [
    `De patchcontrole heeft de patch "${patchName}" (de actieve patch) nagekeken tegen de modules van nu en vond dit:`,
    ...lines,
    '',
    'Stel een reparatie voor die de bedoeling van de patch herstelt. Kijk eerst met get_patch_summary wat er staat, en met get_module_type welke poorten en knoppen de betrokken modules nu hebben.',
    'Regels:',
    '- Wat [al gedaan] is, hoef je niet opnieuw te doen; kijk alleen of er een kabel of stand terug moet op een andere plek (bijvoorbeeld een andere poort met dezelfde functie).',
    '- Wat [open] is, vraagt een besluit: stel de kleinste wijziging voor die het oplost, met connect_ports, disconnect_ports, set_controls of replace_module.',
    '- Bij "werkt anders": stel alleen een nieuwe knopstand voor als je uit de uitleg kunt afleiden welke stand het oude geluid benadert; anders niets.',
    '- Verzin geen poorten of knoppen. Bouw geen nieuwe patch en verander niets wat niet in de lijst staat.',
    '- Is er niets zinnigs te doen, stel dan niets voor en zeg in één zin waarom.',
  ].join('\n');
}

export interface RepairProposal {
  patchId: string;
  commands: Command[];
  /** Eén regel per bewerking, voor de melding. */
  summary: string;
  explanation: string;
  warnings: string[];
}

/** Vraag een voorstel voor één patch. Gooit bij een fout van de AI-dienst. */
export async function askRepair(project: ModularProject, patchId: string, findings: readonly Finding[],
  settings: LlmSettings = loadLlmSettings(), fetchFn: typeof fetch = fetch): Promise<RepairProposal> {
  const patch = project.patches.find((x) => x.id === patchId);
  if (!patch) throw new Error('De patch bestaat niet meer.');
  const view = withActive(project, patchId);
  const a = await askAi(repairPrompt(patch.name, findings), view, settings, fetchFn);
  // Droogloop: een voorstel dat niet uit te voeren is, komt niet in de melding.
  let warnings: string[] = [];
  if (a.commands.length) warnings = runCommands(view, a.commands).warnings;
  return { patchId, commands: a.commands, summary: a.commands.length ? a.summary : '', explanation: a.explanation, warnings };
}

function withActive(project: ModularProject, patchId: string): ModularProject {
  const patch = project.patches.find((x) => x.id === patchId);
  return patch ? { ...project, activePatchId: patch.id, activeRackId: patch.rackIds[0] ?? project.activeRackId } : project;
}

/** Het voorstel toepassen op het project van nu. De patch wordt actief, zodat je het hoort. */
export function applyRepair(project: ModularProject, proposal: RepairProposal): ModularProject {
  return runCommands(withActive(project, proposal.patchId), proposal.commands).project;
}
