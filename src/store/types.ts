import type { MedicalCard } from './card';

// Core data model for MedAnalytics. Everything is stored in canonical units:
// weight in kg, height in cm, blood glucose in mg/dL, timestamps as ISO strings
// produced from the device clock (so they carry the phone's local time zone offset).

export type Sex = 'female' | 'male' | 'other' | 'unspecified';

export type Ethnicity =
  | 'eastAsian'
  | 'southAsian'
  | 'southeastAsian'
  | 'black'
  | 'hispanic'
  | 'middleEastern'
  | 'white'
  | 'pacificIslander'
  | 'indigenous'
  | 'mixed'
  | 'other'
  | 'preferNot';

export interface Profile {
  id: string;
  username: string;
  age: number;
  ethnicity: Ethnicity;
  sex: Sex;
  heightCm?: number;
  createdAt: string;
}

export type Theme = 'light' | 'dark' | 'system';
export type WeightUnit = 'kg' | 'lb';
export type HeightUnit = 'cm' | 'ftin';
export type GlucoseUnit = 'mgdl' | 'mmol';

export interface Settings {
  theme: Theme;
  language: string;
  weightUnit: WeightUnit;
  heightUnit: HeightUnit;
  glucoseUnit: GlucoseUnit;
  tempUnit: TempUnit;
  reminders: ReminderSettings;
  lock: LockSettings;
  /** Preferred unit per lab test id (default unit when missing). */
  labUnits?: Record<string, string>;
  /** Size of all text in the app. */
  textSize?: TextSize;
  /** When the last full backup file was made (ISO). */
  lastBackupAt?: string;
  /** Simple mode: only the essentials, larger text and bigger buttons. */
  simpleMode?: boolean;
  /** The first-run tour was finished or skipped. */
  tourDone?: boolean;
}

export type TextSize = 'normal' | 'large' | 'xl';

export type TempUnit = 'c' | 'f';

export interface ReadingReminder {
  id: string;
  kind: VitalKind;
  /** Daily clock time "HH:MM". */
  time: string;
}

export interface ReminderSettings {
  /** Notify when a scheduled dose is due. */
  doses: boolean;
  readings: ReadingReminder[];
  /** Notify before appointments and when a vaccine dose is due (default on). */
  events?: boolean;
  /** Notify when a medicine is about to run out (default on). */
  refills?: boolean;
}

export interface LockSettings {
  /** SHA-256 of salt + PIN (hex). Undefined when the lock is off. */
  pinHash?: string;
  salt?: string;
  /** WebAuthn credential id (base64url) for Face ID / fingerprint unlock. */
  credentialId?: string;
  /** Lock again after the app has been hidden this many minutes. */
  autoLockMin: number;
  /** Saved data is encrypted with a key unlocked by the PIN (see store/vault.ts). */
  encrypted?: boolean;
}

export type VitalKind =
  | 'weight'
  | 'heartRate'
  | 'pulse'
  | 'bloodPressure'
  | 'bloodSugar'
  | 'spo2'
  | 'temperature'
  | 'mood'
  | 'lab'
  | 'activity'
  | 'meal'
  | 'sleep';

export type TempSite = 'oral' | 'ear' | 'forehead' | 'armpit' | 'other';

/** Where a pulse was taken. */
export type PulseSite = 'wrist' | 'neck' | 'oximeter' | 'bpMonitor' | 'watch' | 'other';
export type PulseRhythm = 'regular' | 'irregular';

export type GlucoseContext = 'fasting' | 'beforeMeal' | 'afterMeal' | 'random' | 'bedtime';

export interface BaseReading {
  id: string;
  /** ISO timestamp of the measurement (device local time by default). */
  takenAt: string;
  note?: string;
  /** App the reading was imported from (Apple Health, Samsung Health, Google Fit). */
  src?: string;
}

export interface WeightReading extends BaseReading {
  kind: 'weight';
  kg: number;
}

export interface HeartRateReading extends BaseReading {
  kind: 'heartRate';
  bpm: number;
}

