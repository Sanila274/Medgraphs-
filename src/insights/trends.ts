// Calm "worth a look" notes about patterns in recent readings.
// They use the same guideline thresholds as the rest of the app and are
// reference only: they never diagnose, and always suggest talking to a doctor.

import type { Reading, UserData } from '../store/types';
import { adherence } from '../store/medication';
import { recentDailyAverage } from '../store/lifestyle';
import { localDateKey } from '../utils';

const DAY = 86400000;

export interface TrendNote {
  /** Changes when new readings add to the pattern, so a dismissed note can come back. */
  key: string;
  rule: string;
  tone: 'urgent' | 'warn' | 'good' | 'info';
  /** i18n key, with {n}, {v} etc. */
  text: string;
  vars?: Record<string, string | number>;
  page: string;
}

const tm = (r: Reading) => +new Date(r.takenAt);
const within = <T extends Reading>(rs: T[], days: number, now: number) => rs.filter((r) => tm(r) >= now - days * DAY && tm(r) <= now + 60000);
const newest = (rs: Reading[]) => (rs.length ? localDateKey(new Date(Math.max(...rs.map(tm)))) : '');

export function trendNotes(u: UserData, now = new Date()): TrendNote[] {
  const n = +now;
  const out: TrendNote[] = [];
  const rs = [...u.readings].sort((a, b) => tm(a) - tm(b));
  const adult = u.profile.age >= 18;
  const add = (rule: string, tone: TrendNote['tone'], text: string, page: string, involved: Reading[], vars?: TrendNote['vars']) =>
    out.push({ key: `${rule}|${newest(involved)}`, rule, tone, text, page, vars });

  // Blood pressure
  const bp = rs.filter((r) => r.kind === 'bloodPressure');
  if (adult && bp.length) {
    const crisis = within(bp, 2, n).filter((r) => r.kind === 'bloodPressure' && (r.systolic >= 180 || r.diastolic >= 120));
    if (crisis.length) add('bpSevere', 'urgent', 'trend.bpSevere', 'bloodPressure', crisis);
    const last5 = within(bp, 14, n).slice(-5);
    const high = last5.filter((r) => r.kind === 'bloodPressure' && (r.systolic >= 140 || r.diastolic >= 90));
    const raised = last5.filter((r) => r.kind === 'bloodPressure' && (r.systolic >= 130 || r.diastolic >= 80));
    if (!crisis.length && high.length >= 3) add('bpHigh', 'warn', 'trend.bpHigh', 'bloodPressure', high, { n: high.length, of: last5.length });
    else if (!crisis.length && raised.length >= 3) add('bpRaised', 'info', 'trend.bpRaised', 'bloodPressure', raised, { n: raised.length, of: last5.length });
    // Improvement: this week's average systolic at least 5 mmHg below the week before.
    const wk = within(bp, 7, n);
    const prev = bp.filter((r) => tm(r) < n - 7 * DAY && tm(r) >= n - 14 * DAY);
    const avg = (xs: Reading[]) => xs.reduce((a, r) => a + (r.kind === 'bloodPressure' ? r.systolic : 0), 0) / xs.length;
    if (wk.length >= 3 && prev.length >= 3 && avg(prev) - avg(wk) >= 5) add('bpBetter', 'good', 'trend.bpBetter', 'bloodPressure', wk, { v: Math.round(avg(prev) - avg(wk)) });
  }

  // Blood sugar
  const bs = rs.filter((r) => r.kind === 'bloodSugar');
  const lows = within(bs, 7, n).filter((r) => r.kind === 'bloodSugar' && r.mgdl < 70);
  if (lows.length) add('bsLow', lows.some((r) => r.kind === 'bloodSugar' && r.mgdl < 54) ? 'urgent' : 'warn', 'trend.bsLow', 'bloodSugar', lows, { n: lows.length });
  const fastHigh = within(bs, 14, n).filter((r) => r.kind === 'bloodSugar' && r.context === 'fasting' && r.mgdl >= 126);
  if (fastHigh.length >= 2) add('bsFasting', 'warn', 'trend.bsFasting', 'bloodSugar', fastHigh, { n: fastHigh.length });
  const anyHigh = within(bs, 7, n).filter((r) => r.kind === 'bloodSugar' && r.mgdl >= 250);
  if (anyHigh.length >= 2) add('bsVeryHigh', 'warn', 'trend.bsVeryHigh', 'bloodSugar', anyHigh, { n: anyHigh.length });

  // Weight: 2 kg or more in a week (fast gain can mean fluid build-up in heart or kidney conditions).
  const wt = within(
    rs.filter((r) => r.kind === 'weight'),
    7,
    n,
  );
  if (wt.length >= 2 && wt[0].kind === 'weight' && wt.at(-1)!.kind === 'weight') {
    const d = (wt.at(-1) as { kg: number }).kg - (wt[0] as { kg: number }).kg;
    if (Math.abs(d) >= 2) add(d > 0 ? 'weightUp' : 'weightDown', 'info', d > 0 ? 'trend.weightUp' : 'trend.weightDown', 'weight', wt, { v: Math.abs(Math.round(d * 10) / 10) });
  }

  // Oxygen
  const lowO2 = within(
    rs.filter((r) => r.kind === 'spo2'),
    7,
    n,
  ).filter((r) => r.kind === 'spo2' && r.percent < 94);
  if (lowO2.length >= 2) add('spo2Low', lowO2.some((r) => r.kind === 'spo2' && r.percent < 90) ? 'urgent' : 'warn', 'trend.spo2Low', 'spo2', lowO2, { n: lowO2.length });

  // Fever on 2 or more days within 3 days
  const fever = within(
    rs.filter((r) => r.kind === 'temperature'),
    3,
    n,
  ).filter((r) => r.kind === 'temperature' && r.celsius >= 38);
  if (new Set(fever.map((r) => localDateKey(new Date(r.takenAt)))).size >= 2) add('fever', 'warn', 'trend.fever', 'temperature', fever);

  // Fast resting heart rate
  if (adult) {
    const fast = within(
      rs.filter((r) => r.kind === 'heartRate'),
      7,
      n,
    ).filter((r) => r.kind === 'heartRate' && r.bpm > 100);
    if (fast.length >= 3) add('hrHigh', 'info', 'trend.hrHigh', 'heartRate', fast, { n: fast.length });
  }

  // Missed doses
  const active = u.medications.filter((m) => !m.stoppedAt);
  if (active.length) {
    const adh = adherence(active, u.doseLogs, 7, now);
    const sched = adh.reduce((a, d) => a + d.scheduled, 0);
    const missed = adh.reduce((a, d) => a + d.missed, 0);
    if (sched >= 5 && missed / sched >= 0.2) out.push({ key: `adherence|${localDateKey(now)}`, rule: 'adherence', tone: 'info', text: 'trend.adherence', page: 'medications', vars: { n: missed, of: sched } });
  }

  // Steps up week on week
  const thisWk = recentDailyAverage(u.readings, 'steps', 7, now);
  const lastWk = recentDailyAverage(u.readings, 'steps', 7, new Date(n - 7 * DAY));
  if (Number.isFinite(thisWk) && Number.isFinite(lastWk) && lastWk > 0 && thisWk >= lastWk * 1.2 && thisWk - lastWk >= 500)
    out.push({ key: `stepsUp|${localDateKey(now)}`, rule: 'stepsUp', tone: 'good', text: 'trend.stepsUp', page: 'lifestyle', vars: { v: Math.round(((thisWk - lastWk) / lastWk) * 100) } });

  const order = { urgent: 0, warn: 1, info: 2, good: 3 };
  return out.sort((a, b) => order[a.tone] - order[b.tone]);
}
