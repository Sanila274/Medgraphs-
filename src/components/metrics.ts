import { useMemo } from 'react';
import { useApp, useUser } from '../store/AppContext';
import type {
  BloodPressureReading,
  BloodSugarReading,
  HeartRateReading,
  PulseReading,
  Spo2Reading,
  TemperatureReading,
  LabReading,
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
  type Classification,
} from '../reference/ranges';
import { bmiFrom, kgTo, mgdlTo, tempTo } from '../utils';
import { LAB_BY_ID, fromCanonical, labDp, labUnits } from '../reference/labs';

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
    const labs = (readings.filter((r) => r.kind === 'lab') as LabReading[]).sort(byTime);
    /** Results of one lab test that have a number, oldest first. */
    const lab = (testId: string) => labs.filter((r) => r.test === testId && r.value != null);
    /** Unit the person chose for a lab test, its decimals, and a converter from the default unit. */
    const labUnit = (testId: string) => {
      const test = LAB_BY_ID[testId];
      const pref = settings.labUnits?.[testId];
      const u = test && pref && labUnits(test).includes(pref) ? pref : (test?.unit ?? '');
      return { unit: u, dp: test ? labDp(test, u) : 1, show: (v: number) => (test ? fromCanonical(test, v, u) : v) };
    };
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
      labs,
      lab,
      labUnit,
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
      classifySpo2: (pct: number): Classification => classifySpo2(pct),
      classifyTemp: (c: number): Classification => classifyTemp(c),
      classifyBP: (r: BloodPressureReading): Classification => classifyBP(r.systolic, r.diastolic, profile.age),
      classifyHR: (bpm: number): Classification => classifyHR(bpm, profile.age),
      classifyBS: (r: BloodSugarReading): Classification => classifyGlucose(r.mgdl, r.context),
      classifyBMI: (v: number): Classification => classifyBMI(v, scheme),
    };
  }, [readings, profile, settings.weightUnit, settings.glucoseUnit, settings.tempUnit, settings.labUnits]);
}

export type Metrics = ReturnType<typeof useMetrics>;

export const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
