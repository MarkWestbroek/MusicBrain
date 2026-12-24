// De knopbewegingen als lijnen (ED-SM-10 stap 3): onder een spoor in
// ≣ Sporen (OverdubPanel) en onder de pianorol van de MIDI-speler.

import { useEffect, useRef, useState } from 'react';

import type { AutomationFile, AutomationLane } from '../automation';
import { automationLanes, automationSink, drawLane, eraseLane, smoothLane } from '../automation';
import { getProject } from '../store';
import { downloadBlob } from './midiRecorder';
import type { MidiFileSource } from './midiFilePlayer';

/** Eén lijn: de stand blijft staan tot het volgende punt. */
/** `onDraw`: de lijn is te tekenen; elke beweging geeft de punten tot nu toe
 *  (tijd in ms, hoogte 0..1), `done` bij loslaten. */
export function LaneSvg({ lane, totalMs, pos, loop, height = 14, onDraw }: {
  lane: AutomationLane; totalMs: number; pos: number | null; loop: { start: number; end: number } | null; height?: number;
  onDraw?: (points: { t: number; y: number }[], done: boolean) => void;
}): JSX.Element {
  const stroke = useRef<{ t: number; y: number }[] | null>(null);
  const at = (e: React.PointerEvent<SVGSVGElement>): { t: number; y: number } => {
    const r = e.currentTarget.getBoundingClientRect();
    return { t: Math.max(0, Math.min(1, (e.clientX - r.left) / (r.width || 1))) * totalMs,
      y: 1 - Math.max(0, Math.min(1, (e.clientY - r.top) / (r.height || 1))) };
  };
  const draw = onDraw ? {
    onPointerDown: (e: React.PointerEvent<SVGSVGElement>) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); stroke.current = [at(e)]; onDraw(stroke.current, false); },
    onPointerMove: (e: React.PointerEvent<SVGSVGElement>) => { if (!stroke.current) return; stroke.current = [...stroke.current, at(e)]; onDraw(stroke.current, false); },
    onPointerUp: () => { if (!stroke.current) return; const s = stroke.current; stroke.current = null; onDraw(s, true); },
    onPointerCancel: () => { if (!stroke.current) return; const s = stroke.current; stroke.current = null; onDraw(s, true); },
  } : {};
  const W = 1000, H = height;
  const x = (t: number): number => (totalMs > 0 ? Math.min(W, (t / totalMs) * W) : 0);
  const y = (v: number): number => H - 1 - v * (H - 2);
  let d = '';
  lane.points.forEach((p, i) => {
    d += i === 0 ? `M0 ${y(p.y).toFixed(1)} L${x(p.t).toFixed(1)} ${y(p.y).toFixed(1)}` : ` L${x(p.t).toFixed(1)} ${y(lane.points[i - 1]!.y).toFixed(1)} L${x(p.t).toFixed(1)} ${y(p.y).toFixed(1)}`;
  });
  const last = lane.points.at(-1);
  if (last) d += ` L${W} ${y(last.y).toFixed(1)}`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" {...draw}
      style={{ flex: '1 1 auto', minWidth: 0, width: '100%', height: H, display: 'block', background: onDraw ? '#fef9c3' : '#eef2f7', borderRadius: 2,
        cursor: onDraw ? 'crosshair' : undefined, touchAction: onDraw ? 'none' : undefined, WebkitTapHighlightColor: 'transparent' } as React.CSSProperties} aria-hidden>
      {loop && <rect x={x(loop.start)} y={0} width={Math.max(1, x(loop.end) - x(loop.start))} height={H} fill="rgba(251,191,36,0.3)" />}
      <path d={d} fill="none" stroke="#7c3aed" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      {pos !== null && <line x1={x(pos)} x2={x(pos)} y1={0} y2={H} stroke="#2563eb" strokeWidth={2} vectorEffect="non-scaling-stroke" />}
    </svg>
  );
}

/** Onder de pianorol: per bewogen knop een lijn op dezelfde tijdas, met de
 *  afspeelkop en de lus. Niets als het bestand geen knopbewegingen heeft.
 *  Bewerken (ED-SM-10 stap 4): per lijn ✎ tekenen, ≈ gladmaken en ✕ wissen;
 *  de speler speelt meteen het bewerkte bestand, ↶ maakt ongedaan en 💾
 *  bewaart een nieuwe .auto.json. */
