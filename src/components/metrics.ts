import { useMemo } from 'react';
import { useApp, useUser } from '../store/AppContext';
import type {
  BloodPressureReading,
  BloodSugarReading,
  HeartRateReading,
  PulseReading,
  Spo2Reading,
  TemperatureReading,
  CholesterolReading,
  Hba1cReading,
  MoodReading,
  Reading,
  WeightReading,
} from '../store/types';
import {
  bmiScheme,
  classifyBMI,
  classifyBP,
  classifyGlucose,
  classifyHR,
  classifySpo2,
  classifyTemp,
  classifyLipid,
  classifyHba1c,
  type LipidKey,
  type Classification,
} from '../reference/ranges';
import { bmiFrom, kgTo, lipidTo, mgdlTo, tempTo } from '../utils';

const byTime = <T extends Reading>(a: T, b: T) => +new Date(a.takenAt) - +new Date(b.takenAt);

/** Derived, sorted readings and classifiers for the active user, in display units. */
export function useMetrics() {
  const user = useUser();
  const { settings } = useApp();
  const { profile, readings } = user;

  return useMemo(() => {
    const weight = (readings.filter((r) => r.kind === 'weight') as WeightReading[]).sort(byTime);
    const hr = (readings.filter((r) => r.kind === 'heartRate') as HeartRateReading[]).sort(byTime);
    const pulse = (readings.filter((r) => r.kind === 'pulse') as PulseReading[]).sort(byTime);
    const spo2 = (readings.filter((r) => r.kind === 'spo2') as Spo2Reading[]).sort(byTime);
    const temp = (readings.filter((r) => r.kind === 'temperature') as TemperatureReading[]).sort(byTime);
    const chol = (readings.filter((r) => r.kind === 'cholesterol') as CholesterolReading[]).sort(byTime);
    const a1c = (readings.filter((r) => r.kind === 'hba1c') as Hba1cReading[]).sort(byTime);
    const mood = (readings.filter((r) => r.kind === 'mood') as MoodReading[]).sort(byTime);
    const bp = (readings.filter((r) => r.kind === 'bloodPressure') as BloodPressureReading[]).sort(byTime);
    const bs = (readings.filter((r) => r.kind === 'bloodSugar') as BloodSugarReading[]).sort(byTime);
    const scheme = bmiScheme(profile.age, profile.ethnicity);
    const bmi = profile.heightCm
      ? weight.map((w) => ({ id: w.id, takenAt: w.takenAt, bmi: bmiFrom(w.kg, profile.heightCm!) }))
      : [];

    const wUnit = settings.weightUnit;
    const gUnit = settings.glucoseUnit;

    return {
      profile,
      weight,
      hr,
      pulse,
      spo2,
      temp,
      chol,
      a1c,
      mood,
      bp,
      bs,
      bmi,
      scheme,
      wUnit,
      gUnit,
      wLabel: wUnit === 'kg' ? 'kg' : 'lb',
      gLabel: gUnit === 'mgdl' ? 'mg/dL' : 'mmol/L',
      gDp: gUnit === 'mgdl' ? 0 : 1,
      showW: (kg: number) => kgTo(kg, wUnit),
      showG: (mgdl: number) => mgdlTo(mgdl, gUnit),
      tUnit: settings.tempUnit,
      tLabel: settings.tempUnit === 'c' ? '°C' : '°F',
      showT: (c: number) => tempTo(c, settings.tempUnit),
      /** Lipids follow the lab-unit choice (mg/dL or mmol/L). */
      showL: (mgdl: number, tg = false) => lipidTo(mgdl, gUnit, tg),
      lDp: gUnit === 'mgdl' ? 0 : 2,
      classifySpo2: (pct: number): Classification => classifySpo2(pct),
      classifyTemp: (c: number): Classification => classifyTemp(c),
      classifyLipid: (k: LipidKey, mgdl: number): Classification => classifyLipid(k, mgdl, profile.sex),
      classifyA1c: (pct: number): Classification => classifyHba1c(pct),
      classifyBP: (r: BloodPressureReading): Classification => classifyBP(r.systolic, r.diastolic, profile.age),
      classifyHR: (bpm: number): Classification => classifyHR(bpm, profile.age),
      classifyBS: (r: BloodSugarReading): Classification => classifyGlucose(r.mgdl, r.context),
      classifyBMI: (v: number): Classification => classifyBMI(v, scheme),
    };
  }, [readings, profile, settings.weightUnit, settings.glucoseUnit, settings.tempUnit]);
}

export type Metrics = ReturnType<typeof useMetrics>;

export const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
