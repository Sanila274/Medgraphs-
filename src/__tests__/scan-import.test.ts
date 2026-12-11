// Rebuilding table rows from positioned text (PDF text, OCR words), name
// matching with misread letters, and the checks that keep wrong values out.
import { describe, expect, it } from 'vitest';
import { boxesToLines, type Box } from '../ocr/layout';
import { editDistance, implausible, matchTests, parseReport } from '../ocr/parse';

const box = (text: string, x0: number, y0: number, w = text.length * 7, h = 12): Box => ({ text, x0, y0, x1: x0 + w, y1: y0 + h });

describe('table rows from positions', () => {
  it('puts columns read one after another back on their rows', () => {
    // A reader that found the name column first, then the values.
    const lines = boxesToLines([box('Haemoglobin', 10, 100), box('Platelet Count', 10, 120), box('11.4', 200, 101), box('250', 200, 121), box('g/dL', 260, 100), box('×10³/µL', 260, 120)]);
    expect(lines).toEqual(['Haemoglobin   11.4   g/dL', 'Platelet Count   250   ×10³/µL']);
  });

  it('keeps a name that wraps onto two lines with the value centred beside it', () => {
    const lines = boxesToLines([box('Total White Cell', 10, 100), box('Count', 10, 115), box('7,850', 200, 108), box('/cumm', 260, 108), box('Neutrophils', 10, 140), box('62.4', 200, 140)]);
    expect(lines).toEqual(['Total White Cell Count   7,850   /cumm', 'Neutrophils   62.4']);
    const by = Object.fromEntries(parseReport(lines.join('\n')).rows.map((r) => [r.testId, r]));
    expect(by.wbc).toMatchObject({ value: 7850 });
    expect(by.neutp).toMatchObject({ value: 62.4 });
  });

  it('joins PDF text that comes in pieces of a word', () => {
    expect(boxesToLines([box('Haemo', 10, 50, 35), box('globin', 45, 50, 42), box('13.2', 200, 50)])).toEqual(['Haemoglobin   13.2']);
  });

  it('reads tilt-free rows top to bottom even when given out of order', () => {
    expect(boxesToLines([box('B', 10, 200), box('A', 10, 100)])).toEqual(['A', 'B']);
  });
});

describe('names with misread letters', () => {
  it('counts edits including swapped letters', () => {
    expect(editDistance('triglyceridse', 'triglycerides', 2)).toBe(1);
    expect(editDistance('haemog1obln', 'haemoglobin', 2)).toBe(2);
    expect(editDistance('sodium', 'potassium', 2)).toBe(3);
  });
  it('matches long names with two misread letters', () => {
    expect(matchTests('Alkaline Phosphtase')).toContain('alp');
    expect(matchTests('Triglyccrides')).toContain('tg');
  });
});

describe('keeping wrong values out', () => {
  it('never takes the range after the unit for a missing value', () => {
    const by = Object.fromEntries(parseReport('Rheumatoid Factor   IU/mL   < 14\nHDL Cholesterol   et   mg/dL   > 40').rows.map((r) => [r.testId, r]));
    expect(by.rf).toBeUndefined();
    expect(by.hdl).toBeUndefined();
  });

  it('does not read "25-Hydroxy" as a result', () => {
    const by = Object.fromEntries(parseReport('Vitamin D, 25-Hydroxy\n27.5 ng/mL\nReference: 30 - 100 ng/mL').rows.map((r) => [r.testId, r]));
    expect(by.vitd).toMatchObject({ value: 27.5, lo: 30, hi: 100 });
  });

  it('does not join a heading date to the name below it', () => {
    const by = Object.fromEntries(parseReport('My Results - 02 Nov 2026\nHemoglobin\n13.8 g/dL\nReference: 13.0 - 17.0 g/dL').rows.map((r) => [r.testId, r]));
    expect(by.hb).toMatchObject({ value: 13.8 });
  });

  it('reads a differential share without its % as a share', () => {
    const by = Object.fromEntries(parseReport('Neutrophils 62 % 40 - 75\nLymphocytes 30 % 20 - 45\nEosinophils 4 1 - 6').rows.map((r) => [r.testId, r]));
    expect(by.eosp).toMatchObject({ value: 4, unit: '%' });
  });

  it('flags values far beyond anything usual', () => {
    expect(implausible({ testId: 'hb', value: 1320, unit: 'g/dL', lo: 12, hi: 15.5 })).toBe(true);
    expect(implausible({ testId: 'neutp', value: 624, unit: '%' })).toBe(true);
    expect(implausible({ testId: 'hb', value: 13.2, unit: 'g/dL', lo: 12, hi: 15.5 })).toBe(false);
    // Very low values can be real (a suppressed TSH): not flagged.
    expect(implausible({ testId: 'tsh', value: 0.01, unit: 'µIU/mL', lo: 0.4, hi: 4 })).toBe(false);
  });
});

