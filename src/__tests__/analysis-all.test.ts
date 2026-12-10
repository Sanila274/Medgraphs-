import { describe, expect, it } from 'vitest';
import { metricSeries, pairCorrelations, qualScore, labPlottable, type MetricOptions } from '../analysis/report';
import { LAB_BY_ID, LAB_TESTS } from '../reference/labs';
import type { Reading, UserData } from '../store/types';

const day = (d: number, h = 9) => new Date(2026, 0, d, h).toISOString();
const o: MetricOptions = { bsContext: 'all', weightUnit: 'kg', glucoseUnit: 'mgdl' };
const base = { id: '', createdAt: day(1) } as const;
const readings: Reading[] = [];
for (let d = 1; d <= 6; d++) {
  readings.push({ ...base, id: `bp${d}`, kind: 'bloodPressure', takenAt: day(d), systolic: 120 + d * 3, diastolic: 80 } as Reading);
  readings.push({ ...base, id: `m${d}`, kind: 'mood', takenAt: day(d, 20), mood: 6 - Math.ceil(d / 2), symptoms: d > 3 ? ['headache'] : [], severity: d } as Reading);
  readings.push({ ...base, id: `u${d}`, kind: 'lab', takenAt: day(d), test: 'u_protein', qual: ['negative', 'trace', '1+'][d % 3] } as Reading);
}
const user = { profile: { age: 40, ethnicity: 'other' }, readings, medications: [], doseLogs: [] } as unknown as UserData;

describe('analysis of every measurement', () => {
  it('scores word results in order and skips colour', () => {
    expect(qualScore(LAB_BY_ID.u_protein, 'negative')).toBe(0);
    expect(qualScore(LAB_BY_ID.u_protein, '2+')).toBe(3);
    expect(qualScore(LAB_BY_ID.hbsag, 'equivocal')).toBe(0.5);
    expect(labPlottable(LAB_BY_ID.u_colour)).toBe(false);
    expect(labPlottable(LAB_BY_ID.glu_f)).toBe(false);
    expect(LAB_TESTS.filter(labPlottable).length).toBeGreaterThan(140);
  });
  it('plots mood, severity, symptoms and qualitative labs', () => {
    expect(metricSeries(user, 'severity', o).map((p) => p.v)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(metricSeries(user, 'sym:headache', o).map((p) => p.v)).toEqual([0, 0, 0, 1, 1, 1]);
    expect(metricSeries(user, 'lab:u_protein', o)).toHaveLength(6);
  });
  it('correlates any two measurements by day', () => {
    const [p] = pairCorrelations(user, ['sys', 'severity'], { ...o, from: 0, to: Date.now(), washoutDays: 0 });
    expect(p.days).toBe(6);
    expect(p.corr!.r).toBeCloseTo(1, 6);
  });
});
