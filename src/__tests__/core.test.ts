import { describe, expect, it } from 'vitest';
import en from '../i18n/locales/en';
import zh from '../i18n/locales/zh';
import es from '../i18n/locales/es';
import itL from '../i18n/locales/it';
import fr from '../i18n/locales/fr';
import de from '../i18n/locales/de';
import pt from '../i18n/locales/pt';
import ja from '../i18n/locales/ja';
import hi from '../i18n/locales/hi';
import ar from '../i18n/locales/ar';
import { bmiScheme, classifyBMI, classifyBP, classifyGlucose, classifyHR } from '../reference/ranges';
import { regimenAt, slotsForDay } from '../store/medication';
import type { Medication } from '../store/types';

describe('translations', () => {
  const all = { zh, es, it: itL, fr, de, pt, ja, hi, ar };
  for (const [code, dict] of Object.entries(all)) {
    it(`${code} covers every English key except the brand name`, () => {
      const missing = Object.keys(en).filter((k) => k !== 'app.name' && !(k in dict));
      expect(missing).toEqual([]);
    });
  }
});

describe('reference ranges', () => {
  it('classifies adult blood pressure per AHA/ACC', () => {
    expect(classifyBP(118, 76, 40).labelKey).toBe('ref.bp.normal');
    expect(classifyBP(124, 78, 40).labelKey).toBe('ref.bp.elevated');
    expect(classifyBP(132, 78, 40).labelKey).toBe('ref.bp.stage1');
    expect(classifyBP(118, 84, 40).labelKey).toBe('ref.bp.stage1');
    expect(classifyBP(142, 85, 40).labelKey).toBe('ref.bp.stage2');
    expect(classifyBP(185, 100, 40).labelKey).toBe('ref.bp.severe');
    expect(classifyBP(110, 70, 8).labelKey).toBe('ref.bp.childPercentile');
  });
  it('uses age-specific heart rate ranges', () => {
    expect(classifyHR(110, 4).labelKey).toBe('ref.hr.normal');
    expect(classifyHR(110, 40).labelKey).toBe('ref.hr.high');
    expect(classifyHR(55, 40).labelKey).toBe('ref.hr.low');
  });
  it('applies lower BMI cut-offs for Asian ethnicity', () => {
    expect(classifyBMI(24, bmiScheme(30, 'white')).labelKey).toBe('ref.bmi.normal');
    expect(classifyBMI(24, bmiScheme(30, 'southAsian')).labelKey).toBe('ref.bmi.over');
    expect(bmiScheme(15, 'white')).toBe('child');
  });
  it('classifies glucose by context (ADA)', () => {
    expect(classifyGlucose(95, 'fasting').labelKey).toBe('ref.bs.normal');
    expect(classifyGlucose(110, 'fasting').labelKey).toBe('ref.bs.prediabetes');
    expect(classifyGlucose(130, 'fasting').labelKey).toBe('ref.bs.diabetes');
    expect(classifyGlucose(130, 'afterMeal').labelKey).toBe('ref.bs.normal');
    expect(classifyGlucose(60, 'random').labelKey).toBe('ref.bs.hypo1');
  });
});

describe('medication schedule', () => {
  const med: Medication = {
    id: 'm',
    name: 'Test',
    color: '#000',
    createdAt: '2026-01-01T00:00:00',
    regimens: [
      { id: 'a', effectiveFrom: new Date(2026, 0, 1, 0, 0).toISOString(), dose: 5, unit: 'mg', frequency: 'BID', times: ['08:00', '20:00'] },
      { id: 'b', effectiveFrom: new Date(2026, 0, 10, 12, 0).toISOString(), dose: 10, unit: 'mg', frequency: 'TDS', times: ['08:00', '14:00', '20:00'] },
    ],
  };
  it('switches regimen at the dose change time', () => {
    expect(regimenAt(med, new Date(2026, 0, 10, 11, 0))?.id).toBe('a');
    expect(regimenAt(med, new Date(2026, 0, 10, 13, 0))?.id).toBe('b');
  });
  it('builds slots for the change day from both regimens', () => {
    const slots = slotsForDay(med, new Date(2026, 0, 10), []);
    expect(slots.map((s) => [s.time.getHours(), s.regimen.dose])).toEqual([
      [8, 5],
      [14, 10],
      [20, 10],
    ]);
  });
});
