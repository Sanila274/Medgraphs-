// Reads files exported from Apple Health, Google Fit (Google Takeout) and
// Samsung Health, and turns them into MedAnalytics readings. Everything runs on
// the device; the files are never uploaded. Nothing is saved until the person
// reviews the result and taps Import.

import type { ActivityType, NewReading, Reading } from '../store/types';
import { MGDL_PER_MMOL, KG_PER_LB } from '../utils';
import { entryStream, entryText, isZip, listZip } from './zip';

export type HealthSource = 'Apple Health' | 'Google Fit' | 'Samsung Health';
export type HrMode = 'daily' | 'all';

export interface ImportOptions {
  /** Only readings on or after this time (ms). */
  since: number;
  hrMode: HrMode;
  onProgress?: (fraction: number) => void;
}

export interface ImportResult {
  source: HealthSource | null;
  readings: NewReading[];
  /** Latest height found (cm), if any. */
  heightCm?: number;
  /** File names that were not understood. */
  skipped: string[];
}

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

const noon = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, 12).toISOString();
};
/** "2024-01-15 08:30:00 +0530" (Apple) → ISO. */
export function appleDate(s: string): string {
  const m = s.match(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}) ([+-])(\d{2})(\d{2})$/);
  return m ? new Date(`${m[1]}T${m[2]}${m[3]}${m[4]}:${m[5]}`).toISOString() : new Date(s).toISOString();
}
const round1 = (x: number) => Math.round(x * 10) / 10;

class DayMax {
  /** day → source → total */
  private m = new Map<string, Map<string, number>>();
  add(day: string, src: string, v: number) {
    let d = this.m.get(day);
    if (!d) this.m.set(day, (d = new Map()));
    d.set(src, (d.get(src) ?? 0) + v);
  }
  /** The biggest single source per day (iPhone and Watch both count the same steps). */
  entries(): [string, number][] {
    return [...this.m].map(([day, s]) => [day, Math.max(...s.values())]);
  }
}

class DayAvg {
  private m = new Map<string, [number, number]>();
  add(day: string, v: number) {
    const x = this.m.get(day) ?? [0, 0];
    this.m.set(day, [x[0] + v, x[1] + 1]);
  }
  entries(): [string, number][] {
    return [...this.m].map(([d, [s, n]]) => [d, s / n]);
  }
}

/** Splits one CSV line (handles quotes). */
export function csvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') (cur += '"'), i++;
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ',') out.push(cur), (cur = '');
    else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

async function readLines(stream: ReadableStream<Uint8Array>, onLine: (l: string) => void, total?: number, onProgress?: (n: number) => void) {
  const reader = stream.pipeThrough(new TextDecoderStream() as unknown as TransformStream<Uint8Array, string>).getReader();
  let buf = '';
  let seen = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    seen += value.length;
    buf += value;
    let i: number;
    while ((i = buf.indexOf('\n')) >= 0) {
      onLine(buf.slice(0, i).replace(/\r$/, ''));
      buf = buf.slice(i + 1);
    }
    if (total && onProgress) onProgress(Math.min(1, seen / total));
  }
  if (buf) onLine(buf);
}

// ---------------------------------------------------------------------------
// Apple Health (export.zip → apple_health_export/export.xml)
// ---------------------------------------------------------------------------

