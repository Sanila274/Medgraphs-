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
}

export type VitalKind = 'weight' | 'heartRate' | 'pulse' | 'bloodPressure' | 'bloodSugar';

/** Where a pulse was taken. */
export type PulseSite = 'wrist' | 'neck' | 'oximeter' | 'bpMonitor' | 'watch' | 'other';
export type PulseRhythm = 'regular' | 'irregular';

export type GlucoseContext = 'fasting' | 'beforeMeal' | 'afterMeal' | 'random' | 'bedtime';

export interface BaseReading {
  id: string;
  /** ISO timestamp of the measurement (device local time by default). */
  takenAt: string;
  note?: string;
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

export type Reading = WeightReading | HeartRateReading | PulseReading | BloodPressureReading | BloodSugarReading;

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

export interface UserData {
  profile: Profile;
  readings: Reading[];
  medications: Medication[];
  doseLogs: DoseLog[];
}

export interface AppState {
  version: 1;
  settings: Settings;
  activeUserId: string | null;
  users: Record<string, UserData>;
}

/** A reading without its id (distributes over the union so each kind keeps its fields). */
export type NewReading = Reading extends infer R ? (R extends Reading ? Omit<R, 'id'> : never) : never;
