// Bestaande patches in de pool op musicbrain.nl een andere titel geven
// (en zo nodig een andere beschrijving of andere tags), op de slug die ze al
// hebben. De slug, het patchbestand en de pool blijven gelijk.
//
//   node tools/mmb-mcp/node_modules/tsx/dist/cli.mjs tools/patch-library/rename.mts                 # proefstand
//   MMB_POOL_TOKEN=… node … rename.mts --send --only <slug>[,<slug>]                               # een deel
//   MMB_POOL_TOKEN=… node … rename.mts --send                                                      # alles
//   … --folders                                                                                     # ook de map (na PR #203)
//   … --normalize <slug,slug>                                                                       # losse tagwoorden → as/woord
//   … --titles | --tags                                                                             # alleen titels of alleen tags
//
// Imprint laat een beheerder titel, beschrijving en tags wijzigen zonder de
// patch terug te zetten op `voorstel` (imprint-engine PR #200); elk ander veld
// zet hem wel terug. Dit script stuurt daarom alleen die drie velden, en
// alleen wat echt verschilt. Meldt de server toch `requeued: true`, dan stopt
// het meteen: lichtdraad.nl linkt op slug naar een deel van deze patches, en
// een patch op `voorstel` is niet openbaar.
//
// Zonder --send stuurt het niets. Het token (rol admin of editor) komt uit
// MMB_POOL_TOKEN en wordt nooit getoond.

import { DEFAULT_LIBRARY, type LibrarySettings } from '../../editor/src/modular-mb/sim/mediaLibrary';
import { axisTag, listPool, patchesUrl, type Pool, type PoolItem } from '../../editor/src/modular-mb/sim/patchPool';
import { BASISSET_META } from '../pool-basisset/poolMeta';

interface Rename { slug: string; title?: string; description?: string; tags?: string[]; folder?: string; /** Alleen de losse woorden omzetten naar as/woord (lead → klank/lead); niets erbij verzinnen. */ normalize?: boolean }

/** Tags langs de vijf assen die Mark op 2026-12-30 goedkeurde (geen genre):
 *  k = klank, t = techniek, s = stemmen, f = sfeer, e = tijdperk. */
const tg = (k: string, t: string, s: string, f: string, e = ''): string[] => [
  ...k.split(' ').filter(Boolean).map((x) => `klank/${x}`),
  ...t.split(' ').filter(Boolean).map((x) => `techniek/${x}`),
  ...s.split(' ').filter(Boolean).map((x) => `stemmen/${x}`),
  ...f.split(' ').filter(Boolean).map((x) => `sfeer/${x}`),
  ...e.split(' ').filter(Boolean).map((x) => `tijdperk/${x}`),
];

/** Titels door Mark goedgekeurd op 2026-12-30. `choir-eq-comp-at` (zonder -2)
 *  is een dubbele en wordt afgewezen, niet hernoemd. `map` is de map in de
 *  editor; hij gaat pas mee met --folders. */
