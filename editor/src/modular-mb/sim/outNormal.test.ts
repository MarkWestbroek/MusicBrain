// OUT: `l` is doorverbonden naar `r` (fw 0.5.124). De regel zelf; de
// bedrading staat in AudioEngine.build en in AudioGraph.cpp (firmware).
import { describe, expect, it } from 'vitest';
import { outNormalled } from './AudioEngine';

describe('OUT: l doorverbonden naar r', () => {
  it('alleen l → beide kanten', () => { expect(outNormalled(true, false)).toBe(true); });
  it('l en r → elk zijn eigen kant', () => { expect(outNormalled(true, true)).toBe(false); });
  it('alleen r → alleen rechts', () => { expect(outNormalled(false, true)).toBe(false); });
  it('niets → niets', () => { expect(outNormalled(false, false)).toBe(false); });
});
