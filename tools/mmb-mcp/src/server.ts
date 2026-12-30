// MCP-server voor de MusicBrain-editor (ED-RC-6) — zie doc/plans/recept-tools-en-mcp.md.
//
// Biedt de tools uit editor/src/modular-mb/recipe/tools.ts aan over stdio,
// werkend op een project-JSON. Elke wijzigende tool schrijft het bestand
// terug; in de editor laad je het via Import (en andersom exporteer je
// ernaartoe). Geen kopie van de logica: de editor-TS wordt rechtstreeks
// geïmporteerd (tsx).
//
//   node node_modules/tsx/dist/cli.mjs src/server.ts [--project pad.json]
//   (of: npm start)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { TOOLS, runTool } from '../../../editor/src/modular-mb/recipe/tools';
import { RecipeError } from '../../../editor/src/modular-mb/recipe/types';
import { emptyModularProject, migrateProject, type ModularProject } from '../../../editor/src/modular-mb/types';
import { seedInternals } from '../../../editor/src/modular-mb/seedModules';
import { renderPatch, type NoteSpec, type WavFormat } from '../../mmb-wasm/bounce.mts';
import { bounceSong } from '../../mmb-wasm/song-bounce.mts';

const here = path.dirname(fileURLToPath(import.meta.url));
const argIdx = process.argv.indexOf('--project');
let projectPath = path.resolve(argIdx >= 0 && process.argv[argIdx + 1]
  ? process.argv[argIdx + 1]!
  : process.env.MMB_PROJECT ?? path.join(here, '..', 'project.json'));

function load(p: string): ModularProject {
  if (!fs.existsSync(p)) return seedInternals(emptyModularProject());
  const parsed = JSON.parse(fs.readFileSync(p, 'utf8'));
  const migrated = migrateProject(parsed);
  if (!migrated) throw new RecipeError(`${p} is geen MMB-project (v1 of v2).`);
  return migrated;
}
function save(): void {
  fs.mkdirSync(path.dirname(projectPath), { recursive: true });
  fs.writeFileSync(projectPath, JSON.stringify(project, null, 2));
}

let project: ModularProject = load(projectPath);