const RENAMES: Rename[] = [
  // bestaande patches: nieuwe titel, tags en map
  { slug: 'elements-solo-stuiterbel', title: 'Stuiterbel', folder: 'Physical modelling', tags: tg('klokken', 'fysisch', 'mono', 'speels', 'modern') },
  { slug: 'martenot-diffuseur', title: 'Zingende golven', folder: 'Klassiekers', tags: tg('lead', '', 'mono', 'dromerig', 'voor-1960') },
  { slug: 'sampler-8-auto-wah-fet-warm-pad', title: 'Warme pad met auto-wah', folder: 'Sampling', tags: tg('pad', 'sampler', 'poly', 'rustig', 'modern') },
  { slug: '4-stemmig-ladder-filter-met-quasi-sustain-2', title: 'Vuurladder', folder: 'VCO', tags: tg('keys', 'subtractief', 'poly', 'fel', 'jaren-70') },
  { slug: '6-stemmig-ladder-filter', title: 'Laddersynth ×6', folder: 'VCO', tags: tg('keys', 'subtractief', 'poly', 'helder', 'jaren-70') },
  { slug: 'cmi-reverb-golvend', title: 'Golvende Fairlight', folder: 'Klassiekers', tags: tg('pad', 'additief', 'mono', 'dromerig', 'jaren-80') },
  { slug: 'synthex-8-dramatic', title: 'Synthex dramatisch', folder: 'Klassiekers', tags: tg('keys', 'subtractief', 'poly', 'donker', 'jaren-80') },
  { slug: 'choir-eq-comp-at-2', title: 'Studiokoor', folder: 'Sampling', tags: tg('koor', 'sampler', 'poly', 'rustig', 'modern') },
  { slug: 'cmi-reverb-string-cmi-reverb-flute', title: 'Fairlight: van strijkers naar hobo', folder: 'Klassiekers', tags: tg('strijkers', 'additief', 'mono', 'dromerig', 'jaren-80') },
  { slug: 'sid-piano-at-vibrato-comp-studio-buizen', title: 'SID-piano door buizen', folder: 'SID', tags: tg('keys', 'sid', 'poly', 'helder', 'jaren-80') },
  { slug: 'sid-piano-at-vibrato', title: 'SID-piano', folder: 'SID', tags: tg('keys', 'sid', 'poly', 'speels', 'jaren-80') },
  { slug: 'cr-78-groove-grids-zelfspelend', title: 'CR-78-groove', folder: 'Drums', tags: tg('drums', '', 'zelfspelend', 'rustig', 'jaren-70') },
  { slug: 'ms-20-ed-hammond-w-tape-delay-lesley', title: 'Hammond door MS-20 en Leslie', folder: 'Sampling', tags: tg('orgel', 'sampler', 'poly', 'fel', 'jaren-60') },
  { slug: 'samp-vibraphone-chorus-comp', title: 'Vibrafoon met chorus', folder: 'Sampling', tags: tg('keys', 'sampler', 'poly', 'dromerig') },
  { slug: 'aged-and-a-bit-tired-mellotron', folder: 'Klassiekers', tags: tg('keys', 'sampler', 'poly', 'donker', 'jaren-60') },   // titel blijft
  // de 21 voorstellen van 2026-12-29: alleen tags en map
  { slug: 'oxygene-strijkers', folder: 'Klassiekers', tags: tg('strijkers pad', 'subtractief', 'poly', 'dromerig', 'jaren-70') },
  { slug: 'voorbijvliegende-vogeltjes', folder: 'Klassiekers', tags: tg('fx', 'subtractief', 'zelfspelend', 'speels', 'jaren-70') },
  { slug: 'zeewind', folder: 'Klassiekers', tags: tg('fx', 'subtractief', 'mono', 'rustig', 'jaren-70') },
  { slug: 'mellotron-koor', folder: 'Klassiekers', tags: tg('koor', 'sampler', 'poly', 'donker', 'jaren-60') },
  { slug: 'jump-koper', folder: 'Klassiekers', tags: tg('koper', 'subtractief', 'poly', 'fel', 'jaren-80') },
  { slug: 'popcorn', folder: 'Klassiekers', tags: tg('lead', 'subtractief', 'poly', 'speels', 'jaren-70') },
  { slug: 'glijdende-moog-lead', folder: 'Klassiekers', tags: tg('lead', 'subtractief', 'mono', 'helder', 'jaren-70') },
  { slug: 'ballad-piano-1985', folder: 'Klassiekers', tags: tg('keys', 'fm', 'poly', 'rustig', 'jaren-80') },
  { slug: 'fm-bas-1985', folder: 'Klassiekers', tags: tg('bas', 'fm', 'poly', 'helder', 'jaren-80') },
  { slug: 'funk-clavinet-met-wah', folder: 'Klassiekers', tags: tg('keys', 'fm', 'poly', 'speels', 'jaren-70') },
  { slug: 'op-de-vlucht', folder: 'Klassiekers', tags: tg('lead', 'subtractief', 'zelfspelend', 'donker', 'jaren-70') },
  { slug: 'arpeggio-uit-de-jaren-tachtig', folder: 'Klassiekers', tags: tg('lead', 'subtractief', 'zelfspelend', 'donker', 'jaren-80') },
  { slug: 'kathedraal', folder: 'Wavetable', tags: tg('orgel pad', 'wavetable', 'poly', 'dromerig', 'modern') },
  { slug: 'getekende-golf', folder: 'Wavetable', tags: tg('keys', 'wavetable', 'poly', 'helder', 'modern') },
  { slug: 'glazen-klokken', folder: 'FM', tags: tg('klokken', 'fm', 'poly', 'helder', 'jaren-80') },
  { slug: 'akkoordmachine', folder: 'VCO', tags: tg('pad', 'subtractief', 'mono', 'rustig', 'jaren-70') },
  { slug: 'dwaalmelodie', folder: 'Generatief', tags: tg('lead', 'subtractief', 'zelfspelend', 'dromerig', 'modern') },
  { slug: 'meeklinkende-snaren', folder: 'Physical modelling', tags: tg('keys', 'fysisch', 'poly', 'dromerig', 'modern') },
  { slug: 'kwakende-e-piano', folder: 'Effect', tags: tg('keys', 'fm', 'poly', 'speels', 'jaren-70') },
  { slug: 'metalen-klokken', folder: 'Effect', tags: tg('klokken', 'subtractief', 'poly', 'donker', 'modern') },
  { slug: 'bas-met-octaver', folder: 'Effect', tags: tg('bas', 'subtractief', 'mono', 'donker', 'jaren-80') },
  // de voorstellen van MODULES (VL-1, CZ, CRUSH, AY, PITCH; 2026-12-29/30): alleen tags en map.
  // Phase distortion en de chipklank hebben geen woord op de as techniek; die blijft leeg.
  { slug: 'vl-1-bossa-nova-met-echo-zelfspelend', folder: 'Klassiekers', tags: tg('drums fx', '', 'zelfspelend', 'speels', 'jaren-80') },
  { slug: 'vl-1-sirene-van-de-toekomst', folder: 'Klassiekers', tags: tg('lead fx', '', 'mono', 'fel', 'jaren-80') },
  { slug: 'cz-koper-met-chorus', folder: 'Klassiekers', tags: tg('koper keys', '', 'poly', 'helder', 'jaren-80') },
  { slug: 'cz-resonantiebas', folder: 'Klassiekers', tags: tg('bas', '', 'mono', 'fel', 'jaren-80') },
  { slug: 'cz-e-piano-met-phaser', folder: 'Klassiekers', tags: tg('keys', '', 'poly', 'dromerig', 'jaren-80') },
  { slug: 'cz-glazen-klok', folder: 'Klassiekers', tags: tg('klokken keys', '', 'poly', 'helder', 'jaren-80') },
  { slug: 'crush-strijkers-op-een-oude-sampler', folder: 'Effect', tags: tg('strijkers pad fx', '', 'poly', 'donker', 'jaren-80') },
  { slug: 'ay-chiptune-met-echo', folder: 'Klassiekers', tags: tg('lead', '', 'poly', 'speels', 'jaren-80') },
  { slug: 'ay-buzzer-bas-van-de-atari-st', folder: 'Klassiekers', tags: tg('bas', '', 'mono', 'fel', 'jaren-80') },
  { slug: 'pitch-viooltje-met-een-bas-eronder', folder: 'Effect', tags: tg('lead bas', '', 'mono', 'speels', 'modern') },
  // de vier VL-1-patches die al openbaar waren: alleen de map (tags zijn met --normalize omgezet).
  { slug: 'vl-1-fantasy-in-de-ruimte', folder: 'Klassiekers' },
  { slug: 'vl-1-fluitkwartet', folder: 'Klassiekers' },
  { slug: 'vl-1-piano-met-rock-1', folder: 'Klassiekers' },
  { slug: 'vl-1-viool-met-bandecho', folder: 'Klassiekers' },
];

