import { describe, expect, it } from 'vitest';
import { LAB_BY_ID, LAB_TESTS, classifyLab, fromCanonical, labLimits, searchLabs, toCanonical } from '../reference/labs';
import { SOURCES } from '../reference/ranges';
import { cleanNumbers, findDate, parseReport } from '../ocr/parse';
import { entriesToReadings } from '../components/LabTests';

describe('lab catalog', () => {
  it('has unique ids, names in every language and known sources', () => {
    const ids = new Set<string>();
    for (const t of LAB_TESTS) {
      expect(ids.has(t.id)).toBe(false);
      ids.add(t.id);
      for (const l of ['en', 'zh', 'es', 'it', 'fr', 'de', 'pt', 'ja', 'hi', 'ar']) expect(t.names[l], `${t.id} ${l}`).toBeTruthy();
      if (t.ref) expect(SOURCES[t.ref.src], t.id).toBeTruthy();
    }
    expect(LAB_TESTS.length).toBeGreaterThan(120);
  });

  it('converts units both ways', () => {
    const hb = LAB_BY_ID.hb;
    expect(toCanonical(hb, 135, 'g/L')).toBeCloseTo(13.5);
    expect(fromCanonical(LAB_BY_ID.creat, 1, 'µmol/L')).toBeCloseTo(88.4);
    expect(toCanonical(LAB_BY_ID.wbc, 7500, '/µL')).toBeCloseTo(7.5);
    expect(fromCanonical(LAB_BY_ID.ft4, 1.2, 'pmol/L')).toBeCloseTo(15.44, 1);
    expect(toCanonical(LAB_BY_ID.hba1c, 48, 'mmol/mol')).toBeCloseTo(6.54, 1);
  });

  it('uses sex-specific limits', () => {
    expect(labLimits(LAB_BY_ID.hb, 'female')).toEqual({ lo: 12, hi: 16 });
    expect(labLimits(LAB_BY_ID.hb, 'male')).toEqual({ lo: 14, hi: 18 });
    expect(labLimits(LAB_BY_ID.hb, 'unspecified')).toEqual({ lo: 12, hi: 18 });
    expect(classifyLab(11, { lo: 12, hi: 16 }).level).toBe('low');
    expect(classifyLab(17, { lo: 12, hi: 16 }).level).toBe('high');
  });

  it('finds tests by abbreviation and in other languages', () => {
    expect(searchLabs('TSH', 'en')[0].id).toBe('tsh');
    expect(searchLabs('sgpt', 'en')[0].id).toBe('alt');
    expect(searchLabs('血红蛋白', 'en')[0].id).toBe('hb');
    expect(searchLabs('hemoglobina', 'es')[0].id).toBe('hb');
  });

  it('keeps cholesterol and HbA1c in Lab tests and only glucose in Blood sugar', () => {
    const rs = entriesToReadings(
      [
        { testId: 'hba1c', value: 6.1 },
        { testId: 'ldl', value: 130 },
        { testId: 'hdl', value: 45 },
        { testId: 'glu_f', value: 98 },
        { testId: 'tsh', value: 2.1, unit: 'mU/L' },
      ],
      '2026-01-01T09:00:00.000Z',
      'scan',
    );
    expect(rs.map((r) => r.kind).sort()).toEqual(['bloodSugar', 'lab', 'lab', 'lab', 'lab']);
    const labs = rs.filter((r) => r.kind === 'lab');
    expect(labs.map((r) => r.test)).toEqual(['hba1c', 'ldl', 'hdl', 'tsh']);
    expect(labs[1]).toMatchObject({ value: 130 });
  });
});

describe('report reading', () => {
  it('cleans decimal commas and thousands', () => {
    expect(cleanNumbers('Hb 13,5 g/dL WBC 7,500')).toBe('Hb 13.5 g/dL WBC 7500');
    expect(cleanNumbers('١٢٫٥')).toBe('12.5');
  });

  it('reads a typical report', () => {
    const text = `CITY LAB  Date: 14/03/2026
HAEMATOLOGY
Haemoglobin 11.2 g/dL 12.0 - 16.0
Total Leucocyte Count 7,500 /cumm 4000 - 11000
Neutrophils 62 % 40 - 75
Lymphocytes 30 %
Platelet Count 2.5 lakhs/cumm 1.5 - 4.5
ESR 22 mm/1st hr 0 - 20
BIOCHEMISTRY
S. Creatinine 88 umol/L 45 - 90
TSH 3.2 uIU/mL 0.4 - 4.0
Free T4 15.1 pmol/L 12 - 22
Total Cholesterol 210 mg/dL
HbA1c 6.1 %
URINE FULL REPORT
Colour Pale Yellow
Appearance Clear
Protein Nil
Sugar Trace
Pus cells 2-4 /hpf
Nitrite Negative
ANA 1:160`;
    const { rows, date } = parseReport(text);
    const by = Object.fromEntries(rows.map((r) => [r.testId, r]));
    expect(date?.getMonth()).toBe(2);
    expect(date?.getDate()).toBe(14);
    expect(by.hb).toMatchObject({ value: 11.2, unit: 'g/dL', lo: 12, hi: 16 });
    expect(by.wbc).toMatchObject({ value: 7500, unit: '/mm³' });
    expect(by.neutp).toMatchObject({ value: 62 });
    expect(by.lymphp).toMatchObject({ value: 30 });
    expect(by.plt).toMatchObject({ value: 250, unit: '×10³/µL', lo: 150, hi: 450 });
    expect(by.esr).toMatchObject({ value: 22 });
    expect(by.creat).toMatchObject({ value: 88, unit: 'µmol/L' });
    expect(by.tsh).toMatchObject({ value: 3.2, unit: 'µIU/mL' });
    expect(by.ft4).toMatchObject({ value: 15.1, unit: 'pmol/L' });
    expect(by.chol).toMatchObject({ value: 210 });
    expect(by.hba1c).toMatchObject({ value: 6.1 });
    expect(by.u_colour).toMatchObject({ qual: 'paleYellow' });
    expect(by.u_clarity).toMatchObject({ qual: 'clear' });
    expect(by.u_protein).toMatchObject({ qual: 'negative' });
    expect(by.u_glucose).toMatchObject({ qual: 'trace' });
    expect(by.u_pus).toMatchObject({ value: 2 });
    expect(by.u_nitrite).toMatchObject({ qual: 'negative' });
    expect(by.ana).toMatchObject({ value: 160 });
  });

  it('reads Spanish and Chinese names', () => {
    const { rows } = parseReport('Hemoglobina 13,8 g/dL\nLeucocitos 6,2 x10^3/µL\n血红蛋白 128 g/L\n肌酐 70 μmol/L');
    const ids = rows.map((r) => r.testId);
    expect(ids).toContain('hb');
    expect(ids).toContain('wbc');
    expect(ids).toContain('creat');
  });

  it('finds dates', () => {
    expect(findDate('2026-02-03')?.getDate()).toBe(3);
    expect(findDate('Collected 5 Jan 2026')?.getMonth()).toBe(0);
  });
});

describe('misread names', () => {
  it('allows one wrong letter in longer names', () => {
    const { rows } = parseReport('Haemoglobln 12.1 g/dL\n尿和蛋白 阴性');
    expect(rows.map((r) => r.testId)).toEqual(['hb', 'u_protein']);
  });
});