const EXTRA = [
  { name: 'get_project_path', description: 'Pad van het project-JSON waar deze server op werkt, plus naam en aantal patches.',
    inputSchema: { type: 'object', properties: {} } },
  { name: 'load_project', description: 'Laad een ander MMB-project-JSON (bijv. een export uit de editor) en werk daar verder op.',
    inputSchema: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] } },
  { name: 'save_project', description: 'Schrijf het project weg, optioneel naar een ander pad (dat wordt dan het werkbestand). Importeer het in de editor via Import.',
    inputSchema: { type: 'object', properties: { path: { type: 'string' } } } },
  { name: 'render_patch', description: 'Bounce: render een patch met noten naar een stereo wav, zonder browser en sneller dan realtime. Dezelfde wasm-modules en dezelfde regels als de simulator van de editor (tools/mmb-wasm/bounce.mts), niveau als in de editor, niet genormaliseerd. `patch`: slug uit de pool op musicbrain.nl, pad naar een project- of patch-json, url, of `catalog:<label>`; weggelaten = de actieve patch van het werkproject (of `patch_name`). Noten: `midi` (pad naar een .mid) en/of `notes`. Geeft terug: lengte, piek, snelheid, geladen banken en waarschuwingen (bv. een bank die ontbreekt of een stille uitvoer).',
    inputSchema: { type: 'object', required: ['out'], properties: {
      patch: { type: 'string', description: 'Slug, bestand, url of catalog:<label>. Weggelaten: het werkproject.' },
      patch_name: { type: 'string', description: 'Naam of id van een patch in het werkproject (als `patch` ontbreekt).' },
      midi: { type: 'string', description: 'Pad naar een .mid (type 0 of 1). Alle kanalen gaan naar MIDI-In.' },
      auto: { type: 'string', description: 'Pad naar de knopbewegingen (.auto.json) van een take. Weggelaten: het bestand met dezelfde naam naast de .mid, als dat er is. "none" = zonder.' },
      notes: { type: 'array', description: 'Noten zonder .mid.', items: { type: 'object', required: ['t', 'note', 'dur'], properties: {
        t: { type: 'number', description: 'Begin in seconden.' }, note: { type: 'number', description: 'MIDI-noot 0-127.' },
        dur: { type: 'number', description: 'Duur in seconden.' }, vel: { type: 'number', description: 'Velocity 1-127 (standaard 100).' } } } },
      out: { type: 'string', description: 'Pad van de wav die geschreven wordt.' },
      sample_rate: { type: 'number', description: 'Standaard 48000. De modules rekenen op 44100; daar wordt niet omgerekend.' },
      tail: { type: 'number', description: 'Seconden uitklank na de laatste noot (standaard 3).' },
      seconds: { type: 'number', description: 'Vaste lengte in plaats van laatste noot + tail.' },
      set: { type: 'array', items: { type: 'string' }, description: 'Knoppen overschrijven: "module.control=waarde", module = id, typeId (dx7 of tp_mmb_dx7) of naam. Bv. "sampler.bank=27".' },
      bank: { type: 'string', description: 'Bankbestand uit editor/public/banks in plaats van wat de patch vraagt.' },
      lyric: { type: 'array', items: { type: 'string' }, description: 'Lyricbanken van ZANG (.mmbl), die in de browser staan en niet in de patch: "pad.mmbl" of "3=pad.mmbl" voor banknummer 3. Zonder nummer: de bank die de patch vraagt.' },
      dx7User: { type: 'string', description: 'De USER-bank van de DX7 (bank 8): pad naar een .syx met 32 voices.' },
      format: { type: 'string', enum: ['f32', 'i24', 'i16'], description: 'Standaard f32 (zonder clipping).' } } } },
  { name: 'render_song', description: 'Bounce per spoor: een songbestand uit ≣ Sporen (.mmbsong.zip, of een uitgepakte map met song.json) in één keer naar losse stereo wavs, één per spoor, allemaal even lang en vanaf hetzelfde begin (tools/mmb-wasm/song-bounce.mts). Elk spoor wordt opnieuw gerenderd uit zijn eigen patch, MIDI en knopbewegingen, zonder volume, pan en mute. Een spoor zonder patch of zonder noten kan niet opnieuw gerenderd worden: daarvan gaat de opname zelf mee. Met `mix` komt er ook een mix bij, met volume, pan en mute zoals ≣ Sporen. Het antwoord noemt per spoor de bron (bounce, opname of overgeslagen), de piek en de waarschuwingen.',
    inputSchema: { type: 'object', required: ['song', 'out'], properties: {
      song: { type: 'string', description: 'Pad naar een .mmbsong.zip of naar een map met song.json en de opnames.' },
      out: { type: 'string', description: 'Map voor de wavs (wordt gemaakt): <n>-<naam>.wav per spoor.' },
      sample_rate: { type: 'number', description: 'Standaard 48000.' },
      tail: { type: 'number', description: 'Seconden uitklank na het eind van de song (standaard 3).' },
      only: { type: 'array', items: { type: 'number' }, description: 'Spoornummers vanaf 1; weggelaten: alle sporen.' },
      mix: { type: 'boolean', description: 'Ook <naam>-mix.wav schrijven.' },
      bank: { type: 'string', description: 'Bankbestand uit editor/public/banks in plaats van wat de patches vragen.' },
      lyric: { type: 'array', items: { type: 'string' }, description: 'Lyricbanken van ZANG: "pad.mmbl" of "3=pad.mmbl".' },
      dx7User: { type: 'string', description: 'De USER-bank van de DX7 (bank 8): pad naar een .syx.' },
      format: { type: 'string', enum: ['f32', 'i24', 'i16'], description: 'Standaard f32 (zonder clipping).' } } } },
];

const server = new Server({ name: 'mmb', version: '0.1.0' }, { capabilities: { tools: {} } });

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [...TOOLS.map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema })), ...EXTRA],
}));

