import fs from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { DX7_VOICE_NAMES } from './dx7BankNames';
import { dx7UserRow, dx7VoiceNames, getDx7UserBank, parseDx7Bank, setDx7UserBank } from './dx7UserBank';

/** ROM 1B uit de fabrieksbanken van de editor, als proefbank. */
const roms = new Uint8Array(fs.readFileSync(path.resolve(__dirname, '../../public/dx7/roms.bin')));
const rom1b = roms.subarray(4096, 8192);

function asSyx(body: Uint8Array): Uint8Array {
  const syx = new Uint8Array(4104);
  syx.set([0xF0, 0x43, 0x00, 0x09, 0x20, 0x00], 0);
  syx.set(body, 6);
  syx[4103] = 0xF7;
  return syx;
}

describe('DX7 USER-bank', () => {
  it('leest een .syx met kop en een kale bank; weigert de rest met uitleg', () => {
    expect(parseDx7Bank(asSyx(rom1b))).toEqual(Uint8Array.from(rom1b));
    expect(parseDx7Bank(rom1b)).toEqual(Uint8Array.from(rom1b));
    expect(() => parseDx7Bank(new Uint8Array(100))).toThrow(/4104/);
    const single = new Uint8Array(163); single.set([0xF0, 0x43]);
    expect(() => parseDx7Bank(single)).toThrow(/losse DX7-voice/);
  });

  it('haalt de 32 voicenamen uit de bank', () => {
    expect(dx7VoiceNames(rom1b).map((n) => n.trim())).toEqual(DX7_VOICE_NAMES[1]!.map((n) => n.trim()));
  });

  it('na laden levert de USER-rij van het naamdisplay de echte namen', () => {
    const lookup = [...DX7_VOICE_NAMES, Array.from({ length: 32 }, (_, i) => `USER ${i}`)];
    expect(dx7UserRow(lookup, 8)).toBeNull();
    const b = setDx7UserBank(asSyx(rom1b), 'rom1b.syx');
    expect(getDx7UserBank()?.fileName).toBe('rom1b.syx');
    expect(dx7UserRow(lookup, 8)).toEqual(b.names);
    expect(dx7UserRow(lookup, 1)).toBeNull();                       // een fabrieksbank: de lookup
    expect(dx7UserRow([['Rock', 'Disco']], 8)).toBeNull();          // een ander display
  });
});
