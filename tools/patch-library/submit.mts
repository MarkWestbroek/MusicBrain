// De voorstellen van propose.mts naar de pool op musicbrain.nl sturen.
//
//   node tools/mmb-mcp/node_modules/tsx/dist/cli.mjs tools/patch-library/submit.mts <map>            # proefstand
//   MMB_POOL_TOKEN=… node … submit.mts <map> --send                                                # echt insturen
//   … --only <slug>[,<slug>]                                                                        # een deel
//
// <map> is de uitvoer van propose.mts: per patch <slug>.patch.json, .mid en
// .wav, plus index.json. Per patch gaat hetzelfde naar de server als de knop
// ⤴ Voorstellen in de editor stuurt: de demo als take (wav + mid + patch.json,
// één group), en het voorstel zelf met de momentopname, de SysEx, de
// front-hoes en de versie-eisen. Alles komt in pool `voorstel`; de API kan
// niets hoger zetten.
//
// Een patch waarvan de titel al in de pool staat, wordt overgeslagen, zodat
// een tweede run niets dubbel instuurt. Zonder --send stuurt het script niets.
// Het token komt uit MMB_POOL_TOKEN (scopes "propose patches" en "upload
// media") en wordt nooit getoond.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import React from '../../editor/node_modules/react/index.js';
(globalThis as { React?: unknown }).React = React;

import { resolveBuildInfo } from '../../editor/build-info';
import { frontForPool, frontSvg } from '../../editor/src/modular-mb/frontSvg';
import { checkPatch } from '../../editor/src/modular-mb/patchCheck';
import type { ModularProject } from '../../editor/src/modular-mb/types';
import { DEFAULT_LIBRARY, uploadTake, type LibrarySettings } from '../../editor/src/modular-mb/sim/mediaLibrary';
import { slimSnapshot } from '../../editor/src/modular-mb/sim/midiRecorder';
import { listPool, proposePatch, type License, type Pool, type PoolItem } from '../../editor/src/modular-mb/sim/patchPool';
import { patchRequires, splitDescribe } from '../../editor/src/modular-mb/sim/patchRequires';
import { encodePatchSysex, joinSysex, SYSEX_CMD } from '../../editor/src/modular-mb/sim/patchSysex';
import { buildConfigPayload } from '../../editor/src/modular-mb/teensyLink';

const args = process.argv.slice(2);
const dir = args.find((a) => !a.startsWith('--') && args[args.indexOf(a) - 1] !== '--only' && args[args.indexOf(a) - 1] !== '--license');
const send = args.includes('--send');
const only = args.includes('--only') ? new Set((args[args.indexOf('--only') + 1] ?? '').split(',').filter(Boolean)) : null;
const license = (args.includes('--license') ? args[args.indexOf('--license') + 1] : 'CC0') as License;
const token = (process.env.MMB_POOL_TOKEN ?? '').trim();
const endpoint = (process.env.MMB_LIBRARY_ENDPOINT ?? '').trim() || DEFAULT_LIBRARY.endpoint;

if (!dir) { console.error('gebruik: submit.mts <map> [--send] [--only slug,slug] [--license CC0|CC-BY-4.0]'); process.exit(1); }
if (send && !token) { console.error('--send vraagt een token in MMB_POOL_TOKEN (scopes: propose patches, upload media).'); process.exit(1); }

/** De takes zoals de editor ze opslaat; de patchbestanden in een eigen map. */
const takeLib: LibrarySettings = { ...DEFAULT_LIBRARY, endpoint, token };
const patchLib: LibrarySettings = { ...DEFAULT_LIBRARY, endpoint, token, folder: 'patches/voorstel', tags: [] };

const editorDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../editor');
const built = resolveBuildInfo({ editorDir, describe: () => '' });
const info = { ...splitDescribe(built.editorVersion), firmwareContract: built.firmwareContract };
if (!info.editorVersion || !info.firmwareContract) {
  console.error(`Versie onbekend (editor "${info.editorVersion}", contract "${info.firmwareContract}"); de pool zou weigeren.`);
  process.exit(1);
}

interface Entry { slug: string; title: string; from: string; tags: string[]; description: string; seconds: number }

const now = new Date();
const two = (n: number): string => String(n).padStart(2, '0');
const stamp = `${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}`;
const blobOf = (file: string, type: string): Blob => new Blob([fs.readFileSync(path.join(dir!, file))], { type });
const key = (s: string): string => s.trim().toLowerCase();

