// ModulePanel — schematic SVG rendering of a Module's front panel.
//
// Pure presentation. Reads:
//   • `module.visual`   — panel size, texture, decorations, placements
//   • resolved controls — knob/slider/switch/etc. definitions
//   • resolved ports    — jack definitions
//   • `controlState`    — current values per controlId (optional;
//                         falls back to each control's defaultValue)
//
// All coordinates are in millimetres; we convert to SVG user units 1:1 and
// rely on CSS `width`/`height` for actual display scaling.

import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { dx7UserRow, useDx7UserBank } from './dx7UserBank';

// Letters groter op een smal scherm (telefoon): het front schaalt op breedte,
// en 1,8 mm wordt dan ~6 px. ModulePanel zet de factor; de glyphs lezen hem.
const TextScale = createContext(1);
import { MidiPortLeds } from './sim/MidiPortLeds';
import { useTeensyLink } from './teensyLink';
import { bankTitle } from './teensyStorage';
import { subscribeBanks, banksVersion, simBankName, simBankLoading, hostBank, hostBankList } from './sim/bankAutoLoad';
import { BankPicker, ChoicePicker, type ChoiceRow } from './BankPicker';
import { subscribeLyricBanks, lyricBanksVersion, simLyricBank } from './lyric/lyricStore';
import {
  dragTravelPx, fromTaper, toTaper, wheelStep,
  FINE_FACTOR, WHEEL_NOTCH_PX, ROTARY_SWEEP_DEG, angleDeg, rotaryStep,
} from './taper';
import {
  type ModuleInstance,
  type ModuleType,
  type Control,
  type ControlValue,
  type Port,
  MM_PER_HP,
  PANEL_HEIGHT_MM,
  SIGNAL_COLOUR,
  defaultValueOf,
  resolveControls,
  resolvePorts,
} from './types';

// ── Panel background ───────────────────────────────────────────────────

const TEXTURE_FILL: Record<string, string> = {
  'aluminum':  '#cbd0d4',
  'pcb-black': '#15171b',
  'mi-cream':  '#f5efe1',
  'gold-plate':'#d4b863',
  'wood':      '#6b4423',
};
const TEXTURE_TEXT: Record<string, string> = {
  'aluminum':  '#1f2937',
  'pcb-black': '#f3f4f6',
  'mi-cream':  '#222',
  'gold-plate':'#1a1300',
  'wood':      '#fff',
};

// ── Sizes per control "size" ───────────────────────────────────────────

const KNOB_R: Record<string, number> = { small: 3.2, medium: 5.5, large: 8.5 };
const JACK_R = 2.6;

// ──────────────────────────────────────────────────────────────────────────

export interface ModulePanelProps {
  module: ModuleInstance;
  types: ModuleType[];
  /** Optional live state (controlId → value). */
  controlState?: Record<string, ControlValue>;
  /** Called when a control value changes (omit for read-only). */
  onControlChange?: (controlId: string, value: ControlValue) => void;
  /** Called when a port is clicked (patching). */
  onPortClick?: (portId: string, port: Port) => void;
  /** Highlight ports currently being patched. */
  highlightedPortId?: string;
  /** Pixels per millimetre (default 3 → comfortable patcher zoom). */
  pxPerMm?: number;
  /** Show port labels (default true). */
  showPortLabels?: boolean;
  /** Controls that are inactive in the current context (e.g. `steal` in a
   *  monophonic patch). Rendered greyed-out and non-interactive. */
  disabledControlIds?: ReadonlySet<string>;
  /** Onderschriften van deze patch (controlId → tekst); getoond als klein
   *  display bij een knop. */
  controlLabels?: Record<string, string>;
  /** Gezet = dubbelklik op het label van een knop vraagt om een onderschrift. */
  onControlLabelChange?: (controlId: string, text: string) => void;
  /** Rechtsklik op een knop of jack (patch-front: "Op front zetten"). De
   *  handler krijgt het muisevent voor de plek van het menu. */
  onControlContextMenu?: (controlId: string, e: React.MouseEvent) => void;
  onPortContextMenu?: (portId: string, e: React.MouseEvent) => void;
  /** Letters groter (telefoon): vermenigvuldigt elke fontSize op het paneel. */
  textScale?: number;
  /** Uitleg bij een knop (speelmodus-help): verschijnt als tooltip bij hover. */
  controlHelp?: (controlId: string) => string | null;
  /** Lang drukken (½ s stil) op een knop: de help als ballon. Krijgt de
   *  schermplek van de knop. */
  onControlHold?: (controlId: string, at: { x: number; y: number }) => void;
}

export function ModulePanel({
  module: mod,
  types,
  controlState,
  onControlChange,
  onPortClick,
  highlightedPortId,
  pxPerMm = 3,
  showPortLabels = true,
  disabledControlIds,
  controlLabels,
  onControlLabelChange,
  onControlContextMenu,
  onPortContextMenu,
  textScale = 1,
  controlHelp,
  onControlHold,
}: ModulePanelProps): JSX.Element {
  const ts = textScale;
  const visual   = mod.visual;
  const widthMm  = visual.hpWidth * MM_PER_HP;
  const heightMm = visual.heightMm ?? PANEL_HEIGHT_MM;
  const fill     = visual.baseColor ?? TEXTURE_FILL[visual.texture];
  const textCol  = TEXTURE_TEXT[visual.texture] ?? '#000';

  const controls = resolveControls(mod, types);
  const ports    = resolvePorts(mod, types);

  // Cell-group overlays (ED-CG-1): a `role:'multi'` module hosts N internal
  // cells (e.g. a quad-VCO). Draw a faint box + index label behind the ports
  // and controls of each cell so the repeated structure is legible ("inzoom"
  // op de cellen). Purely presentational — derived from the type's cellGroups.
  const type = types.find((t) => t.id === mod.typeId);
  const cellBoxes = computeCellBoxes(type, visual);

  return (
    <TextScale.Provider value={ts}>
    <svg
      width={widthMm * pxPerMm}
      height={heightMm * pxPerMm}
      viewBox={`0 0 ${widthMm} ${heightMm}`}
      // Geen tik-oplichting op Android: anders flitst het hele paneel bij
      // elke aanraking van een knop of toets.
      style={{ display: 'block', fontFamily: 'system-ui, sans-serif', WebkitTapHighlightColor: 'transparent' } as React.CSSProperties}
    >
      {/* Panel background */}
      <rect x={0} y={0} width={widthMm} height={heightMm}
        rx={1.2} ry={1.2}
        fill={fill} stroke="#222" strokeWidth={0.15} />

      {/* Mounting screws (corners) */}
      {[[3, 3], [widthMm - 3, 3], [3, heightMm - 3], [widthMm - 3, heightMm - 3]].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={1.2} fill="#666" stroke="#333" strokeWidth={0.1} />
      ))}

      {/* Cell-group boxes (behind decorations/ports) */}
      {cellBoxes.map((b) => (
        <g key={`cell-${b.key}`}>
          <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={1.2}
            fill="#ffffff" fillOpacity={0.04}
            stroke={b.color} strokeOpacity={0.5} strokeWidth={0.25}
            strokeDasharray="1.2 1.0" />
          <text x={b.x + b.w / 2} y={b.y + 2.4} fontSize={1.7 * ts}
            fill={b.color} fillOpacity={0.85} textAnchor="middle" fontWeight={600}>
            {b.label}
          </text>
        </g>
      ))}

      {/* Decorations */}
      {(visual.decorations ?? []).map((d, i) => (
        <Decoration key={`dec-${i}`} dec={d} textCol={textCol} />
      ))}

      {/* Text labels */}
      {(visual.texts ?? []).map((t, i) => {
        const fit = panelTextFit(t, widthMm);
        return (
          <text key={`txt-${i}`} x={t.x} y={t.y}
            fontSize={fit.fontSize}
            fill={t.color ?? textCol}
            textAnchor={t.align ?? 'middle'}
            fontWeight={500}
            {...(fit.textLength ? { textLength: fit.textLength, lengthAdjust: 'spacingAndGlyphs' } : {})}>
            {t.text}
          </text>
        );
      })}

      {/* Ports */}
      {ports.map((p) => {
        const pl = visual.portPlacements[p.id];
        if (!pl) return null;
        return (
          <g key={`port-${p.id}`}
            onContextMenu={onPortContextMenu ? (e) => { e.preventDefault(); e.stopPropagation(); onPortContextMenu(p.id, e); } : undefined}>
            <PortGlyph
              port={p} x={pl.x} y={pl.y}
              labelPos={pl.labelPos ?? 'below'}
              showLabel={showPortLabels}
              highlighted={highlightedPortId === p.id}
              onClick={onPortClick ? () => onPortClick(p.id, p) : undefined}
              textCol={textCol}
            />
          </g>
        );
      })}

      {/* Controls */}
      {controls.map((c) => {
        const cp = visual.controlPlacements[c.id];
        if (!cp) return null;
        const value = controlState?.[c.id] ?? defaultValueOf(c);
        const disabled = disabledControlIds?.has(c.id) ?? false;
        const help = controlHelp?.(c.id) ?? null;
        return (
          <g key={`ctl-${c.id}`}
            opacity={disabled ? 0.35 : 1}
            {...(help && onControlHold ? holdHandlers(c.id, onControlHold) : {})}
            style={disabled ? { pointerEvents: 'none' } : undefined}
            onContextMenu={onControlContextMenu
              ? (e) => { e.preventDefault(); e.stopPropagation(); onControlContextMenu(c.id, e); } : undefined}>
            {disabled ? <title>Niet actief in deze patch</title> : help ? <title>{help}</title> : null}
            <ControlGlyph
              control={c}
              x={cp.x} y={cp.y}
              rotation={cp.rotation ?? 0}
              sizeOverride={cp.sizeOverride}
              value={value}
              controls={controls}
              controlState={controlState}
              onChange={!disabled && onControlChange ? (v) => onControlChange(c.id, v) : undefined}
              onSet={!disabled && onControlChange && !(c.kind === 'display' && c.bindTo && disabledControlIds?.has(c.bindTo))
                ? onControlChange : undefined}
              textCol={textCol}
              caption={controlLabels?.[c.id]}
              printed={cp.panelLabel}
              onCaption={onControlLabelChange ? (text) => onControlLabelChange(c.id, text) : undefined}
            />
          </g>
        );
      })}
      {/* Live master-VU op het OUT-paneel (ED-P-2): leest de outPeak-
          telemetrie; leeg/dim wanneer er geen Teensy verbonden is. */}
      {mod.typeId === 'tp_mmb_out' && <OutVuMeter cx={widthMm / 2} yTop={46} />}
      {/* MIDI-activiteit per uitgang (sim); mouseover = laatste waarde, klik = monitor. */}
      {mod.typeId === 'tp_mmb_midiin' && (
        <MidiPortLeds ports={ports} placements={visual.portPlacements} controlState={controlState} r={JACK_R}
          act={visual.controlPlacements.act} />
      )}
      {(mod.typeId === 'tp_mmb_sampler' || mod.typeId === 'tp_mmb_tapestrip' || mod.typeId === 'tp_mmb_percuter') && (
        <SamplerBankStrip cx={widthMm / 2} y={15.6} w={widthMm * 0.62}
          bank={Number(controlState?.bank ?? 0)}
          max={Number((controls.find((c) => c.id === 'bank') as { max?: number } | undefined)?.max ?? 63)}
          onPick={!disabledControlIds?.has('bank') && onControlChange ? (n) => onControlChange('bank', n) : undefined} />
      )}
      {/* Op een front: het bankstrookje boven de Bank-knop van een sampler (frontLayout). */}
      {controls.map((c) => {
        const cp = visual.controlPlacements[c.id];
        if (!cp?.bankStrip || c.kind !== 'knob') return null;
        const r = KNOB_R[cp.sizeOverride ?? c.size ?? 'medium'] ?? KNOB_R.medium!;
        return (
          <SamplerBankStrip key={`bank-${c.id}`} cx={cp.x} y={cp.y - r - 5} w={21}
            bank={Number(controlState?.[c.id] ?? c.defaultValue)} max={c.max}
            onPick={!disabledControlIds?.has(c.id) && onControlChange ? (n) => onControlChange(c.id, n) : undefined} />
        );
      })}
      {mod.typeId === 'tp_mmb_zang' && (
        <ZangBankStrip cx={widthMm / 2} y={15.6} w={widthMm * 0.62}
          bank={Number(controlState?.bank ?? 0)} />
      )}
    </svg>
    </TextScale.Provider>
  );
}