// De basisset: tags en map uit de code (tools/pool-basisset/poolMeta.ts); de slug is de id.
for (const [slug, m] of Object.entries(BASISSET_META)) RENAMES.push({ slug, tags: m.tags, folder: m.folder });

const args = process.argv.slice(2);
const send = args.includes('--send');
// --normalize <slug,slug>: op die patches alleen de losse tagwoorden omzetten naar as/woord.
if (args.includes('--normalize')) for (const slug of (args[args.indexOf('--normalize') + 1] ?? '').split(',').filter(Boolean)) RENAMES.push({ slug, normalize: true });
/** --titles: alleen de titels; --tags: alleen de tags. Zonder een van beide: allebei. */
const doTitles = !args.includes('--tags');
const doTags = !args.includes('--titles');
/** --folders: ook de map sturen. Pas als de pool het veld `folder` kent (imprint-engine PR #203); de oudere server laat het stil vallen. */
const doFolders = args.includes('--folders');
const only = args.includes('--only') ? new Set((args[args.indexOf('--only') + 1] ?? '').split(',').filter(Boolean)) : null;
const token = (process.env.MMB_POOL_TOKEN ?? '').trim();
const endpoint = (process.env.MMB_LIBRARY_ENDPOINT ?? '').trim() || DEFAULT_LIBRARY.endpoint;
const lib: LibrarySettings = { ...DEFAULT_LIBRARY, endpoint, token };