const WORKOUT: Record<string, ActivityType> = {
  Walking: 'walk',
  Hiking: 'walk',
  Running: 'run',
  Cycling: 'cycle',
  Swimming: 'swim',
  TraditionalStrengthTraining: 'gym',
  FunctionalStrengthTraining: 'gym',
  HighIntensityIntervalTraining: 'gym',
  CrossTraining: 'gym',
  Elliptical: 'gym',
  Rowing: 'gym',
  StairClimbing: 'gym',
  Yoga: 'yoga',
  Pilates: 'yoga',
  Flexibility: 'yoga',
  MindAndBody: 'yoga',
  Dance: 'dance',
  SocialDance: 'dance',
  CardioDance: 'dance',
  Soccer: 'sport',
  Basketball: 'sport',
  Tennis: 'sport',
  Badminton: 'sport',
  Cricket: 'sport',
  Volleyball: 'sport',
  TableTennis: 'sport',
  Golf: 'sport',
  Boxing: 'sport',
  MartialArts: 'sport',
  Cooldown: 'other',
};
const WANT = /HKQuantityTypeIdentifier(BodyMass|Height|HeartRate|RestingHeartRate|BloodPressureSystolic|BloodPressureDiastolic|BloodGlucose|OxygenSaturation|BodyTemperature|StepCount|AppleExerciseTime|ActiveEnergyBurned)"|HKCategoryTypeIdentifierSleepAnalysis"/;

export class AppleParser {
  readings: NewReading[] = [];
  heightCm?: number;
  private heightAt = 0;
  private since: number;
  private hrMode: HrMode;
  private bp = new Map<string, { s?: number; d?: number }>();
  private steps = new DayMax();
  private exMin = new DayMax();
  private kcal = new DayMax();
  private sleep = new DayMax();
  private inBed = new DayMax();
  private hrAvg = new DayAvg();
  private resting = new Map<string, number>();
  private workoutDays = new Set<string>();
  private carry = '';

  constructor(o: ImportOptions) {
    this.since = o.since;
    this.hrMode = o.hrMode;
  }

  /** Feed the XML text in pieces of any size. */
  push(chunk: string) {
    const text = this.carry + chunk;
    const re = /<(Record|Workout)\s([^>]*?)\/?>/g;
    let m: RegExpExecArray | null;
    let end = 0;
    while ((m = re.exec(text))) {
      end = re.lastIndex;
      if (m[1] === 'Record' && !WANT.test(m[2])) continue;
      const a: Record<string, string> = {};
      for (const x of m[2].matchAll(/(\w+)="([^"]*)"/g)) a[x[1]] = x[2];
      if (m[1] === 'Workout') this.workout(a);
      else this.record(a);
    }
    // Keep an unfinished tag for the next piece.
    const lt = text.lastIndexOf('<');
    this.carry = lt >= end ? text.slice(lt) : '';
    if (this.carry.length > 100000) this.carry = '';
  }

