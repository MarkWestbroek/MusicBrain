// Lint als alternatief voor het schermtoetsenbord (Trautonium-draad): de
// plek van de vinger is een traploze toonhoogte, de hoogte op het lint (of
// echte druk van een pen of drukgevoelig scherm) is de druk. Monofoon zoals
// één manuaal: de laatst neergezette vinger speelt; tilt die op terwijl een
// andere nog ligt, dan neemt die het over (legato).
//
// Naar buiten gaan gewone MIDI-gebeurtenissen (ankernoot + pitch bend +
// aftertouch), via dezelfde callbacks als ScreenKeys; zie ribbonLayout.ts.
// Touch-regels als het klavier: `touch-action: none`, pointer-capture, geen
// tekstselectie, callout of tik-oplichting.
//
// Met de volumeduim (`thumb`) speel je zoals op een Ondes Martenot: het
// lint bepaalt alleen de toon, een strook ernaast laat hem klinken. Hoger
// op de strook is luider (aftertouch), loslaten is stil. De toon blijft
// staan waar je vinger het laatst was, zoals de ring van de Martenot.

import { useEffect, useRef, useState } from 'react';

import { nlen } from '../../i18n';
import { RIBBON_H, RIBBON_H_TALL, RIBBON_SEMI, RibbonPlayer, ribbonWidth, thumbLevel } from './ribbonLayout';

const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

