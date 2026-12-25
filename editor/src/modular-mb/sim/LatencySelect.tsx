// LatencySelect: "Reactie: snel / veilig" in de Simulatie-tab (audioLatency.ts).

import { useEffect, useState } from 'react';
import { activeLatencyMode, latencyMode, outputLatencyMs, saveLatencyMode, type LatencyMode } from './audioLatency';
import { getSongTransport } from './SongTransport';

export function LatencySelect({ running }: { running: boolean }): JSX.Element {
  const [mode, setMode] = useState<LatencyMode>(latencyMode);
  const [ms, setMs] = useState<number | null>(null);
  useEffect(() => {
    if (!running) { setMs(null); return undefined; }
    const id = window.setInterval(() => setMs(outputLatencyMs()), 1000);
    return () => window.clearInterval(id);
  }, [running]);
  const active = activeLatencyMode();
  const pending = active !== null && active !== mode;
  function reload(): void {
    if (getSongTransport().song.tracks.some((t) => t.audio)
      && !window.confirm('Er staan opnames in ≣ Sporen. Zijn die niet bewaard, dan zijn ze na het herladen weg. Toch herladen?')) return;
    window.setTimeout(() => window.location.reload(), 700);   // het project wordt met een halve seconde vertraging bewaard
  }
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', fontSize: 12, marginTop: 6 }}>
      <label title="Hoe snel het geluid op je toetsen reageert. Snel: een korte geluidsbuffer. Hoor je tikken of haperingen, kies dan veilig.">
        Reactie:{' '}
        <select value={mode} onChange={(e) => { const m = e.target.value as LatencyMode; saveLatencyMode(m); setMode(m); }}>
          <option value="snel">snel</option>
          <option value="veilig">veilig (bij tikken)</option>
        </select>
      </label>
      {ms !== null && <span style={{ color: '#475569' }}>geluidsbuffer {ms.toFixed(0)} ms</span>}
      {pending && <><span style={{ color: '#92400e' }}>geldt na herladen</span><button type="button" onClick={reload}>↻ Herlaad nu</button></>}
    </div>
  );
}
