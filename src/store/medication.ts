import type { DoseLog, Frequency, Medication, Regimen } from './types';
import { addDays, startOfDay } from '../utils';

export const FREQUENCIES: Frequency[] = ['OD', 'BID', 'TDS', 'QID', 'Q12H', 'Q8H', 'QHS', 'WEEKLY', 'PRN'];

export const DEFAULT_TIMES: Record<Frequency, string[]> = {
  OD: ['08:00'],
  BID: ['08:00', '20:00'],
  TDS: ['08:00', '14:00', '20:00'],
  QID: ['08:00', '12:00', '16:00', '20:00'],
  Q12H: ['08:00', '20:00'],
  Q8H: ['06:00', '14:00', '22:00'],
  QHS: ['22:00'],
  WEEKLY: ['08:00'],
  PRN: [],
};

export const MED_COLORS = ['#6366f1', '#0ea5e9', '#14b8a6', '#f59e0b', '#ec4899', '#8b5cf6', '#ef4444', '#22c55e', '#f97316', '#06b6d4'];

export function sortedRegimens(med: Medication): Regimen[] {
  return [...med.regimens].sort((a, b) => +new Date(a.effectiveFrom) - +new Date(b.effectiveFrom));
}

/** The regimen in effect at a moment, or undefined if before the first one or after the medication was stopped. */
export function regimenAt(med: Medication, when: Date): Regimen | undefined {
  if (med.stoppedAt && when >= new Date(med.stoppedAt)) return undefined;
  let current: Regimen | undefined;
  for (const r of sortedRegimens(med)) {
    if (new Date(r.effectiveFrom) <= when) current = r;
    else break;
  }
  return current;
}

export const currentRegimen = (med: Medication) => regimenAt(med, new Date()) ?? sortedRegimens(med).at(-1);

export interface Slot {
  medication: Medication;
  regimen: Regimen;
  time: Date;
  log?: DoseLog;
}

function atTime(day: Date, hhmm: string): Date {
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m, 0, 0);
}

/** Scheduled dose slots for one medication on a calendar day (device local time). */
export function slotsForDay(med: Medication, day: Date, logs: DoseLog[]): Slot[] {
  const d0 = startOfDay(day);
  const slots: Slot[] = [];
  const seen = new Set<number>();
  for (const r of med.regimens) {
    if (r.frequency === 'PRN') continue;
    if (r.frequency === 'WEEKLY' && new Date(r.effectiveFrom).getDay() !== d0.getDay()) continue;
    for (const t of r.times) {
      const time = atTime(d0, t);
      if (seen.has(+time)) continue;
      // This slot belongs to regimen r only if r is the regimen in effect at that time.
      if (regimenAt(med, time)?.id !== r.id) continue;
      seen.add(+time);
      const log = logs.find((l) => l.medicationId === med.id && l.scheduledFor && +new Date(l.scheduledFor) === +time);
      slots.push({ medication: med, regimen: r, time, log });
    }
  }
  return slots.sort((a, b) => +a.time - +b.time);
}

export function slotsForDayAll(meds: Medication[], day: Date, logs: DoseLog[]): Slot[] {
  return meds.flatMap((m) => slotsForDay(m, day, logs)).sort((a, b) => +a.time - +b.time);
}

export interface AdherenceDay {
  date: Date;
  scheduled: number;
  taken: number;
  missed: number;
  unrecorded: number;
  pct: number | null;
}

/** Daily adherence over the last `days` days, counting only slots that are already due. */
export function adherence(meds: Medication[], logs: DoseLog[], days: number, now = new Date()): AdherenceDay[] {
  const out: AdherenceDay[] = [];
  const today = startOfDay(now);
  for (let i = days - 1; i >= 0; i--) {
    const day = addDays(today, -i);
    const slots = slotsForDayAll(meds, day, logs).filter((s) => s.time <= now);
    const taken = slots.filter((s) => s.log?.status === 'taken').length;
    const missed = slots.filter((s) => s.log?.status === 'missed').length;
    out.push({
      date: day,
      scheduled: slots.length,
      taken,
      missed,
      unrecorded: slots.length - taken - missed,
      pct: slots.length ? Math.round((taken / slots.length) * 100) : null,
    });
  }
  return out;
}

/** Total daily dose of a regimen (dose × doses per day; weekly spread over 7 days). */
export function dailyDose(r: Regimen): number {
  if (r.frequency === 'PRN') return 0;
  if (r.frequency === 'WEEKLY') return r.dose / 7;
  return r.dose * r.times.length;
}

/** Minutes between scheduled and actual time (positive = late). */
export function minutesLate(log: DoseLog): number | null {
  if (!log.scheduledFor || !log.takenAt) return null;
  return Math.round((+new Date(log.takenAt) - +new Date(log.scheduledFor)) / 60000);
}

/** Every scheduled slot of a medication from `from` up to and including `to` (exact times, not whole days). */
export function slotsBetween(med: Medication, from: Date, to: Date, logs: DoseLog[]): Slot[] {
  const out: Slot[] = [];
  if (+to < +from) return out;
  for (let d = startOfDay(from); +d <= +to; d = addDays(d, 1)) {
    for (const s of slotsForDay(med, d, logs)) if (+s.time >= +from && +s.time <= +to) out.push(s);
  }
  return out;
}
