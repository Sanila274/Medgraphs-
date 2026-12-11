import { describe, expect, it } from 'vitest';
import { migrateReading, migrateState, migrateUser } from '../store/migrate';
import { cardsForChoices, dashboardCards, DEFAULT_TRACK } from '../components/Dashboard';
import { classifyLabReading } from '../components/LabTests';
import { parseReadingsCsv } from '../components/PastRecords';
import type { AppState, LabReading, UserData } from '../store/types';

const profile = { id: 'u1', username: 'A', age: 50, ethnicity: 'white' as const, sex: 'male' as const, createdAt: '2026-01-01T00:00:00Z' };
const user = (readings: unknown[], extra: Partial<UserData> = {}): UserData => ({ profile, readings: readings as UserData['readings'], medications: [], doseLogs: [], ...extra });

describe('moving the old "Lab results" data into Lab tests', () => {
  it('turns a cholesterol panel into one lab result per value', () => {
    const rs = migrateReading({ id: 'c1', kind: 'cholesterol', takenAt: '2025-01-01T08:00:00Z', total: 210, ldl: 130, hdl: 45, triglycerides: 160, note: 'fasting' });
    expect(rs.map((r) => (r as LabReading).test)).toEqual(['chol', 'ldl', 'hdl', 'tg']);
    expect(rs.every((r) => r.kind === 'lab' && r.takenAt === '2025-01-01T08:00:00Z' && r.note === 'fasting')).toBe(true);
    expect(new Set(rs.map((r) => r.id)).size).toBe(4);
    expect(rs[0].id).toBe('c1');
  });

  it('turns HbA1c into the HbA1c lab test and leaves other readings alone', () => {
    const u = migrateUser(
      user([
        { id: 'a', kind: 'hba1c', takenAt: '2025-02-01T08:00:00Z', percent: 6.2 },
        { id: 'b', kind: 'heartRate', takenAt: '2025-02-01T08:00:00Z', bpm: 70 },
      ]),
    );
    expect(u.readings).toEqual([
      { id: 'a', kind: 'lab', test: 'hba1c', value: 6.2, unit: '%', takenAt: '2025-02-01T08:00:00Z', note: undefined, via: 'manual' },
      { id: 'b', kind: 'heartRate', takenAt: '2025-02-01T08:00:00Z', bpm: 70 },
    ]);
  });

  it('moves reminders for the old kinds and is safe to run twice', () => {
    const s = {
      version: 1,
      activeUserId: 'u1',
      users: { u1: user([{ id: 'a', kind: 'hba1c', takenAt: '2025-02-01T08:00:00Z', percent: 6.2 }]) },
      settings: { reminders: { doses: false, readings: [{ id: 'r', kind: 'hba1c', time: '08:00' }] } },
    } as unknown as AppState;
    const once = migrateState(s);
    expect(once.settings.reminders.readings[0].kind).toBe('lab');
    expect(migrateState(once)).toEqual(once);
  });

  it('reads cholesterol and HbA1c rows in older CSV files as lab results', () => {
    const csv = 'kind,taken_at_iso,local_time,value1,value2,value3,context,note\ncholesterol,2025-01-10T08:00,,190,115,52,140,\nhba1c,2025-01-10T08:00,,5.6,,,,';
    const { readings, skipped } = parseReadingsCsv(csv);
    expect(skipped).toBe(0);
    expect(readings.map((r) => r.kind === 'lab' && r.test)).toEqual(['chol', 'ldl', 'hdl', 'tg', 'hba1c']);
  });

  it('grades HbA1c and lipids like before (ADA, NCEP), unless the report has its own range', () => {
    const r = (test: string, value: number, extra = {}) => ({ id: 'x', kind: 'lab', test, value, takenAt: '', ...extra }) as LabReading;
    expect(classifyLabReading(r('hba1c', 6.0), 'male').labelKey).toBe('ref.a1c.prediabetes');
    expect(classifyLabReading(r('ldl', 165), 'male').labelKey).toBe('ref.lipid.high');
    expect(classifyLabReading(r('hdl', 45), 'female').labelKey).toBe('ref.lipid.lowHdl');
    expect(classifyLabReading(r('hdl', 45), 'male').labelKey).toBe('ref.lipid.ok');
    expect(classifyLabReading(r('ldl', 165, { refHi: 170 }), 'male').labelKey).toBe('labs.inRange');
  });
});

describe('dashboard cards', () => {
  it('uses what the person chose when they set up', () => {
    expect(cardsForChoices(['bp', 'weight', 'meds'])).toEqual(['bloodPressure', 'weight', 'bmi', 'medications', 'todayMeds']);
    expect(dashboardCards(user([], { dashboard: ['spo2', 'lab:tsh'] }))).toEqual(['spo2', 'lab:tsh']);
  });

  it('for people from before, shows the sections they already use', () => {
    expect(dashboardCards(user([]))).toEqual(cardsForChoices(DEFAULT_TRACK));
    const u = user([
      { id: '1', kind: 'spo2', takenAt: '2025-01-01T00:00:00Z', percent: 97 },
      { id: '2', kind: 'lab', test: 'tsh', value: 2, takenAt: '2025-01-01T00:00:00Z' },
    ]);
    expect(dashboardCards(u)).toEqual(['spo2', 'labFlags', 'medications', 'todayMeds']);
  });
});