/** Displaystrookje op het sampler-paneel: de naam van de gekozen bank, zoals
 *  de Teensy hem van de SD-kaart las (zie teensyStorage.bankTitle). */
function SamplerBankStrip({ cx, y, w, bank, max, onPick }: {
  cx: number; y: number; w: number; bank: number; max: number;
  /** Gezet = klik op het strookje opent de bankenlijst, ‹ › bladeren. */
  onPick?: (n: number) => void;
}): JSX.Element {
  const ts = useContext(TextScale);
  const link = useTeensyLink();
  const st = link.status.kind === 'connected' ? link.lastStatus : undefined;
  useSyncExternalStore(subscribeBanks, banksVersion, banksVersion);   // derde: ook buiten de browser (moduleSite.ts)
  const [menuAt, setMenuAt] = useState<{ x: number; y: number } | null>(null);
  let { text, tone } = bankTitle(bank, st);
  // In een plugin: de bank die de plugin zelf laadde (uit de bankmap of eigen).
  const nn = Math.max(0, Math.round(bank));
  const hb = hostBank();
  if (hb) {
    if (hb.error) { text = hb.error; tone = 'warn'; }
    else if (hb.own) { text = `Eigen · ${hb.name}`; tone = 'ok'; }
    else if (hb.knob === nn && hb.name && hb.loading) { text = `${String(nn).padStart(2, '0')} · ${hb.name} — laden…`; tone = 'dim'; }
    else if (hb.knob === nn && hb.name) { text = `${String(nn).padStart(2, '0')} · ${hb.name}`; tone = hb.note ? 'warn' : 'ok'; }
    else { text = `${String(nn).padStart(2, '0')} · laden…`; tone = 'dim'; }
  } else if (hostBankList()) {
    // MMB Patch: geen bank per plugin maar per module; de namen uit de bankmap van de plugin.
    const name = hostBankList()!.find((b) => b.n === nn)?.name;
    text = `${String(nn).padStart(2, '0')} · ${name ?? '(leeg)'}`; tone = name ? 'ok' : 'dim';
  }
  // Zonder Teensy: de serverbank die de simulator voor dit nummer laadt.
  let fromSim = false;
  if (!hb && tone === 'dim') {
    const name = simBankName(Math.max(0, Math.round(bank)));
    if (name) { text = `${String(Math.max(0, Math.round(bank))).padStart(2, '0')} · ${name}`; tone = 'ok'; fromSim = true; }
  }
  // De naam staat er meteen, het geluid volgt pas als de bank binnen is.
  const loading = fromSim && simBankLoading(nn);
  if (loading) text += ' — laden…';
  const col = loading ? '#64748b' : fromSim ? '#a5b4fc' : tone === 'ok' ? '#67e8f9' : tone === 'warn' ? '#fbbf24' : '#64748b';
  // Naam per nummer voor de lijst: van de SD-kaart als de Teensy er is, anders de serverbank.
  // In een plugin: de bankmap van de plugin zelf.
  const hostList = hostBankList();
  const nameOf = (k: number): string | null =>
    hostList ? (hostList.find((b) => b.n === k)?.name ?? null)
      : st && st.sdOk !== undefined ? (st.sdBankNames?.[k] || null) : simBankName(k);
  const step = (d: number) => (e: React.PointerEvent): void => {
    e.stopPropagation();
    onPick?.(Math.min(max, Math.max(0, nn + d)));
  };
  const x0 = cx - w / 2, ax = 1.6;
  // Smal strookje (front): de naam afkappen in plaats van over de rand te lopen.
  const fit = Math.floor((w - (onPick ? 2 * ax : 0) - 0.6) / (1.9 * 0.6 * ts));
  if (text.length > fit) text = `${text.slice(0, Math.max(1, fit - 1))}…`;
  return (
    <g style={onPick ? { cursor: 'pointer', touchAction: 'none' } : undefined}
      onPointerDown={onPick ? (e) => { e.stopPropagation(); e.preventDefault(); setMenuAt({ x: e.clientX, y: e.clientY }); } : undefined}>
      <title>{hb
        ? `Bank in de plugin: uit de bankmap (Bank-knop) of een eigen bank (Eigen… onderaan).${hb.note ? ` Let op: ${hb.note}.` : ''}`
        : fromSim
        ? 'Bank in de simulator, van de server (Simulatie-tab: kies een andere). Met een Teensy aan de kabel staat hier de bank van de SD-kaart.'
        : 'Bank op de SD-kaart van de Teensy (/mmb/banks/NN.mmbs); de naam komt uit de bank zelf.'}</title>
      <rect x={cx - w / 2} y={y} width={w} height={3.6} rx={0.6}
        fill="#0b1220" stroke="#1e293b" strokeWidth={0.15} />
      <text x={cx} y={y + 2.55} fontSize={1.9 * ts} fill={col} textAnchor="middle"
        fontFamily="ui-monospace, monospace">{text}</text>
      {onPick && [[-1, x0 + ax / 2, '‹'], [1, x0 + w - ax / 2, '›']].map(([d, x, ch]) => (
        <g key={String(d)} onPointerDown={step(d as number)}>
          <rect x={(x as number) - ax / 2} y={y} width={ax} height={3.6} fill="transparent" />
          <text x={x as number} y={y + 2.75} fontSize={2.6 * ts} fill="#94a3b8" textAnchor="middle">{ch}</text>
        </g>
      ))}
      {menuAt && onPick && (
        <BankPicker at={menuAt} current={nn} max={max} nameOf={nameOf}
          onPick={(k) => { onPick(k); setMenuAt(null); }} onClose={() => setMenuAt(null)} />
      )}
    </g>
  );
}

