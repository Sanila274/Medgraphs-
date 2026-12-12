import { dailySeries } from '../store/lifestyle';
import type { BloodSugarReading, GlucoseContext, Medication, Regimen, UserData } from '../store/types';
import { dailyDose, regimenAt, slotsForDay, sortedRegimens } from '../store/medication';
import { addDays, bmiFrom, kgTo, mgdlTo, startOfDay, tempTo } from '../utils';
import type { GlucoseUnit, WeightUnit } from '../store/types';
import { LAB_BY_ID, QUAL_OPTIONS, fromCanonical, labUnits, type LabTest } from '../reference/labs';
import { pearson, summarize, welch, type Comparison, type Correlation, type Summary } from './stats';

export type BaseMetric =
  | 'sys'
  | 'dia'
  | 'hr'
  | 'pulse'
  | 'spo2'
  | 'temp'
  | 'bs'
  | 'weight'
  | 'bmi'
  | 'mood'
  | 'severity'
  | 'symptomCount'
  | LifeMetric;
/** Daily totals from Food & activity (one point per day). */
export type LifeMetric = 'steps' | 'activityMin' | 'kcalBurned' | 'sleep' | 'carbs' | 'kcalIn';
export const LIFE_METRICS: LifeMetric[] = ['steps', 'activityMin', 'kcalBurned', 'sleep', 'carbs', 'kcalIn'];
/**
 * Any catalog lab test can be analysed too, as `lab:<test id>`, and any symptom as
 * `sym:<symptom>` (1 when it was recorded in a symptoms & mood entry, 0 when not).
 */
export type MetricKey = BaseMetric | `lab:${string}` | `sym:${string}`;
export const METRICS: BaseMetric[] = ['sys', 'dia', 'hr', 'pulse', 'spo2', 'temp', 'bs', 'weight', 'bmi', 'mood', 'severity', 'symptomCount', ...LIFE_METRICS];

export const isSymMetric = (k: MetricKey): k is `sym:${string}` => k.startsWith('sym:');

/**
 * Word answers become an ordered score so they can be plotted:
 * negative 0, equivocal 0.5, positive 1; dipstick negative 0, trace 1, 1+ 2 …
 * Colour has no order, so it cannot be plotted.
 */
export function qualScore(test: LabTest, v: string): number | undefined {
  if (!test.qual || test.qual === 'colour') return undefined;
  if (test.qual === 'posneg') return { negative: 0, equivocal: 0.5, positive: 1 }[v];
  const i = QUAL_OPTIONS[test.qual].indexOf(v);
  return i < 0 ? undefined : i;
}
/** Can this lab test be drawn as a line? */
export const labPlottable = (test: LabTest) => !test.route && test.qual !== 'colour';

export interface MetricPoint {
  t: number;
  v: number;
}

export interface MetricOptions {
  bsContext: GlucoseContext | 'all';
  weightUnit: WeightUnit;
  glucoseUnit: GlucoseUnit;
  tempUnit?: 'c' | 'f';
  /** Preferred unit per lab test. */
  labUnits?: Record<string, string>;
}

export const isLabMetric = (k: MetricKey): k is `lab:${string}` => k.startsWith('lab:');
export const labMetricTest = (k: MetricKey) => (isLabMetric(k) ? LAB_BY_ID[k.slice(4)] : undefined);
export const labMetricUnit = (k: MetricKey, o: MetricOptions) => {
  const test = labMetricTest(k);
  if (!test) return '';
  const u = o.labUnits?.[test.id];
  return u && labUnits(test).includes(u) ? u : test.unit;
};

export function metricUnit(key: MetricKey, o: MetricOptions): string {
  if (isSymMetric(key)) return '0/1';
  if (isLabMetric(key)) {
    const test = labMetricTest(key);
    return test?.qual ? 'score' : test?.titer ? 'titre' : labMetricUnit(key, o);
  }
  switch (key as BaseMetric) {
    case 'sys':
    case 'dia':
      return 'mmHg';
    case 'hr':
    case 'pulse':
      return 'bpm';
    case 'bs':
      return o.glucoseUnit === 'mgdl' ? 'mg/dL' : 'mmol/L';
    case 'weight':
      return o.weightUnit;
    case 'spo2':
      return '%';
    case 'temp':
      return o.tempUnit === 'f' ? '°F' : '°C';
    case 'mood':
      return '1–5';
    case 'severity':
      return '0–10';
    case 'symptomCount':
      return 'n';
    case 'bmi':
      return 'kg/m²';
    case 'steps':
      return 'steps';
    case 'activityMin':
      return 'min';
    case 'kcalBurned':
    case 'kcalIn':
      return 'kcal';
    case 'sleep':
      return 'h';
    case 'carbs':
      return 'g';
  }
}