/** Pulse rate felt or measured at a site (wrist, neck, oximeter…), kept apart from heart rate. */
export interface PulseReading extends BaseReading {
  kind: 'pulse';
  bpm: number;
  site?: PulseSite;
  rhythm?: PulseRhythm;
}

export interface Spo2Reading extends BaseReading {
  kind: 'spo2';
  /** Oxygen saturation, % */
  percent: number;
}

export interface TemperatureReading extends BaseReading {
  kind: 'temperature';
  celsius: number;
  site?: TempSite;
}

/**
 * Older versions kept cholesterol and HbA1c in their own "Lab results" section.
 * They are now ordinary lab tests; these shapes are only read when old data is
 * moved over (see store/migrate.ts).
 */
export interface CholesterolReading extends BaseReading {
  kind: 'cholesterol';
  total?: number;
  ldl?: number;
  hdl?: number;
  triglycerides?: number;
  fasting?: boolean;
}

export interface Hba1cReading extends BaseReading {
  kind: 'hba1c';
  /** NGSP %, e.g. 5.6 */
  percent: number;
}

/** Symptom and mood journal entry. */
export interface MoodReading extends BaseReading {
  kind: 'mood';
  /** 1 (very low) to 5 (very good) */
  mood: number;
  symptoms: string[];
  /** Overall symptom severity 0–10 (optional). */
  severity?: number;
}

/** Any other lab test from the catalog (src/reference/labs.ts). */
export interface LabReading extends BaseReading {
  kind: 'lab';
  /** Catalog test id. */
  test: string;
  /** Number in the test's default unit (numeric tests). */
  value?: number;
  /** Answer for tests whose result is a word (negative, 1+, …). */
  qual?: string;
  /** Unit the value was entered in, as shown on the report. */
  unit?: string;
  /** Reference range printed on the report, in the default unit. */
  refLo?: number;
  refHi?: number;
  /** How it was entered. */
  via?: 'manual' | 'scan';
}

export interface BloodPressureReading extends BaseReading {
  kind: 'bloodPressure';
  systolic: number;
  diastolic: number;
  pulse?: number;
}

export interface BloodSugarReading extends BaseReading {
  kind: 'bloodSugar';
  mgdl: number;
  context: GlucoseContext;
}

export type ActivityType = 'walk' | 'run' | 'cycle' | 'swim' | 'gym' | 'yoga' | 'sport' | 'dance' | 'housework' | 'steps' | 'other';
export type Intensity = 'light' | 'moderate' | 'vigorous';

/** Exercise or movement. `steps` entries hold a day's step total (takenAt = that day, 12:00). */
export interface ActivityReading extends BaseReading {
  kind: 'activity';
  activity: ActivityType;
  minutes?: number;
  steps?: number;
  /** Energy burned, kcal. */
  kcal?: number;
  distanceKm?: number;
  intensity?: Intensity;
}

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack' | 'drink';
export type MealTag = 'salty' | 'sugary' | 'fatty' | 'fried' | 'highFibre' | 'vegetables' | 'alcohol' | 'caffeine' | 'homemade' | 'takeaway';

/** Something eaten or drunk. */
export interface MealReading extends BaseReading {
  kind: 'meal';
  meal: MealType;
  text: string;
  carbsG?: number;
  kcal?: number;
  tags?: MealTag[];
}

/** A night's sleep. takenAt = wake-up time. */
export interface SleepReading extends BaseReading {
  kind: 'sleep';
  hours: number;
  /** 1 (very poor) to 5 (very good) */
  quality?: number;
}

export type Reading =
  | WeightReading
  | HeartRateReading
  | PulseReading
  | Spo2Reading
  | TemperatureReading
  | MoodReading
  | LabReading
  | BloodPressureReading
  | BloodSugarReading
  | ActivityReading
  | MealReading
  | SleepReading;

export type Frequency = 'OD' | 'BID' | 'TDS' | 'QID' | 'Q12H' | 'Q8H' | 'QHS' | 'WEEKLY' | 'PRN';

export type DoseUnit = 'mg' | 'mcg' | 'g' | 'mL' | 'IU' | 'units' | 'tablet' | 'capsule' | 'puff' | 'drop';