  private record(a: Record<string, string>) {
    const type = a.type.replace(/^HK(Quantity|Category)TypeIdentifier/, '');
    const start = appleDate(a.startDate);
    const t = +new Date(start);
    if (type === 'Height') {
      const v = Number(a.value);
      const cm = a.unit === 'cm' ? v : a.unit === 'm' ? v * 100 : a.unit === 'in' ? v * 2.54 : a.unit === 'ft' ? v * 30.48 : NaN;
      if (cm > 50 && cm < 260 && t >= this.heightAt) (this.heightCm = round1(cm)), (this.heightAt = t);
      return;
    }
    if (t < this.since) return;
    const day = a.startDate.slice(0, 10);
    const src = a.sourceName ?? '';
    const v = Number(a.value);
    switch (type) {
      case 'BodyMass': {
        const kg = a.unit === 'lb' ? v * KG_PER_LB : a.unit === 'g' ? v / 1000 : v;
        if (kg > 1 && kg < 400) this.readings.push({ kind: 'weight', kg: Math.round(kg * 100) / 100, takenAt: start, src: 'Apple Health' });
        break;
      }
      case 'HeartRate':
        if (v > 20 && v < 250) {
          if (this.hrMode === 'all') this.readings.push({ kind: 'heartRate', bpm: Math.round(v), takenAt: start, src: 'Apple Health' });
          else this.hrAvg.add(day, v);
        }
        break;
      case 'RestingHeartRate':
        if (v > 20 && v < 200) this.resting.set(day, v);
        break;
      case 'BloodPressureSystolic':
      case 'BloodPressureDiastolic': {
        const x = this.bp.get(start) ?? {};
        if (type.endsWith('Systolic')) x.s = v;
        else x.d = v;
        this.bp.set(start, x);
        break;
      }
      case 'BloodGlucose': {
        const mgdl = /mmol/i.test(a.unit) ? v * MGDL_PER_MMOL : v;
        if (mgdl > 10 && mgdl < 1000) this.readings.push({ kind: 'bloodSugar', mgdl: round1(mgdl), context: 'random', takenAt: start, src: 'Apple Health' });
        break;
      }
      case 'OxygenSaturation': {
        const pct = v <= 1 ? v * 100 : v;
        if (pct > 50 && pct <= 100) this.readings.push({ kind: 'spo2', percent: Math.round(pct), takenAt: start, src: 'Apple Health' });
        break;
      }
      case 'BodyTemperature': {
        const c = a.unit === 'degF' ? ((v - 32) * 5) / 9 : v;
        if (c > 30 && c < 45) this.readings.push({ kind: 'temperature', celsius: Math.round(c * 100) / 100, takenAt: start, src: 'Apple Health' });
        break;
      }
      case 'StepCount':
        this.steps.add(day, src, v);
        break;
      case 'AppleExerciseTime':
        this.exMin.add(day, src, v);
        break;
      case 'ActiveEnergyBurned':
        this.kcal.add(day, src, a.unit === 'kJ' ? v / 4.184 : v);
        break;
      case 'SleepAnalysis': {
        const hours = (+new Date(appleDate(a.endDate)) - t) / 3600000;
        if (!(hours > 0 && hours < 24)) break;
        const wake = a.endDate.slice(0, 10);
        if (/Asleep/.test(a.value)) this.sleep.add(wake, src, hours);
        else if (/InBed/.test(a.value)) this.inBed.add(wake, src, hours);
        break;
      }
    }
  }

  private workout(a: Record<string, string>) {
    const start = appleDate(a.startDate);
    if (+new Date(start) < this.since) return;
    const kind = (a.workoutActivityType ?? '').replace('HKWorkoutActivityType', '');
    let min = Number(a.duration);
    if (a.durationUnit === 'h' || a.durationUnit === 'hr') min *= 60;
    if (a.durationUnit === 's') min /= 60;
    if (!(min > 0)) min = (+new Date(appleDate(a.endDate)) - +new Date(start)) / 60000;
    const km = a.totalDistanceUnit === 'mi' ? Number(a.totalDistance) * 1.609344 : a.totalDistanceUnit === 'm' ? Number(a.totalDistance) / 1000 : Number(a.totalDistance);
    const activity = WORKOUT[kind] ?? 'other';
    this.workoutDays.add(a.startDate.slice(0, 10));
    this.readings.push({
      kind: 'activity',
      activity,
      minutes: Math.round(min),
      intensity: activity === 'walk' || activity === 'yoga' ? 'moderate' : activity === 'run' ? 'vigorous' : 'moderate',
      distanceKm: km > 0 ? round1(km) : undefined,
      kcal: Number(a.totalEnergyBurned) > 0 ? Math.round(Number(a.totalEnergyBurned)) : undefined,
      takenAt: start,
      note: activity === 'other' && kind ? kind.replace(/([a-z])([A-Z])/g, '$1 $2') : undefined,
      src: 'Apple Health',
    });
  }