export function metricSeries(user: UserData, key: MetricKey, o: MetricOptions): MetricPoint[] {
  if ((LIFE_METRICS as string[]).includes(key)) return dailySeries(user.readings, key as LifeMetric).map((p) => ({ t: p.t, v: p.v }));
  const out: MetricPoint[] = [];
  const lab = labMetricTest(key);
  const lu = labMetricUnit(key, o);
  const sym = isSymMetric(key) ? key.slice(4) : undefined;
  for (const r of user.readings) {
    const t = +new Date(r.takenAt);
    if (lab) {
      if (r.kind !== 'lab' || r.test !== lab.id) continue;
      if (lab.qual) {
        const v = r.qual != null ? qualScore(lab, r.qual) : undefined;
        if (v != null) out.push({ t, v });
      } else if (r.value != null) out.push({ t, v: lab.titer ? r.value : fromCanonical(lab, r.value, lu) });
      continue;
    }
    if (sym) {
      if (r.kind === 'mood') out.push({ t, v: r.symptoms.includes(sym) ? 1 : 0 });
      continue;
    }
    if (r.kind === 'bloodPressure' && key === 'sys') out.push({ t, v: r.systolic });
    else if (r.kind === 'bloodPressure' && key === 'dia') out.push({ t, v: r.diastolic });
    else if (r.kind === 'heartRate' && key === 'hr') out.push({ t, v: r.bpm });
    else if (r.kind === 'pulse' && key === 'pulse') out.push({ t, v: r.bpm });
    else if (r.kind === 'spo2' && key === 'spo2') out.push({ t, v: r.percent });
    else if (r.kind === 'temperature' && key === 'temp') out.push({ t, v: tempTo(r.celsius, o.tempUnit ?? 'c') });
    else if (r.kind === 'mood' && key === 'mood') out.push({ t, v: r.mood });
    else if (r.kind === 'mood' && key === 'severity' && r.severity != null) out.push({ t, v: r.severity });
    else if (r.kind === 'mood' && key === 'symptomCount') out.push({ t, v: r.symptoms.length });
    else if (r.kind === 'bloodSugar' && key === 'bs' && (o.bsContext === 'all' || (r as BloodSugarReading).context === o.bsContext))
      out.push({ t, v: mgdlTo(r.mgdl, o.glucoseUnit) });
    else if (r.kind === 'weight' && key === 'weight') out.push({ t, v: kgTo(r.kg, o.weightUnit) });
    else if (r.kind === 'weight' && key === 'bmi' && user.profile.heightCm) out.push({ t, v: bmiFrom(r.kg, user.profile.heightCm) });
  }
  return out.sort((a, b) => a.t - b.t);
}

export type PeriodKind = 'before' | 'regimen' | 'after';

export interface Period {
  kind: PeriodKind;
  regimen?: Regimen;
  start: number;
  end: number;
  values: number[];
  summary: Summary | null;
  adherencePct: number | null;
}

export interface PeriodComparison {
  from: number;
  to: number;
  cmp: Comparison | null;
}

export interface DrugMetricReport {
  medication: Medication;
  metric: MetricKey;
  periods: Period[];
  comparisons: PeriodComparison[];
  doseCorrelation: Correlation | null;
}

export interface ReportOptions extends MetricOptions {
  from: number;
  to: number;
  /** Readings in the first N days after a dose starts or changes are left out. */
  washoutDays: number;
}

function adherenceBetween(med: Medication, user: UserData, start: number, end: number): number | null {
  const now = Date.now();
  let total = 0;
  let taken = 0;
  for (let d = startOfDay(new Date(start)); +d <= end; d = addDays(d, 1)) {
    for (const s of slotsForDay(med, d, user.doseLogs)) {
      const t = +s.time;
      if (t < start || t >= end || t > now) continue;
      total++;
      if (s.log?.status === 'taken') taken++;
    }
  }
  return total ? Math.round((taken / total) * 100) : null;
}

