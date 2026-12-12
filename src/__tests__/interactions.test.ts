import { describe, expect, it } from 'vitest';
import { GROUPS, KNOWN_INGREDIENTS, RULES, checkCurated } from '../drugs/curated';
import { checkPairs, cleanName, mentions, offlineIngredients, searchName, sentences, termsFor, type DrugInfo } from '../drugs/match';
import { pickLabel, plausible, toLabelInfo } from '../drugs/lookup';
import en from '../i18n/locales/en';

const ing = (name: string) => offlineIngredients(name, KNOWN_INGREDIENTS);

describe('medicine names', () => {
  it('cleans strengths and forms', () => {
    expect(cleanName('Metformin 500 mg tablets')).toBe('metformin');
    expect(cleanName('Amlodipine 5mg (morning)')).toBe('amlodipine');
    expect(cleanName('Warfarin sodium 2.5 mg')).toBe('warfarin sodium');
  });
  it('maps international names to the US name RxNorm uses', () => {
    expect(searchName('Paracetamol 500mg')).toBe('acetaminophen');
    expect(searchName('Salbutamol inhaler')).toBe('albuterol');
    expect(searchName('Frusemide')).toBe('furosemide');
  });
  it('recognises generic and common brand names offline', () => {
    expect(ing('Warfarin 5 mg')).toEqual(['warfarin']);
    expect(ing('Eliquis')).toEqual(['apixaban']);
    expect(ing('Nurofen 200mg')).toEqual(['ibuprofen']);
    expect(ing('Entresto')).toEqual(['sacubitril', 'valsartan']);
    expect(ing('Something unknown')).toEqual([]);
  });
});