/** Displaystrookje op het ZANG-paneel: nummer en naam van de lyricbank. Met
 *  een Teensy aan de kabel de naam van /mmb/lyrics/NN.mmbl op de SD-kaart,
 *  anders de bank die 🎤 Zang in de simulator zette. */
function ZangBankStrip({ cx, y, w, bank }: { cx: number; y: number; w: number; bank: number }): JSX.Element {
  const ts = useContext(TextScale);
  const link = useTeensyLink();
  const st = link.status.kind === 'connected' ? link.lastStatus : undefined;
  useSyncExternalStore(subscribeLyricBanks, lyricBanksVersion, lyricBanksVersion);
  const k = Math.max(0, Math.round(bank));
  const nn = String(k).padStart(2, '0');
  let text: string, col: string, title: string;
  if (st?.lyricNames) {
    const name = st.lyricNames[k] ?? '';
    text = name ? `${nn} · ${name}` : `${nn} · niet op de kaart`;
    col = name ? '#67e8f9' : '#fbbf24';
    title = 'Lyricbank op de SD-kaart van de Teensy (/mmb/lyrics/NN.mmbl); de naam komt uit de bank zelf.';
  } else {
    const sim = simLyricBank(k);
    text = sim ? `${nn} · ${sim.name}` : `${nn} · geen bank`;
    col = sim ? '#a5b4fc' : '#64748b';
    title = sim
      ? `Lyricbank in de simulator, ${sim.syllables} lettergrepen (bewaard in deze browser; 🎤 Zang om te wisselen).`
      : 'Geen lyricbank onder dit nummer: maak er een met 🎤 Zang en kies dit nummer bij "Naar simulator".';
  }
  return (
    <g>
      <title>{title}</title>
      <rect x={cx - w / 2} y={y} width={w} height={3.6} rx={0.6}
        fill="#0b1220" stroke="#1e293b" strokeWidth={0.15} />
      <text x={cx} y={y + 2.55} fontSize={1.9 * ts} fill={col} textAnchor="middle"
        fontFamily="ui-monospace, monospace">{text}</text>
    </g>
  );
}

/** Verticale VU-bar op het OUT-paneel — segmenten van onder (groen) naar
 *  boven (rood), gevuld naar de live master-outPeak. */
function OutVuMeter({ cx, yTop }: { cx: number; yTop: number }): JSX.Element {
  const ts = useContext(TextScale);
  const link = useTeensyLink();
  const peak = link.status.kind === 'connected'
    ? (link.lastStatus?.outPeak ?? 0) : undefined;
  const segs = 12;
  const lit = peak === undefined ? -1 : Math.round(Math.max(0, Math.min(1, peak)) * segs);
  const segH = 2.0, gap = 0.5, wSeg = 4.2;
  return (
    <g>
      <rect x={cx - wSeg / 2 - 0.6} y={yTop - 0.6}
        width={wSeg + 1.2} height={segs * (segH + gap) + 0.6}
        rx={0.6} fill="#0a0a0a" stroke="#000" strokeWidth={0.2} />
      {Array.from({ length: segs }, (_, i) => {
        const frac = (segs - i) / segs;                 // rij 0 = boven
        const base = frac > 0.92 ? '#ef4444' : frac > 0.75 ? '#fbbf24' : '#34d399';
        const on = lit >= 0 && (segs - i) <= lit;
        return (
          <rect key={i} x={cx - wSeg / 2} y={yTop + i * (segH + gap)}
            width={wSeg} height={segH} rx={0.3}
            fill={on ? base : '#1b2531'}
            opacity={on ? 1 : (lit < 0 ? 0.5 : 0.9)} />
        );
      })}
      <text x={cx} y={yTop + segs * (segH + gap) + 3} fontSize={1.5 * ts}
        fill="#9ca3af" textAnchor="middle">VU</text>
    </g>
  );
}

// ── Cell-group overlay geometry ────────────────────────────────────────

interface CellBox {
  key: string; label: string; color: string;
  x: number; y: number; w: number; h: number;
}

const CELL_COLORS = ['#38bdf8', '#a78bfa', '#34d399', '#fbbf24',
                     '#f472b6', '#22d3ee', '#fb923c', '#4ade80'];

/** Build one box per cell of every `cellGroups` entry on the module type.
 *  `portIds`/`controlIds` on a CellGroup are BASE names (e.g. `"voct"`); the
 *  concrete placement keys append the 1-based cell index as `"voct_1"` or
 *  `"pan1"`. We try both spellings. Each box bounds that cell's placements
 *  with a little padding. Returns [] when the type has no cell-groups, so
 *  non-multi modules render exactly as before. */
function computeCellBoxes(
  type: ModuleType | undefined,
  visual: ModuleInstance['visual'],
): CellBox[] {
  const groups = type?.cellGroups;
  if (!groups || groups.length === 0) return [];

  const boxes: CellBox[] = [];
  const PAD = 1.4;          // breathing room beyond the glyph extents
  const LABEL_BELOW = 2.6;  // ports/knobs carry a label underneath

  // Resolve a base id (+cell index) to its placement AND glyph half-extents,
  // so the box wraps the *whole* jack/knob and its label — not just the centre
  // point (which made the dashed box look like it sat *inside* the cell).
  const placementOf = (
    base: string,
    cell: number,
  ): { x: number; y: number; rx: number; ry: number; below: number } | undefined => {
    for (const id of [`${base}_${cell}`, `${base}${cell}`, base]) {
      const pp = visual.portPlacements[id];
      if (pp) return { x: pp.x, y: pp.y, rx: JACK_R, ry: JACK_R, below: LABEL_BELOW };
      const cp = visual.controlPlacements[id];
      if (cp) {
        const ctl = type?.controls?.find((c) => c.id === id);
        const size = cp.sizeOverride ?? (ctl && 'size' in ctl ? ctl.size : undefined) ?? 'medium';
        const r = KNOB_R[size] ?? KNOB_R.medium!;
        return { x: cp.x, y: cp.y, rx: r, ry: r, below: LABEL_BELOW };
      }
    }
    return undefined;
  };

  groups.forEach((g, gi) => {
    const bases = [...g.portIds, ...g.controlIds, ...(g.displayIds ?? [])];
    for (let cell = 1; cell <= g.count; ++cell) {
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      let any = false;
      for (const base of bases) {
        const pl = placementOf(base, cell);
        if (!pl) continue;
        any = true;
        minX = Math.min(minX, pl.x - pl.rx);
        maxX = Math.max(maxX, pl.x + pl.rx);
        minY = Math.min(minY, pl.y - pl.ry);
        maxY = Math.max(maxY, pl.y + pl.ry + pl.below);
      }
      if (!any) continue;
      minX -= PAD;
      maxX += PAD;
      minY -= PAD + 1.8; // extra room above for the cell label
      maxY += PAD;
      boxes.push({
        key: `${g.id}-${cell}`,
        label: `${cell}/${g.count}`,
        color: CELL_COLORS[gi % CELL_COLORS.length]!,
        x: minX, y: minY, w: maxX - minX, h: maxY - minY,
      });
    }
  });

  return boxes;
}

// ── Decorations ────────────────────────────────────────────────────────

function Decoration({ dec, textCol }: { dec: import('./types').PanelDecoration; textCol: string }): JSX.Element | null {
  const ts = useContext(TextScale);
  switch (dec.kind) {
    case 'rect':
      return <rect x={dec.x} y={dec.y} width={dec.w ?? 0} height={dec.h ?? 0}
        fill={dec.color ?? '#888'} opacity={0.85} rx={0.5} />;
    case 'line':
      return <line x1={dec.x} y1={dec.y} x2={dec.x2 ?? dec.x} y2={dec.y2 ?? dec.y}
        stroke={dec.color ?? '#444'} strokeWidth={0.3} {...(dec.dash ? { strokeDasharray: '0.6 0.9', strokeLinecap: 'round' as const } : {})} />;
    case 'text':
      return <text x={dec.x} y={dec.y} fontSize={(dec.fontSize ?? 2) * ts}
        fill={dec.color ?? textCol} textAnchor="middle">{dec.text}</text>;
    case 'tubeSlot':
      return (
        <g>
          <rect x={dec.x - (dec.w ?? 8) / 2} y={dec.y} width={dec.w ?? 8} height={dec.h ?? 30}
            fill="#0a0a0a" rx={2} stroke="#444" strokeWidth={0.2} />
          <ellipse cx={dec.x} cy={dec.y + (dec.h ?? 30) / 2}
            rx={(dec.w ?? 8) / 3} ry={(dec.h ?? 30) / 4}
            fill="#3a2d1a" opacity={0.6} />
        </g>
      );
    case 'ledMarker':
      return <circle cx={dec.x} cy={dec.y} r={0.8} fill={dec.color ?? '#22c55e'} />;
    case 'jackBlock':
      return <rect x={dec.x} y={dec.y} width={dec.w ?? 10} height={dec.h ?? 10}
        fill="#5b6470" rx={0.8} />;
  }
}

