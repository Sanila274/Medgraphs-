import type { DoseLog, Medication, Reading, UserData } from './types';
import { slotsForDay } from './medication';
import { addDays, startOfDay, uid } from '../utils';

/** Deterministic pseudo-random generator so the sample looks the same each time. */
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

/** 90 days of realistic sample data: an amlodipine dose increase lowers blood pressure. */
export function sampleData(base: UserData): UserData {
  const r = rng(42);
  const today = startOfDay(new Date());
  const start = addDays(today, -90);
  const readings: Reading[] = [];
  const doseChange = addDays(today, -45);

  for (let i = 0; i <= 90; i++) {
    const day = addDays(start, i);
    const afterChange = day >= doseChange;
    const trend = afterChange ? Math.min(1, (i - 45) / 14) : 0;
    const at = (h: number, m: number) => {
      const d = new Date(day);
      d.setHours(h, m + Math.floor(r() * 20));
      return d;
    };
    if (at(7, 30) > new Date()) break;
    // Morning BP + pulse
    const sys = Math.round(142 - 14 * trend + (r() - 0.5) * 10);
    const dia = Math.round(91 - 8 * trend + (r() - 0.5) * 7);
    const pulse = Math.round(76 - 3 * trend + (r() - 0.5) * 10);
    const t1 = at(7, 30).toISOString();
    readings.push({ id: uid(), kind: 'bloodPressure', takenAt: t1, systolic: sys, diastolic: dia, pulse });
    readings.push({ id: uid(), kind: 'heartRate', takenAt: t1, bpm: pulse });
    // Evening pulse at the wrist (or by oximeter) every other day
    if (i % 2 === 1)
      readings.push({
        id: uid(),
        kind: 'pulse',
        takenAt: at(20, 0).toISOString(),
        bpm: Math.round(72 - 3 * trend + (r() - 0.5) * 10),
        site: i % 6 === 1 ? 'oximeter' : 'wrist',
        rhythm: i === 31 ? 'irregular' : 'regular',
      });
    // SpO2 and temperature every 3 days, a short fever around day 60
    if (i % 3 === 0) {
      readings.push({ id: uid(), kind: 'spo2', takenAt: at(7, 35).toISOString(), percent: Math.round(97 + (r() - 0.5) * 3) });
      const fever = i >= 60 && i <= 63 ? 1.4 - (i - 60) * 0.35 : 0;
      readings.push({ id: uid(), kind: 'temperature', takenAt: at(7, 40).toISOString(), celsius: Math.round((36.7 + fever + (r() - 0.5) * 0.4) * 10) / 10, site: 'oral' });
    }
    // Evening mood and symptoms every other day
    if (i % 2 === 0 && at(21, 0) <= new Date()) {
      const sym = i >= 60 && i <= 63 ? ['fever', 'fatigue', 'headache'] : r() < 0.25 ? ['headache'] : r() < 0.2 ? ['dizziness'] : [];
      readings.push({ id: uid(), kind: 'mood', takenAt: at(21, 0).toISOString(), mood: sym.length > 1 ? 2 : Math.min(5, Math.max(2, Math.round(3.6 + (r() - 0.5) * 2))), symptoms: sym, severity: sym.length ? Math.round(2 + r() * 4) : undefined });
    }
    // Lab tests: at the start and after ~10 weeks
    if (i === 2 || i === 75) {
      const late = i === 75;
      readings.push({ id: uid(), kind: 'cholesterol', takenAt: at(8, 0).toISOString(), total: late ? 196 : 214, ldl: late ? 122 : 138, hdl: 46, triglycerides: late ? 150 : 168, fasting: true });
      readings.push({ id: uid(), kind: 'hba1c', takenAt: at(8, 0).toISOString(), percent: late ? 6.1 : 6.6 });
      const lab = (test: string, value: number, unit?: string) =>
        readings.push({ id: uid(), kind: 'lab', test, value, unit, takenAt: at(8, 0).toISOString(), via: 'manual' });
      const word = (test: string, qual: string) => readings.push({ id: uid(), kind: 'lab', test, qual, takenAt: at(8, 0).toISOString(), via: 'manual' });
      lab('hb', late ? 13.1 : 12.4, 'g/dL');
      lab('wbc', late ? 6.8 : 7.9, '×10³/µL');
      lab('plt', late ? 262 : 241, '×10³/µL');
      lab('tsh', late ? 2.4 : 4.6, 'mU/L');
      lab('creat', late ? 0.92 : 0.98, 'mg/dL');
      lab('egfr', late ? 88 : 84, 'mL/min/1.73m²');
      lab('alt', late ? 31 : 44, 'U/L');
      lab('vitd', late ? 31 : 19, 'ng/mL');
      word('u_protein', 'negative');
      word('u_glucose', 'negative');
    }
    // A thyroid recheck in between
    if (i === 40) readings.push({ id: uid(), kind: 'lab', test: 'tsh', value: 3.3, unit: 'mU/L', takenAt: at(8, 0).toISOString(), via: 'manual' });
    // Fasting glucose every 2 days, post-meal on others
    if (i % 2 === 0) readings.push({ id: uid(), kind: 'bloodSugar', takenAt: at(7, 0).toISOString(), mgdl: Math.round(98 + (r() - 0.5) * 16), context: 'fasting' });
    else readings.push({ id: uid(), kind: 'bloodSugar', takenAt: at(14, 0).toISOString(), mgdl: Math.round(132 + (r() - 0.5) * 30), context: 'afterMeal' });
    // Weekly weight
    if (i % 7 === 0) readings.push({ id: uid(), kind: 'weight', takenAt: at(7, 10).toISOString(), kg: Math.round((76 - i * 0.03 + (r() - 0.5)) * 10) / 10 });
  }

  const aml: Medication = {
    id: uid(),
    name: 'Amlodipine',
    color: '#6366f1',
    createdAt: start.toISOString(),
    notes: 'For blood pressure',
    regimens: [
      { id: uid(), effectiveFrom: new Date(+start + 8 * 3600000).toISOString(), dose: 5, unit: 'mg', frequency: 'OD', times: ['08:00'] },
      {
        id: uid(),
        effectiveFrom: new Date(+doseChange + 8 * 3600000).toISOString(),
        dose: 10,
        unit: 'mg',
        frequency: 'OD',
        times: ['08:00'],
        reason: 'BP still above target at review',
      },
    ],
  };
  const met: Medication = {
    id: uid(),
    name: 'Metformin',
    color: '#0ea5e9',
    createdAt: start.toISOString(),
    regimens: [
      { id: uid(), effectiveFrom: new Date(+addDays(today, -60) + 7 * 3600000).toISOString(), dose: 500, unit: 'mg', frequency: 'BID', times: ['08:00', '20:00'] },
      {
        id: uid(),
        effectiveFrom: new Date(+addDays(today, -20) + 7 * 3600000).toISOString(),
        dose: 500,
        unit: 'mg',
        frequency: 'TDS',
        times: ['08:00', '14:00', '20:00'],
        reason: 'Doctor changed BID → TDS',
      },
    ],
  };
  const para: Medication = {
    id: uid(),
    name: 'Paracetamol',
    color: '#f59e0b',
    createdAt: start.toISOString(),
    regimens: [{ id: uid(), effectiveFrom: start.toISOString(), dose: 500, unit: 'mg', frequency: 'PRN', times: [] }],
  };

  const logs: DoseLog[] = [];
  const now = new Date();
  for (const med of [aml, met]) {
    for (let i = 90; i >= 0; i--) {
      const day = addDays(today, -i);
      for (const s of slotsForDay(med, day, [])) {
        if (s.time > now) continue;
        if (i === 0 && +now - +s.time < 3600000) continue; // leave the latest due dose for the user
        const missed = r() < 0.08;
        const offset = Math.round((r() - 0.3) * 50);
        logs.push({
          id: uid(),
          medicationId: med.id,
          scheduledFor: s.time.toISOString(),
          status: missed ? 'missed' : 'taken',
          takenAt: missed ? undefined : new Date(+s.time + offset * 60000).toISOString(),
          dose: s.regimen.dose,
          unit: s.regimen.unit,
          recordedAt: s.time.toISOString(),
        });
      }
    }
  }
  logs.push({
    id: uid(),
    medicationId: para.id,
    status: 'taken',
    takenAt: addDays(now, -3).toISOString(),
    dose: 1000,
    unit: 'mg',
    note: 'Headache',
    recordedAt: addDays(now, -3).toISOString(),
  });

  return {
    profile: { ...base.profile, heightCm: base.profile.heightCm ?? 172 },
    readings,
    medications: [aml, met, para],
    doseLogs: logs,
  };
}
