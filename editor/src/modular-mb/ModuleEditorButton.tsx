// Het knopje op een paneel dat de editor van de module opent (ED-ST-1 stap 4).
// Eén editor: direct open. Meer (CMI, SAMPLER): een lijstje.

import { useEffect, useState } from 'react';
import { editorsFor, openModuleEditor } from './moduleEditors';

export function ModuleEditorButton({ typeId, moduleId, top = 2 }: { typeId: string; moduleId: string; top?: number }): JSX.Element | null {
  const editors = editorsFor(typeId);
  const [menu, setMenu] = useState(false);
  useEffect(() => {
    if (!menu) return;
    const close = (): void => setMenu(false);
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [menu]);
  if (editors.length === 0) return null;
  const first = editors[0]!;
  return (
    <span className="nodrag nopan" style={{ position: 'absolute', top, right: 2, zIndex: 7 }}
      onMouseDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}>
      <button type="button" data-module-editor={first.id}
        title={editors.length === 1 ? `${first.short} openen: ${first.title}` : `Editors van deze module: ${editors.map((e) => e.short).join(', ')}`}
        aria-label={`Editor openen (${editors.map((e) => e.short).join(', ')})`}
        onClick={() => { if (editors.length === 1) openModuleEditor(first.id, moduleId); else setMenu(!menu); }}
        style={{
          fontSize: 10, lineHeight: 1, padding: '2px 4px', cursor: 'pointer',
          background: '#fbbf24', color: '#0f172a', border: '1px solid #92400e', borderRadius: 3,
          boxShadow: '0 1px 2px rgba(0,0,0,0.45)', fontWeight: 700,
        }}>✎</button>
      {menu && (
        <span style={{
          position: 'absolute', top: '100%', right: 0, marginTop: 2, display: 'flex', flexDirection: 'column',
          background: '#0f172a', border: '1px solid #334155', borderRadius: 4, padding: 3,
          boxShadow: '0 4px 16px rgba(0,0,0,0.45)',
        }}>
          {editors.map((e) => (
            <button key={e.id} type="button" title={e.title}
              onClick={() => { setMenu(false); openModuleEditor(e.id, moduleId); }}
              style={{ fontSize: 12, padding: '4px 8px', textAlign: 'left', whiteSpace: 'nowrap', cursor: 'pointer',
                background: 'transparent', color: '#e2e8f0', border: 'none' }}>{e.label}</button>
          ))}
        </span>
      )}
    </span>
  );
}