// ── Paneelteksten ──────────────────────────────────────────────────────

/**
 * Ondertitels in de kop (onder de modulenaam, y 10–18) staan in de
 * definities op 1,0–1,2 mm en waren nauwelijks leesbaar: die tekenen we
 * ~40% groter (max 1,6). Past de tekst dan niet meer in de paneelbreedte,
 * dan krimpt hij horizontaal (textLength) in plaats van over de rand te lopen.
 * Andere kleine teksten (bij knoppen en jacks) blijven zoals ontworpen.
 */
export function panelTextFit(
  t: { x: number; y: number; text: string; fontSize?: number; align?: 'start' | 'middle' | 'end' },
  widthMm: number,
): { fontSize: number; textLength?: number } {
  const base = t.fontSize ?? 2.4;
  const subtitle = t.y >= 10 && t.y <= 18 && base < 1.5;
  const fontSize = subtitle ? Math.min(1.6, Math.round(base * 1.4 * 100) / 100) : base;
  if (!subtitle) return { fontSize };
  const margin = 1.5;
  const avail = t.align === 'start' ? widthMm - t.x - margin
    : t.align === 'end' ? t.x - margin
    : 2 * Math.min(t.x, widthMm - t.x) - 2 * margin;
  const estimate = t.text.length * fontSize * 0.55;   // gemiddelde tekenbreedte van system-ui
  return estimate > avail && avail > 0 ? { fontSize, textLength: Math.round(avail * 100) / 100 } : { fontSize };
}

// ── Port glyph ─────────────────────────────────────────────────────────

function PortGlyph({
  port, x, y, labelPos, showLabel, highlighted, onClick, textCol,
}: {
  port: Port; x: number; y: number;
  labelPos: 'above' | 'below' | 'left' | 'right' | 'none';
  showLabel: boolean;
  highlighted: boolean;
  onClick?: () => void;
  textCol: string;
}): JSX.Element {
  const ts = useContext(TextScale);
  const colour = SIGNAL_COLOUR[port.signalType];
  const label = port.name;
  const lx = labelPos === 'left'  ? x - JACK_R - 0.6
           : labelPos === 'right' ? x + JACK_R + 0.6
           : x;
  const ly = labelPos === 'above' ? y - JACK_R - 0.6
           : labelPos === 'below' ? y + JACK_R + 2.0
           : y + 0.6;
  const anchor: 'start' | 'middle' | 'end' =
    labelPos === 'left' ? 'end' :
    labelPos === 'right' ? 'start' : 'middle';
  return (
    <g style={{ cursor: onClick ? 'pointer' : 'default' }} onClick={onClick}>
      {/* outer ring (colour-coded by signal type) */}
      <circle cx={x} cy={y} r={JACK_R + 0.4} fill={colour} opacity={highlighted ? 1 : 0.85} />
      {/* socket body */}
      <circle cx={x} cy={y} r={JACK_R} fill="#1a1a1a" stroke="#000" strokeWidth={0.15} />
      {port.direction === 'out' ? (
        <>
          {/* OUTPUT: gevulde gekleurde plug-kop */}
          <circle cx={x} cy={y} r={JACK_R - 0.8} fill={colour} />
          <circle cx={x - 0.5} cy={y - 0.5} r={0.6} fill="rgba(255,255,255,0.55)" />
          {/* OUTPUT arrow: wijst naar BUITEN (rechts) → signaal verlaat de jack */}
          <polygon
            points={`${x + JACK_R - 0.2},${y - JACK_R - 1.4} ${x + JACK_R + 1.2},${y - JACK_R - 0.4} ${x + JACK_R - 0.2},${y - JACK_R + 0.4}`}
            fill={colour} stroke="#000" strokeWidth={0.1} />
        </>
      ) : (
        <>
          {/* INPUT: holle donkere socket met kleine cv-rand */}
          <circle cx={x} cy={y} r={JACK_R - 0.8} fill="#050505" />
          <circle cx={x} cy={y} r={JACK_R - 1.2} fill="none"
            stroke={colour} strokeWidth={0.25} opacity={0.6} />
          {/* INPUT arrow: LINKSboven, wijst naar BINNEN (tip rechts, naar de jack toe) */}
          <polygon
            points={`${x - JACK_R - 1.2},${y - JACK_R - 1.4} ${x - JACK_R + 0.2},${y - JACK_R - 0.5} ${x - JACK_R - 1.2},${y - JACK_R + 0.4}`}
            fill="none" stroke={colour} strokeWidth={0.3} />
        </>
      )}
      {showLabel && labelPos !== 'none' && (
        <text x={lx} y={ly} fontSize={1.6 * ts} fill={textCol} textAnchor={anchor}
          fontWeight={500}>{label}</text>
      )}
    </g>
  );
}

// ── Control glyphs ─────────────────────────────────────────────────────

function ControlGlyph(props: {
  control: Control; x: number; y: number; rotation: number;
  sizeOverride?: 'small' | 'medium' | 'large';
  value: ControlValue;
  controls?: Control[];
  controlState?: Record<string, ControlValue>;
  onChange?: (v: ControlValue) => void;
  /** Een andere control van de module zetten: het keuzedisplay schrijft naar zijn `bindTo`. */
  onSet?: (controlId: string, v: ControlValue) => void;
  textCol: string;
  caption?: string;
  onCaption?: (text: string) => void;
  /** ControlPlacement.panelLabel: wat er gedrukt staat (knop). */
  printed?: string;
}): JSX.Element | null {
  const { control: c, x, y, rotation, sizeOverride, value, controls, controlState, onChange, onSet, textCol, caption, onCaption, printed } = props;
  switch (c.kind) {
    case 'knob':
      return <KnobGlyph c={c} x={x} y={y} sizeOverride={sizeOverride}
        value={typeof value === 'number' ? value : c.defaultValue}
        onChange={onChange} textCol={textCol} caption={caption} printed={printed} />;
    case 'slider':
      return <SliderGlyph c={c} x={x} y={y} rotation={rotation}
        value={typeof value === 'number' ? value : c.defaultValue}
        onChange={onChange} textCol={textCol} caption={caption} />;
    case 'toggle':
      return <ToggleGlyph c={c} x={x} y={y}
        value={typeof value === 'boolean' ? value : c.defaultValue}
        onChange={onChange} textCol={textCol} />;
    case 'switch':
      return <SwitchGlyph c={c} x={x} y={y}
        value={typeof value === 'number' ? value : c.defaultIndex}
        onChange={onChange} textCol={textCol} />;
    case 'button':
      return <ButtonGlyph c={c} x={x} y={y}
        value={typeof value === 'boolean' ? value : (c.defaultValue ?? false)}
        onChange={onChange} textCol={textCol} caption={caption} onCaption={onCaption} />;
    case 'joystick':
      return <JoystickGlyph c={c} x={x} y={y}
        value={typeof value === 'object' && value !== null && 'x' in value ? value : c.defaultValue}
        onChange={onChange} textCol={textCol} />;
    case 'exotic':
      return <ExoticGlyph c={c} x={x} y={y}
        value={typeof value === 'number' ? value : c.defaultValue}
        textCol={textCol} />;
    case 'display':
      return <DisplayGlyph c={c} x={x} y={y}
        controls={controls} controlState={controlState} onSet={onSet}
        textCol={textCol} />;
    case 'led':
      return <LedGlyph c={c} x={x} y={y}
        controlState={controlState}
        textCol={textCol} />;
  }
}

// ── Knob ────────────────────────────────────────────────────────────────