export function ScreenRibbon({
  startMidi, octaves = 2, tall = false, bendRange, snap, thumb = false, thumbSide = 'left', onTouch, onNoteOn, onNoteOff, onBend, onAftertouch,
}: {
  startMidi: number; octaves?: number; tall?: boolean;
  /** Bendbereik van de ontvanger in halve tonen (moet gelijk zijn aan MIDI-IN `bendRange`). */
  bendRange: number;
  /** 0 = traploos, 1 = vaste halve tonen. */
  snap: number;
  /** Volumeduim: een strook naast het lint laat de toon klinken. */
  thumb?: boolean;
  /** Kant van de strook; links is de linkerduim, zoals de Martenot. */
  thumbSide?: 'left' | 'right';
  /** Vlak voor een vinger neerkomt: de MIDI-IN klaarzetten. */
  onTouch?: () => void;
  onNoteOn: (midi: number, velocity: number) => void;
  onNoteOff: (midi: number) => void;
  onBend?: (value14: number) => void;
  onAftertouch?: (midi: number, value: number) => void;
}): JSX.Element {
  const h = tall ? RIBBON_H_TALL : RIBBON_H;
  const width = ribbonWidth(octaves);
  const svgRef = useRef<SVGSVGElement>(null);
  // De logica zit in RibbonPlayer (testbaar); props via refs, zodat een
  // wijziging van bereik of aantrekken meteen geldt zonder nieuwe speler.
  const props = useRef({ startMidi, octaves, h, bendRange, snap, thumb, onNoteOn, onNoteOff, onBend, onAftertouch });
  props.current = { startMidi, octaves, h, bendRange, snap, thumb, onNoteOn, onNoteOff, onBend, onAftertouch };
  const player = useRef<RibbonPlayer | null>(null);
  player.current ??= new RibbonPlayer(() => props.current, () => props.current);
  const [marker, setMarker] = useState<{ x: number; press: number; silent?: boolean } | null>(null);
  const [level, setLevel] = useState<number | null>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  // Weg (andere stand, andere pagina): niets laten hangen.
  useEffect(() => () => player.current?.release(), []);
  // Duim aan of uit: wat klonk gaat los, anders blijft er een noot hangen.
  useEffect(() => { player.current?.release(); setMarker(null); setLevel(null); }, [thumb]);
  // Twee vingers tegelijk mogen de pagina niet schuiven of zoomen: een
  // niet-passieve touchstart met preventDefault (React zet hem passief).
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const stop = (e: TouchEvent): void => { e.preventDefault(); };
    el.addEventListener('touchstart', stop, { passive: false });
    return () => el.removeEventListener('touchstart', stop);
  }, []);
  const sync = (): void => { setMarker(player.current!.marker()); setLevel(player.current!.thumb()); };
  const levelOf = (e: React.PointerEvent): number => {
    const r = stripRef.current!.getBoundingClientRect();
    return thumbLevel(e.clientY - r.top, r.height);
  };
  const onThumbDown = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    stripRef.current?.setPointerCapture(e.pointerId);
    onTouch?.();
    player.current!.thumbDown(e.pointerId, levelOf(e));
    sync();
  };
  const onThumbMove = (e: React.PointerEvent<HTMLDivElement>): void => { player.current!.thumbMove(e.pointerId, levelOf(e)); sync(); };
  const onThumbEnd = (e: React.PointerEvent<HTMLDivElement>): void => { player.current!.thumbUp(e.pointerId); sync(); };

  function pointOf(e: React.PointerEvent): { x: number; y: number } {
    const r = svgRef.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (width / r.width), y: (e.clientY - r.top) * (h / r.height) };
  }
  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>): void => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    svgRef.current?.setPointerCapture(e.pointerId);
    onTouch?.();
    const { x, y } = pointOf(e);
    player.current!.down(e.pointerId, x, y, e.pressure);
    setMarker(player.current!.marker());
  };
  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>): void => {
    const { x, y } = pointOf(e);
    player.current!.move(e.pointerId, x, y, e.pressure);
    setMarker(player.current!.marker());
  };
  const onPointerEnd = (e: React.PointerEvent<SVGSVGElement>): void => {
    player.current!.up(e.pointerId);
    setMarker(player.current!.marker());
  };

  const ticks = Array.from({ length: octaves * 12 + 1 }, (_, i) => startMidi + i);
  const noTouch: React.CSSProperties = {
    touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none',
    WebkitTouchCallout: 'none', WebkitTapHighlightColor: 'transparent',
  } as React.CSSProperties;
  const strip = thumb && (
    <div
      ref={stripRef}
      data-tour="ribbon-thumb"
      role="slider" aria-orientation="vertical" aria-valuemin={0} aria-valuemax={127} aria-valuenow={level ?? 0}
      aria-label={nlen('Volumeduim', 'Volume thumb')}
      title={nlen('Volumeduim: houd hier je duim om de toon te laten klinken; hoger is luider, loslaten is stil', 'Volume thumb: hold your thumb here to sound the note; higher is louder, letting go is silence')}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={onThumbDown} onPointerMove={onThumbMove}
      onPointerUp={onThumbEnd} onPointerCancel={onThumbEnd} onLostPointerCapture={onThumbEnd}
      style={{
        ...noTouch, flex: '0 0 15%', minWidth: 52, maxWidth: 96, position: 'relative', overflow: 'hidden',
        borderRadius: 6, border: '1px solid #000', background: '#2b2118', cursor: 'ns-resize',
      }}
    >
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: `${level === null ? 0 : 100 * level / 127}%`, background: '#fbbf24', opacity: 0.85, pointerEvents: 'none' }} />
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', alignItems: 'center', padding: '4px 0', fontSize: 10, color: '#f5ecd8', textShadow: '0 0 3px #000, 0 0 2px #000', pointerEvents: 'none' }}>
        <span>{nlen('hard', 'loud')}</span>
        <span style={{ fontSize: 18, opacity: level === null ? 0.9 : 0.35 }}>👍</span>
        <span>{nlen('zacht', 'soft')}</span>
      </div>
    </div>
  );
  return (
    <div ref={wrapRef} style={{ ...noTouch, display: 'flex', gap: 6, alignItems: 'stretch', flexDirection: thumbSide === 'right' ? 'row-reverse' : 'row' }}>
    {strip}
    <svg
      ref={svgRef}
      viewBox={`0 0 ${width} ${h}`}
      style={{
        display: 'block', flex: '1 1 0', minWidth: 0, height: 'auto', aspectRatio: `${width} / ${h}`,
        touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none',
        WebkitTouchCallout: 'none', WebkitTapHighlightColor: 'transparent', cursor: 'crosshair',
      } as React.CSSProperties}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onLostPointerCapture={onPointerEnd}
      aria-label={nlen('Lint', 'Ribbon')}
    >
      <title>{thumb
        ? nlen('Lint: de plek is de toonhoogte (traploos). Het klinkt zolang je duim op de strook ernaast ligt.', 'Ribbon: the position is the pitch (stepless). It sounds while your thumb rests on the strip beside it.')
        : nlen('Lint: de plek is de toonhoogte (traploos), laag op het lint is hard (druk)', 'Ribbon: the position is the pitch (stepless), low on the ribbon is loud (pressure)')}</title>
      <rect x={0} y={0} width={width} height={h} rx={3} fill="#2b2118" stroke="#000" strokeWidth={0.8} pointerEvents="none" />
      {/* De draad over de plaat. */}
      <line x1={2} y1={h * 0.5} x2={width - 2} y2={h * 0.5} stroke="#b8a27a" strokeWidth={1.2} pointerEvents="none" />
      {ticks.map((midi, i) => {
        const x = (i + 0.5) * RIBBON_SEMI;
        const n = midi % 12;
        const black = [1, 3, 6, 8, 10].includes(n);
        const c = n === 0;
        return (
          <g key={midi} pointerEvents="none">
            {black && <rect x={x - RIBBON_SEMI / 2} y={0} width={RIBBON_SEMI} height={h * 0.18} fill="#1a140e" />}
            <line x1={x} y1={0} x2={x} y2={c ? h : h * 0.18} stroke={c ? '#d6c4a0' : '#6b5a44'} strokeWidth={c ? 0.9 : 0.5} />
            {c && <text x={x + 1.5} y={h - 4} fontSize={7} fill="#d6c4a0">{NAMES[n]}{Math.floor(midi / 12) - 1}</text>}
          </g>
        );
      })}
      {marker && (
        <g pointerEvents="none">
          {/* Stil (duim los): de plek blijft zichtbaar, gestippeld. */}
          <line x1={marker.x} y1={0} x2={marker.x} y2={h} stroke="#fbbf24" strokeWidth={1.2} strokeDasharray={marker.silent ? '3 3' : undefined} strokeOpacity={marker.silent ? 0.6 : 1} />
          <circle cx={marker.x} cy={h * 0.5} r={2 + 4 * marker.press / 127} fill="#fbbf24" fillOpacity={marker.silent ? 0.35 : 0.8} />
        </g>
      )}
    </svg>
    </div>
  );
}