async function main(): Promise<void> {
  const entries = (JSON.parse(fs.readFileSync(path.join(dir!, 'index.json'), 'utf8')) as Entry[]).filter((e) => !only || only.has(e.slug));

  // Wat staat er al? De openbare pools zonder token, de rest met.
  const present = new Map<string, PoolItem>();
  const pools: Pool[] = ['centraal', 'experimenteel', ...(token ? ['voorstel', 'afgewezen', 'prive'] as Pool[] : [])];
  for (const pool of pools) {
    try { for (const it of await listPool({ pool }, patchLib)) present.set(key(it.title), it); }
    catch (err) {
      console.error(`Pool ${pool} niet te lezen: ${err instanceof Error ? err.message : String(err)}`);
      if (send) process.exit(1);
    }
  }
  console.log(`${send ? 'INSTUREN' : 'Proefstand'}: ${entries.length} patches, licentie ${license}, editor ${info.editorVersion}, contract ${info.firmwareContract}, ${endpoint.replace(/\/api\/media$/, '')}`);
  console.log(`Token: ${token ? 'ja' : 'NEE (voorstellen en privé niet te zien)'}; ${present.size} titels in de pool gelezen.\n`);

  let created = 0, skipped = 0, failed = 0;
  for (const e of entries) {
    const snap = JSON.parse(fs.readFileSync(path.join(dir!, `${e.slug}.patch.json`), 'utf8')) as ModularProject;
    const patch = snap.patches.find((p) => p.id === snap.activePatchId) ?? snap.patches[0]!;
    const findings = checkPatch(patch, snap).filter((f) => f.kind !== 'signal-mismatch');
    if (findings.length) { console.log(`✕ ${e.title}: patchcontrole: ${findings.map((f) => f.message).join('; ')}`); failed++; continue; }
    const old = present.get(key(e.title));
    if (old) { console.log(`= ${e.title}: staat al in de pool als ${old.slug} (${old.pool}); overgeslagen`); skipped++; continue; }

    const requires = patchRequires(snap, info);
    const json = JSON.stringify(snap, null, 1);
    const syx = joinSysex([
      ...await encodePatchSysex(SYSEX_CMD.firmwareConfig, buildConfigPayload(snap).json),
      ...await encodePatchSysex(SYSEX_CMD.editorPatch, JSON.stringify(slimSnapshot(snap))),
    ]);
    const front = frontSvg(frontForPool(patch, snap), patch, snap);
    const group = `mmb-${e.slug}-${stamp}`;
    const wav = blobOf(`${e.slug}.wav`, 'audio/wav');
    const mid = blobOf(`${e.slug}.mid`, 'audio/midi');
    const sizes = `demo ${e.seconds} s, ${(wav.size / 1048576).toFixed(1)} MB wav, ${Math.round(json.length / 1024)} KB json, ${Math.round(syx.length / 1024)} KB syx, ${Math.round(front.length / 1024)} KB hoes, ${requires.moduleTypes.length} moduletypes`;
    if (!send) { console.log(`+ ${e.title} [${e.tags.join(', ')}]: zou ingestuurd worden (${sizes})`); continue; }
    try {
      const assets = await uploadTake({ group, files: [
        { name: `${group}.wav`, blob: wav }, { name: `${group}.mid`, blob: mid },
        { name: `${group}.patch.json`, blob: new Blob([json], { type: 'application/json' }) },
      ] }, takeLib);
      const item = await proposePatch(
        { kind: 'proposal', title: e.title, description: e.description, tags: e.tags, license, requires },
        { group: `${group}-patch`, patchJson: new Blob([json], { type: 'application/json' }), syx: new Blob([syx], { type: 'application/octet-stream' }),
          front: new Blob([front], { type: 'image/svg+xml' }) },
        assets.length ? [group] : [], patchLib,
      );
      console.log(`✓ ${e.title}: voorgesteld als ${item.slug} (${item.pool}), take ${group}`);
      created++;
    } catch (err) {
      console.log(`✕ ${e.title}: ${err instanceof Error ? err.message : String(err)}`);
      failed++;
    }
  }
  console.log(`\n${send ? `${created} ingestuurd` : 'niets verstuurd (proefstand)'}, ${skipped} overgeslagen, ${failed} mislukt.`);
  if (failed) process.exit(1);
}

main().catch((err) => { console.error(err); process.exit(1); });