function KnobGlyph({
  c, x, y, sizeOverride, value, onChange, textCol, caption, printed,
}: {
  c: import('./types').KnobControl;
  x: number; y: number;
  sizeOverride?: 'small' | 'medium' | 'large';
  value: number; onChange?: (v: number) => void;
  textCol: string;
  /** Label van de patch (Patch.controlLabels): vervangt de gedrukte naam, in groen. */
  caption?: string;
  /** Gedrukte naam als die anders is dan het label (ControlPlacement.panelLabel). */
  printed?: string;
}): JSX.Element {
  const ts = useContext(TextScale);
  const size = sizeOverride ?? c.size ?? 'medium';
  const r = KNOB_R[size] ?? KNOB_R.medium!;
  const cap = c.color ?? capColourFor(c.style ?? 'generic');
  const ring = ringColourFor(c.style ?? 'generic');

  // Waarde → knoppositie 0..1 langs de taper van deze control.
  const tClamped = toTaper(value, c);
  // Pointer sweep -135°..+135°
  const angle = (-135 + tClamped * 270) * Math.PI / 180;
  const px = x + Math.sin(angle) * (r - 0.6);
  const py = y - Math.cos(angle) * (r - 0.6);

  // Muis: op en neer slepen. Vinger: draaien om het midden van de knop als
  // een schroefje (doc: taper.ts, ROTARY_SWEEP_DEG) — de wijzer volgt de
  // vinger, en verder van het midden is fijner.
  const dragState = useRef<{
    startY: number; startT: number; fine: boolean;
    rotary?: { cx: number; cy: number; last: number; acc: number };
  } | null>(null);
  const [active, setActive] = useState(false);
  const capRef = useRef<SVGCircleElement | null>(null);

  /** Detents van de control: rotary-stepper-ticks en de step-kwantisatie. */
  const detent = c.ticks?.every ?? c.step ?? 0;
  function quantise(v: number): number {
    let next = clamp(v, Math.min(c.min, c.max), Math.max(c.min, c.max));
    if (c.ticks?.every) next = Math.round(next / c.ticks.every) * c.ticks.every;
    if (c.step)         next = Math.round(next / c.step) * c.step;
    return clamp(next, Math.min(c.min, c.max), Math.max(c.min, c.max));
  }

  function onPointerDown(e: React.PointerEvent<SVGGElement>): void {
    if (!onChange) return;
    try { (e.target as Element).setPointerCapture(e.pointerId); } catch { /* synthetisch event zonder actieve pointer */ }
    dragState.current = { startY: e.clientY, startT: toTaper(value, c), fine: e.shiftKey };
    if (e.pointerType === 'touch' && capRef.current) {
      const b = capRef.current.getBoundingClientRect();
      const cx = b.left + b.width / 2, cy = b.top + b.height / 2;
      dragState.current.rotary = { cx, cy, last: angleDeg(cx, cy, e.clientX, e.clientY), acc: 0 };
    }
    setActive(true);
  }
  function onPointerMove(e: React.PointerEvent<SVGGElement>): void {
    const d = dragState.current;
    if (!d || !onChange) return;
    if (d.rotary) {
      const a = angleDeg(d.rotary.cx, d.rotary.cy, e.clientX, e.clientY);
      d.rotary.acc += rotaryStep(d.rotary.last, a);
      d.rotary.last = a;
      onChange(quantise(fromTaper(d.startT + d.rotary.acc / ROTARY_SWEEP_DEG, c)));
      return;
    }
    // Shift midden in de sleep: anker verzetten in plaats van de waarde laten
    // springen — je gaat gewoon vanaf hier vier keer zo langzaam verder.
    if (e.shiftKey !== d.fine) {
      d.fine = e.shiftKey;
      d.startY = e.clientY;
      d.startT = toTaper(value, c);
    }
    const dy = d.startY - e.clientY;
    const travel = dragTravelPx(c) * (d.fine ? FINE_FACTOR : 1);
    onChange(quantise(fromTaper(d.startT + dy / travel, c)));
  }
  function onPointerUp(e: React.PointerEvent<SVGGElement>): void {
    try { (e.target as Element).releasePointerCapture(e.pointerId); } catch { /* geen actieve pointer (meer) */ }
    dragState.current = null;
    setActive(false);
  }

  // ── Muiswiel: fijnstellen zonder sleepweg ────────────────────────────
  // React hangt `wheel` als passive listener op, en dan doet preventDefault()
  // niets: je draait de knop én scrollt het paneel eronder weg. Dus zelf
  // aanhaken. De laatste waarde loopt via een ref, zodat de listener één keer
  // opgehangen wordt en niet bij elke draai opnieuw.
  const gRef = useRef<SVGGElement | null>(null);
  const live = useRef({ value, onChange, quantise, c });
  live.current = { value, onChange, quantise, c };
  const wheelAcc = useRef(0);
  useEffect(() => {
    const el = gRef.current;
    if (!el) return undefined;
    const onWheel = (e: WheelEvent): void => {
      const { value: v, onChange: set, quantise: q, c: ctl } = live.current;
      if (!set) return;
      e.preventDefault();
      // Niet doorlaten naar de patcher-canvas eronder: daar is het wiel zoom.
      e.stopPropagation();
      // Trackpads sturen een stroom kleine delta's (en soms regels in plaats
      // van pixels): optellen tot er een klik in zit.
      wheelAcc.current += e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      const step = wheelStep(ctl, e.shiftKey);
      let next = v;
      let moved = false;
      while (Math.abs(wheelAcc.current) >= WHEEL_NOTCH_PX) {
        const dir = wheelAcc.current > 0 ? -1 : 1;      // wiel naar je toe = omlaag
        wheelAcc.current += dir * WHEEL_NOTCH_PX;
        // Een control met detenten (bank, program) stapt er precies één.
        next = detent ? q(next + dir * detent)
                      : q(fromTaper(toTaper(next, ctl) + dir * step, ctl));
        moved = true;
      }
      if (moved) set(next);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    // Telefoon: touch-action op een SVG-groep wordt niet overal gehonoreerd
    // (Samsung/Chrome scrollt dan mee). Een niet-passieve touchstart met
    // preventDefault houdt de vinger bij de knop; React's eigen touch-
    // listeners zijn passief en kunnen dat niet.
    const onTouch = (e: TouchEvent): void => { if (live.current.onChange) e.preventDefault(); };
    el.addEventListener('touchstart', onTouch, { passive: false });
    el.addEventListener('touchmove', onTouch, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('touchstart', onTouch);
      el.removeEventListener('touchmove', onTouch);
    };
  }, [detent]);

  return (
    // touchAction none: anders neemt de browser op een telefoon de vinger
    // voor scrollen (pointercancel) en draait de knop niet.
    <g ref={gRef} style={{ cursor: onChange ? 'ns-resize' : 'default', touchAction: 'none' }}
       onPointerDown={onPointerDown} onPointerMove={onPointerMove}
       onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
      {/* tick marks (rotary-stepper) */}
      {c.ticks ? <KnobTicks c={c} x={x} y={y} r={r} /> : null}
      {/* knurled skirt */}
      <circle cx={x} cy={y} r={r + 0.6} fill={ring} opacity={0.9} />
      {/* cap */}
      <circle ref={capRef} cx={x} cy={y} r={r} fill={cap}
        stroke={active ? '#fff' : '#1a1a1a'} strokeWidth={active ? 0.4 : 0.2} />
      {/* pointer line */}
      <line x1={x} y1={y} x2={px} y2={py}
        stroke={pointerColourFor(c.style ?? 'generic', cap)}
        strokeWidth={Math.max(0.4, r * 0.16)} strokeLinecap="round" />
      {/* label below */}
      <text x={x} y={y + r + 2.2 + (ts - 1) * 1.6} fontSize={1.8 * ts} fill={caption ? '#4ade80' : textCol}
        textAnchor="middle" fontWeight={500}>{caption ?? printed ?? c.label}</text>
    </g>
  );
}

function KnobTicks({
  c, x, y, r,
}: {
  c: import('./types').KnobControl;
  x: number; y: number; r: number;
}): JSX.Element {
  const ts = useContext(TextScale);
  const every = c.ticks?.every ?? 1;
  const highlight = new Set(c.ticks?.highlight ?? []);
  const range = c.max - c.min;
  if (range <= 0) return <g />;
  const marks: JSX.Element[] = [];
  // Outer ring radii.
  const r0 = r + 0.9;
  for (let v = c.min; v <= c.max + 1e-6; v += every) {
    const a = (-135 + toTaper(v, c) * 270) * Math.PI / 180;
    const sx = x + Math.sin(a) * r0;
    const sy = y - Math.cos(a) * r0;
    const isBold = highlight.has(Math.round(v));
    const len = isBold ? 1.6 : 0.7;
    const ex = x + Math.sin(a) * (r0 + len);
    const ey = y - Math.cos(a) * (r0 + len);
    marks.push(
      <line key={v}
        x1={sx} y1={sy} x2={ex} y2={ey}
        stroke={isBold ? '#fbbf24' : '#475569'}
        strokeWidth={isBold ? 0.4 : 0.18}
        strokeLinecap="round" />
    );
    if (isBold) {
      marks.push(
        <text key={`l${v}`}
          x={x + Math.sin(a) * (r0 + len + 1.4)}
          y={y - Math.cos(a) * (r0 + len + 1.4) + 0.6}
          fontSize={1.3 * ts} fill="#fbbf24" textAnchor="middle" fontWeight={600}>
          {c.ticks?.labels?.[Math.round(v)] ?? Math.round(v)}
        </text>
      );
    }
  }
  return <g>{marks}</g>;
}

function capColourFor(style: import('./types').KnobStyle): string {
  switch (style) {
    case 'mutable-large':  return '#ffffff';   // overridden via .color usually
    case 'mutable-small':  return '#1a1a1a';
    case 'davies-1900h':   return '#0a0a0a';
    case 'rogan-pointer':  return '#222';
    case 'bakelite-pointer':return '#1a1a1a';
    case 'thonk-d-shaft':  return '#2a2a2a';
    case 'tube':           return '#3a2d1a';
    default:               return '#262626';
  }
}
function ringColourFor(style: import('./types').KnobStyle): string {
  switch (style) {
    case 'mutable-large': return '#cfcfcf';
    case 'davies-1900h':  return '#555';
    default:              return '#3a3a3a';
  }
}
function pointerColourFor(style: import('./types').KnobStyle, cap: string): string {
  // Light pointer on dark cap, dark pointer on light cap.
  const isLight = /^#?[fF]/.test(cap) || cap === 'white' || /e[a-f0-9]/i.test(cap.slice(1, 3));
  return isLight ? '#222' : '#f3f4f6';
}

// ── Slider ──────────────────────────────────────────────────────────────

function SliderGlyph({
  c, x, y, rotation, value, onChange, textCol, caption,
}: {
  c: import('./types').SliderControl;
  x: number; y: number; rotation: number;
  value: number; onChange?: (v: number) => void;
  textCol: string;
  /** Label van de patch (Patch.controlLabels): vervangt de gedrukte naam, in groen. */
  caption?: string;
}): JSX.Element {
  const ts = useContext(TextScale);
  const len = c.lengthMm ?? 18;
  const isV = c.orientation === 'v';
  const t = (value - c.min) / (c.max - c.min || 1);
  const tC = Math.max(0, Math.min(1, t));
  // Track centred on (x,y), runs along orientation
  const x1 = isV ? x : x - len / 2;
  const y1 = isV ? y - len / 2 : y;
  const x2 = isV ? x : x + len / 2;
  const y2 = isV ? y + len / 2 : y;
  const capX = isV ? x : x1 + tC * len;
  const capY = isV ? y2 - tC * len : y;

  const dragState = useRef<{ startY: number; startX: number; startVal: number } | null>(null);
  // Zie KnobGlyph: niet-passieve touchstart, anders scrolt de telefoon mee.
  const gRef = useRef<SVGGElement | null>(null);
  const canChange = useRef(!!onChange);
  canChange.current = !!onChange;
  useEffect(() => {
    const el = gRef.current;
    if (!el) return undefined;
    const onTouch = (e: TouchEvent): void => { if (canChange.current) e.preventDefault(); };
    el.addEventListener('touchstart', onTouch, { passive: false });
    el.addEventListener('touchmove', onTouch, { passive: false });
    return () => { el.removeEventListener('touchstart', onTouch); el.removeEventListener('touchmove', onTouch); };
  }, []);

  // Vinger: de schuif staat waar je vinger is (absoluut; de baan is breed
  // genoeg om te raken). Muis: relatief slepen, zoals bij de knop.
  const absolute = useRef(false);
  function valueAtClient(cx: number, cy: number): number | null {
    const m = gRef.current?.getScreenCTM();
    if (!m) return null;
    const pt = new DOMPoint(cx, cy).matrixTransform(m.inverse());   // in de (gedraaide) groep
    const t = isV ? (y2 - pt.y) / len : (pt.x - x1) / len;
    return clamp(c.min + clamp(t, 0, 1) * (c.max - c.min), Math.min(c.min, c.max), Math.max(c.min, c.max));
  }
  function onPointerDown(e: React.PointerEvent<SVGGElement>): void {
    if (!onChange) return;
    try { (e.target as Element).setPointerCapture(e.pointerId); } catch { /* synthetisch event zonder actieve pointer */ }
    dragState.current = { startY: e.clientY, startX: e.clientX, startVal: value };
    absolute.current = e.pointerType === 'touch';
    if (absolute.current) { const v = valueAtClient(e.clientX, e.clientY); if (v !== null) onChange(v); }
  }
  function onPointerMove(e: React.PointerEvent<SVGGElement>): void {
    if (!dragState.current || !onChange) return;
    if (absolute.current) { const v = valueAtClient(e.clientX, e.clientY); if (v !== null) onChange(v); return; }
    const d = isV
      ? (dragState.current.startY - e.clientY)
      : (e.clientX - dragState.current.startX);
    const fraction = d / 100;
    const range = c.max - c.min;
    onChange(clamp(dragState.current.startVal + fraction * range, c.min, c.max));
  }
  function onPointerUp(e: React.PointerEvent<SVGGElement>): void {
    try { (e.target as Element).releasePointerCapture(e.pointerId); } catch { /* geen actieve pointer (meer) */ }
    dragState.current = null;
  }

  return (
    <g ref={gRef} transform={rotation ? `rotate(${rotation} ${x} ${y})` : undefined}
       style={{ cursor: onChange ? (isV ? 'ns-resize' : 'ew-resize') : 'default', touchAction: 'none' }}
       onPointerDown={onPointerDown} onPointerMove={onPointerMove}
       onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
      {/* Grijpvlak: de hele baan, 8 mm breed — een vinger raakt de dunne lijn niet. */}
      <rect x={isV ? x - 4 : x1 - 1.5} y={isV ? y1 - 1.5 : y - 4} width={isV ? 8 : len + 3} height={isV ? len + 3 : 8} fill="transparent" />
      <line x1={x1} y1={y1} x2={x2} y2={y2}
        stroke="#1a1a1a" strokeWidth={0.6} strokeLinecap="round" />
      <rect x={capX - 1.5} y={capY - 0.9} width={3} height={1.8}
        fill="#e5e7eb" stroke="#1a1a1a" strokeWidth={0.15} rx={0.3} />
      <text x={x} y={isV ? y2 + 2 + (ts - 1) * 1.4 : y + 3.6 + (ts - 1) * 1.4} fontSize={1.6 * ts}
        fill={caption ? '#4ade80' : textCol} textAnchor="middle">{caption ?? c.label}</text>
    </g>
  );
}

// ── Toggle ──────────────────────────────────────────────────────────────

function ToggleGlyph({
  c, x, y, value, onChange, textCol,
}: {
  c: import('./types').ToggleControl;
  x: number; y: number;
  value: boolean; onChange?: (v: boolean) => void;
  textCol: string;
}): JSX.Element {
  const ts = useContext(TextScale);
  return (
    <g style={{ cursor: onChange ? 'pointer' : 'default' }}
       onClick={() => onChange?.(!value)}>
      {/* Label boven het schakelaartje, zodat "up = on" visueel klopt
          (label staat aan de "aan"-kant). */}
      <text x={x} y={y - 4.4} fontSize={1.6 * ts} fill={textCol} textAnchor="middle">
        {c.label}
      </text>
      <rect x={x - 2} y={y - 3} width={4} height={6} fill="#2a2a2a" rx={0.6}
        stroke="#000" strokeWidth={0.15} />
      <rect x={x - 1.4} y={value ? y - 2.5 : y + 0.4} width={2.8} height={2.1}
        fill="#e5e7eb" rx={0.3} />
      {/* Statusletter rechts van het schakelaartje. */}
      <text x={x + 3.2} y={y + 0.7} fontSize={1.3 * ts} fill={value ? '#22c55e' : '#6b7280'}>
        {value ? 'on' : 'off'}
      </text>
    </g>
  );
}

// ── Switch (multi-position) ────────────────────────────────────────────

function SwitchGlyph({
  c, x, y, value, onChange, textCol,
}: {
  c: import('./types').SwitchControl;
  x: number; y: number;
  value: number; onChange?: (v: number) => void;
  textCol: string;
}): JSX.Element {
  const ts = useContext(TextScale);
  const n = c.positions.length;
  const idx = Math.max(0, Math.min(n - 1, value));
  // Bij meer dan drie standen groeit het schuifje mee, anders plakken de
  // labels op elkaar (5 standen in 6 mm was onleesbaar).
  const h = n <= 3 ? 6 : 2.2 * n;   // ≈2,2 mm per stand, genoeg voor een label
  const step = (h - 2) / Math.max(1, n - 1);
  const top = y - h / 2;
  return (
    <g style={{ cursor: onChange ? 'pointer' : 'default' }}
       onClick={() => onChange?.((idx + 1) % n)}>
      <rect x={x - 1.6} y={top} width={3.2} height={h} fill="#2a2a2a" rx={0.5}
        stroke="#000" strokeWidth={0.15} />
      <rect x={x - 1.2} y={top + idx * step + 0.3} width={2.4} height={1.4}
        fill="#e5e7eb" rx={0.2} />
      {c.positions.map((p, i) => (
        <text key={i} x={x + 2.4} y={top + i * step + 1.6} fontSize={1.6 * ts}
          fill={textCol} opacity={i === idx ? 1 : 0.55}
          fontWeight={i === idx ? 700 : 400}>{p}</text>
      ))}
      <text x={x} y={top + h + 2.4} fontSize={1.5 * ts} fill={textCol} textAnchor="middle">{c.label}</text>
    </g>
  );
}

// ── Button ──────────────────────────────────────────────────────────────

function ButtonGlyph({
  c, x, y, value, onChange, textCol, caption, onCaption,
}: {
  c: import('./types').ButtonControl;
  x: number; y: number;
  value: boolean; onChange?: (v: boolean) => void;
  textCol: string;
  caption?: string;
  onCaption?: (text: string) => void;
}): JSX.Element {
  // Momentary: hoog zolang de knop is ingedrukt (een gate die je kunt
  // vasthouden), maar minstens 100 ms, zodat ook een vlugge klik door de
  // 1 kHz-CV-tick en de controlPoke naar de Teensy komt.
  const pressedAt = useRef(0);
  const releaseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function press(e: React.PointerEvent<SVGGElement>): void {
    if (!onChange) return;
    if (!c.momentary) { onChange(!value); return; }
    (e.target as Element).setPointerCapture?.(e.pointerId);
    if (releaseTimer.current) { clearTimeout(releaseTimer.current); releaseTimer.current = null; }
    pressedAt.current = Date.now();
    onChange(true);
  }
  function release(): void {
    if (!onChange || !c.momentary || pressedAt.current === 0) return;
    const wait = Math.max(0, 100 - (Date.now() - pressedAt.current));
    pressedAt.current = 0;
    releaseTimer.current = setTimeout(() => { releaseTimer.current = null; onChange(false); }, wait);
  }
  const r = c.size === 'large' ? 5.5 : c.size === 'medium' ? 3.5 : 2.2;
  return (
    <g style={{ cursor: onChange ? 'pointer' : 'default', touchAction: 'none' }}
       onPointerDown={press} onPointerUp={release} onPointerCancel={release}>
      <circle cx={x} cy={y} r={r}
        fill={value ? '#fbbf24' : (c.style === 'led' ? '#1a1a1a' : '#4b5563')}
        stroke="#000" strokeWidth={0.2} />
      {c.size === 'large' && <circle cx={x} cy={y} r={r * 0.78} fill="none" stroke="#000" strokeOpacity={0.35} strokeWidth={0.25} />}
      <CaptionLabel x={x} y={y + r} label={c.label} caption={caption} onCaption={onCaption} textCol={textCol}
        width={Math.max(2 * r + 6, 14)} display={c.size === 'large'} />
    </g>
  );
}

/** Label onder een knop; met een onderschrift van de patch een klein groen
 *  display ("1 Start/Stop"). Dubbelklik vraagt om de tekst (leeg = weg). */
function CaptionLabel({ x, y, label, caption, onCaption, textCol, width, display = false }: {
  x: number; y: number; label: string; caption?: string;
  onCaption?: (text: string) => void; textCol: string; width: number;
  /** Altijd een display tonen (grote knoppen, PADS), ook zonder tekst. */
  display?: boolean;
}): JSX.Element {
  const ts = useContext(TextScale);
  function edit(e: React.PointerEvent): void {
    if (!onCaption) return;
    e.stopPropagation();
    const text = window.prompt(`Tekst bij ${label} (leeg = weghalen)`, caption ?? '');
    if (text !== null) onCaption(text.trim().slice(0, 24));
  }
  const tip = onCaption ? <title>Tekst voor deze patch: rechts in de eigenschappen, of dubbelklik hier</title> : null;
  // Dubbelklik zelf herkennen (twee keer drukken binnen 400 ms): in de patcher
  // vangt de zoom van het canvas (d3-zoom) `dblclick` af voordat React hem
  // ziet. En het label drukt de knop niet in.
  const lastDown = useRef(0);
  const stop = (e: React.PointerEvent): void => {
    e.stopPropagation();
    const now = Date.now();
    if (now - lastDown.current < 400) { lastDown.current = 0; edit(e); } else lastDown.current = now;
  };
  if (!caption && !display) {
    return (
      <g onPointerDown={stop} style={{ cursor: onCaption ? 'text' : undefined }}>
        {tip}
        <text x={x} y={y + 2.2} fontSize={1.5 * ts} fill={textCol} textAnchor="middle">{label}</text>
      </g>
    );
  }
  const fit = Math.min(2.1, (width - 1) / (0.62 * ((caption?.length ?? 0) + label.length + 1)));
  return (
    <g onPointerDown={stop} style={{ cursor: onCaption ? 'text' : undefined }}>
      {tip}
      <rect x={x - width / 2} y={y + 0.6} width={width} height={3.4} rx={0.5}
        fill="#06140c" stroke="#000" strokeWidth={0.15} />
      <text x={x} y={y + 2.3 + fit * 0.35} fontSize={fit} fill="#4ade80" textAnchor="middle"
        fontFamily="ui-monospace, monospace">
        <tspan fill="#86efac" fillOpacity={0.6}>{label}</tspan>{caption ? ` ${caption}` : ''}
      </text>
    </g>
  );
}

// ── Joystick ────────────────────────────────────────────────────────────

function JoystickGlyph({
  c, x, y, value, onChange, textCol,
}: {
  c: import('./types').JoystickControl;
  x: number; y: number;
  value: { x: number; y: number };
  onChange?: (v: { x: number; y: number }) => void;
  textCol: string;
}): JSX.Element {
  const ts = useContext(TextScale);
  const r = 4;
  const dotX = x + clamp(value.x, -1, 1) * r;
  const dotY = y - clamp(value.y, -1, 1) * r;
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill="#1a1a1a" stroke="#000" strokeWidth={0.2} />
      <circle cx={dotX} cy={dotY} r={1} fill="#fbbf24"
        style={{ cursor: onChange ? 'pointer' : 'default' }} />
      <text x={x} y={y + r + 2.2} fontSize={1.5 * ts} fill={textCol} textAnchor="middle">{c.label}</text>
    </g>
  );
}

