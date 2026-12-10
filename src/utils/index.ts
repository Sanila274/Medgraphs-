import type { GlucoseUnit, WeightUnit } from '../store/types';

export const uid = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);

const pad = (n: number) => String(n).padStart(2, '0');

/** Current device time as an ISO string. */
export const nowIso = () => new Date().toISOString();

/** Convert an ISO timestamp into the value format of <input type="datetime-local"> in device local time. */
export function toLocalInput(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Parse a datetime-local value (device local time) into an ISO string. */
export function fromLocalInput(value: string): string {
  return new Date(value).toISOString();
}

export function localDateKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function addDays(d: Date, n: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

/** Device time zone name, e.g. "Asia/Colombo". */
export const deviceTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

// ---- Units -------------------------------------------------------------

export const KG_PER_LB = 0.45359237;
export const MGDL_PER_MMOL = 18.0182;

export const kgTo = (kg: number, unit: WeightUnit) => (unit === 'kg' ? kg : kg / KG_PER_LB);
export const toKg = (v: number, unit: WeightUnit) => (unit === 'kg' ? v : v * KG_PER_LB);

export const mgdlTo = (mgdl: number, unit: GlucoseUnit) => (unit === 'mgdl' ? mgdl : mgdl / MGDL_PER_MMOL);
export const toMgdl = (v: number, unit: GlucoseUnit) => (unit === 'mgdl' ? v : v * MGDL_PER_MMOL);

export const cmToFtIn = (cm: number) => {
  const totalIn = cm / 2.54;
  let ft = Math.floor(totalIn / 12);
  let inch = Math.round(totalIn - ft * 12);
  if (inch === 12) {
    ft += 1;
    inch = 0;
  }
  return { ft, inch };
};
export const ftInToCm = (ft: number, inch: number) => (ft * 12 + inch) * 2.54;

export const bmiFrom = (kg: number, heightCm: number) => kg / Math.pow(heightCm / 100, 2);

export const round = (v: number, dp = 1) => {
  const f = Math.pow(10, dp);
  return Math.round(v * f) / f;
};

export function downloadFile(name: string, content: string, type = 'application/json') {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Conventional mmol/L equivalents of guideline glucose thresholds (mg/dL → mmol/L). */
const MMOL_THRESHOLDS: Record<number, number> = { 54: 3.0, 70: 3.9, 100: 5.6, 126: 7.0, 140: 7.8, 200: 11.1, 600: 33.3 };

/** Display a guideline glucose threshold in the chosen unit, using the conventional rounded mmol/L values. */
export const refGlucose = (mgdl: number, unit: GlucoseUnit) =>
  unit === 'mgdl' ? mgdl : MMOL_THRESHOLDS[mgdl] ?? mgdl / MGDL_PER_MMOL;

// Temperature
export const cToF = (c: number) => (c * 9) / 5 + 32;
export const fToC = (f: number) => ((f - 32) * 5) / 9;
export const tempTo = (c: number, unit: 'c' | 'f') => (unit === 'c' ? c : cToF(c));
export const toCelsius = (v: number, unit: 'c' | 'f') => (unit === 'c' ? v : fToC(v));

// Lipids: mg/dL ↔ mmol/L (cholesterol ÷ 38.67, triglycerides ÷ 88.57)
export const CHOL_PER_MMOL = 38.67;
export const TG_PER_MMOL = 88.57;
export const lipidTo = (mgdl: number, unit: 'mgdl' | 'mmol', tg = false) => (unit === 'mgdl' ? mgdl : mgdl / (tg ? TG_PER_MMOL : CHOL_PER_MMOL));
export const toLipidMgdl = (v: number, unit: 'mgdl' | 'mmol', tg = false) => (unit === 'mgdl' ? v : v * (tg ? TG_PER_MMOL : CHOL_PER_MMOL));

/** HbA1c NGSP % → IFCC mmol/mol. */
export const a1cToIfcc = (pct: number) => (pct - 2.15) * 10.929;
