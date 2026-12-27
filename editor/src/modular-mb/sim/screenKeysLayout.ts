// Layout en hit-test van het schermtoetsenbord, los van React zodat het
// te testen is. Maten in "toetseneenheden" (een witte toets is W breed, het
// klavier H hoog); de component schaalt via een viewBox.

export interface KeyRect { midi: number; black: boolean; x: number; y: number; w: number; h: number; label: string }

export const KEY_W = 22;
export const KEY_H = 90;
/** Lange toetsen (op aanvraag): meer weg voor aanslag en aftertouch. */
export const KEY_H_TALL = 150;
const LABELS = ['C', '', 'D', '', 'E', 'F', '', 'G', '', 'A', '', 'B'];

/** Het klavier vanaf `startMidi` over `octaves` octaven, plus de C erboven. */
export function keyLayout(startMidi: number, octaves = 2, w = KEY_W, h = KEY_H): KeyRect[] {
  const keys: KeyRect[] = [];
  let white = 0;
  const n = octaves * 12 + 1;
  for (let i = 0; i < n; i++) {
    const midi = startMidi + i;
    const note = midi % 12;
    const black = [1, 3, 6, 8, 10].includes(note);
    if (black) {
      keys.push({ midi, black, x: white * w - w * 0.35, y: 0, w: w * 0.7, h: h * 0.6, label: '' });
    } else {
      keys.push({ midi, black, x: white * w, y: 0, w: w - 1, h, label: LABELS[note] ?? '' });
      white++;
    }
  }
  return keys;
}

export function layoutWidth(keys: KeyRect[]): number {
  return Math.max(0, ...keys.filter((k) => !k.black).map((k) => k.x + k.w + 1));
}

/** Welke toets ligt onder (x, y)? Zwarte toetsen liggen bovenop, dus die
 *  eerst. Buiten het klavier: null. */
export function keyAt(keys: KeyRect[], x: number, y: number): KeyRect | null {
  const hit = (k: KeyRect) => x >= k.x && x < k.x + k.w && y >= k.y && y < k.y + k.h;
  return keys.find((k) => k.black && hit(k)) ?? keys.find((k) => !k.black && hit(k)) ?? null;
}

/** Aanslagsterkte uit de plek op de toets: onderaan (bij de rand) hard,
 *  bovenaan zacht; 0,35..1. */
export function velocityAt(k: KeyRect, y: number): number {
  const t = Math.max(0, Math.min(1, (y - k.y) / k.h));
  return Math.round((0.35 + 0.65 * t) * 100) / 100;
}

/** Pitch bend uit horizontaal schuiven: `keys` toetsbreedtes opzij = het
 *  volle bereik (14-bits, 8192 = midden). Hoeveel halve tonen dat is bepaalt
 *  de Bend-knop van de MIDI-IN; dit is alleen de weg op het scherm. */
export const BEND_KEYS = [1, 2, 3, 5, 7, 12] as const;
export function bendFor(dx: number, keys = 1, w = KEY_W): number {
  const t = Math.max(-1, Math.min(1, dx / (w * keys)));
  return Math.round(8192 + t * 8191);
}

// Stand "wisselen + vibrato": wiebelen op de toets buigt de toon licht, zoals
// de zijwaarts bewegende toetsen van de ondes Martenot; pas voorbij de rand
// wisselt de noot.
/** Een hele toetsbreedte uit het midden = zoveel halve tonen. */
export const VIB_SEMIS = 1;
/** Zover voorbij de rand van de toets wisselt de noot pas (een wiebel bij de
 *  rand mag niet trillen tussen twee noten). */
export const VIB_EDGE = 4;
/** Zo snel (s) schuift het midden naar waar de vinger rust: langzamer dan een
 *  vibrato, zodat een stilliggende vinger altijd weer zuiver is. */
export const VIB_CENTER_S = 0.4;

/** De noot onder (x, y) in de vibrato-stand, met de vastgehouden toets `cur`. */
export function keyAtVibrato(keys: KeyRect[], cur: KeyRect, x: number, y: number): KeyRect | null {
  const k = keyAt(keys, x, y);
  if (!k || k.midi === cur.midi) return k;
  const back = x > cur.x + cur.w / 2 ? -VIB_EDGE : VIB_EDGE;
  return keyAt(keys, x + back, y)?.midi === cur.midi ? cur : k;
}

/** Het midden van de wiebel, `dt` seconden verder. */
export function vibratoCenter(center: number, x: number, dt: number): number {
  return center + (x - center) * (1 - Math.exp(-dt / VIB_CENTER_S));
}

/** Pitch bend (14 bit) voor de wiebel; `bendRange` = halve tonen van de MIDI-IN. */
export function vibratoBend(dx: number, bendRange: number, w = KEY_W): number {
  const semis = Math.max(-1, Math.min(1, dx / w)) * VIB_SEMIS;
  return Math.max(0, Math.min(16383, Math.round(8192 + 8192 * semis / Math.max(1, bendRange))));
}

/** Aftertouch uit omhoog schuiven na de aanslag: 0 op de aanslagplek, 127
 *  na 60 % van de toetshoogte omhoog; omlaag schuiven blijft 0. */
export function aftertouchFor(dy: number, h = KEY_H): number {
  const t = Math.max(0, Math.min(1, -dy / (0.6 * h)));
  return Math.round(t * 127);
}

// ── Wielen links van de toetsen: pitch bend (veert terug) en mod (blijft) ──

export const WHEEL_W = KEY_W;       // breedte van één wiel: zo breed als een toets
export const WHEELS_W = 2 * WHEEL_W + 8;   // het hele wielenblok incl. tussenruimte en rand

export type Wheel = 'bend' | 'mod';

/** Welk wiel ligt onder x (in de wielzone links van de toetsen)? */
export function wheelAt(x: number, y: number, h = KEY_H): Wheel | null {
  if (y < 0 || y > h) return null;
  if (x >= 2 && x < 2 + WHEEL_W) return 'bend';
  if (x >= 2 + WHEEL_W + 4 && x < 2 + 2 * WHEEL_W + 4) return 'mod';
  return null;
}

/** Pitch bend uit de plek op het wiel: midden = 8192, bovenaan 16383. */
export function bendFromY(y: number, h = KEY_H): number {
  const t = Math.max(-1, Math.min(1, (h / 2 - y) / (h / 2)));
  return Math.round(8192 + t * 8191);
}

/** Mod uit de plek op het wiel: onderaan 0, bovenaan 127. */
export function modFromY(y: number, h = KEY_H): number {
  return Math.round(Math.max(0, Math.min(1, (h - y) / h)) * 127);
}