// ── Exotic ──────────────────────────────────────────────────────────────

function ExoticGlyph({
  c, x, y, textCol,
}: {
  c: import('./types').ExoticControl;
  x: number; y: number; value: number;
  textCol: string;
}): JSX.Element {
  const ts = useContext(TextScale);
  return (
    <g>
      <rect x={x - 3} y={y - 3} width={6} height={6} fill="none"
        stroke="#9333ea" strokeDasharray="0.6 0.6" strokeWidth={0.3} />
      <text x={x} y={y + 0.6} fontSize={1.4 * ts} fill={textCol} textAnchor="middle">?</text>
      <text x={x} y={y + 5} fontSize={1.4 * ts} fill={textCol} textAnchor="middle">{c.label}</text>
    </g>
  );
}

// ── Display (alleen-lezen, of keuzedisplay) ─────────────────────────────

/** Hoogste stand van een gebonden control; undefined = geen getal-control. */
function maxOfControl(b: Control | undefined): number | undefined {
  if (!b) return undefined;
  if (b.kind === 'knob' || b.kind === 'slider') return Math.round(b.max);
  if (b.kind === 'switch') return b.positions.length - 1;
  return undefined;
}

function DisplayGlyph({
  c, x, y, controls, controlState, onSet, textCol,
}: {
  c: import('./types').DisplayControl;
  x: number; y: number;
  controls?: Control[];
  controlState?: Record<string, ControlValue>;
  /** Gezet = keuzedisplay (ADR 0017): een naamdisplay met `lookup` kiest zelf. */
  onSet?: (controlId: string, v: ControlValue) => void;
  textCol: string;
}): JSX.Element {
  const ts = useContext(TextScale);
  const [menuAt, setMenuAt] = useState<{ x: number; y: number } | null>(null);
  const style = c.style ?? 'led';
  // De USER-bank van de DX7 heeft namen uit het geladen .syx, niet uit de lookup.
  useDx7UserBank();
  const nameAt = (r: number, i: number): string | undefined => dx7UserRow(c.lookup, r)?.[i] ?? c.lookup?.[r]?.[i];
  // Resolve waarde
  let display = c.text ?? '';
  const numOf = (id?: string): number => {
    if (!id) return 0;
    const v = controlState?.[id];
    if (typeof v === 'number') return Math.round(v);
    const bound = controls?.find((x2) => x2.id === id);
    const dv = bound ? defaultValueOf(bound) : 0;
    return typeof dv === 'number' ? Math.round(dv) : 0;
  };
  if (c.lookup) {
    display = nameAt(numOf(c.bindTo2), numOf(c.bindTo)) ?? c.text ?? '--';
  } else if (c.bindTo) {
    const v = controlState?.[c.bindTo];
    if (v === undefined) {
      // Probeer default uit de gekoppelde control op te halen.
      const bound = controls?.find((x2) => x2.id === c.bindTo);
      const dv = bound ? defaultValueOf(bound) : undefined;
      display = formatDisplay(dv, c.format);
    } else {
      display = formatDisplay(v, c.format);
    }
  }
  // Pad/cap naar `digits` tekens (lookup-tekst links uitgelijnd).
  const text = display.length > c.digits
    ? display.slice(0, c.digits)
    : c.lookup ? display.padEnd(c.digits, ' ')
               : display.padStart(c.digits, ' ');

  const sizeKey = c.size ?? 'medium';
  const charW = sizeKey === 'large' ? 3.4 : sizeKey === 'small' ? 1.4 : 2.0;
  const fontSize = sizeKey === 'large' ? 4.6 : sizeKey === 'small' ? 2.0 : 2.8;
  const h = sizeKey === 'large' ? 7.2 : sizeKey === 'small' ? 3.2 : 4.4;
  const labelOffset = sizeKey === 'large' ? 1.2 : 0.8;
  const yText = sizeKey === 'large' ? y + 2.0 : sizeKey === 'small' ? y + 1.0 : y + 1.3;
  const w = c.digits * charW + 2.0;
  const bg = style === 'oled' ? '#0a1424' : style === 'led-green' ? '#06140a' : '#1a0a0a';
  const fg = style === 'oled' ? '#67e8f9' : style === 'led-green' ? '#4ade80' : '#f87171';

  // Keuzedisplay (ADR 0017): klik = de lijst met alle namen, ‹ › = één stap.
  // Het schrijft naar de gebonden knop(pen), nooit een eigen waarde. Op een
  // front staat de knop zelf vaak niet in `controls`; dan telt de lookup.
  const bound = controls?.find((x2) => x2.id === c.bindTo);
  const bound2 = c.bindTo2 ? controls?.find((x2) => x2.id === c.bindTo2) : undefined;
  const pickable = !!(onSet && c.lookup && c.bindTo
    && (!bound || maxOfControl(bound) !== undefined) && (!bound2 || maxOfControl(bound2) !== undefined));
  const cur = numOf(c.bindTo), cur2 = c.bindTo2 ? numOf(c.bindTo2) : 0;
  const rowMax = (r: number): number => Math.min((c.lookup?.[r]?.length ?? 1) - 1, maxOfControl(bound) ?? Infinity);
  const rowsOf = (): ChoiceRow[] => {
    const out: ChoiceRow[] = [];
    const first = c.bindTo2 ? 0 : cur2;
    const last = c.bindTo2 ? Math.min((c.lookup?.length ?? 1) - 1, maxOfControl(bound2) ?? Infinity) : cur2;
    for (let r = first; r <= last; r++) {
      for (let i = 0; i <= rowMax(r); i++) {
        out.push({
          key: `${r}:${i}`, label: `${String(i).padStart(2, '0')} · ${nameAt(r, i) ?? ''}`,
          ...(c.bindTo2 && i === 0 ? { header: c.lookupRows?.[r] ?? `${bound2?.label ?? 'Rij'} ${r}` } : {}),
        });
      }
    }
    return out;
  };
  const pick = (key: string): void => {
    const [r, i] = key.split(':').map(Number);
    if (c.bindTo2 && r !== cur2) onSet?.(c.bindTo2, r!);
    onSet?.(c.bindTo!, i!);
  };
  const step = (d: number) => (e: React.PointerEvent): void => {
    e.stopPropagation(); e.preventDefault();
    const n = Math.min(rowMax(cur2), Math.max(0, cur + d));
    if (n !== cur) onSet?.(c.bindTo!, n);
  };
  // Pijlen alleen naast een display waar een naam op past; een smal
  // display (RATCHET: 3 tekens) kiest alleen via de lijst.
  const arrows = pickable && c.digits >= 6;
  const ax = 1.8;

  return (
    <g style={pickable ? { cursor: 'pointer', touchAction: 'none', WebkitTapHighlightColor: 'transparent' } : undefined}
      onPointerDown={pickable ? (e) => { e.stopPropagation(); e.preventDefault(); setMenuAt({ x: e.clientX, y: e.clientY }); } : undefined}>
      {pickable && <title>{`Klik: kies uit de lijst${arrows ? '; ‹ › één stap' : ''}.`}</title>}
      {c.label && (
        <text x={x} y={y - h / 2 - labelOffset} fontSize={1.4 * ts} fill={textCol} textAnchor="middle">
          {c.label}
        </text>
      )}
      <rect x={x - w / 2} y={y - h / 2} width={w} height={h} rx={0.6}
        fill={bg} stroke="#000" strokeWidth={0.25} />
      <text x={x} y={yText} fontSize={fontSize} fill={fg}
        textAnchor="middle" fontFamily="ui-monospace, monospace"
        style={{ letterSpacing: '0.08em' }}>
        {text}
      </text>
      {arrows && ([[-1, x - w / 2 - ax / 2 - 0.3, '‹'], [1, x + w / 2 + ax / 2 + 0.3, '›']] as const).map(([d, ax0, ch]) => (
        <g key={d} onPointerDown={step(d)}>
          <rect x={ax0 - ax / 2} y={y - h / 2} width={ax} height={h} fill="transparent" />
          <text x={ax0} y={y + 1.0} fontSize={2.8 * ts} fill={textCol} opacity={0.7} textAnchor="middle">{ch}</text>
        </g>
      ))}
      {menuAt && pickable && (
        <ChoicePicker at={menuAt} rows={rowsOf()} current={`${cur2}:${cur}`}
          onPick={(k) => { pick(k); setMenuAt(null); }} onClose={() => setMenuAt(null)} />
      )}
    </g>
  );
}

