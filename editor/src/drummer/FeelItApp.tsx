// FEEL-IT: de meespelende drummer als mobiele pagina (`?app=feelit`).
// De microfoon hoort je gitaar of piano, de luisteraar (feel.ts) voorspelt de
// tel en kiest de slagen, en een CR-78 (dezelfde wasm-module als in de
// editor, vooraf uitgerekend in cr78Kit.ts) speelt ze op het geplande moment.
//
// Tijd: de worklet geeft bij elk stukje audio de contexttijd mee. Een slag
// die de luisteraar plant op tijdstip h van de inkomende audio moet klinken
// op het moment dat die audio in de kamer klonk. Dat is contexttijd
// (offset + h) min de vertraging van de ingang, en de slag moet de vertraging
// van de uitgang eerder vertrekken. Wat de browser daarover niet weet, zet de
// speler recht met de timing-schuif.

import { useCallback, useEffect, useRef, useState } from 'react';

import { Drummer, type DrumHit, type DrumName, type DrummerState } from './feel';
import { accentIndex, renderKit } from './cr78Kit';

interface Running {
  ctx: AudioContext;
  stream: MediaStream;
  node: AudioWorkletNode;
  src: MediaStreamAudioSourceNode;
  out: GainNode;
  drummer: Drummer;
  buffers: Record<DrumName, AudioBuffer[]>;
  /** Contexttijd die hoort bij tijdstip 0 van de inkomende audio. */
  offset: number;
  pushed: number;
  inLat: number;
  /** Geplande tellen voor de lampjes: contexttijd en tel in de maat. */
  beats: { when: number; bar: number }[];
  late: number;
  level: number;
  wake: { release(): Promise<void> } | null;
}

interface View {
  bpm: number;
  label: string;
  beat: number;
  energy: number;
  level: number;
  late: number;
  oneClear: boolean;
}

const IDLE: View = { bpm: 0, label: '', beat: -1, energy: 0, level: 0, late: 0, oneClear: false };
const TRIM_KEY = 'feelit.trim';
const VOL_KEY = 'feelit.volume';

function stored(key: string, fallback: number): number {
  try { const v = Number(window.localStorage.getItem(key)); return Number.isFinite(v) && window.localStorage.getItem(key) !== null ? v : fallback; } catch { return fallback; }
}

function describe(s: DrummerState, sounding: boolean): string {
  if (s.intensity === 0) return sounding ? 'luistert…' : 'speel maar';
  return s.hatOnly ? 'telt mee' : 'speelt mee';
}

const MIC_KEY = 'feelit.mic';
const OUT_KEY = 'feelit.out';
function storedText(key: string): string {
  try { return window.localStorage.getItem(key) ?? ''; } catch { return ''; }
}
type SinkContext = AudioContext & { setSinkId?: (id: string) => Promise<void> };
const sinkCtx = (ctx: AudioContext): SinkContext => ctx as SinkContext;
const canSink = typeof AudioContext !== 'undefined' && 'setSinkId' in AudioContext.prototype;

