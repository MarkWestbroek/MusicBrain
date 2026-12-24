import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MODULE_EDITORS, MODULE_EDITOR_TYPES, closeModuleEditor, editorsFor, editorsForModules, getOpenEditor, openModuleEditor } from './moduleEditors';

const here = path.dirname(fileURLToPath(import.meta.url));
const contract = JSON.parse(fs.readFileSync(path.resolve(here, '../../../firmware/app-modular-brain/contract/module-types.json'), 'utf-8')) as { modules: Record<string, unknown> };

describe('moduleEditors', () => {
  it('kent alleen moduletypes die in het contract staan', () => {
    for (const t of MODULE_EDITOR_TYPES) expect(contract.modules[t], t).toBeTruthy();
  });

  it('geeft per type zijn editors, de hoofdeditor eerst', () => {
    expect(editorsFor('tp_mmb_cmi').map((e) => e.id)).toEqual(['page4', 'wave']);
    expect(editorsFor('tp_mmb_dx7').map((e) => e.id)).toEqual(['dx7']);
    expect(editorsFor('tp_mmb_sampler').map((e) => e.id)).toEqual(['sample', 'multisample']);
    expect(editorsFor('tp_mmb_vcf')).toEqual([]);
  });

  it('elke editor hangt aan minstens één moduletype', () => {
    const used = new Set(MODULE_EDITOR_TYPES.flatMap((t) => editorsFor(t).map((e) => e.id)));
    for (const id of Object.keys(MODULE_EDITORS)) expect(used.has(id as never), id).toBe(true);
  });

  it('noemt elke editor één keer, bij de eerste module die hem heeft', () => {
    const got = editorsForModules([
      { id: 'a', typeId: 'tp_mmb_vcf' }, { id: 'b', typeId: 'tp_mmb_dx7' },
      { id: 'c', typeId: 'tp_mmb_dx7' }, { id: 'd', typeId: 'tp_mmb_cmi' }, { id: 'e', typeId: 'tp_mmb_draw_vco' },
    ]);
    expect(got.map((x) => `${x.editor.id}:${x.moduleId}`)).toEqual(['dx7:b', 'page4:d', 'wave:d']);
  });

  it('onthoudt welke editor open staat, met de module erbij', () => {
    openModuleEditor('wave', 'm1');
    expect(getOpenEditor()).toEqual({ id: 'wave', moduleId: 'm1' });
    openModuleEditor('dx7');
    expect(getOpenEditor()).toEqual({ id: 'dx7' });
    closeModuleEditor();
    expect(getOpenEditor()).toBeNull();
  });
});