  finish(): NewReading[] {
    for (const [start, x] of this.bp) if (x.s && x.d && x.s > x.d) this.readings.push({ kind: 'bloodPressure', systolic: Math.round(x.s), diastolic: Math.round(x.d), takenAt: start, src: 'Apple Health' });
    if (this.hrMode === 'daily') {
      const days = new Map(this.hrAvg.entries());
      for (const [d, v] of this.resting) days.set(d, v);
      for (const [d, v] of days) this.readings.push({ kind: 'heartRate', bpm: Math.round(v), takenAt: noon(d), note: this.resting.has(d) ? 'Resting heart rate' : 'Daily average', src: 'Apple Health' });
    }
    const kcal = new Map(this.kcal.entries());
    for (const [d, v] of this.steps.entries())
      if (+new Date(noon(d)) >= this.since) this.readings.push({ kind: 'activity', activity: 'steps', steps: Math.round(v), kcal: kcal.has(d) ? Math.round(kcal.get(d)!) : undefined, takenAt: noon(d), src: 'Apple Health' });
    for (const [d, v] of this.exMin.entries())
      if (!this.workoutDays.has(d) && v >= 1) this.readings.push({ kind: 'activity', activity: 'other', minutes: Math.round(v), intensity: 'moderate', takenAt: noon(d), note: 'Exercise minutes', src: 'Apple Health' });
    const asleep = new Map(this.sleep.entries());
    for (const [d, v] of this.inBed.entries()) if (!asleep.has(d)) asleep.set(d, v);
    for (const [d, v] of asleep) {
      const wake = new Date(noon(d));
      wake.setHours(7, 0, 0, 0);
      if (+wake >= this.since) this.readings.push({ kind: 'sleep', hours: Math.round(v * 100) / 100, takenAt: wake.toISOString(), src: 'Apple Health' });
    }
    return this.readings;
  }
}

// ---------------------------------------------------------------------------
// Google Fit (Google Takeout → Fit → Daily activity metrics)
// ---------------------------------------------------------------------------

export function parseGoogleFitCsv(text: string, fileName: string, o: ImportOptions): NewReading[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return [];
  const head = csvLine(lines[0]);
  const col = (name: string) => head.findIndex((h) => h.toLowerCase() === name.toLowerCase());
  const iDate = col('Date');
  const iSteps = col('Step count');
  const iHp = col('Heart Points');
  const iHr = col('Average heart rate (bpm)');
  const iW = col('Average weight (kg)');
  const iKcal = col('Calories (kcal)');
  const iDist = col('Distance (m)');
  const out: NewReading[] = [];
  const src = 'Google Fit';
  const num = (row: string[], i: number) => (i >= 0 && row[i] !== '' && row[i] != null ? Number(row[i]) : NaN);
  const emit = (day: string, steps: number, hp: number, hr: number, w: number, km: number) => {
    const at = noon(day);
    if (+new Date(at) < o.since) return;
    if (steps > 0) out.push({ kind: 'activity', activity: 'steps', steps: Math.round(steps), distanceKm: km > 0 ? round1(km) : undefined, takenAt: at, src });
    if (hp > 0) out.push({ kind: 'activity', activity: 'other', minutes: Math.round(hp), intensity: 'moderate', takenAt: at, note: 'Heart Points', src });
    if (hr > 20) out.push({ kind: 'heartRate', bpm: Math.round(hr), takenAt: at, note: 'Daily average', src });
    if (w > 1) out.push({ kind: 'weight', kg: Math.round(w * 100) / 100, takenAt: at, src });
  };
  void iKcal;
  if (iDate >= 0) {
    for (const l of lines.slice(1)) {
      const r = csvLine(l);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(r[iDate])) continue;
      emit(r[iDate], num(r, iSteps), num(r, iHp), num(r, iHr), num(r, iW), num(r, iDist) / 1000);
    }
    return out;
  }
  // One file per day ("2024-01-15.csv") with 15-minute rows.
  const day = fileName.match(/(\d{4}-\d{2}-\d{2})\.csv$/)?.[1];
  if (!day) return [];
  let steps = 0,
    hp = 0,
    km = 0;
  const hrs: number[] = [];
  const ws: number[] = [];
  for (const l of lines.slice(1)) {
    const r = csvLine(l);
    const s = num(r, iSteps);
    if (s > 0) steps += s;
    const h = num(r, iHp);
    if (h > 0) hp += h;
    const d = num(r, iDist);
    if (d > 0) km += d / 1000;
    const hr = num(r, iHr);
    if (hr > 0) hrs.push(hr);
    const w = num(r, iW);
    if (w > 0) ws.push(w);
  }
  emit(day, steps, hp, hrs.length ? hrs.reduce((a, b) => a + b) / hrs.length : NaN, ws.length ? ws.at(-1)! : NaN, km);
  return out;
}