export function FeelItApp({ onExit }: { onExit: () => void }): JSX.Element {
  const run = useRef<Running | null>(null);
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [view, setView] = useState<View>(IDLE);
  const [speaker, setSpeaker] = useState(false);
  const [trim, setTrim] = useState(() => stored(TRIM_KEY, 0));
  const [volume, setVolume] = useState(() => stored(VOL_KEY, 0.8));
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [micId, setMicId] = useState(() => storedText(MIC_KEY));
  const [outId, setOutId] = useState(() => storedText(OUT_KEY));
  const [micName, setMicName] = useState('');
  const [again, setAgain] = useState(false);
  const trimRef = useRef(trim);
  trimRef.current = trim;

  const stop = useCallback(() => {
    const r = run.current;
    run.current = null;
    if (r) {
      r.node.port.onmessage = null;
      try { r.src.disconnect(); } catch { /* al los */ }
      r.stream.getTracks().forEach((t) => t.stop());
      void r.wake?.release().catch(() => undefined);
      void r.ctx.close().catch(() => undefined);
    }
    setOn(false);
    setView(IDLE);
  }, []);

  const start = useCallback(async () => {
    if (run.current || busy) return;
    setError('');
    setBusy(true);
    let ctx: AudioContext | null = null;
    let stream: MediaStream | null = null;
    try {
      const media = navigator.mediaDevices;
      if (!media?.getUserMedia) throw new Error('deze browser kan geen microfoon openen (https nodig)');
      ctx = new AudioContext({ latencyHint: 'interactive' });
      await ctx.resume();
      // Geen ruisfilter en geen automatische versterking: die vervormen de
      // aanslagen. Echo-onderdrukking alleen als er geen koptelefoon is.
      const audio = { echoCancellation: speaker, noiseSuppression: false, autoGainControl: false };
      try {
        stream = await media.getUserMedia({ audio: micId ? { ...audio, deviceId: { exact: micId } } : audio });
      } catch (e) {
        // De gekozen microfoon is er niet meer (headset los): neem de standaard.
        if (!micId || (e as DOMException).name === 'NotAllowedError') throw e;
        stream = await media.getUserMedia({ audio });
      }
      setMicName(stream.getAudioTracks()[0]?.label ?? '');
      // Namen van apparaten geeft de browser pas na toestemming.
      void media.enumerateDevices().then(setDevices).catch(() => undefined);
      if (outId && sinkCtx(ctx).setSinkId) await sinkCtx(ctx).setSinkId!(outId).catch(() => undefined);
      const base = import.meta.env.BASE_URL.replace(/\/?$/, '/');
      const wasm = await fetch(`${base}wasm/tp_mmb_cr78.wasm`).then((r) => {
        if (!r.ok) throw new Error(`CR-78 niet gevonden (${r.status})`);
        return r.arrayBuffer();
      });
      const kit = await renderKit(wasm);
      const buffers = { kick: [], snare: [], hat: [] } as Record<DrumName, AudioBuffer[]>;
      for (const name of Object.keys(kit.hits) as DrumName[]) {
        for (const hit of kit.hits[name]) {
          const b = ctx.createBuffer(1, hit.length, kit.rate);
          b.getChannelData(0).set(hit);
          buffers[name].push(b);
        }
      }
      await ctx.audioWorklet.addModule(`${base}drummer/capture-worklet.js`);
      const node = new AudioWorkletNode(ctx, 'drummer-capture', { numberOfInputs: 1, numberOfOutputs: 0 });
      const src = ctx.createMediaStreamSource(stream);
      const out = ctx.createGain();
      out.gain.value = volume;
      out.connect(ctx.destination);
      const drummer = new Drummer(ctx.sampleRate);
      const settings = stream.getAudioTracks()[0]?.getSettings() as (MediaTrackSettings & { latency?: number }) | undefined;
      const r: Running = {
        ctx, stream, node, src, out, drummer, buffers,
        offset: 0, pushed: 0, inLat: settings?.latency ?? 0, beats: [], late: 0, level: 0, wake: null,
      };

      const outLat = (): number => (ctx!.outputLatency || 0) + (ctx!.baseLatency || 0);
      const when = (h: number): number => r.offset + h - r.inLat - outLat() + trimRef.current / 1000;

      drummer.onHit = (h: DrumHit) => {
        let t = when(h.time);
        const now = ctx!.currentTime;
        if (t < now) {
          // Te laat ingepland: een fractie te laat mag nog, anders overslaan
          // (een slag naast de tel is erger dan een slag minder).
          if (now - t > 0.03) { r.late++; return; }
          t = now;
        }
        const s = ctx!.createBufferSource();
        s.buffer = buffers[h.drum][accentIndex(h.accent)]!;
        s.connect(out);
        s.start(t);
      };
      drummer.onBeat = (t, bar) => {
        r.beats.push({ when: when(t) + outLat(), bar });
        if (r.beats.length > 16) r.beats.shift();
      };
      node.port.onmessage = (e: MessageEvent<{ t: number; s: Float32Array }>) => {
        const { t, s } = e.data;
        r.offset = t - r.pushed / ctx!.sampleRate;
        r.pushed += s.length;
        let pk = 0;
        for (let i = 0; i < s.length; i++) { const a = Math.abs(s[i]!); if (a > pk) pk = a; }
        r.level = Math.max(pk, r.level * 0.97);
        drummer.push(s);
      };
      src.connect(node);
      const wl = (navigator as Navigator & { wakeLock?: { request(type: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock;
      r.wake = wl ? await wl.request('screen').catch(() => null) : null;
      run.current = r;
      setOn(true);
    } catch (e) {
      stream?.getTracks().forEach((t) => t.stop());
      void ctx?.close().catch(() => undefined);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, [busy, speaker, volume, micId, outId]);

  // Beeld bijwerken: lampje van de tel op het moment dat hij klinkt.
  useEffect(() => {
    if (!on) return undefined;
    let raf = 0;
    let lastBeat = -1;
    const tick = (): void => {
      const r = run.current;
      if (r) {
        const now = r.ctx.currentTime;
        while (r.beats.length && r.beats[0]!.when <= now) lastBeat = r.beats.shift()!.bar;
        const s = r.drummer.state;
        setView({
          bpm: s.playing ? s.bpm : 0, label: describe(s, r.level > 0.01), beat: s.playing ? lastBeat : -1,
          energy: s.energy, level: r.level, late: r.late, oneClear: s.oneClear,
        });
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [on]);

  useEffect(() => stop, [stop]);
  // Lijst van microfoons en uitgangen; bijwerken als er iets in- of uitgaat.
  useEffect(() => {
    const media = navigator.mediaDevices;
    if (!media?.enumerateDevices) return undefined;
    const list = (): void => { void media.enumerateDevices().then(setDevices).catch(() => undefined); };
    list();
    media.addEventListener?.('devicechange', list);
    return () => media.removeEventListener?.('devicechange', list);
  }, []);
  // Andere microfoon of uitgang gekozen terwijl hij loopt: opnieuw starten.
  useEffect(() => {
    if (!again || on || busy) return;
    setAgain(false);
    void start();
  }, [again, on, busy, start]);
  const choose = (key: string, set: (id: string) => void) => (e: { target: { value: string } }): void => {
    set(e.target.value);
    try { window.localStorage.setItem(key, e.target.value); } catch { /* geen opslag */ }
    if (run.current) { stop(); setAgain(true); }
  };
  // 'default' en 'communications' zijn dubbelingen van Chrome; daar is 'Standaard' voor.
  const real = (d: MediaDeviceInfo): boolean => !!d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications';
  const mics = devices.filter((d) => d.kind === 'audioinput' && real(d));
  const outs = canSink ? devices.filter((d) => d.kind === 'audiooutput' && real(d)) : [];
  const select = { width: '100%', marginTop: 6, padding: '12px 10px', fontSize: 16, background: '#2a2416', color: '#f3ead9', border: '1px solid #5c5340', borderRadius: 'var(--mb-radius-md)' } as const;
  useEffect(() => { if (run.current) run.current.out.gain.value = volume; try { window.localStorage.setItem(VOL_KEY, String(volume)); } catch { /* geen opslag */ } }, [volume]);
  useEffect(() => { try { window.localStorage.setItem(TRIM_KEY, String(trim)); } catch { /* geen opslag */ } }, [trim]);

  const tapOne = useCallback(() => {
    const r = run.current;
    if (!r) return;
    // Nu, omgerekend naar de tijdlijn van de inkomende audio.
    r.drummer.setOne(r.ctx.currentTime - r.offset + r.inLat);
  }, []);

  const button = {
    border: '1px solid var(--mb-accent)', borderRadius: 'var(--mb-radius-md)', fontFamily: 'var(--mb-font-mono)',
    letterSpacing: '0.08em', touchAction: 'manipulation', WebkitTapHighlightColor: 'transparent', cursor: 'pointer',
  } as const;
  const label = { fontFamily: 'var(--mb-font-mono)', fontSize: 12, letterSpacing: '0.08em', color: '#b8a98a', textTransform: 'uppercase' } as const;

  return (
    <main style={{ minHeight: '100dvh', background: '#14110b', color: '#f3ead9', fontFamily: 'var(--mb-font-sans)', padding: '20px 16px 32px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 520, margin: '0 auto' }}>
      <header style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <h1 style={{ margin: 0, fontFamily: 'var(--mb-font-mono)', fontSize: 22, letterSpacing: '0.14em', color: 'var(--mb-accent)' }}>FEEL-IT</h1>
        <button type="button" onClick={() => { stop(); onExit(); }} style={{ background: 'none', border: 'none', color: '#b8a98a', fontSize: 14, padding: 8, touchAction: 'manipulation' }}>editor →</button>
      </header>

      <section aria-live="polite" style={{ textAlign: 'center', padding: '12px 0' }}>
        <div style={{ fontFamily: 'var(--mb-font-mono)', fontSize: 64, lineHeight: 1, color: view.bpm ? '#f3ead9' : '#5c5340' }}>{view.bpm ? Math.round(view.bpm) : '—'}</div>
        <div style={label}>bpm</div>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 14, margin: '20px 0 12px' }}>
          {[0, 1, 2, 3].map((i) => (
            <span key={i} style={{ width: i === 0 ? 30 : 22, height: i === 0 ? 30 : 22, borderRadius: '50%', alignSelf: 'center', border: `2px solid ${i === 0 && view.oneClear ? 'var(--mb-accent)' : '#5c5340'}`, background: view.beat === i ? (i === 0 ? 'var(--mb-accent)' : '#f3ead9') : 'transparent' }} />
          ))}
        </div>
        <div style={{ fontSize: 18, minHeight: 26 }}>{on ? view.label : 'Speel gitaar of piano. De drummer luistert en valt in.'}</div>
      </section>

      <button type="button" onClick={on ? stop : () => void start()} disabled={busy} style={{ ...button, padding: '22px 0', fontSize: 22, background: on ? 'transparent' : 'var(--mb-accent)', color: on ? 'var(--mb-accent)' : 'var(--mb-on-accent)' }}>
        {busy ? 'BEZIG…' : on ? 'STOP' : 'START'}
      </button>

      <button type="button" onClick={tapOne} disabled={!on} style={{ ...button, padding: '26px 0', fontSize: 20, background: 'transparent', color: on ? '#f3ead9' : '#5c5340', borderColor: on ? '#f3ead9' : '#5c5340' }}>
        TIK OP DE 1
      </button>
      <p style={{ margin: '-12px 0 0', fontSize: 13, color: '#b8a98a' }}>Ligt de kick verkeerd? Tik één keer mee op de eerste tel van de maat.</p>

      {error && <p role="alert" style={{ margin: 0, color: '#ff8a7a' }}>{error}</p>}

      <section style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div>
          <div style={{ ...label, display: 'flex', justifyContent: 'space-between' }}><span>microfoon</span><span>kracht {Math.round(view.energy * 100)}</span></div>
          <div style={{ height: 8, background: '#2a2416', borderRadius: 4, overflow: 'hidden', marginTop: 6 }}>
            <div style={{ height: '100%', width: `${Math.min(100, Math.sqrt(view.level) * 100)}%`, background: 'var(--mb-accent)' }} />
          </div>
        </div>
        {mics.length > 1 && (
          <label style={{ display: 'block' }}>
            <span style={label}>luistert via</span>
            <select value={mics.some((d) => d.deviceId === micId) ? micId : ''} onChange={choose(MIC_KEY, setMicId)} style={select}>
              <option value="">Standaard{on && micName ? ` (${micName})` : ''}</option>
              {mics.map((d, i) => <option key={d.deviceId} value={d.deviceId}>{d.label || `Microfoon ${i + 1}`}</option>)}
            </select>
          </label>
        )}
        {outs.length > 1 && (
          <label style={{ display: 'block' }}>
            <span style={label}>drum klinkt uit</span>
            <select value={outs.some((d) => d.deviceId === outId) ? outId : ''} onChange={choose(OUT_KEY, setOutId)} style={select}>
              <option value="">Standaard</option>
              {outs.map((d, i) => <option key={d.deviceId} value={d.deviceId}>{d.label || `Uitgang ${i + 1}`}</option>)}
            </select>
          </label>
        )}
        {mics.length > 1 && <p style={{ margin: '-8px 0 0', fontSize: 13, color: '#b8a98a' }}>Kies de microfoon van de telefoon en leg die bij de gitaar; de koptelefoon blijft voor de drum. Staan er nog geen namen, druk dan eerst één keer op START.</p>}
        <label style={{ display: 'block' }}>
          <span style={label}>volume drum</span>
          <input type="range" min={0} max={1} step={0.01} value={volume} onChange={(e) => setVolume(Number(e.target.value))} style={{ width: '100%', accentColor: 'var(--mb-accent)' }} />
        </label>
        <label style={{ display: 'block' }}>
          <span style={{ ...label, display: 'flex', justifyContent: 'space-between' }}><span>timing: drum eerder ← → later</span><span>{trim > 0 ? '+' : ''}{trim} ms</span></span>
          <input type="range" min={-200} max={200} step={5} value={trim} onChange={(e) => setTrim(Number(e.target.value))} style={{ width: '100%', accentColor: 'var(--mb-accent)' }} />
        </label>
        <label style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: 14, opacity: on ? 0.5 : 1 }}>
          <input type="checkbox" checked={speaker} disabled={on} onChange={(e) => setSpeaker(e.target.checked)} style={{ width: 20, height: 20, accentColor: 'var(--mb-accent)' }} />
          Zonder koptelefoon (echo-onderdrukking van de browser)
        </label>
        <p style={{ margin: 0, fontSize: 13, color: '#b8a98a' }}>
          Gebruik een koptelefoon met draad: uit de speaker hoort de drummer zichzelf, en bluetooth loopt te ver achter.
          {view.late > 0 && ` Overgeslagen omdat ze te laat kwamen: ${view.late} slagen.`}
        </p>
      </section>
    </main>
  );
}