describe('Flabs CBC screenshot (as read)', () => {
  // Text as the reader rebuilt it from a real Flabs CBC report screenshot.
  const text = `Name   Mr Dummy   Patient ID   PN2
Age/Gender   20/Male   Report ID   RE1
Referred By   Self   Collection Date :   24/06/2023 08:49 PM
Phone No.   Report Date   24/06/2023 09:02 PM
HAEMATOLOGY
COMPLETE BLOOD COUNT (CBC)
TEST DESCRIPTION   RESULT   REF. RANGE   UNIT
Haemoglobin   15   13-17   g/dL
Total Leucocyte Count   5000   4000 - 10000   fcumm
Differential Leucocyte Count
Neutrophils   50   40 - 80
Lymphocytes   40   20-40
Eosinophils   1   1-6
Monocytes   9   2-10
Basophils   0.00   0-1
Absolute Leucocyte Count
Absolute Neutrophils   2500.00   2000 - 7000   /cumm
Absolute Lymphocytes   2000.00   1000 - 3000   /cumm
Absolute Eosinophils   50.00   20-500   /cumm
Absolute Monocytes   450.00   200 - 1000   jcumm
RBC Indices
RBC Count   5   45-55   Mil- lion/cumm
MCV   80.00   81 - 101   fL
MCH   30.00   27 -32   pg
MCHC   37.50   315-345   Q/dL
Hct   40   40-50   %
RDW-CV   12   116-140   %
Platelets Indices
Platelet Count   300000   150000 - 410000   /cumm
PCT   35
MPV   8   75-115   fL
PDW   9`;
  const r = parseReport(text);
  const by = Object.fromEntries(r.rows.map((x) => [x.testId, x]));

  it('reads no test from the patient and date lines', () => {
    expect(by.u_ph).toBeUndefined();
    expect(by.pct).toBeUndefined();
    expect(r.date?.getFullYear()).toBe(2023);
  });

  it('reads every result with its unit', () => {
    expect(by.hb).toMatchObject({ value: 15, unit: 'g/dL', lo: 13, hi: 17 });
    expect(by.wbc).toMatchObject({ value: 5000, unit: '/mm³', unitGuessed: false });
    for (const [id, v] of [['neutp', 50], ['lymphp', 40], ['eosp', 1], ['monop', 9], ['basop', 0]] as const) expect(by[id]).toMatchObject({ value: v, unit: '%' });
    expect(by.neut).toMatchObject({ value: 2500, unit: '/mm³' });
    expect(by.lymph).toMatchObject({ value: 2000 });
    expect(by.eos).toMatchObject({ value: 50, lo: 20, hi: 500 });
    expect(by.mono).toMatchObject({ value: 450, unit: '/mm³', unitGuessed: false });
    expect(by.rbc).toMatchObject({ value: 5, unit: 'million/mm³', lo: 4.5, hi: 5.5 });
    expect(by.mcv).toMatchObject({ value: 80, lo: 81, hi: 101 });
    expect(by.mchc).toMatchObject({ value: 37.5, unit: 'g/dL', lo: 31.5, hi: 34.5 });
    expect(by.hct).toMatchObject({ value: 40, unit: '%' });
    expect(by.rdw).toMatchObject({ value: 12, lo: 11.6, hi: 14 });
    expect(by.plt).toMatchObject({ value: 300000, lo: 150000, hi: 410000 });
    expect(by.mpv).toMatchObject({ value: 8, lo: 7.5, hi: 11.5 });
  });
});
