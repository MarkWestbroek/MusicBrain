// De CR-78 van de meespelende drummer: dezelfde wasm-module als in de editor
// (public/wasm/tp_mmb_cr78.wasm), hier één keer vooraf uitgerekend tot losse
// slagen per accent. De pagina speelt die op het geplande moment af; dat is
// licht voor een telefoon en tot op het sample op tijd.
// Geen Web Audio hier: dezelfde functie draait in Node voor de test.

import type { DrumName } from './feel';

/** Per stem: drumnummer van de CR-78, toon, decay, lengte van de slag en mengniveau. */
export const KIT: Record<DrumName, { drum: number; tone: number; decay: number; seconds: number; gain: number }> = {
  kick: { drum: 0, tone: 0.4, decay: 0.5, seconds: 0.6, gain: 0.9 },
  snare: { drum: 1, tone: 0.5, decay: 0.45, seconds: 0.45, gain: 0.6 },
  hat: { drum: 5, tone: 0.5, decay: 0.3, seconds: 0.2, gain: 0.35 },
};

/** De accenten waarvoor een slag klaarstaat; de speler kiest de dichtstbijzijnde. */
export const ACCENTS = [0.3, 0.45, 0.6, 0.8, 1];

export interface Kit {
  /** Sample rate van de slagen (de module rekent op zijn eigen rate). */
  rate: number;
  hits: Record<DrumName, Float32Array[]>;
}

interface Exports {
  memory: WebAssembly.Memory;
  mmb_init(): void;
  mmb_native_rate(): number;
  mmb_block(): number;
  mmb_num_inputs(): number;
  mmb_num_controls(): number;
  mmb_input_id(i: number): number;
  mmb_control_id(i: number): number;
  mmb_input_ptr(i: number): number;
  mmb_input_connected(i: number, on: number): void;
  mmb_output_ptr(i: number): number;
  mmb_set_control(i: number, v: number): void;
  mmb_render(frames: number): void;
}

export async function renderKit(wasm: BufferSource): Promise<Kit> {
  const mod = await WebAssembly.compile(wasm);
  const imports: Record<string, Record<string, () => number>> = {};
  for (const imp of WebAssembly.Module.imports(mod)) (imports[imp.module] ??= {})[imp.name] = () => 0;
  let rate = 44100;

  const one = async (name: DrumName, accent: number): Promise<Float32Array> => {
    const ex = (await WebAssembly.instantiate(mod, imports)).exports as unknown as Exports;
    const cstr = (p: number): string => { const m = new Uint8Array(ex.memory.buffer); let s = ''; for (let i = p; m[i]; i++) s += String.fromCharCode(m[i]!); return s; };
    ex.mmb_init();
    rate = ex.mmb_native_rate();
    const block = ex.mmb_block();
    const ins = new Map<string, number>(), ctls = new Map<string, number>();
    for (let i = 0; i < ex.mmb_num_inputs(); i++) ins.set(cstr(ex.mmb_input_id(i)), i);
    for (let i = 0; i < ex.mmb_num_controls(); i++) ctls.set(cstr(ex.mmb_control_id(i)), i);
    const k = KIT[name];
    const ctl = (id: string, v: number): void => { const i = ctls.get(id); if (i === undefined) throw new Error(`cr78: knop ${id} ontbreekt`); ex.mmb_set_control(i, v); };
    const feed = (id: string, v: number): void => {
      const i = ins.get(id); if (i === undefined) throw new Error(`cr78: ingang ${id} ontbreekt`);
      new Float32Array(ex.memory.buffer, ex.mmb_input_ptr(i), block).fill(v);
      ex.mmb_input_connected(i, 1);
    };
    ctl('drum', k.drum); ctl('tone', k.tone); ctl('decay', k.decay); ctl('level', 0.8);
    const n = Math.round(k.seconds * rate), out = new Float32Array(n);
    feed('accent_cv', accent);
    for (let t = 0, b = 0; t < n; t += block, b++) {
      // Eén blok laag, dan hoog: de drum slaat op de stijgende flank.
      feed('gate', b === 1 || b === 2 ? 1 : 0);
      ex.mmb_render(block);
      const o = new Float32Array(ex.memory.buffer, ex.mmb_output_ptr(0), block);
      for (let i = 0; i < block && t + i < n; i++) out[t + i] = o[i]! * k.gain;
    }
    // Het ene lege blok vooraf eraf, en een korte uitloop tegen een tik aan het eind.
    const cut = out.subarray(block);
    const fade = Math.min(cut.length, Math.round(0.01 * rate));
    for (let i = 0; i < fade; i++) cut[cut.length - 1 - i]! *= i / fade;
    return cut;
  };

  const hits = { kick: [], snare: [], hat: [] } as Record<DrumName, Float32Array[]>;
  for (const name of Object.keys(KIT) as DrumName[]) for (const a of ACCENTS) hits[name].push(await one(name, a));
  return { rate, hits };
}

/** Index in ACCENTS die het dichtst bij `accent` ligt. */
export function accentIndex(accent: number): number {
  let best = 0;
  for (let i = 1; i < ACCENTS.length; i++) if (Math.abs(ACCENTS[i]! - accent) < Math.abs(ACCENTS[best]! - accent)) best = i;
  return best;
}