// ---------------------------------------------------------------------------
// Samsung Health (Settings → Download personal data → CSV files)
// ---------------------------------------------------------------------------

const SAMSUNG_EX: Record<string, ActivityType> = { '1001': 'walk', '1002': 'run', '11007': 'cycle', '13001': 'walk', '14001': 'swim', '15006': 'yoga', '10007': 'yoga', '9002': 'yoga', '12001': 'dance', '0': 'other' };

/** "2024-01-15 08:30:00.000" stored in UTC → ISO. Also accepts ms since 1970. */
function samsungTime(v: string): string | null {
  if (!v) return null;
  if (/^\d{10,13}$/.test(v)) return new Date(Number(v.length === 10 ? Number(v) * 1000 : v)).toISOString();
  const d = new Date(v.replace(' ', 'T').replace(/(\.\d+)?$/, '') + 'Z');
  return isNaN(+d) ? null : d.toISOString();
}

export function samsungType(fileName: string): string | null {
  const base = fileName.split('/').pop() ?? fileName;
  const m = base.match(/^com\.samsung\.(?:s?health)\.(?:tracker\.)?([a-z_]+)(?:\.\d+)?\.csv$/i);
  return m ? m[1].toLowerCase() : null;
}

export function parseSamsungCsv(text: string, fileName: string, o: ImportOptions): NewReading[] | null {
  const type = samsungType(fileName);
  if (!type) return null;
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  // Line 1 is "com.samsung.health.weight,6313007,4"; line 2 is the header.
  const hi = lines.findIndex((l, i) => i <= 2 && /(start_time|day_time|create_time)/.test(l));
  if (hi < 0) return [];
  const head = csvLine(lines[hi]).map((h) => h.replace(/^com\.samsung\.[a-z_.]+\./i, '').toLowerCase());
  const idx = (...names: string[]) => names.map((n) => head.indexOf(n)).find((i) => i >= 0) ?? -1;
  const iStart = idx('start_time');
  const iEnd = idx('end_time');
  const iDay = idx('day_time');
  const src = 'Samsung Health';
  const out: NewReading[] = [];
  const hr = new DayAvg();
  const steps = new DayMax();
  const sleep = new DayMax();
  const n = (r: string[], i: number) => (i >= 0 && r[i] !== '' ? Number(r[i]) : NaN);
  for (const l of lines.slice(hi + 1)) {
    const r = csvLine(l);
    const at = samsungTime(r[iStart] ?? '') ?? samsungTime(r[iDay] ?? '');
    if (!at || +new Date(at) < o.since) continue;
    switch (type) {
      case 'weight': {
        const kg = n(r, idx('weight'));
        if (kg > 1 && kg < 400) out.push({ kind: 'weight', kg, takenAt: at, src });
        break;
      }
      case 'blood_pressure': {
        const s = n(r, idx('systolic'));
        const d = n(r, idx('diastolic'));
        const p = n(r, idx('pulse'));
        if (s > d && d > 0) out.push({ kind: 'bloodPressure', systolic: Math.round(s), diastolic: Math.round(d), pulse: p > 0 ? Math.round(p) : undefined, takenAt: at, src });
        break;
      }
      case 'heart_rate': {
        const v = n(r, idx('heart_rate'));
        if (v > 20 && v < 250) {
          if (o.hrMode === 'all') out.push({ kind: 'heartRate', bpm: Math.round(v), takenAt: at, src });
          else hr.add(localDay(at), v);
        }
        break;
      }
      case 'blood_glucose': {
        const v = n(r, idx('glucose'));
        // Samsung stores mmol/L.
        const mgdl = v < 35 ? v * MGDL_PER_MMOL : v;
        if (mgdl > 10 && mgdl < 1000) out.push({ kind: 'bloodSugar', mgdl: round1(mgdl), context: 'random', takenAt: at, src });
        break;
      }
      case 'oxygen_saturation': {
        const v = n(r, idx('spo2', 'oxygen_saturation'));
        if (v > 50 && v <= 100) out.push({ kind: 'spo2', percent: Math.round(v), takenAt: at, src });
        break;
      }
      case 'body_temperature': {
        const v = n(r, idx('temperature'));
        if (v > 30 && v < 45) out.push({ kind: 'temperature', celsius: v, takenAt: at, src });
        break;
      }
      case 'pedometer_day_summary':
      case 'step_daily_trend': {
        const v = n(r, idx('step_count', 'count'));
        if (v > 0) steps.add(localDay(at, iDay >= 0 && r[iDay] ? 'utc' : 'local'), type, v);
        break;
      }
      case 'pedometer_step_count':
        break;
      case 'sleep': {
        const end = samsungTime(r[iEnd] ?? '');
        if (!end) break;
        const h = (+new Date(end) - +new Date(at)) / 3600000;
        if (h > 0 && h < 24) sleep.add(localDay(end), 'all', h);
        break;
      }
      case 'exercise': {
        const ms = n(r, idx('duration'));
        if (!(ms > 0)) break;
        const code = r[idx('exercise_type')] ?? '0';
        const km = n(r, idx('distance')) / 1000;
        const kcal = n(r, idx('calorie'));
        out.push({ kind: 'activity', activity: SAMSUNG_EX[code] ?? 'other', minutes: Math.round(ms / 60000), intensity: code === '1002' ? 'vigorous' : 'moderate', distanceKm: km > 0 ? round1(km) : undefined, kcal: kcal > 0 ? Math.round(kcal) : undefined, takenAt: at, src });
        break;
      }
    }
  }
  for (const [d, v] of hr.entries()) out.push({ kind: 'heartRate', bpm: Math.round(v), takenAt: noon(d), note: 'Daily average', src });
  // Both step files can be present; keep one total per day.
  const perDay = new Map<string, number>();
  for (const [d, v] of steps.entries()) perDay.set(d, Math.max(perDay.get(d) ?? 0, v));
  for (const [d, v] of perDay) out.push({ kind: 'activity', activity: 'steps', steps: Math.round(v), takenAt: noon(d), src });
  for (const [d, v] of sleep.entries()) {
    const wake = new Date(noon(d));
    wake.setHours(7, 0, 0, 0);
    out.push({ kind: 'sleep', hours: Math.round(v * 100) / 100, takenAt: wake.toISOString(), src });
  }
  return out;
}

