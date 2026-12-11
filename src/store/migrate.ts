// Moves data saved by older versions into the current shape.
//
// Cholesterol and HbA1c used to live in a separate "Lab results" section with
// their own reading kinds. They are now ordinary lab tests (src/reference/labs.ts),
// so each old reading becomes one lab reading per value.

import type { AppState, CholesterolReading, Hba1cReading, LabReading, Reading, ReadingReminder, UserData } from './types';

type Legacy = CholesterolReading | Hba1cReading;
type AnyReading = Reading | Legacy;

const LIPID_TESTS: [keyof CholesterolReading, string][] = [
  ['total', 'chol'],
  ['ldl', 'ldl'],
  ['hdl', 'hdl'],
  ['triglycerides', 'tg'],
];

/** Converts one old cholesterol / HbA1c reading into lab readings (other readings pass through). */
export function migrateReading(r: AnyReading): Reading[] {
  if (r.kind === 'hba1c') {
    const out: LabReading = { id: r.id, kind: 'lab', test: 'hba1c', value: r.percent, unit: '%', takenAt: r.takenAt, note: r.note, via: 'manual' };
    return [out];
  }
  if (r.kind === 'cholesterol') {
    const out: Reading[] = [];
    for (const [field, test] of LIPID_TESTS) {
      const v = r[field];
      if (typeof v !== 'number') continue;
      out.push({
        // Keep the old id on the first value so links to it still work.
        id: out.length ? `${r.id}-${test}` : r.id,
        kind: 'lab',
        test,
        value: v,
        unit: 'mg/dL',
        takenAt: r.takenAt,
        note: r.note,
        via: 'manual',
      });
    }
    return out;
  }
  return [r];
}

const needsMove = (rs: AnyReading[]) => rs.some((r) => r.kind === 'cholesterol' || r.kind === 'hba1c');

export function migrateUser(u: UserData): UserData {
  const readings = u.readings as AnyReading[];
  if (!needsMove(readings)) return u;
  return { ...u, readings: readings.flatMap(migrateReading) };
}

export function migrateState(s: AppState): AppState {
  const hadLipids = Object.values(s.users ?? {}).some((u) => (u.readings as AnyReading[]).some((r) => r.kind === 'cholesterol'));
  const users = Object.fromEntries(Object.entries(s.users ?? {}).map(([id, u]) => [id, migrateUser(u)]));
  // Reading reminders for the old kinds now open Lab tests.
  const old = (s.settings?.reminders?.readings ?? []) as (Omit<ReadingReminder, 'kind'> & { kind: string })[];
  const readings = old.map((x) => (x.kind === 'cholesterol' || x.kind === 'hba1c' ? { ...x, kind: 'lab' } : x)) as ReadingReminder[];
  const changed = old.some((x) => x.kind === 'cholesterol' || x.kind === 'hba1c');
  let settings = changed ? { ...s.settings, reminders: { ...s.settings.reminders, readings } } : s.settings;
  // Cholesterol used to follow the blood sugar unit; keep showing it in mmol/L for people who chose that.
  if (hadLipids && settings?.glucoseUnit === 'mmol') {
    const labUnits = { ...(settings.labUnits ?? {}) };
    for (const id of ['chol', 'ldl', 'hdl', 'tg']) labUnits[id] ??= 'mmol/L';
    settings = { ...settings, labUnits };
  }
  return { ...s, users, settings };
}