function formatDisplay(v: ControlValue | undefined, fmt?: import('./types').DisplayControl['format']): string {
  if (v === undefined || v === null) return '--';
  if (typeof v === 'boolean') return v ? 'ON' : 'OFF';
  if (typeof v === 'object') return '...';
  // numeric
  switch (fmt) {
    case 'int':    return String(Math.round(v));
    case 'float1': return v.toFixed(1);
    case 'float2': return v.toFixed(2);
    case 'midi':   return String(Math.round(v));
    case 'onoff':  return v > 0 ? 'ON' : 'OFF';
    default:       return String(Math.round(v));
  }
}

// ── LED (read-only indicator) ───────────────────────────────────────────

function LedGlyph({
  c, x, y, controlState, textCol,
}: {
  c: import('./types').LedControl;
  x: number; y: number;
  controlState?: Record<string, ControlValue>;
  textCol: string;
}): JSX.Element {
  const ts = useContext(TextScale);
  const sizeR = c.size === 'large' ? 1.6 : c.size === 'small' ? 0.7 : 1.1;
  const colour = c.color ?? '#22c55e';
  let on = true;
  if (c.bindTo) {
    const v = controlState?.[c.bindTo];
    if (c.bindMatch !== undefined) {
      on = typeof v === 'number' && v === c.bindMatch;
    } else {
      on = typeof v === 'boolean' ? v : typeof v === 'number' ? v > 0 : false;
    }
  }
  return (
    <g>
      <circle cx={x} cy={y} r={sizeR + 0.4} fill="#0a0a0a" />
      <circle cx={x} cy={y} r={sizeR} fill={on ? colour : '#333'}
        style={on ? { filter: `drop-shadow(0 0 ${sizeR * 1.4}px ${colour})` } : undefined} />
      {c.label && (
        <text x={x} y={y + sizeR + 2.4} fontSize={1.2 * ts} fill={textCol} textAnchor="middle">
          {c.label}
        </text>
      )}
    </g>
  );
}

