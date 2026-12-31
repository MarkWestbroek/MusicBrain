// Tags en map van de basisset-patches in de pool (publish-basisset.ts en
// tools/patch-library/rename.mts). De code is de bron van de basisset, dus
// ook van zijn zoektermen en indeling: wat alleen in de pool staat, raakt bij
// een volgende publicatie overschreven.
//
// Tags: `as/woord` langs de vijf assen van TAG_AXES (sim/patchPool.ts),
// besluit Mark 2026-12-30. De map is de indeling (één per patch), gelijk aan
// de mappen in de editor. Sleutel: de id van de patch zonder `basisset/`,
// gelijk aan het label `mmb-<id>` en aan de slug in de pool.
//
// De sfeer is geschat uit de bouw en de beschrijving, niet op het gehoor.

export interface PoolMeta { folder: string; tags: string[] }

/** k = klank, t = techniek, s = stemmen, f = sfeer, e = tijdperk; spaties scheiden woorden, leeg = geen. */
const meta = (folder: string, k: string, t: string, s: string, f: string, e = ''): PoolMeta => ({
  folder,
  tags: [['klank', k], ['techniek', t], ['stemmen', s], ['sfeer', f], ['tijdperk', e]]
    .flatMap(([axis, words]) => words!.split(' ').filter(Boolean).map((w) => `${axis}/${w}`)),
});

export const BASISSET_META: Record<string, PoolMeta> = {
  'e-piano-12': meta('Physical modelling', 'keys', 'fysisch', 'poly', 'rustig', 'jaren-70'),
  'orgel-12': meta('Klassiekers', 'orgel', 'additief', 'poly', 'fel', 'jaren-60'),
  'dx7-8': meta('FM', 'keys', 'fm', 'poly', 'helder', 'jaren-80'),
  'dx7-e-piano-vibe': meta('FM', 'keys', 'fm', 'poly', 'dromerig', 'jaren-80'),
  'dx7-vibe': meta('FM', 'keys', 'fm', 'mono', 'dromerig', 'jaren-80'),   // de eerdere, eenstemmige versie in de pool
  'mellotron-fluit-8': meta('Klassiekers', 'keys', 'sampler', 'poly', 'dromerig', 'jaren-60'),
  'mellotron-strijkers-8': meta('Klassiekers', 'strijkers', 'sampler', 'poly', 'donker', 'jaren-60'),
  'cs-80-koper-4': meta('Klassiekers', 'koper', 'subtractief', 'poly', 'fel', 'jaren-70'),
  'synthex-8': meta('Klassiekers', 'keys', 'subtractief', 'poly', 'helder', 'jaren-80'),
  'axel-f-lead': meta('Klassiekers', 'lead', 'subtractief', 'poly', 'speels', 'jaren-80'),
  'sid-3': meta('SID', 'lead', 'sid', 'poly', 'speels', 'jaren-80'),
  'string-tube': meta('Physical modelling', 'lead', 'fysisch', 'mono', 'fel', 'jaren-70'),
  'rings-shimmer': meta('Physical modelling', 'klokken', 'fysisch', 'mono', 'dromerig', 'modern'),
  'plaits-stereo-phaser': meta('Physical modelling', 'lead', '', 'mono', 'speels', 'modern'),
  'buchla-stem': meta('VCO', 'lead', '', 'mono', 'helder', 'jaren-60'),
  'mixtur-plate': meta('Klassiekers', 'lead', 'subtractief', 'mono', 'donker', 'voor-1960'),
  'ondes-martenot': meta('Klassiekers', 'lead', '', 'mono', 'dromerig', 'voor-1960'),
  'ondes-4': meta('Klassiekers', 'lead', '', 'poly', 'dromerig', 'voor-1960'),
  'fairlight-cmi': meta('Klassiekers', 'koor', 'additief', 'mono', 'dromerig', 'jaren-80'),
  'arp-string-echo': meta('Physical modelling', 'keys', 'fysisch', 'mono', 'speels', 'modern'),
  'ritmebox-cr-78': meta('Drums', 'drums', '', 'zelfspelend', 'speels', 'jaren-70'),
  'acid-jam': meta('Generatief', 'bas drums', 'subtractief', 'zelfspelend', 'fel', 'jaren-80'),
  'west-coast': meta('Generatief', 'lead', '', 'zelfspelend', 'speels', 'jaren-60'),
  'krell': meta('Generatief', 'fx', 'wavetable', 'zelfspelend', 'donker', 'modern'),
  'generative-jam': meta('Generatief', 'pad', '', 'zelfspelend', 'dromerig', 'modern'),
};
