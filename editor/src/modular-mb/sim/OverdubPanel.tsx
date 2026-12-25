// Het sporenpaneel van de speelmodus (doc/plans/overdub.md): vier sporen
// onder het klavier. Klapt open met ≣ in de werkbalk (FrontKeys).
//
//   1. ● op een spoor: één maat aftellen (metronoom), dan opnemen zo lang
//      je speelt, tot ■. De andere sporen spelen mee.
//   2. Daarna: een regio (van maat … tot maat) en de lus aan; ▶ loopt de
//      regio en ● op een spoor neemt de volgende ronde op in dat spoor
//      (drop-in), zo vaak je wilt.
//   3. Tevreden: volume en pan per spoor, ⤓ bewaren, ⤴ exporteren.
//
// Bewaren is een handeling (⤓): nooit automatisch. In de browser (📂 laden)
// of als bestand op schijf (💾 bestand, 📁 van schijf; songFile.ts).
//
// Knopbewegingen tijdens het inspelen (ED-SM-10) staan per spoor als regel
// ("bewogen: Cutoff") en, opengeklapt, als lijnen op de tijd van de song.

import { automationLanes, trackAutomationFile, type AutomationLane } from '../automation';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

import { nlen, useLang } from '../../i18n';
import { getProject } from '../store';
import { setPatchTempo, useTempoNow } from '../useTempoSync';
import { downloadBlob, encodeSmf, patchSnapshot, patchTempo } from './midiRecorder';
import { TOOLBAR_BTN } from './ScreenKeys';
import { LaneSvg } from './AutomationLanes';
import { BASE_TRACKS, barMs, exportFiles, songSlots, songBars, songMs, type SongTrack } from './song';
import { songFileName, songFromFile, songToFile } from './songFile';
import { fetchSong, listSongs as listLibrarySongs, uploadSong, type LibrarySong } from './songLibrary';
import { loadLibrarySettings } from './mediaLibrary';
import { openTrack, trackHasSource, useEditorOpen } from './trackOpen';
import { useSongLoading } from './songLoading';
import { deleteSong, listSongs, loadSong, saveSong, type SongSummary } from './songStore';
import { getSongTransport, type SongTransport } from './SongTransport';
import { encodeWav } from './wavRecorder';

/** Modules met een eigen patroon die op maat 1 opnieuw moeten beginnen. */
const RESTART_TYPES = new Set(['tp_mmb_rhythm']);

/** De patch van nu, voor het spoor: naam, tempo, momentopname, en welke
 *  modules op maat 1 opnieuw beginnen. */
function currentPatchInfo(): { name: string; bpm: number | null; snapshot: ReturnType<typeof patchSnapshot> | null; restart: string[] } {
  const project = getProject();
  const patch = project.patches.find((p) => p.id === project.activePatchId);
  if (!patch) return { name: '', bpm: null, snapshot: null, restart: [] };
  const inPatch = new Set(project.racks.filter((r) => patch.rackIds.includes(r.id)).flatMap((r) => r.slots.map((s) => s.moduleId)));
  const restart = project.modules.filter((m) => inPatch.has(m.id) && RESTART_TYPES.has(m.typeId)
    && patch.controlState[m.id]?.run !== false && patch.controlState[m.id]?.run !== 0).map((m) => m.id);
  return { name: patch.name, bpm: patchTempo(project, patch), snapshot: patchSnapshot(project, patch), restart };
}

export function useSongTransport(): SongTransport {
  const t = getSongTransport(currentPatchInfo);
  useSyncExternalStore(t.subscribe.bind(t), t.getState.bind(t));
  return t;
}

