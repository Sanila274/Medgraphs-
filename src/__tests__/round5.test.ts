import { describe, expect, it } from 'vitest';
import { classifyHba1c, classifyLipid, classifySpo2, classifyTemp } from '../reference/ranges';
import { slotsBetween } from '../store/medication';
import type { Medication } from '../store/types';
import { hashPin } from '../components/Lock';
import { a1cToIfcc, cToF, lipidTo } from '../utils';

describe('new reference ranges', () => {
  it('classifies SpO2', () => {
    expect(classifySpo2(98).labelKey).toBe('ref.spo2.normal');
    expect(classifySpo2(93).labelKey).toBe('ref.spo2.low');
    expect(classifySpo2(88).level).toBe('critical');
  });
  it('classifies temperature (NHS fever at 38 °C)', () => {
    expect(classifyTemp(36.8).labelKey).toBe('ref.temp.normal');
    expect(classifyTemp(38).labelKey).toBe('ref.temp.fever');
    expect(classifyTemp(37.7).labelKey).toBe('ref.temp.raised');
  });
  it('classifies lipids (ATP III) with sex-specific HDL', () => {
    expect(classifyLipid('ldl', 95, 'male').labelKey).toBe('ref.lipid.optimal');
    expect(classifyLipid('ldl', 165, 'male').labelKey).toBe('ref.lipid.high');
    expect(classifyLipid('hdl', 45, 'male').labelKey).toBe('ref.lipid.ok');
    expect(classifyLipid('hdl', 45, 'female').labelKey).toBe('ref.lipid.lowHdl');
    expect(classifyLipid('triglycerides', 600, 'male').labelKey).toBe('ref.lipid.veryHigh');
  });
  it('classifies HbA1c (ADA)', () => {
    expect(classifyHba1c(5.4).labelKey).toBe('ref.a1c.normal');
    expect(classifyHba1c(6.0).labelKey).toBe('ref.a1c.prediabetes');
    expect(classifyHba1c(7.1).labelKey).toBe('ref.a1c.diabetes');
  });
  it('converts units', () => {
    expect(cToF(37)).toBeCloseTo(98.6, 1);
    expect(lipidTo(193.35, 'mmol')).toBeCloseTo(5, 2);
    expect(Math.round(a1cToIfcc(6.5))).toBe(48);
  });
});

describe('past dose backfill', () => {
  it('lists every slot from the start until now', () => {
    const start = new Date();
    start.setDate(start.getDate() - 10);
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(end.getDate() + 10);
    end.setHours(23, 0, 0, 0);
    const med: Medication = {
      id: 'm',
      name: 'X',
      color: '#000',
      createdAt: '',
      regimens: [{ id: 'r', effectiveFrom: start.toISOString(), dose: 5, unit: 'mg', frequency: 'BID', times: ['08:00', '20:00'] }],
    };
    expect(slotsBetween(med, start, end, [])).toHaveLength(22);
  });
});

describe('privacy lock', () => {
  it('hashes a PIN deterministically per salt', async () => {
    const a = await hashPin('1234', 'salt');
    expect(a).toHaveLength(64);
    expect(await hashPin('1234', 'salt')).toBe(a);
    expect(await hashPin('1234', 'other')).not.toBe(a);
  });
});
