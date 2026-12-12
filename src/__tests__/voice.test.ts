import { describe, expect, it } from 'vitest';
import { parseSpeech, toReading } from '../voice/parse';
import { trafficOf } from '../components/UI';

const d = { weightUnit: 'kg' as const, glucoseUnit: 'mgdl' as const };
const read = (s: string) => {
  const r = parseSpeech(s);
  return r.kind ? toReading(r.kind, r, d) : undefined;
};

describe('voice entry', () => {
  it('understands blood pressure in every app language', () => {
    for (const s of [
      'blood pressure 120 over 80 pulse 72',
      'presión 120 sobre 80',
      'pressione 120 su 80',
      'tension 120 sur 80',
      'Blutdruck 120 zu 80',
      'pressão 120 por 80',
      '血压120/80',
      '血压一百二十，八十',
      '血圧 120 の 80',
      'बीपी 120 बटा 80',
      'ضغط الدم ١٢٠ على ٨٠',
    ]) {
      const r = read(s);
      expect(r, s).toMatchObject({ kind: 'bloodPressure', systolic: 120, diastolic: 80 });
    }
    expect(read('blood pressure 120 over 80 pulse 72')).toMatchObject({ pulse: 72 });
    expect(read('120/80')).toMatchObject({ kind: 'bloodPressure' });
  });

  it('tells heart rate and pulse apart', () => {
    expect(read('heart rate 72')).toMatchObject({ kind: 'heartRate', bpm: 72 });
    expect(read('pulse 68')).toMatchObject({ kind: 'pulse', bpm: 68 });
    expect(read('نبض القلب 75')).toMatchObject({ kind: 'heartRate', bpm: 75 });
    expect(read('Puls 66')).toMatchObject({ kind: 'pulse', bpm: 66 });
  });

  it('reads sugar with context and unit', () => {
    expect(read('sugar 105 fasting')).toMatchObject({ kind: 'bloodSugar', mgdl: 105, context: 'fasting' });
    const mmol = read('glucose 5.8 mmol after meal');
    expect(mmol).toMatchObject({ kind: 'bloodSugar', context: 'afterMeal' });
    expect(Math.round((mmol as { mgdl: number }).mgdl)).toBe(105);
    expect(read('空腹血糖 5.8')).toMatchObject({ kind: 'bloodSugar', context: 'fasting' });
  });

  it('reads decimals, units and Fahrenheit', () => {
    expect(read('peso 68,5')).toMatchObject({ kind: 'weight', kg: 68.5 });
    const lb = read('weight 150 pounds') as { kg: number };
    expect(Math.round(lb.kg)).toBe(68);
    expect(read('temperatura 37,2')).toMatchObject({ kind: 'temperature', celsius: 37.2 });
    expect(read('体温三十六点八')).toMatchObject({ kind: 'temperature', celsius: 36.8 });
    expect((read('तापमान 98.6') as { celsius: number }).celsius).toBeCloseTo(37, 1);
    expect(read('oxygen 97')).toMatchObject({ kind: 'spo2', percent: 97 });
  });

  it('refuses numbers that do not fit', () => {
    expect(read('oxygen 140')).toBeUndefined();
    expect(read('blood pressure 80 over 120')).toBeUndefined();
    expect(parseSpeech('72').kind).toBeUndefined();
  });
});

describe('colour dots', () => {
  it('maps reference levels to green, amber and red', () => {
    expect(trafficOf('normal')).toBe('green');
    expect(trafficOf('elevated')).toBe('amber');
    expect(trafficOf('low')).toBe('amber');
    expect(trafficOf('high')).toBe('red');
    expect(trafficOf('critical')).toBe('red');
    expect(trafficOf('info')).toBe('grey');
  });
});
