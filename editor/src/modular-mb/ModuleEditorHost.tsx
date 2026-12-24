// De vensters van de module-editors, één keer in de app (ED-ST-1 stap 4).
// Wie er een wil openen roept openModuleEditor() aan (moduleEditors.ts).

import { useModularProject } from './store';
import type { ModularProject } from './types';
import { closeModuleEditor, useOpenEditor } from './moduleEditors';
import { cmiVoices } from './cmiSync';
import { CmiPage4 } from './CmiPage4';
import { WaveDrawModal } from './WaveDrawModal';
import { SampleModal } from './SampleModal';
import { SampleImportModal } from './SampleImportModal';
import { LyricModal } from './lyric/LyricModal';
import { Dx7EditorModal } from './Dx7EditorModal';

/** De bank van de ZANG-module: van de aangewezen module, anders de eerste in de patch. */
function zangBank(project: ModularProject, moduleId?: string): number {
  const patch = project.patches.find((p) => p.id === project.activePatchId);
  if (!patch) return 0;
  const zang = (moduleId ? project.modules.find((m) => m.id === moduleId && m.typeId === 'tp_mmb_zang') : undefined)
    ?? project.modules.find((m) => m.typeId === 'tp_mmb_zang' && patch.controlState[m.id]);
  const v = zang ? patch.controlState[zang.id]?.bank : undefined;
  return typeof v === 'number' ? v : 0;
}

export function ModuleEditorHost(): JSX.Element {
  const project = useModularProject();
  const open = useOpenEditor();
  const patch = project.patches.find((p) => p.id === project.activePatchId);

  // Page 4: de stem van de aangewezen module (met de rest van zijn poly-groep),
  // anders de eerste CMI-stem met alle stemmen van de patch.
  let page4: JSX.Element | null = null;
  if (open?.id === 'page4' && patch) {
    const cmi = cmiVoices(project, patch);
    const mine = open.moduleId ? cmi.find((v) => v.id === open.moduleId) : undefined;
    const voices = mine ? cmi.filter((v) => v.owner === mine.owner) : cmi;
    if (voices.length > 0) {
      page4 = <CmiPage4 key={voices[0]!.owner} patchId={patch.id} owner={voices[0]!.owner}
        voices={voices.map((v) => v.id)} onClose={closeModuleEditor} />;
    }
  }

  return (
    <>
      {page4}
      <WaveDrawModal open={open?.id === 'wave'} onClose={closeModuleEditor} targetModuleId={open?.id === 'wave' ? open.moduleId : undefined} />
      <SampleModal open={open?.id === 'sample'} onClose={closeModuleEditor} />
      <SampleImportModal open={open?.id === 'multisample'} onClose={closeModuleEditor} />
      <LyricModal open={open?.id === 'zang'} onClose={closeModuleEditor} defaultBank={zangBank(project, open?.id === 'zang' ? open.moduleId : undefined)} />
      <Dx7EditorModal open={open?.id === 'dx7'} onClose={closeModuleEditor} />
    </>
  );
}
