// Daily totals for food, activity and sleep, used by the Food & activity page,
// goals, trend notes and Analysis.

import type { ActivityReading, MealReading, Reading, SleepReading } from './types';
import { addDays, localDateKey, startOfDay } from '../utils';

export const isActivity = (r: Reading): r is ActivityReading => r.kind === 'activity';
export const isMeal = (r: Reading): r is MealReading => r.kind === 'meal';
export const isSleep = (r: Reading): r is SleepReading => r.kind === 'sleep';

export type DailyMetric = 'steps' | 'activityMin' | 'kcalBurned' | 'sleep' | 'carbs' | 'kcalIn' | 'meals';

/**
 * One value per day for a daily measurement, as points at 12:00 local time.
 * Steps: the day's total (a 'steps' entry for a day counts, plus steps written on activities).
 * When a day has both a daily step total and step counts on single activities, the larger is used,
 * because a watch's daily total usually already includes the walk.
 */
export function dailySeries(readings: Reading[], metric: DailyMetric): { t: number; v: number; day: string }[] {
  const days = new Map<string, { total: number; daySteps?: number; actSteps: number; sleep: number; n: number }>();
  const get = (d: Date) => {
    const k = localDateKey(d);
    let x = days.get(k);
    if (!x) days.set(k, (x = { total: 0, actSteps: 0, sleep: 0, n: 0 }));
    return x;
  };
  for (const r of readings) {
    const d = new Date(r.takenAt);
    if (r.kind === 'activity') {
      const x = get(d);
      if (metric === 'steps' && r.steps != null) {
        if (r.activity === 'steps') x.daySteps = Math.max(x.daySteps ?? 0, r.steps);
        else x.actSteps += r.steps;
        x.n++;
      }
      if (metric === 'activityMin' && r.minutes && r.activity !== 'steps') {
        // WHO: a minute of vigorous activity counts as two minutes of moderate activity.
        x.total += r.minutes * (r.intensity === 'vigorous' ? 2 : 1);
        x.n++;
      }
      if (metric === 'kcalBurned' && r.kcal != null) {
        x.total += r.kcal;
        x.n++;
      }
    } else if (r.kind === 'meal') {
      const x = get(d);
      if (metric === 'carbs' && r.carbsG != null) {
        x.total += r.carbsG;
        x.n++;
      }
      if (metric === 'kcalIn' && r.kcal != null) {
        x.total += r.kcal;
        x.n++;
      }
      if (metric === 'meals') {
        x.total += 1;
        x.n++;
      }
    } else if (r.kind === 'sleep' && metric === 'sleep') {
      const x = get(d);
      x.sleep += r.hours;
      x.n++;
    }
  }
  const out: { t: number; v: number; day: string }[] = [];
  for (const [day, x] of days) {
    if (!x.n) continue;
    const [y, m, dd] = day.split('-').map(Number);
    const t = +new Date(y, m - 1, dd, 12);
    const v = metric === 'steps' ? Math.max(x.daySteps ?? 0, x.actSteps) : metric === 'sleep' ? x.sleep : x.total;
    out.push({ t, v, day });
  }
  return out.sort((a, b) => a.t - b.t);
}

/** Average per day over the last `days` days that have data (NaN when none). */
export function recentDailyAverage(readings: Reading[], metric: DailyMetric, days = 7, now = new Date()): number {
  const from = +startOfDay(addDays(now, -(days - 1)));
  const xs = dailySeries(readings, metric).filter((p) => p.t >= from && p.t <= +now + 86400000);
  return xs.length ? xs.reduce((a, b) => a + b.v, 0) / xs.length : NaN;
}

/** Moderate-equivalent activity minutes in the last 7 days (WHO recommends at least 150). */
export function weeklyActiveMinutes(readings: Reading[], now = new Date()): number {
  const from = +startOfDay(addDays(now, -6));
  return dailySeries(readings, 'activityMin')
    .filter((p) => p.t >= from && p.t <= +now + 86400000)
    .reduce((a, b) => a + b.v, 0);
}

export const WHO_ACTIVE_MIN_WEEK = 150;