describe('hand-checked interaction list', () => {
  it('has an explanation in English for every rule and a source', () => {
    for (const r of RULES) {
      expect(en, r.id).toHaveProperty(`ix.rule.${r.id}`);
      expect(r.sources.length, r.id).toBeGreaterThan(0);
      for (const s of r.sources) expect(s.url).toMatch(/^https:\/\//);
      expect(GROUPS[r.a]).toBeTruthy();
      expect(GROUPS[r.b]).toBeTruthy();
    }
  });

  it('finds warfarin + ibuprofen (either order)', () => {
    const hits = checkCurated([ing('Warfarin'), ing('Amlodipine'), ing('Ibuprofen')]);
    expect(hits.map((h) => [h.rule.id, h.i, h.j])).toEqual([['anticoagNsaid', 0, 2]]);
    const rev = checkCurated([ing('Advil'), ing('Coumadin')]);
    expect(rev[0].rule.id).toBe('anticoagNsaid');
  });

  it('puts the most serious first', () => {
    const hits = checkCurated([ing('Lisinopril'), ing('Spironolactone'), ing('Potassium chloride'), ing('Viagra'), ing('Nitroglycerin')]);
    expect(hits[0].rule.severity).toBe('avoid');
    expect(hits.map((h) => h.rule.id)).toEqual(expect.arrayContaining(['nitratePde5', 'aceKsparing', 'aceKsupp', 'ksparingKsupp']));
  });

  it('flags two different blood thinners but not the same one twice', () => {
    expect(checkCurated([ing('Warfarin'), ing('Apixaban')]).map((h) => h.rule.id)).toEqual(['twoAnticoag']);
    expect(checkCurated([ing('Warfarin 5mg'), ing('Warfarin 1mg')])).toEqual([]);
  });

  it('finds nothing for a safe pair', () => {
    expect(checkCurated([ing('Metformin'), ing('Amlodipine')])).toEqual([]);
  });
});

const fdaWarfarin = {
  set_id: 'abc',
  effective_time: '20240101',
  boxed_warning: ['WARNING: BLEEDING RISK. Warfarin can cause major or fatal bleeding.'],
  drug_interactions: [
    '7 DRUG INTERACTIONS Concomitant use of drugs that increase bleeding risk, antibiotics, antifungals, botanical (herbal) products, and drugs metabolized through the CYP450 system should be monitored. 7.3 Drugs that Increase Bleeding Risk Examples of drugs known to increase the risk of bleeding include NSAIDs, antiplatelet agents and serotonin reuptake inhibitors. Closely monitor patients.',
  ],
  openfda: { generic_name: ['WARFARIN SODIUM'], brand_name: ['COUMADIN'], substance_name: ['WARFARIN SODIUM'], product_type: ['HUMAN PRESCRIPTION DRUG'], pharm_class_epc: ['Vitamin K Antagonist [EPC]'] },
};
const fdaIbuprofen = {
  set_id: 'def',
  drug_interactions: ['Anticoagulants: The effects of warfarin and NSAIDs on GI bleeding are synergistic.'],
  openfda: { generic_name: ['IBUPROFEN'], substance_name: ['IBUPROFEN'], product_type: ['HUMAN PRESCRIPTION DRUG'], pharm_class_epc: ['Nonsteroidal Anti-inflammatory Drug [EPC]'] },
};
const fdaCombo = {
  set_id: 'zzz',
  openfda: { generic_name: ['IBUPROFEN AND FAMOTIDINE'], substance_name: ['IBUPROFEN', 'FAMOTIDINE'], product_type: ['HUMAN PRESCRIPTION DRUG'] },
  drug_interactions: ['...'],
};

describe('official label matching', () => {
  it('picks the single-ingredient prescription label', () => {
    expect(pickLabel([fdaCombo, fdaIbuprofen], ['ibuprofen'])?.set_id).toBe('def');
  });

  it('turns an FDA label into sections and classes', () => {
    const l = toLabelInfo(fdaWarfarin);
    expect(l.title).toBe('Coumadin');
    expect(l.sections.boxed).toContain('BLEEDING');
    expect(l.classes).toEqual(['Vitamin K Antagonist [EPC]']);
  });

  it('uses drug classes: the warfarin label mentions NSAIDs, so ibuprofen matches', () => {
    const warf: DrugInfo = { query: 'Warfarin', ingredients: ['warfarin'], brands: ['Coumadin'], label: toLabelInfo(fdaWarfarin) };
    const ibu: DrugInfo = { query: 'Ibuprofen', ingredients: ['ibuprofen'], brands: ['Advil'], label: toLabelInfo(fdaIbuprofen) };
    expect(termsFor(ibu)).toEqual(expect.arrayContaining(['ibuprofen', 'NSAIDs', 'NSAID']));
    const m = mentions(warf, ibu);
    expect(m[0].section).toBe('interactions');
    expect(m[0].text).toContain('NSAIDs');
    const pairs = checkPairs([warf, ibu]);
    expect(pairs).toHaveLength(1);
    expect(pairs[0].bMentionsA[0].term.toLowerCase()).toBe('warfarin');
  });

  it('does not match a short acronym inside other words', () => {
    const a: DrugInfo = { query: 'A', ingredients: ['a'], brands: [], label: { title: 'A', sections: { interactions: 'Use caution with barbiturates.' }, classes: [] } };
    const b: DrugInfo = { query: 'B', ingredients: ['b'], brands: [], label: { title: 'B', sections: {}, classes: ['Angiotensin 2 Receptor Blocker [EPC]'] } };
    expect(mentions(a, b)).toEqual([]);
  });

  it('splits label text into sentences', () => {
    expect(sentences('One thing. Two things; Three. 7.3 Heading Use with care.')).toEqual(['One thing.', 'Two things;', 'Three.', '7.3 Heading Use with care.']);
  });

  it('accepts a free-typed name only when it looks like the match', () => {
    expect(plausible('Simvastatn', ['simvastatin', 'Zocor'])).toBe(true);
    expect(plausible('zocor 20', ['simvastatin', 'Zocor'])).toBe(true);
    expect(plausible('banana', ['simvastatin', 'Zocor'])).toBe(false);
  });
});