export function PlayerLanes({ source }: { source: MidiFileSource }): JSX.Element | null {
  const [, setTick] = useState(0);
  useEffect(() => source.onState(() => setTick((x) => x + 1)), [source]);
  const st = source.state();
  // De afspeelkop loopt mee zolang hij speelt.
  useEffect(() => {
    if (!st.playing) return undefined;
    let raf = 0;
    const tick = (): void => { setTick((x) => x + 1); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [st.playing]);

  // De bewerkingen van deze take. `mine` is het bestand dat wij het laatst in
  // de speler zetten; staat er iets anders (een nieuwe take), dan begint het opnieuw.
  const [undo, setUndo] = useState<AutomationFile[]>([]);
  const mine = useRef<AutomationFile | null>(null);
  const [drawKey, setDrawKey] = useState<string | null>(null);
  /** Tijdens het tekenen: het bestand van vóór de streep, en wat je nu ziet. */
  const before = useRef<AutomationFile | null>(null);
  const [live, setLive] = useState<AutomationFile | null>(null);
  const [savedFile, setSavedFile] = useState<AutomationFile | null>(null);

  const inPlayer = source.automationFile();
  useEffect(() => {
    if (inPlayer !== mine.current) { mine.current = null; setUndo([]); setDrawKey(null); setLive(null); }
  }, [inPlayer]);
  const file = live ?? inPlayer;
  if (!file || st.durationMs <= 0) return null;
  const lanes = automationLanes(file);
  const dirty = undo.length > 0;
  if (lanes.length === 0 && !dirty) return null;

  function put(next: AutomationFile): void {
    mine.current = next;
    source.setAutomation({ events: next.events, cc: next.cc, file: next, sink: automationSink(next, getProject) });
  }
  function commit(next: AutomationFile, from: AutomationFile = inPlayer!): void {
    if (next === from) return;
    setUndo((u) => [...u, from]);
    put(next);
  }
  function back(): void {
    const prev = undo.at(-1);
    if (!prev) return;
    setUndo((u) => u.slice(0, -1));
    put(prev);
  }
  function onDraw(key: string, points: { t: number; y: number }[], done: boolean): void {
    before.current ??= inPlayer;
    const next = drawLane(before.current!, key, points);
    if (!done) { setLive(next); return; }
    const from = before.current!;
    before.current = null; setLive(null);
    commit(next, from);
  }
  function save(): void {
    const name = (source.fileNameOf() ?? 'take.mid').replace(/\.midi?$/i, '') + '.auto.json';
    downloadBlob(JSON.stringify(inPlayer), name, 'application/json');
    setSavedFile(inPlayer);
  }

  const btn: React.CSSProperties = { fontSize: 12, padding: '0 6px', height: 20, lineHeight: '18px', cursor: 'pointer', border: '1px solid #cbd2d9', borderRadius: 4, background: '#fff' };
  return (
    <div data-auto-lanes style={{ display: 'flex', flexDirection: 'column', gap: 2, marginTop: 4 }} aria-label="Knopbewegingen">
      {lanes.map((l) => {
        const drawing = drawKey === l.key;
        return (
          <div key={l.key} style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
            <div style={{ position: 'relative', flex: '1 1 auto', minWidth: 0 }}>
              <LaneSvg lane={l} totalMs={st.durationMs} pos={st.playing || st.posMs > 0 ? st.posMs : null} loop={st.region} height={drawing ? 44 : 18}
                onDraw={drawing ? (pts, done) => onDraw(l.key, pts, done) : undefined} />
              <span style={{ position: 'absolute', left: 4, top: 1, fontSize: 10, color: '#6d28d9', pointerEvents: 'none' }}>🎛 {l.label}{drawing ? ' · sleep om te tekenen' : ''}</span>
            </div>
            <button type="button" data-lane-draw style={{ ...btn, fontWeight: drawing ? 700 : 400, background: drawing ? '#fde68a' : '#fff' }} aria-pressed={drawing}
              onClick={() => setDrawKey(drawing ? null : l.key)}
              title="Tekenen: sleep in de lijn, de stand volgt je muis of vinger. Nog een keer klikken = klaar met tekenen.">✎</button>
            <button type="button" data-lane-smooth style={btn} onClick={() => commit(smoothLane(inPlayer!, l.key))}
              title="Gladmaken: schokjes eruit, de vorm blijft. Vaker klikken maakt hem gladder.">≈</button>
            <button type="button" data-lane-erase style={btn} onClick={() => { if (drawing) setDrawKey(null); commit(eraseLane(inPlayer!, l.key)); }}
              title="Wissen: deze knop beweegt niet meer mee en blijft op de stand van de patch">✕</button>
          </div>
        );
      })}
      <div style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 12, marginTop: 2 }}>
        <button type="button" data-lane-undo style={btn} disabled={!dirty} onClick={back} title="De laatste bewerking van een lijn ongedaan maken">↶ ongedaan</button>
        <button type="button" data-lane-save style={{ ...btn, fontWeight: dirty && inPlayer !== savedFile ? 700 : 400 }} onClick={save}
          title="De knopbewegingen bewaren als .auto.json, om naast de .mid van de take te zetten. De .mid zelf verandert niet.">💾 bewaar .auto.json</button>
        {dirty && inPlayer !== savedFile && <span style={{ color: '#b45309' }}>• gewijzigd, nog niet bewaard</span>}
      </div>
    </div>
  );
}
