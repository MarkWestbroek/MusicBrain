import { describe, expect, it } from 'vitest';
import { emptyTrack, newSong, withTrack } from './song';
import { trackHasSource, trackMidiFile } from './trackOpen';
import { parseSmf } from './midiFilePlayer';

describe('trackOpen', () => {
  const midi = [{ t: 0, status: 0x90, d1: 60, d2: 100 }, { t: 500, status: 0x80, d1: 60, d2: 0 }];
  const audio = { channels: [new Float32Array(48000), new Float32Array(48000)], sampleRate: 48000 };

  it('een spoor met alleen audio leidt nergens heen; met MIDI of een patch wel', () => {
    expect(trackHasSource(undefined)).toBe(false);
    expect(trackHasSource({ ...emptyTrack('a'), audio })).toBe(false);
    expect(trackHasSource({ ...emptyTrack('a'), audio, midi })).toBe(true);
  });

  it('de MIDI van het spoor wordt een .mid met dezelfde noten, zonder knopbewegingen als die er niet zijn', () => {
    const t = { ...emptyTrack('Harp 1'), audio, midi };
    const song = withTrack({ ...newSong(100), name: 'x' }, 0, t);
    const f = trackMidiFile(t, song)!;
    expect(f.name).toBe('Harp-1.mid');
    expect(f.auto).toBeNull();
    const notes = parseSmf(f.bytes).events.filter((e) => (e.bytes[0]! & 0xF0) === 0x90 || (e.bytes[0]! & 0xF0) === 0x80);
    expect(notes.map((e) => [Math.round(e.t), e.bytes[1]])).toEqual([[0, 60], [500, 60]]);
    expect(trackMidiFile({ ...emptyTrack('leeg'), audio }, song)).toBeNull();
  });
});
