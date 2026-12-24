// Receptcatalogus (ED-RC-1): elke interne module is te kiezen in een recept.
import { describe, it, expect } from 'vitest';
import { emptyModularProject } from '../types';
import { seedInternals } from '../seedModules';
import { CATALOG, normalizeAlias, resolveTypeId } from './catalog';

const types = seedInternals(emptyModularProject()).moduleTypes;
const internal = types.filter((t) => t.internal);

describe('receptcatalogus', () => {
  it('kent elke interne module', () => {
    // Nieuwe module? Zet hem in CATALOG (recipe/catalog.ts) met een korte
    // naam, een soort en de woorden waarmee iemand hem zou vragen.
    expect(internal.filter((t) => !CATALOG[t.id]).map((t) => t.id)).toEqual([]);
  });

  it('heeft geen entries voor types die niet bestaan', () => {
    expect(Object.keys(CATALOG).filter((id) => !types.some((t) => t.id === id))).toEqual([]);
  });

  it('vindt elke module op zijn korte naam', () => {
    const wrong = Object.entries(CATALOG)
      // 'Reverb' (Elements-galm) wijkt voor het type-id tp_mmb_reverb: een id wint altijd.
      .filter(([id, e]) => !types.some((t) => t.id !== id && normalizeAlias(t.id) === normalizeAlias(e.short)))
      .filter(([id, e]) => resolveTypeId(e.short, types) !== id)
      .map(([id, e]) => `${e.short} → ${resolveTypeId(e.short, types)} (verwacht ${id})`);
    expect(wrong).toEqual([]);
  });

  it('geeft geen korte naam die de alias van een andere module overschrijft', () => {
    const clash: string[] = [];
    for (const [id, e] of Object.entries(CATALOG)) {
      const k = normalizeAlias(e.short);
      for (const [other, o] of Object.entries(CATALOG)) {
        if (other !== id && o.aliases.some((a) => normalizeAlias(a) === k)) clash.push(`${e.short} (${id}) ↔ alias van ${other}`);
      }
    }
    expect(clash).toEqual([]);
  });

  it.each([
    ['overdrive', 'tp_mmb_drive'], ['fuzz', 'tp_mmb_drive'], ['303', 'tp_mmb_acid'],
    ['leslie', 'tp_mmb_rotary'], ['rhodes', 'tp_mmb_epiano'], ['hammond', 'tp_mmb_organ'],
    ['mellotron', 'tp_mmb_tapestrip'], ['fairlight', 'tp_mmb_cmi'], ['c64', 'tp_mmb_sid'],
    ['trautonium', 'tp_mmb_mixtur'], ['arpeggiator', 'tp_mmb_arp'], ['roffel', 'tp_mmb_ratchet'],
    ['wavefolder', 'tp_mmb_folder'], ['low pass gate', 'tp_mmb_lpg'], ['oberheim', 'tp_mmb_sem'],
    ['auto-wah', 'tp_mmb_wah'], ['ring modulator', 'tp_mmb_ringmod'], ['tremolo', 'tp_mmb_tremolo'], ['solina', 'tp_mmb_ensemble'], ['klok', 'tp_mmb_clock'],
    // bestaande keuzes blijven staan
    ['osc', 'tp_mmb_vco'], ['filter', 'tp_mmb_vcf'], ['chorus', 'tp_mmb_bbd_chorus'], ['eq', 'tp_mmb_para_eq'],
  ])('"%s" → %s', (word, id) => {
    expect(resolveTypeId(word, types)).toBe(id);
  });
});
