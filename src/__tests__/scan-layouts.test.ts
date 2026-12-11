// Report text as Tesseract read it from sample screenshots (desktop table,
// narrow phone table with wrapped names, phone-app cards, zero-padded report).
import { describe, expect, it } from 'vitest';
import { findDate, parseReport } from '../ocr/parse';

const byId = (text: string) => Object.fromEntries(parseReport(text).rows.map((r) => [r.testId, r]));

describe('screenshot layouts', () => {
  it('reads a table and skips the heading row', () => {
    const r = parseReport(`Patient: John Doe Age/Sex: 45/M Collected: 14/03/2026 08:12
Test                 Result   Flag Units        Reference Range
HAEMATOLOGY
White Blood Cell Count   11.6   H   x10^9/L   4.0 - 10.0
HbAlc                    5.9    H   %          4.0-5.6
Vitamin B12 312             pg/mL             197-771
€GFR                     82         mL/min/1.73m2  > 60`);
    const by = Object.fromEntries(r.rows.map((x) => [x.testId, x]));
    expect(r.rows.map((x) => x.testId)).not.toContain('testo');
    expect(r.rows.map((x) => x.testId)).not.toContain('hcg');
    expect(by.wbc).toMatchObject({ value: 11.6, lo: 4, hi: 10 });
    expect(by.hba1c).toMatchObject({ value: 5.9 });
    expect(by.b12).toMatchObject({ value: 312, lo: 197, hi: 771 });
    expect(by.egfr).toMatchObject({ value: 82, lo: 60 });
    expect(r.date?.getDate()).toBe(14);
  });

  it('joins names that wrap onto two lines', () => {
    const by = byId(`Total
Cholesterol     212      H      mg/dL             < 200
HDL

Cholesterol     42                mg/dL              >40
Glucose,

Fasting          104      H      mg/dL              70-99
Alkaline

Phosphatase  88              U/L                40-129
Free T4         1.21             ng/dL              0.93-1.70
Vitamin D

(25-OH)         18.4     L      ng/mL             30 - 100`);
    expect(by.chol).toMatchObject({ value: 212, hi: 200 });
    expect(by.hdl).toMatchObject({ value: 42, lo: 40 });
    expect(by.glu_f).toMatchObject({ value: 104 });
    expect(by.alp).toMatchObject({ value: 88 });
    expect(by.ft4).toMatchObject({ value: 1.21 });
    expect(by.vitd).toMatchObject({ value: 18.4, lo: 30, hi: 100 });
    expect(by.insulin).toBeUndefined();
    expect(by.phos).toBeUndefined();
  });

  it('reads app cards: name, value, then reference line', () => {
    const by = byId(`Haemoglobin

13.2 g/dL

Reference: 13.0 - 17.0 g/dL
Haematocrit (PCV)
401

Reference: 40 - 50 %
Monocytes

6

Reference: 2 - 10 %
C-Reactive Protein
Reference: < 5 mg/L`);
    expect(by.hb).toMatchObject({ value: 13.2, lo: 13, hi: 17 });
    // "401" beside 40 - 50 lost its decimal point: corrected, and flagged.
    expect(by.hct).toMatchObject({ value: 40.1, corrected: true, suggest: 401 });
    expect(by.monop).toMatchObject({ value: 6, unit: '%', lo: 2, hi: 10 });
    // No value was read for CRP: the range must not be taken as the value.
    expect(by.crp).toBeUndefined();
  });

  it('keeps zero-padded numbers whole', () => {
    const by = byId(`Eosinophils 03 % 01 - 06
Monocytes 04 % 02 - 10
Platelet Count 2:5 lakhs/cumm 1.5 - 4.5`);
    expect(by.eosp).toMatchObject({ value: 3, lo: 1, hi: 6 });
    expect(by.monop).toMatchObject({ value: 4, lo: 2, hi: 10 });
    expect(by.plt).toMatchObject({ value: 250 });
  });

  it('suggests a lost decimal point when the differential does not add up', () => {
    const by = byId(`Neutrophils 72 % 40 - 70
Lymphocytes 20 % 20 - 40
Monocytes 6 % 2 - 10
Eosinophils 15 % 1 - 6
Basophils 0.5 % 0 - 2`);
    expect(by.eosp).toMatchObject({ value: 15, suggest: 1.5 });
  });

  it('reads OCR-mangled units', () => {
    const by = byId(`Haemoglobin 13.2 gldL 13.0-17.0
Sodium 139 mmoliL 136 - 145
TSH 2.85 pIu/mL 0.27-4.20
T4, Total 8.4 pg/dL 5.1-14.1`);
    expect(by.hb).toMatchObject({ unit: 'g/dL', unitGuessed: false });
    expect(by.na).toMatchObject({ unit: 'mmol/L', unitGuessed: false });
    expect(by.tsh).toMatchObject({ unit: 'µIU/mL', unitGuessed: false });
    expect(by.t4).toMatchObject({ value: 8.4, unit: 'µg/dL' });
  });

  it('does not take a range for a date', () => {
    expect(findDate('Hemoglobin 14.1 gm/dl 13.0-17.0\nName: A Age: 52 Date: 02-Nov-2026')?.getMonth()).toBe(10);
    expect(findDate('T4 84 pg/dL 5.1-14.1')).toBeUndefined();
  });
});