/** One period of a medication's dosing. A dose change adds a new regimen. */
export interface Regimen {
  id: string;
  /** ISO timestamp from which this regimen applies. */
  effectiveFrom: string;
  dose: number;
  unit: DoseUnit;
  frequency: Frequency;
  /** Scheduled clock times "HH:MM" (empty for PRN). */
  times: string[];
  reason?: string;
}

export interface Medication {
  id: string;
  name: string;
  color: string;
  notes?: string;
  createdAt: string;
  /** ISO timestamp when stopped, if stopped. */
  stoppedAt?: string;
  regimens: Regimen[];
  /** What the name was recognised as (RxNorm), when the online look-up is on. */
  rx?: MedicationRx;
  /** Supply on hand, for the refill tracker. */
  stock?: MedStock;
}

export interface MedStock {
  /** Units (tablets, mL, puffs…) on hand at `asOf`. */
  count: number;
  asOf: string;
  /** Units used per dose (e.g. 2 tablets). */
  perDose: number;
  /** Warn when this many days or fewer are left. */
  warnDays: number;
  /** Refills added, newest last. */
  refills?: { at: string; added: number }[];
}

export interface MedicationRx {
  /** RxNorm concept id of the picked name. */
  rxcui: string;
  /** Generic ingredients, lower case, e.g. ["amlodipine"]. */
  ingredients: string[];
}

export type DoseStatus = 'taken' | 'missed';

export interface DoseLog {
  id: string;
  medicationId: string;
  /** ISO time of the scheduled slot, or undefined for as-needed / extra doses. */
  scheduledFor?: string;
  status: DoseStatus;
  /** When it was actually taken (for status 'taken'). */
  takenAt?: string;
  /** Dose actually taken (snapshot of regimen dose unless edited). */
  dose?: number;
  unit?: DoseUnit;
  note?: string;
  recordedAt: string;
}

/** A cell on the dashboard: a section, or `lab:<test id>` for one lab test. */
export type DashCard = string;

export type NoteType = 'test' | 'medicine' | 'medical' | 'other';

/** A free-text entry in Past records (an old test, a medicine, an illness…). */
export interface HealthNote {
  id: string;
  /** Date it happened (ISO). */
  date: string;
  type: NoteType;
  title: string;
  text?: string;
  /** Sections it was also saved to (page ids). */
  savedTo?: string[];
  createdAt: string;
}

export type ApptType = 'doctor' | 'specialist' | 'dentist' | 'eye' | 'labTest' | 'scan' | 'therapy' | 'vaccine' | 'other';

export interface Appointment {
  id: string;
  type: ApptType;
  title: string;
  at: string;
  /** Length in minutes (for calendar files). */
  durationMin?: number;
  place?: string;
  withWhom?: string;
  /** Minutes before `at` to remind (e.g. 1440 = a day before). */
  remind: number[];
  note?: string;
  done?: boolean;
  createdAt: string;
}

export interface VaccineRecord {
  id: string;
  /** Catalog id (reference/vaccines.ts) or 'other'. */
  vaccine: string;
  /** Name typed by the person, for 'other' or a brand. */
  name?: string;
  date: string;
  doseNo?: number;
  lot?: string;
  place?: string;
  /** When the next dose or booster is due (ISO date). */
  nextDue?: string;
  note?: string;
  createdAt: string;
}

export interface UserData {
  profile: Profile;
  readings: Reading[];
  medications: Medication[];
  doseLogs: DoseLog[];
  /** Dashboard cards in order. Undefined = the default set. */
  dashboard?: DashCard[];
  /** Past-records notes. */
  notes?: HealthNote[];
  appointments?: Appointment[];
  vaccines?: VaccineRecord[];
  /** Trend notes the person dismissed: alert key → when. */
  dismissedAlerts?: Record<string, string>;
  /** Emergency medical card (see store/card.ts). */
  card?: MedicalCard;
}

export interface AppState {
  version: 1;
  settings: Settings;
  activeUserId: string | null;
  users: Record<string, UserData>;
}

/** A reading without its id (distributes over the union so each kind keeps its fields). */
export type NewReading = Reading extends infer R ? (R extends Reading ? Omit<R, 'id'> : never) : never;