if (send && !token) { console.error('--send vraagt een token in MMB_POOL_TOKEN (rol admin of editor).'); process.exit(1); }

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

async function main(): Promise<void> {
  const bySlug = new Map<string, PoolItem>();
  const pools: Pool[] = ['centraal', 'experimenteel', ...(token ? ['voorstel', 'afgewezen'] as Pool[] : [])];
  for (const pool of pools) for (const it of await listPool({ pool }, lib)) bySlug.set(it.slug, it);
  const todo = RENAMES.filter((r) => !only || only.has(r.slug));
  console.log(`${send ? 'HERNOEMEN' : 'Proefstand'}: ${todo.length} patches, ${endpoint.replace(/\/api\/media$/, '')}, token ${token ? 'ja' : 'nee'}\n`);

  let done = 0, unchanged = 0, failed = 0;
  for (const r of todo) {
    const it = bySlug.get(r.slug);
    if (!it && r.slug in BASISSET_META) { console.log(`- ${r.slug}: staat (nog) niet in de pool; komt mee bij de volgende publicatie van de basisset`); unchanged++; continue; }
    if (!it) { console.log(`✕ ${r.slug}: niet gevonden in ${pools.join(', ')}`); failed++; continue; }
    const body: Record<string, unknown> = {};
    if (doTitles && r.title !== undefined && r.title !== it.title) body.title = r.title;
    if (r.description !== undefined && r.description !== (it.description ?? '')) body.description = r.description;
    // Technische labels (basisset, mmb-<id>, mmb-v-<hash>) blijven staan: het basisset-script herkent er een patch aan.
    const tags = r.normalize && doTags ? [...new Set((it.tags ?? []).map(axisTag))] : r.tags === undefined || !doTags ? undefined : [...(it.tags ?? []).filter((t) => t === 'basisset' || t.startsWith('mmb-')), ...r.tags];
    if (tags !== undefined && !same(tags, it.tags ?? [])) body.tags = tags;
    if (doFolders && r.folder !== undefined && r.folder !== (it.folder ?? '')) body.folder = r.folder;
    const what = Object.keys(body).join(', ');
    if (!what) { console.log(`= ${r.slug}: al goed ("${it.title}", ${it.pool})`); unchanged++; continue; }
    if (it.pool === 'afgewezen' || it.pool === 'prive') { console.log(`✕ ${r.slug}: staat op ${it.pool}; overgeslagen`); failed++; continue; }
    if (!send) { console.log(`~ ${r.slug} (${it.pool}) [${what}]: "${it.title}"${body.title ? ` → "${String(body.title)}"` : ''}${body.tags ? `; tags: ${(body.tags as string[]).join(' ')}` : ''}${body.folder ? `; map: ${String(body.folder)}` : ''}`); continue; }
    const res = await fetch(`${patchesUrl(lib)}/${encodeURIComponent(r.slug)}`, {
      method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    const j = await res.json().catch(() => ({})) as { error?: string; pool?: string; changed?: string[]; requeued?: boolean };
    if (!res.ok) { console.log(`✕ ${r.slug}: HTTP ${res.status}${j.error ? `: ${j.error}` : ''}`); failed++; continue; }
    if (j.requeued || j.pool !== it.pool) {
      console.log(`✕ ${r.slug}: de server zette hem op "${j.pool}" (requeued ${String(j.requeued)}); hij stond op ${it.pool}. GESTOPT: zet hem in /admin/patches terug en draai niet verder.`);
      process.exit(2);
    }
    console.log(`✓ ${r.slug}: "${it.title}" → "${r.title ?? it.title}" (${j.pool}, gewijzigd: ${(j.changed ?? []).join(', ')})`);
    done++;
  }
  console.log(`\n${send ? `${done} hernoemd` : 'niets verstuurd (proefstand)'}, ${unchanged} al goed, ${failed} mislukt.`);
  if (failed) process.exit(1);
}

main().catch((err) => { console.error(err); process.exit(1); });
