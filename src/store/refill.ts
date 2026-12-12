// Medicine supply: how much is left and when it will run out.
// Uses the schedule (a due dose counts as used unless it was marked missed),
// plus any extra doses logged as taken, from the moment the stock was counted.

import type { DoseLog, DoseUnit, Medication, Regimen } from './types';
import { currentRegimen, slotsBetween } from './medication';

/** Units that are counted one by one (so a dose of 2 tablets uses 2). */
export const COUNTED_UNITS: DoseUnit[] = ['tablet', 'capsule', 'puff', 'drop', 'mL', 'units'];

/** Units of stock one dose of this regimen uses. */
export function unitsPerDose(r: Regimen | undefined, perDose: number): number {
  return r && COUNTED_UNITS.includes(r.unit) ? r.dose : perDose;
}

export interface Supply {
  remaining: number;
  /** Units used a day at the current schedule (0 for as-needed). */
  perDay: number;
  /** Days until it runs out, or null for as-needed medicines. */
  daysLeft: number | null;
  runOut: Date | null;
  low: boolean;
}

export function supply(med: Medication, logs: DoseLog[], now = new Date()): Supply | null {
  const s = med.stock;
  if (!s) return null;
  const asOf = new Date(s.asOf);
  let used = 0;
  for (const slot of slotsBetween(med, asOf, now, logs)) {
    if (slot.log?.status === 'missed') continue;
    used += slot.log?.dose != null && slot.log.unit && COUNTED_UNITS.includes(slot.log.unit) ? slot.log.dose : unitsPerDose(slot.regimen, s.perDose);
  }
  for (const l of logs) {
    if (l.medicationId !== med.id || l.scheduledFor || l.status !== 'taken' || !l.takenAt) continue;
    const at = +new Date(l.takenAt);
    if (at < +asOf || at > +now) continue;
    used += l.dose != null && l.unit && COUNTED_UNITS.includes(l.unit) ? l.dose : s.perDose;
  }
  const remaining = Math.max(0, s.count - used);
  const r = currentRegimen(med);
  const perDose = unitsPerDose(r, s.perDose);
  const perDay = !r || r.frequency === 'PRN' || med.stoppedAt ? 0 : r.frequency === 'WEEKLY' ? perDose / 7 : perDose * r.times.length;
  const daysLeft = perDay > 0 ? Math.floor(remaining / perDay) : null;
  const runOut = daysLeft != null ? new Date(+now + (remaining / perDay) * 86400000) : null;
  return { remaining, perDay, daysLeft, runOut, low: daysLeft != null ? daysLeft <= s.warnDays : remaining <= 0 };
}