// ── Helpers ────────────────────────────────────────────────────────────

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

// Lang drukken op een knop: ½ s zonder noemenswaardig te bewegen. In de
// capture-fase, zodat de knop zelf gewoon blijft draaien; wie draait, beweegt
// en annuleert de timer.
const HOLD_MS = 500, HOLD_SLOP_PX = 6;
let holdTimer: ReturnType<typeof setTimeout> | null = null;
let holdStart: { x: number; y: number } | null = null;
function holdHandlers(controlId: string, onHold: (id: string, at: { x: number; y: number }) => void): {
  onPointerDownCapture: (e: React.PointerEvent) => void;
  onPointerMoveCapture: (e: React.PointerEvent) => void;
  onPointerUpCapture: () => void;
  onPointerCancelCapture: () => void;
} {
  const stop = (): void => { if (holdTimer) clearTimeout(holdTimer); holdTimer = null; holdStart = null; };
  return {
    onPointerDownCapture: (e) => {
      stop();
      const r = (e.currentTarget as SVGGElement).getBoundingClientRect();
      const at = { x: r.left + r.width / 2, y: r.top };
      holdStart = { x: e.clientX, y: e.clientY };
      holdTimer = setTimeout(() => { holdTimer = null; holdStart = null; onHold(controlId, at); }, HOLD_MS);
    },
    onPointerMoveCapture: (e) => {
      if (holdStart && Math.hypot(e.clientX - holdStart.x, e.clientY - holdStart.y) > HOLD_SLOP_PX) stop();
    },
    onPointerUpCapture: stop,
    onPointerCancelCapture: stop,
  };
}
