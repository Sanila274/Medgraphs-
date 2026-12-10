import { useMemo } from 'react';
import { useApp, useUser } from '../store/AppContext';
import type {
  BloodPressureReading,
  BloodSugarReading,
  HeartRateReading,
  PulseReading,
  Reading,
  WeightReading,
} from '../store/types';
import {
  bmiScheme,
  classifyBMI,
  classifyBP,
  classifyGlucose,
  classifyHR,
  type Classification,
} from '../reference/ranges';
import { bmiFrom, kgTo, mgdlTo } from '../utils';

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
      classifyBP: (r: BloodPressureReading): Classification => classifyBP(r.systolic, r.diastolic, profile.age),
      classifyHR: (bpm: number): Classification => classifyHR(bpm, profile.age),
      classifyBS: (r: BloodSugarReading): Classification => classifyGlucose(r.mgdl, r.context),
      classifyBMI: (v: number): Classification => classifyBMI(v, scheme),
    };
  }, [readings, profile, settings.weightUnit, settings.glucoseUnit]);
}

export type Metrics = ReturnType<typeof useMetrics>;

export const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