export function buildDrugMetricReport(user: UserData, med: Medication, metric: MetricKey, o: ReportOptions): DrugMetricReport {
  const regs = sortedRegimens(med);
  const series = metricSeries(user, metric, o).filter((p) => p.t >= o.from && p.t <= o.to);
  const stop = med.stoppedAt ? +new Date(med.stoppedAt) : Infinity;
  const bounds: { kind: PeriodKind; regimen?: Regimen; start: number; end: number }[] = [];
  const first = +new Date(regs[0].effectiveFrom);
  if (first > o.from) bounds.push({ kind: 'before', start: o.from, end: Math.min(first, o.to) });
  regs.forEach((r, i) => {
    const s = +new Date(r.effectiveFrom);
    const e = Math.min(i + 1 < regs.length ? +new Date(regs[i + 1].effectiveFrom) : Infinity, stop, o.to);
    if (e > o.from && s < o.to && e > s) bounds.push({ kind: 'regimen', regimen: r, start: Math.max(s, o.from), end: e });
  });
  if (stop < o.to) bounds.push({ kind: 'after', start: Math.max(stop, o.from), end: o.to });

  const washMs = o.washoutDays * 86400000;
  const periods: Period[] = bounds.map((b) => {
    // Washout applies from the real start of a dose period (not the clipped window start).
    const realStart = b.kind === 'regimen' ? +new Date(b.regimen!.effectiveFrom) : b.kind === 'after' ? stop : -Infinity;
    const values = series
      .filter((p) => p.t >= b.start && p.t < b.end + (b.end === o.to ? 1 : 0) && (b.kind === 'before' || p.t >= realStart + washMs))
      .map((p) => p.v);
    return {
      ...b,
      values,
      summary: summarize(values),
      adherencePct: b.kind === 'regimen' && b.regimen!.frequency !== 'PRN' ? adherenceBetween(med, user, b.start, b.end) : null,
    };
  });

  const comparisons: PeriodComparison[] = [];
  for (let i = 1; i < periods.length; i++) comparisons.push({ from: i - 1, to: i, cmp: welch(periods[i - 1].values, periods[i].values) });

  // Dose–response: daily dose in effect at each reading vs the reading.
  const xs: number[] = [];
  const ys: number[] = [];
  for (const p of series) {
    const r = regimenAt(med, new Date(p.t));
    xs.push(r ? dailyDose(r) : 0);
    ys.push(p.v);
  }
  return { medication: med, metric, periods, comparisons, doseCorrelation: pearson(xs, ys) };
}

export function buildReport(user: UserData, medIds: string[], metrics: MetricKey[], o: ReportOptions): DrugMetricReport[] {
  const meds = user.medications.filter((m) => medIds.includes(m.id));
  return meds.flatMap((m) => metrics.map((k) => buildDrugMetricReport(user, m, k, o)));
}

/** Summary of one measurement over the chosen period. */
export function metricSummaries(user: UserData, metrics: MetricKey[], o: ReportOptions): { metric: MetricKey; summary: Summary | null }[] {
  return metrics.map((metric) => ({
    metric,
    summary: summarize(metricSeries(user, metric, o).filter((p) => p.t >= o.from && p.t <= o.to).map((p) => p.v)),
  }));
}

export interface PairCorrelation {
  a: MetricKey;
  b: MetricKey;
  /** Days with readings of both. */
  days: number;
  corr: Correlation | null;
}

/** Daily average of a series, keyed by local calendar day. */
function dailyMeans(points: MetricPoint[]): Map<number, number> {
  const acc = new Map<number, number[]>();
  for (const p of points) {
    const d = +startOfDay(new Date(p.t));
    const l = acc.get(d) ?? [];
    l.push(p.v);
    acc.set(d, l);
  }
  return new Map([...acc].map(([d, l]) => [d, l.reduce((x, y) => x + y, 0) / l.length]));
}

/**
 * Every pair of chosen measurements: readings averaged per day, days that have both are
 * paired, and a Pearson correlation is computed.
 */
export function pairCorrelations(user: UserData, metrics: MetricKey[], o: ReportOptions): PairCorrelation[] {
  const daily = new Map(metrics.map((k) => [k, dailyMeans(metricSeries(user, k, o).filter((p) => p.t >= o.from && p.t <= o.to))]));
  const out: PairCorrelation[] = [];
  for (let i = 0; i < metrics.length; i++)
    for (let j = i + 1; j < metrics.length; j++) {
      const A = daily.get(metrics[i])!;
      const B = daily.get(metrics[j])!;
      const xs: number[] = [];
      const ys: number[] = [];
      for (const [d, v] of A) if (B.has(d)) (xs.push(v), ys.push(B.get(d)!));
      out.push({ a: metrics[i], b: metrics[j], days: xs.length, corr: pearson(xs, ys) });
    }
  return out;
}