server.setRequestHandler(CallToolRequestSchema, async (req) => {
  const name = req.params.name;
  const args = (req.params.arguments ?? {}) as Record<string, unknown>;
  const text = (v: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(v, null, 2) }] });
  try {
    switch (name) {
      case 'get_project_path':
        return text({ path: projectPath, name: project.name, patches: project.patches.length, active: project.activePatchId ?? null });
      case 'load_project': {
        const p = path.resolve(String(args.path ?? ''));
        project = load(p); projectPath = p;
        return text({ ok: true, path: p, name: project.name, patches: project.patches.length });
      }
      case 'save_project': {
        if (typeof args.path === 'string' && args.path.trim()) projectPath = path.resolve(args.path);
        save();
        return text({ ok: true, path: projectPath });
      }
      case 'render_patch': {
        let loaded;
        if (typeof args.patch !== 'string' || !args.patch.trim()) {
          const want = typeof args.patch_name === 'string' ? args.patch_name : project.activePatchId;
          const patch = project.patches.find((p) => p.id === want || p.name === want) ?? project.patches[0];
          if (!patch) throw new RecipeError('Het werkproject heeft geen patch.');
          loaded = { project, patch, source: `werkproject: ${patch.name}`, findings: [] };
        }
        return text(await renderPatch({
          patch: loaded ? undefined : String(args.patch), loaded,
          out: path.resolve(String(args.out ?? '')), midi: typeof args.midi === 'string' ? path.resolve(args.midi) : undefined,
          auto: typeof args.auto === 'string' && args.auto.trim() ? (args.auto === 'none' ? 'none' : path.resolve(args.auto)) : undefined,
          notes: Array.isArray(args.notes) ? args.notes as NoteSpec[] : undefined,
          sampleRate: typeof args.sample_rate === 'number' ? args.sample_rate : undefined,
          tail: typeof args.tail === 'number' ? args.tail : undefined, seconds: typeof args.seconds === 'number' ? args.seconds : undefined,
          set: Array.isArray(args.set) ? args.set.map(String) : undefined, bank: typeof args.bank === 'string' ? args.bank : undefined,
          lyric: Array.isArray(args.lyric) ? args.lyric.map((x) => { const m = /^(\d{1,2})=(.+)$/.exec(String(x)); return m ? `${m[1]}=${path.resolve(m[2]!)}` : path.resolve(String(x)); }) : undefined,
          dx7User: typeof args.dx7User === 'string' && args.dx7User.trim() ? path.resolve(args.dx7User) : undefined,
          format: typeof args.format === 'string' ? args.format as WavFormat : undefined,
        }));
      }
      case 'render_song': {
        if (typeof args.song !== 'string' || !args.song.trim()) throw new RecipeError('Geef `song`: een .mmbsong.zip of een map met song.json.');
        if (typeof args.out !== 'string' || !args.out.trim()) throw new RecipeError('Geef `out`: de map voor de wavs.');
        return text(bounceSong({
          song: path.resolve(args.song), out: path.resolve(args.out),
          sampleRate: typeof args.sample_rate === 'number' ? args.sample_rate : undefined,
          tail: typeof args.tail === 'number' ? args.tail : undefined,
          only: Array.isArray(args.only) ? args.only.map(Number).filter((n) => Number.isFinite(n)) : undefined,
          mix: args.mix === true, bank: typeof args.bank === 'string' ? args.bank : undefined,
          lyric: Array.isArray(args.lyric) ? args.lyric.map((x) => { const m = /^(\d{1,2})=(.+)$/.exec(String(x)); return m ? `${m[1]}=${path.resolve(m[2]!)}` : path.resolve(String(x)); }) : undefined,
          dx7User: typeof args.dx7User === 'string' && args.dx7User.trim() ? path.resolve(args.dx7User) : undefined,
          format: typeof args.format === 'string' ? args.format as WavFormat : undefined,
        }));
      }
      default: {
        const r = runTool(project, name, args);
        if (r.project) { project = r.project; save(); }
        return text(r.content);
      }
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { isError: true, content: [{ type: 'text' as const, text: msg }] };
  }
});

const transport = new StdioServerTransport();
await server.connect(transport);
console.error(`[mmb-mcp] klaar — project: ${projectPath} (${project.patches.length} patches)`);