const btn: React.CSSProperties = { ...TOOLBAR_BTN, padding: '0 8px' };
const mb = (n: number): string => (n / 1e6).toFixed(0);
const small: React.CSSProperties = { fontSize: 11, color: '#64748b' };
const fmt = (ms: number): string => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`;

/** De bewogen knoppen van een spoor, als lijnen. */
function trackLanes(tr: SongTrack | undefined, totalMs: number): AutomationLane[] {
  if (!tr?.audio || !tr.automation?.length) return [];
  const f = trackAutomationFile(tr.patch, tr.automation, totalMs);
  return f ? automationLanes(f) : [];
}

export function OverdubPanel(): JSX.Element {
  useLang();
  const t = useSongTransport();
  const { song, phase, armed, waiting, error } = t.getState();
  // Een song uit een link is onderweg: niets opnemen wat hij straks vervangt.
  const loading = useSongLoading();
  // Op een telefoon staat dit paneel onder de vouw: breng de melding in beeld.
  const panelRef = useRef<HTMLDivElement>(null);
  const isLoading = loading !== null;
  useEffect(() => { if (isLoading) panelRef.current?.scrollIntoView({ block: 'start' }); }, [isLoading]);
  const busy = phase === 'countIn' || phase === 'recording' || waiting || loading !== null;
  const hasAudio = song.tracks.some((x) => x.audio);
  const bars = songBars(song);
  const total = songMs(song);
  const loopOn = !!song.loop && hasAudio;
  const [pos, setPos] = useState(0);
  const [saved, setSaved] = useState<SongSummary[] | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  /** Sporen waarvan de lijnen van de knopbewegingen dicht zijn. */
  const [lanesClosed, setLanesClosed] = useState<Set<string>>(() => new Set());
  const toggleLanes = (id: string): void => setLanesClosed((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  // Tempo (doc/plans/tempo.md): zonder sporen volgt de song het ene tempo
  // van de patch (TAP, de knoppen, de MIDI-clock); met sporen is de song de
  // baas en zet de tempokoppeling (useTempoSync) de knoppen op het songtempo.
  const tempoNow = useTempoNow();
  useEffect(() => {
    if (!hasAudio && Math.abs(tempoNow.bpm - song.bpm) >= 0.06) t.setBpm(tempoNow.bpm);
  }, [tempoNow.bpm, hasAudio]);   // eslint-disable-line react-hooks/exhaustive-deps

  // De positie in de song, voor de balkjes en de teller.
  useEffect(() => {
    if (phase === 'idle') { setPos(0); return undefined; }
    let raf = 0;
    const tick = (): void => { setPos(t.positionMs()); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [phase, t]);

  async function save(): Promise<void> {
    const name = window.prompt(nlen('Naam van de song:', 'Name of the song:'), song.name || currentPatchInfo().name);
    if (name === null) return;
    t.setName(name.trim() || song.name);
    setMsg((await saveSong(t.song)) ? nlen('Bewaard in de browser.', 'Saved in the browser.') : nlen('Bewaren mislukt (geen opslag).', 'Could not save (no storage).'));
    setSaved(null);
  }
  function exportAll(): void {
    const files = exportFiles(song, {
      wav: (ch, rate) => encodeWav(ch, rate, 'i24'),
      smf: (events, o) => encodeSmf(events, o),
    }, false, getProject().midiMap?.bindings ?? []);
    for (const f of files) downloadBlob(f.blob, f.name, f.blob.type);
    setMsg(nlen(`${files.length} bestanden gedownload.`, `${files.length} files downloaded.`));
  }
  /** De hele song als één bestand (zip) downloaden; met 📁 weer in te lezen. */
  function saveFile(): void {
    const name = window.prompt(nlen('Naam van de song:', 'Name of the song:'), song.name || currentPatchInfo().name);
    if (name === null) return;
    t.setName(name.trim() || song.name);
    const s = t.song;
    downloadBlob(songToFile(s), songFileName(s), 'application/zip');
    setMsg(nlen(`${songFileName(s)} gedownload; met 📁 van schijf lees je hem weer in.`, `${songFileName(s)} downloaded; read it back with 📁 from disk.`));
  }
  async function loadFile(file: File | undefined): Promise<void> {
    if (!file) return;
    try {
      const s = await songFromFile(new Uint8Array(await file.arrayBuffer()), () => `song_${Date.now().toString(36)}`);
      t.setSong(s); setSaved(null);
      setMsg(nlen(`${file.name} geladen: ${s.tracks.filter((x) => x.audio).length} sporen.`, `${file.name} loaded: ${s.tracks.filter((x) => x.audio).length} tracks.`));
    } catch (e) {
      setMsg(nlen(`Inlezen mislukt: ${e instanceof Error ? e.message : String(e)}`, `Could not read: ${e instanceof Error ? e.message : String(e)}`));
    }
  }
  // ── library (musicbrain.nl), met het token van Simulatie → Library ──
  const [libSongs, setLibSongs] = useState<LibrarySong[] | null>(null);
  const [libBusy, setLibBusy] = useState(false);
  const errText = (e: unknown): string => (e instanceof Error ? e.message : String(e));
  async function saveLibrary(): Promise<void> {
    const name = window.prompt(nlen('Naam van de song:', 'Name of the song:'), song.name || currentPatchInfo().name);
    if (name === null) return;
    t.setName(name.trim() || song.name);
    setLibBusy(true); setMsg(nlen('Naar de library…', 'To the library…'));
    try {
      const r = await uploadSong(t.song, loadLibrarySettings());
      setMsg(nlen(`In de library: ${r.group} (${r.assets.length} bestanden).`, `In the library: ${r.group} (${r.assets.length} files).`));
    } catch (e) { setMsg(nlen(`Library: ${errText(e)}`, `Library: ${errText(e)}`)); }
    finally { setLibBusy(false); }
  }
  async function openLibrary(): Promise<void> {
    if (libSongs) { setLibSongs(null); return; }
    setLibBusy(true);
    try { const l = await listLibrarySongs(loadLibrarySettings()); setLibSongs(l); setMsg(l.length ? null : nlen('Nog geen songs in de library.', 'No songs in the library yet.')); }
    catch (e) { setMsg(nlen(`Library: ${errText(e)}`, `Library: ${errText(e)}`)); }
    finally { setLibBusy(false); }
  }
  async function loadLibrary(ls: LibrarySong): Promise<void> {
    setLibBusy(true); setMsg(nlen(`${ls.name} ophalen…`, `Fetching ${ls.name}…`));
    try {
      const s = await fetchSong(ls, () => `song_${Date.now().toString(36)}`);
      t.setSong(s); setSaved(null); setLibSongs(null);
      setMsg(nlen(`${ls.name} geladen uit de library: ${s.tracks.filter((x) => x.audio).length} sporen.`, `${ls.name} loaded from the library: ${s.tracks.filter((x) => x.audio).length} tracks.`));
    } catch (e) { setMsg(nlen(`Library: ${errText(e)}`, `Library: ${errText(e)}`)); }
    finally { setLibBusy(false); }
  }
  async function openList(): Promise<void> { setSaved(await listSongs()); }
  async function load(id: string): Promise<void> {
    const s = await loadSong(id);
    if (s) { t.setSong(s); setSaved(null); setMsg(null); }
  }
  const setLoopBars = (from: number, to: number): void => t.setLoop({ from, to });

  const canOpen = useEditorOpen();
  const slots = songSlots(song);
  const rows = Array.from({ length: slots }, (_, i) => song.tracks[i]);
  const bpmLocked = hasAudio;
  const recordTitle = (filled: boolean): string => loopOn
    ? nlen('Drop-in: de volgende ronde van de lus opnemen in dit spoor', 'Drop-in: record the next round of the loop into this track')
    : filled ? nlen('Dit spoor opnieuw opnemen (aftellen, dan tot ■)', 'Record this track again (count-in, then until ■)')
    : nlen('Dit spoor opnemen: één maat aftellen, dan zo lang je speelt, tot ■', 'Record this track: one bar count-in, then for as long as you play, until ■');

  return (
    <div ref={panelRef} data-tour="keys-tracks-panel" style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8, padding: 8, border: '1px solid #cbd2d9', borderRadius: 8, background: '#f8fafc', fontSize: 12 }}>
      {loading && (
        <div role="status" style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: '6px 8px', borderRadius: 6, background: '#fef3c7', color: '#0f172a', fontWeight: 600 }}>
          <span>{loading.phase === 'uitpakken'
            ? nlen('Song uitpakken…', 'Unpacking song…')
            : nlen(`Song laden… ${mb(loading.got)}${loading.total ? ` van ${mb(loading.total)}` : ''} MB`, `Loading song… ${mb(loading.got)}${loading.total ? ` of ${mb(loading.total)}` : ''} MB`)}</span>
          <progress value={loading.total ? loading.got : undefined} max={loading.total ?? undefined} style={{ width: '100%', height: 8 }} />
        </div>
      )}
      {rows.map((tr, i) => {
        const isArmed = armed === i;
        const filled = !!tr?.audio;
        const trackMs = tr?.audio ? tr.audio.channels[0]!.length / tr.audio.sampleRate * 1000 : 0;
        const lanes = trackLanes(tr, total);
        const lanesOpen = !!tr && lanes.length > 0 && !lanesClosed.has(tr.id);
        const loopSpan = song.loop ? { start: song.loop.from * barMs(song), end: song.loop.to * barMs(song) } : null;
        return (
          <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button type="button" onClick={() => void t.record(i)} disabled={busy}
              title={recordTitle(filled)} aria-label={nlen(`Spoor ${i + 1} opnemen`, `Record track ${i + 1}`)}
              style={{ ...btn, width: 32, padding: 0, color: '#dc2626', fontWeight: 700, background: isArmed ? (phase === 'recording' ? '#fecaca' : '#fde68a') : undefined }}>
              {isArmed && phase !== 'recording' ? '…' : '●'}
            </button>
            <span style={{ width: 12, color: '#94a3b8' }}>{i + 1}</span>
            <span style={{ flex: '1 1 80px', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: filled || isArmed ? '#0f172a' : '#94a3b8' }}>
              {tr && canOpen && trackHasSource(tr)
                ? <button type="button" disabled={busy} onClick={() => {
                    const r = openTrack(tr, song);
                    setMsg(r.patch
                      ? nlen(`Patch "${r.patch}" is actief${r.midi ? '; de MIDI van het spoor staat in de MIDI-speler' : ''}.`, `Patch "${r.patch}" is active${r.midi ? '; the MIDI of the track is in the MIDI player' : ''}.`)
                      : nlen('De MIDI van het spoor staat in de MIDI-speler.', 'The MIDI of the track is in the MIDI player.'));
                  }}
                    title={nlen('Naar de patch en de MIDI van dit spoor: de patch wordt actief en de MIDI staat klaar in de MIDI-speler (Simulatie)', 'To the patch and MIDI of this track: the patch becomes active and the MIDI is ready in the MIDI player (Simulation)')}
                    aria-label={nlen(`Patch en MIDI van spoor ${i + 1} openen`, `Open patch and MIDI of track ${i + 1}`)}
                    style={{ all: 'unset', cursor: 'pointer', color: '#1d4ed8', textDecoration: 'underline dotted' }}>
                    {tr.name || '?'} ↗
                  </button>
                : tr?.name || (isArmed ? currentPatchInfo().name : '—')}
            </span>
            {/* Balkje: het spoor op de lengte van de song, de regio, en de positie. */}
            <span style={{ flex: '2 1 90px', height: 10, borderRadius: 3, background: '#e2e8f0', position: 'relative', overflow: 'hidden' }}>
              {filled && total > 0 && <span style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${Math.min(100, trackMs / total * 100)}%`, background: '#cbd5e1' }} />}
              {song.loop && total > 0 && (
                <span style={{ position: 'absolute', top: 0, bottom: 0, left: `${song.loop.from * barMs(song) / total * 100}%`, width: `${(song.loop.to - song.loop.from) * barMs(song) / total * 100}%`, background: loopOn ? 'rgba(251,191,36,0.45)' : 'rgba(148,163,184,0.3)' }} />
              )}
              {phase !== 'idle' && pos >= 0 && total > 0 && (
                <span style={{ position: 'absolute', top: 0, bottom: 0, left: `${Math.min(100, pos / total * 100)}%`, width: 2, background: isArmed && phase === 'recording' ? '#dc2626' : '#2563eb' }} />
              )}
            </span>
            <input type="range" min={0} max={1} step={0.01} value={tr?.gain ?? 0.8} disabled={!tr}
              onChange={(e) => t.setTrack(i, { gain: Number(e.target.value) })} title={nlen('Volume', 'Volume')} style={{ width: 54 }} />
            <input type="range" min={-1} max={1} step={0.05} value={tr?.pan ?? 0} disabled={!tr}
              onChange={(e) => t.setTrack(i, { pan: Number(e.target.value) })} title={nlen('Pan', 'Pan')} style={{ width: 44 }} />
            <button type="button" onClick={() => t.setTrack(i, { mute: !tr?.mute })} disabled={!filled}
              title={nlen('Dempen', 'Mute')} aria-label={nlen('Dempen', 'Mute')} style={{ ...btn, padding: '0 6px', opacity: tr?.mute ? 0.4 : 1 }}>🔈</button>
            <button type="button" onClick={() => { if (window.confirm(nlen('Dit spoor weggooien?', 'Discard this track?'))) t.clearTrack(i); }} disabled={!filled || busy}
              title={nlen('Spoor weg', 'Remove track')} aria-label={nlen('Spoor weg', 'Remove track')} style={{ ...btn, padding: '0 6px' }}>✕</button>
          </div>
          {tr && lanes.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 1, paddingLeft: 50 }}>
              <button type="button" onClick={() => toggleLanes(tr.id)} aria-expanded={lanesOpen}
                title={nlen('De knopbewegingen van dit spoor als lijnen tonen of verbergen', 'Show or hide the knob movements of this track as lanes')}
                style={{ all: 'unset', cursor: 'pointer', ...small, color: '#6d28d9' }}>
                {lanesOpen ? '▾' : '▸'} 🎛 {nlen('bewogen', 'moved')}: {lanes.map((l) => l.label).join(', ')}
              </button>
            </div>
          )}
          {/* De lijnen staan precies onder het balkje van het spoor (zelfde tijdas):
              dezelfde kolommen als de rij, de rest onzichtbaar. */}
          {tr && lanesOpen && lanes.map((l) => (
            <div key={l.key} style={{ display: 'flex', alignItems: 'center', gap: 6 }} aria-label={nlen(`Knopbeweging ${l.label}`, `Knob movement ${l.label}`)}>
              <span style={{ ...btn, width: 32, padding: 0, visibility: 'hidden' }} />
              <span style={{ width: 12 }} />
              <span style={{ flex: '1 1 80px', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textAlign: 'right', ...small }} title={l.label}>{l.label}</span>
              <span style={{ flex: '2 1 90px', minWidth: 0, display: 'flex' }}>
                <LaneSvg lane={l} totalMs={total} pos={phase !== 'idle' && pos >= 0 ? pos : null} loop={loopOn ? loopSpan : null} />
              </span>
              <input type="range" disabled tabIndex={-1} aria-hidden style={{ width: 54, visibility: 'hidden' }} />
              <input type="range" disabled tabIndex={-1} aria-hidden style={{ width: 44, visibility: 'hidden' }} />
              <span style={{ ...btn, padding: '0 6px', visibility: 'hidden' }}>🔈</span>
              <span style={{ ...btn, padding: '0 6px', visibility: 'hidden' }}>✕</span>
            </div>
          ))}
          </div>
        );
      })}
      <div>
        {slots <= BASE_TRACKS
          ? <button type="button" onClick={() => t.setSlots(8)} style={{ ...btn, ...small }}
              title={nlen('Vier sporen erbij: de song krijgt acht sporen', 'Four more tracks: the song gets eight tracks')}>＋ {nlen('4 sporen erbij', '4 more tracks')}</button>
          : song.tracks.length <= BASE_TRACKS
            ? <button type="button" onClick={() => t.setSlots(BASE_TRACKS)} style={{ ...btn, ...small }}
                title={nlen('Terug naar vier sporen (5 t/m 8 zijn leeg)', 'Back to four tracks (5 to 8 are empty)')}>− {nlen('4 sporen weg', 'remove 4 tracks')}</button>
            : null}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', paddingTop: 4, borderTop: '1px solid #e2e8f0' }}>
        <button type="button" onClick={() => (phase === 'idle' ? void t.play() : t.stop())} disabled={!hasAudio && phase === 'idle'}
          style={{ ...btn, fontWeight: 700 }} aria-label={phase === 'idle' ? nlen('Afspelen', 'Play') : nlen('Stop', 'Stop')}>
          {phase === 'idle' ? '▶' : '■'}
        </button>
        <span style={{ fontVariantNumeric: 'tabular-nums', minWidth: 72 }}>{fmt(Math.max(0, pos))} / {fmt(total)}</span>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }} title={bpmLocked ? nlen('Het tempo ligt vast zodra er een spoor is', 'The tempo is fixed once a track exists') : nlen('Tempo van de metronoom en de maten', 'Tempo of the metronome and the bars')}>
          <input type="number" min={30} max={300} step={0.1} value={song.bpm} disabled={bpmLocked || busy}
            onChange={(e) => { const v = Number(e.target.value); if (v >= 30 && v <= 300) setPatchTempo(v); }} style={{ width: 52, fontSize: 12 }} /> bpm
        </label>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }} title={nlen('Metronoom tijdens afspelen en opnemen (het aftellen tikt altijd)', 'Metronome while playing and recording (the count-in always ticks)')}>
          <input type="checkbox" checked={song.metronome} onChange={(e) => t.setMetronome(e.target.checked)} /> {nlen('metronoom', 'metronome')}
        </label>
      </div>
      {hasAudio && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}
             title={nlen('Regio: een stuk van de song om te loopen; ● op een spoor neemt dan de volgende ronde op (drop-in)', 'Region: a part of the song to loop; ● on a track then records the next round (drop-in)')}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
            <input type="checkbox" checked={!!song.loop} disabled={busy}
              onChange={(e) => (e.target.checked ? setLoopBars(0, Math.min(bars, 2)) : t.setLoop(null))} /> {nlen('lus', 'loop')}
          </label>
          {song.loop && (
            <>
              {nlen('maat', 'bar')}
              <select value={song.loop.from + 1} disabled={busy} onChange={(e) => setLoopBars(Number(e.target.value) - 1, Math.max(Number(e.target.value), song.loop!.to))} style={{ fontSize: 12, height: 24 }}>
                {Array.from({ length: bars }, (_, b) => <option key={b} value={b + 1}>{b + 1}</option>)}
              </select>
              {nlen('t/m', 'to')}
              <select value={song.loop.to} disabled={busy} onChange={(e) => setLoopBars(Math.min(song.loop!.from, Number(e.target.value) - 1), Number(e.target.value))} style={{ fontSize: 12, height: 24 }}>
                {Array.from({ length: bars }, (_, b) => <option key={b} value={b + 1}>{b + 1}</option>)}
              </select>
            </>
          )}
          <span style={{ flex: 1 }} />
          <button type="button" onClick={() => void save()} disabled={busy} style={btn} title={nlen('Bewaar de song in de browser (met de mix)', 'Save the song in the browser (with the mix)')}>⤓ {nlen('bewaren', 'save')}</button>
          <button type="button" onClick={saveFile} disabled={busy} style={btn} title={nlen('De hele song als één bestand (zip) op schijf: sporen, MIDI, knopbewegingen en patches. Met 📁 van schijf weer in te lezen, ook op een ander apparaat.', 'The whole song as one file (zip) on disk: tracks, MIDI, knob movements and patches. Read it back with 📁 from disk, also on another device.')}>💾 {nlen('bestand', 'file')}</button>
          <button type="button" onClick={() => void saveLibrary()} disabled={busy || libBusy} style={btn} title={nlen('De song naar de library op musicbrain.nl: song.json en per spoor een wav (token bij Simulatie → Library)', 'The song to the library on musicbrain.nl: song.json and a wav per track (token under Simulation → Library)')}>⤒ {nlen('library', 'library')}</button>
          <button type="button" onClick={exportAll} disabled={busy} style={btn} title={nlen('Exporteren voor een DAW: de mix als wav, en per spoor mid + patch (+ knopbewegingen)', 'Export for a DAW: the mix as wav, and mid + patch per track (+ knob movements)')}>⤴ {nlen('export', 'export')}</button>
        </div>
      )}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <button type="button" onClick={() => void openList()} disabled={busy} style={btn} title={nlen('Een song laden die in deze browser bewaard is', 'Load a song saved in this browser')}>📂 {nlen('laden', 'load')}</button>
        <button type="button" onClick={() => fileRef.current?.click()} disabled={busy} style={btn}
          title={nlen('Een songbestand (.mmbsong.zip, van 💾 bestand) van schijf inlezen', 'Read a song file (.mmbsong.zip, from 💾 file) from disk')}>
          📁 {nlen('van schijf', 'from disk')}
        </button>
        <button type="button" onClick={() => void openLibrary()} disabled={busy || libBusy} style={btn}
          title={nlen('Een song laden uit de library op musicbrain.nl', 'Load a song from the library on musicbrain.nl')}>
          ☁ {nlen('uit library', 'from library')}
        </button>
        <input ref={fileRef} type="file" accept=".zip,.mmbsong,application/zip" style={{ display: 'none' }}
          onChange={(e) => { void loadFile(e.target.files?.[0]); e.target.value = ''; }} />
        <span style={{ flex: 1 }} />
        {(msg || error) && <span style={{ ...small, color: error ? '#b91c1c' : small.color }}>{error ?? msg}</span>}
      </div>
      {libSongs && libSongs.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, maxHeight: 160, overflowY: 'auto' }}>
          {libSongs.map((ls) => (
            <button key={ls.group} type="button" onClick={() => void loadLibrary(ls)} disabled={libBusy} style={{ ...btn, textAlign: 'left', justifyContent: 'flex-start' }} title={ls.group}>
              ☁ {ls.name} <span style={small}>· {ls.wavs.length} {nlen('sporen', 'tracks')} · {ls.group.slice(-15)}</span>
            </button>
          ))}
        </div>
      )}
      {saved && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          {saved.length === 0 && <span style={small}>{nlen('Nog geen bewaarde songs.', 'No saved songs yet.')}</span>}
          {saved.map((s) => (
            <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button type="button" onClick={() => void load(s.id)} style={{ ...btn, flex: 1, justifyContent: 'flex-start' }}>
                {s.name || nlen('(zonder naam)', '(no name)')} · {s.tracks} {nlen('sporen', 'tracks')} · {s.bpm} bpm · {new Date(s.savedAt).toLocaleDateString()}
              </button>
              <button type="button" onClick={() => { if (window.confirm(nlen('Deze song verwijderen?', 'Delete this song?'))) void deleteSong(s.id).then(openList); }} style={{ ...btn, padding: '0 6px' }}>✕</button>
            </div>
          ))}
          <button type="button" onClick={() => setSaved(null)} style={{ ...btn, alignSelf: 'flex-start' }}>{nlen('sluiten', 'close')}</button>
        </div>
      )}
      <span style={small}>
        {phase === 'countIn' ? nlen('Aftellen…', 'Counting in…')
          : waiting ? nlen('Klaar voor de volgende ronde…', 'Ready for the next round…')
          : phase === 'recording' ? nlen(`Opnemen op de patch van nu: ${currentPatchInfo().name} — ■ om te stoppen`, `Recording on the current patch: ${currentPatchInfo().name} — ■ to stop`)
          : !hasAudio ? nlen('● bij een spoor: één maat aftellen, dan spelen zo lang je wilt, ■ om te stoppen. Kies daarna een andere patch voor het volgende spoor.',
                            '● on a track: one bar count-in, then play for as long as you like, ■ to stop. Then choose another patch for the next track.')
          : nlen('Nog een spoor: ● erbij. Een stuk overdoen: lus aan, de maten kiezen, ▶, en ● op het spoor neemt de volgende ronde op.',
                 'Another track: ● on it. To redo a part: loop on, pick the bars, ▶, and ● on the track records the next round.')}
      </span>
    </div>
  );
}