/** Local calendar day of an instant. "utc" reads the date as written in UTC (Samsung's day_time is UTC midnight). */
function localDay(iso: string, mode: 'local' | 'utc' = 'local'): string {
  const d = new Date(iso);
  if (mode === 'utc') return iso.slice(0, 10);
  const p = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// ---------------------------------------------------------------------------
// Files → readings
// ---------------------------------------------------------------------------

/** Reads any mix of: Apple export.zip / export.xml, a Google Takeout zip or CSVs, Samsung CSVs or a zip of them. */
export async function importHealthFiles(files: File[], o: ImportOptions): Promise<ImportResult> {
  const res: ImportResult = { source: null, readings: [], skipped: [] };
  const total = files.reduce((a, f) => a + f.size, 0) || 1;
  let done = 0;
  const step = (f: number, size: number) => o.onProgress?.(Math.min(1, (done + f * size) / total));

  const handleText = (name: string, text: string) => {
    const s = parseSamsungCsv(text, name, o);
    if (s) {
      res.source ??= 'Samsung Health';
      res.readings.push(...s);
      return true;
    }
    if (/\.csv$/i.test(name) && /Step count|Move Minutes count|Heart Points/.test(text.slice(0, 2000))) {
      res.source ??= 'Google Fit';
      res.readings.push(...parseGoogleFitCsv(text, name, o));
      return true;
    }
    return false;
  };

  for (const f of files) {
    if (await isZip(f)) {
      const entries = await listZip(f);
      const xml = entries.find((e) => /(^|\/)export\.xml$/i.test(e.name));
      if (xml) {
        res.source = 'Apple Health';
        const p = new AppleParser(o);
        const stream = (await entryStream(f, xml)).pipeThrough(new TextDecoderStream() as unknown as TransformStream<Uint8Array, string>);
        const reader = stream.getReader();
        let seen = 0;
        for (;;) {
          const { done: end, value } = await reader.read();
          if (end) break;
          seen += value.length;
          p.push(value);
          step(Math.min(0.99, seen / Math.max(xml.size, 1)), f.size);
        }
        res.readings.push(...p.finish());
        if (p.heightCm) res.heightCm = p.heightCm;
      } else {
        // Google Takeout: prefer the one summary file over the per-day files.
        const summary = entries.find((e) => /Daily activity metrics\.csv$/i.test(e.name) && !/\d{4}-\d{2}-\d{2}\.csv$/.test(e.name));
        const csvs = entries.filter((e) => /\.csv$/i.test(e.name) && (!summary || e === summary || samsungType(e.name)));
        for (let i = 0; i < csvs.length; i++) {
          if (!handleText(csvs[i].name, await entryText(f, csvs[i]))) res.skipped.push(csvs[i].name);
          step((i + 1) / csvs.length, f.size);
        }
        if (!csvs.length) res.skipped.push(f.name);
      }
    } else if (/\.xml$/i.test(f.name)) {
      res.source = 'Apple Health';
      const p = new AppleParser(o);
      await readLines(f.stream(), (l) => p.push(l + '\n'), f.size, (x) => step(x, f.size));
      res.readings.push(...p.finish());
      if (p.heightCm) res.heightCm = p.heightCm;
    } else if (/\.csv$/i.test(f.name)) {
      if (!handleText(f.name, await f.text())) res.skipped.push(f.name);
    } else res.skipped.push(f.name);
    done += f.size;
    o.onProgress?.(done / total);
  }
  return res;
}

/** Leaves out readings that are already saved (same kind, same minute, same value). */
export function withoutDuplicates(incoming: NewReading[], existing: Reading[]): NewReading[] {
  const key = (r: NewReading | Reading): string => {
    const min = Math.round(+new Date(r.takenAt) / 60000);
    switch (r.kind) {
      case 'weight':
        return `w|${min}|${Math.round(r.kg * 10)}`;
      case 'bloodPressure':
        return `bp|${min}|${r.systolic}|${r.diastolic}`;
      case 'heartRate':
        return `hr|${min}|${r.bpm}`;
      case 'bloodSugar':
        return `bs|${min}|${Math.round(r.mgdl)}`;
      case 'spo2':
        return `o2|${min}|${r.percent}`;
      case 'temperature':
        return `t|${min}|${Math.round(r.celsius * 10)}`;
      case 'activity':
        // One daily step total per day.
        return r.activity === 'steps' ? `steps|${new Date(r.takenAt).toDateString()}` : `act|${min}|${r.activity}|${r.minutes ?? ''}`;
      case 'sleep':
        return `sleep|${new Date(r.takenAt).toDateString()}`;
      default:
        return `${r.kind}|${min}|${JSON.stringify(r)}`;
    }
  };
  const seen = new Set(existing.map(key));
  const out: NewReading[] = [];
  for (const r of incoming) {
    const k = key(r);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(r);
  }
  return out;
}
