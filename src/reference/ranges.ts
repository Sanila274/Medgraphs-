// Reference ranges from published guidelines (WHO, AHA/ACC, AAP, ADA, NICE).
// They are shown for reference only and are not a diagnosis.
// All glucose values are mg/dL; weight in kg; height in cm.

import type { Ethnicity, GlucoseContext } from '../store/types';

export type Level = 'low' | 'normal' | 'elevated' | 'high' | 'veryHigh' | 'critical' | 'info';

export interface Classification {
  level: Level;
  /** i18n key of the category label. */
  labelKey: string;
}

export interface Band {
  from: number;
  to: number;
  level: Level;
  labelKey: string;
}

export interface Source {
  id: string;
  title: string;
  url: string;
}

export const SOURCES: Record<string, Source> = {
  aha_bp: {
    id: 'aha_bp',
    title: 'AHA/ACC 2025 Guideline for High Blood Pressure in Adults (categories unchanged from 2017)',
    url: 'https://www.heart.org/en/health-topics/high-blood-pressure/understanding-blood-pressure-readings',
  },
  aap_bp: {
    id: 'aap_bp',
    title: 'AAP 2017 Clinical Practice Guideline for High Blood Pressure in Children and Adolescents',
    url: 'https://doi.org/10.1542/peds.2017-1904',
  },
  aha_hr: {
    id: 'aha_hr',
    title: 'American Heart Association: All About Heart Rate (Pulse) (adult resting 60–100 bpm)',
    url: 'https://www.heart.org/en/health-topics/high-blood-pressure/the-facts-about-high-blood-pressure/all-about-heart-rate-pulse',
  },
  aha_pals: {
    id: 'aha_pals',
    title: 'AHA Pediatric Advanced Life Support (PALS) 2020: normal heart rates by age',
    url: 'https://cpr.heart.org/en/resuscitation-science/cpr-and-ecc-guidelines/pediatric-basic-and-advanced-life-support',
  },
  who_bmi: {
    id: 'who_bmi',
    title: 'WHO: Obesity and overweight fact sheet (adult BMI classification)',
    url: 'https://www.who.int/news-room/fact-sheets/detail/obesity-and-overweight',
  },
  who_asian_bmi: {
    id: 'who_asian_bmi',
    title: 'WHO Expert Consultation (Lancet 2004): BMI for Asian populations, action points 23 and 27.5',
    url: 'https://doi.org/10.1016/S0140-6736(03)15268-3',
  },
  nice_bmi: {
    id: 'nice_bmi',
    title: 'NICE NG246: Overweight and obesity management (lower BMI thresholds for some ethnic groups)',
    url: 'https://www.nice.org.uk/guidance/ng246',
  },
  who_growth: {
    id: 'who_growth',
    title: 'WHO Growth reference 5–19 years (BMI-for-age)',
    url: 'https://www.who.int/tools/growth-reference-data-for-5to19-years',
  },
  ada: {
    id: 'ada',
    title: 'American Diabetes Association: Standards of Care in Diabetes 2026',
    url: 'https://diabetesjournals.org/care/issue/49/Supplement_1',
  },
  who_spo2: {
    id: 'who_spo2',
    title: 'WHO: Oxygen therapy for children (2016), SpO2 below 90% = hypoxaemia',
    url: 'https://www.who.int/publications/i/item/9789241549554',
  },
  bts_o2: {
    id: 'bts_o2',
    title: 'British Thoracic Society: Guideline for oxygen use in healthcare and emergency settings (adult target 94–98%)',
    url: 'https://www.brit-thoracic.org.uk/quality-improvement/guidelines/emergency-oxygen/',
  },
  nhs_fever: {
    id: 'nhs_fever',
    title: 'NHS: High temperature (fever) in adults, 38°C or above',
    url: 'https://www.nhs.uk/symptoms/fever-in-adults/',
  },
  ncep_atp3: {
    id: 'ncep_atp3',
    title: 'NHLBI / NCEP Adult Treatment Panel III: classification of LDL, total and HDL cholesterol and triglycerides (mg/dL)',
    url: 'https://webarchive.library.unt.edu/eot2008/20080917120359/http://www.nhlbi.nih.gov/guidelines/cholesterol/atglance.htm',
  },
  abim_lab: {
    id: 'abim_lab',
    title: 'ABIM Laboratory Test Reference Ranges (adults, conventional units)',
    url: 'https://www.abim.org/Media/bfijryql/laboratory-reference-ranges.pdf',
  },
  kdigo: {
    id: 'kdigo',
    title: 'KDIGO 2024 Clinical Practice Guideline for Chronic Kidney Disease: GFR categories G1–G5',
    url: 'https://kdigo.org/wp-content/uploads/2024/03/KDIGO-2024-CKD-Guideline.pdf',
  },
  medline_ua: {
    id: 'medline_ua',
    title: 'MedlinePlus (US National Library of Medicine): Urinalysis',
    url: 'https://medlineplus.gov/lab-tests/urinalysis/',
  },
  medline_sero: {
    id: 'medline_sero',
    title: 'MedlinePlus (US National Library of Medicine): How to Understand Your Lab Results (negative / positive)',
    url: 'https://medlineplus.gov/lab-tests/how-to-understand-your-lab-results/',
  },
  who_dm: {
    id: 'who_dm',
    title: 'WHO: Definition and diagnosis of diabetes mellitus and intermediate hyperglycaemia',
    url: 'https://www.who.int/publications/i/item/definition-and-diagnosis-of-diabetes-mellitus-and-intermediate-hyperglycaemia',
  },
};

export const LEVEL_COLORS: Record<Level, string> = {
  low: '#3b82f6',
  normal: '#16a34a',
  elevated: '#ca8a04',
  high: '#ea580c',
  veryHigh: '#dc2626',
  critical: '#9f1239',
  info: '#64748b',
};

// ---------------------------------------------------------------------------
// Blood pressure
// ---------------------------------------------------------------------------

/** Adult thresholds (AHA/ACC). AAP 2017 applies the same thresholds from age 13. */
export const bpUsesAdultThresholds = (age: number) => age >= 13;

export function classifyBP(systolic: number, diastolic: number, age: number): Classification {
  if (!bpUsesAdultThresholds(age)) return { level: 'info', labelKey: 'ref.bp.childPercentile' };
  if (systolic > 180 || diastolic > 120) return { level: 'critical', labelKey: 'ref.bp.severe' };
  if (systolic >= 140 || diastolic >= 90) return { level: 'veryHigh', labelKey: 'ref.bp.stage2' };
  if (systolic >= 130 || diastolic >= 80) return { level: 'high', labelKey: 'ref.bp.stage1' };
  if (systolic >= 120) return { level: 'elevated', labelKey: 'ref.bp.elevated' };
  if (systolic < 90 || diastolic < 60) return { level: 'low', labelKey: 'ref.bp.low' };
  return { level: 'normal', labelKey: 'ref.bp.normal' };
}

export const SYSTOLIC_BANDS: Band[] = [
  { from: 0, to: 90, level: 'low', labelKey: 'ref.bp.low' },
  { from: 90, to: 120, level: 'normal', labelKey: 'ref.bp.normal' },
  { from: 120, to: 130, level: 'elevated', labelKey: 'ref.bp.elevated' },
  { from: 130, to: 140, level: 'high', labelKey: 'ref.bp.stage1' },
  { from: 140, to: 180, level: 'veryHigh', labelKey: 'ref.bp.stage2' },
  { from: 180, to: 300, level: 'critical', labelKey: 'ref.bp.severe' },
];

export const DIASTOLIC_BANDS: Band[] = [
  { from: 0, to: 60, level: 'low', labelKey: 'ref.bp.low' },
  { from: 60, to: 80, level: 'normal', labelKey: 'ref.bp.normal' },
  { from: 80, to: 90, level: 'high', labelKey: 'ref.bp.stage1' },
  { from: 90, to: 120, level: 'veryHigh', labelKey: 'ref.bp.stage2' },
  { from: 120, to: 200, level: 'critical', labelKey: 'ref.bp.severe' },
];

// ---------------------------------------------------------------------------
// Heart rate (resting)
// ---------------------------------------------------------------------------

export interface HrRange {
  min: number;
  max: number;
  groupKey: string;
  sourceId: string;
}

/** Normal resting (awake) heart rate by age. AHA PALS 2020 for children, AHA for adults. */
export function heartRateRange(age: number): HrRange {
  if (age < 1) return { min: 100, max: 180, groupKey: 'ref.age.infant', sourceId: 'aha_pals' };
  if (age <= 2) return { min: 98, max: 140, groupKey: 'ref.age.toddler', sourceId: 'aha_pals' };
  if (age <= 5) return { min: 80, max: 120, groupKey: 'ref.age.preschool', sourceId: 'aha_pals' };
  if (age <= 11) return { min: 75, max: 118, groupKey: 'ref.age.school', sourceId: 'aha_pals' };
  if (age <= 15) return { min: 60, max: 100, groupKey: 'ref.age.adolescent', sourceId: 'aha_pals' };
  return { min: 60, max: 100, groupKey: age >= 65 ? 'ref.age.older' : 'ref.age.adult', sourceId: 'aha_hr' };
}

export function classifyHR(bpm: number, age: number): Classification {
  const r = heartRateRange(age);
  if (age >= 16 && (bpm < 40 || bpm > 150)) return { level: 'critical', labelKey: bpm < 40 ? 'ref.hr.veryLow' : 'ref.hr.veryHigh' };
  if (bpm < r.min) return { level: 'low', labelKey: 'ref.hr.low' };
  if (bpm > r.max) return { level: 'high', labelKey: 'ref.hr.high' };
  return { level: 'normal', labelKey: 'ref.hr.normal' };
}

export function heartRateBands(age: number): Band[] {
  const r = heartRateRange(age);
  return [
    { from: 0, to: r.min, level: 'low', labelKey: 'ref.hr.low' },
    { from: r.min, to: r.max, level: 'normal', labelKey: 'ref.hr.normal' },
    { from: r.max, to: 250, level: 'high', labelKey: 'ref.hr.high' },
  ];
}

// ---------------------------------------------------------------------------
// BMI
// ---------------------------------------------------------------------------

export type BmiScheme = 'who' | 'asian' | 'niceLower' | 'child';

const ASIAN: Ethnicity[] = ['eastAsian', 'southAsian', 'southeastAsian'];
const NICE_LOWER: Ethnicity[] = ['black', 'middleEastern'];

/** WHO adult cut-offs apply from age 20; below that WHO BMI-for-age (needs growth charts). */
export function bmiScheme(age: number, ethnicity: Ethnicity): BmiScheme {
  if (age < 20) return 'child';
  if (ASIAN.includes(ethnicity)) return 'asian';
  if (NICE_LOWER.includes(ethnicity)) return 'niceLower';
  return 'who';
}

export function bmiSchemeSources(scheme: BmiScheme): string[] {
  switch (scheme) {
    case 'asian':
      return ['who_asian_bmi', 'nice_bmi', 'who_bmi'];
    case 'niceLower':
      return ['nice_bmi', 'who_bmi'];
    case 'child':
      return ['who_growth'];
    default:
      return ['who_bmi'];
  }
}

export function bmiBands(scheme: BmiScheme): Band[] {
  if (scheme === 'child') return [];
  if (scheme === 'asian' || scheme === 'niceLower') {
    return [
      { from: 0, to: 18.5, level: 'low', labelKey: 'ref.bmi.under' },
      { from: 18.5, to: 23, level: 'normal', labelKey: 'ref.bmi.normal' },
      { from: 23, to: 27.5, level: 'elevated', labelKey: 'ref.bmi.over' },
      { from: 27.5, to: 80, level: 'veryHigh', labelKey: 'ref.bmi.obese' },
    ];
  }
  return [
    { from: 0, to: 18.5, level: 'low', labelKey: 'ref.bmi.under' },
    { from: 18.5, to: 25, level: 'normal', labelKey: 'ref.bmi.normal' },
    { from: 25, to: 30, level: 'elevated', labelKey: 'ref.bmi.over' },
    { from: 30, to: 35, level: 'high', labelKey: 'ref.bmi.obese1' },
    { from: 35, to: 40, level: 'veryHigh', labelKey: 'ref.bmi.obese2' },
    { from: 40, to: 80, level: 'critical', labelKey: 'ref.bmi.obese3' },
  ];
}

export function classifyBMI(bmi: number, scheme: BmiScheme): Classification {
  if (scheme === 'child') return { level: 'info', labelKey: 'ref.bmi.child' };
  const band = bmiBands(scheme).find((b) => bmi >= b.from && bmi < b.to);
  return band ? { level: band.level, labelKey: band.labelKey } : { level: 'info', labelKey: 'ref.unknown' };
}

/** Healthy weight range (kg) for a height, from the normal BMI band. */
export function healthyWeightRange(heightCm: number, scheme: BmiScheme): [number, number] | null {
  const normal = bmiBands(scheme).find((b) => b.level === 'normal');
  if (!normal) return null;
  const m2 = Math.pow(heightCm / 100, 2);
  return [normal.from * m2, normal.to * m2];
}

// ---------------------------------------------------------------------------
// Blood glucose (mg/dL)
// ---------------------------------------------------------------------------

export const HYPO_L1 = 70; // ADA level 1 hypoglycaemia: < 70 mg/dL (3.9 mmol/L)
export const HYPO_L2 = 54; // ADA level 2 hypoglycaemia: < 54 mg/dL (3.0 mmol/L)

export function glucoseBands(context: GlucoseContext): Band[] {
  const hypo: Band[] = [
    { from: 0, to: HYPO_L2, level: 'critical', labelKey: 'ref.bs.hypo2' },
    { from: HYPO_L2, to: HYPO_L1, level: 'low', labelKey: 'ref.bs.hypo1' },
  ];
  if (context === 'fasting' || context === 'beforeMeal') {
    return [
      ...hypo,
      { from: HYPO_L1, to: 100, level: 'normal', labelKey: 'ref.bs.normal' },
      { from: 100, to: 126, level: 'elevated', labelKey: 'ref.bs.prediabetes' },
      { from: 126, to: 600, level: 'veryHigh', labelKey: 'ref.bs.diabetes' },
    ];
  }
  // 2 h after a meal, random and bedtime readings
  return [
    ...hypo,
    { from: HYPO_L1, to: 140, level: 'normal', labelKey: 'ref.bs.normal' },
    { from: 140, to: 200, level: 'elevated', labelKey: 'ref.bs.prediabetes' },
    { from: 200, to: 600, level: 'veryHigh', labelKey: 'ref.bs.diabetes' },
  ];
}

export function classifyGlucose(mgdl: number, context: GlucoseContext): Classification {
  const band = glucoseBands(context).find((b) => mgdl >= b.from && mgdl < b.to);
  return band ? { level: band.level, labelKey: band.labelKey } : { level: 'veryHigh', labelKey: 'ref.bs.diabetes' };
}

// ---------------------------------------------------------------------------
// Oxygen saturation (SpO2, %)
// ---------------------------------------------------------------------------

export const SPO2_BANDS: Band[] = [
  { from: 0, to: 90, level: 'critical', labelKey: 'ref.spo2.veryLow' },
  { from: 90, to: 95, level: 'low', labelKey: 'ref.spo2.low' },
  { from: 95, to: 101, level: 'normal', labelKey: 'ref.spo2.normal' },
];

export function classifySpo2(pct: number): Classification {
  const b = SPO2_BANDS.find((x) => pct >= x.from && pct < x.to) ?? SPO2_BANDS[2];
  return { level: b.level, labelKey: b.labelKey };
}

// ---------------------------------------------------------------------------
// Body temperature (°C)
// ---------------------------------------------------------------------------

export const TEMP_BANDS: Band[] = [
  { from: 30, to: 35, level: 'critical', labelKey: 'ref.temp.hypo' },
  { from: 35, to: 36, level: 'low', labelKey: 'ref.temp.low' },
  { from: 36, to: 37.5, level: 'normal', labelKey: 'ref.temp.normal' },
  { from: 37.5, to: 38, level: 'elevated', labelKey: 'ref.temp.raised' },
  { from: 38, to: 39.5, level: 'high', labelKey: 'ref.temp.fever' },
  { from: 39.5, to: 43, level: 'veryHigh', labelKey: 'ref.temp.highFever' },
];

export function classifyTemp(c: number): Classification {
  const b = TEMP_BANDS.find((x) => c >= x.from && c < x.to) ?? (c < 35 ? TEMP_BANDS[0] : TEMP_BANDS[5]);
  return { level: b.level, labelKey: b.labelKey };
}

// ---------------------------------------------------------------------------
// Lipids (mg/dL), NCEP ATP III
// ---------------------------------------------------------------------------

export type LipidKey = 'total' | 'ldl' | 'hdl' | 'triglycerides';

export function lipidBands(k: LipidKey, sex: string): Band[] {
  switch (k) {
    case 'total':
      return [
        { from: 0, to: 200, level: 'normal', labelKey: 'ref.lipid.desirable' },
        { from: 200, to: 240, level: 'elevated', labelKey: 'ref.lipid.borderline' },
        { from: 240, to: 500, level: 'high', labelKey: 'ref.lipid.high' },
      ];
    case 'ldl':
      return [
        { from: 0, to: 100, level: 'normal', labelKey: 'ref.lipid.optimal' },
        { from: 100, to: 130, level: 'normal', labelKey: 'ref.lipid.nearOptimal' },
        { from: 130, to: 160, level: 'elevated', labelKey: 'ref.lipid.borderline' },
        { from: 160, to: 190, level: 'high', labelKey: 'ref.lipid.high' },
        { from: 190, to: 400, level: 'veryHigh', labelKey: 'ref.lipid.veryHigh' },
      ];
    case 'hdl': {
      // ATP III: < 40 is low; many labs use < 50 for women.
      const low = sex === 'female' ? 50 : 40;
      return [
        { from: 0, to: low, level: 'high', labelKey: 'ref.lipid.lowHdl' },
        { from: low, to: 60, level: 'normal', labelKey: 'ref.lipid.ok' },
        { from: 60, to: 150, level: 'normal', labelKey: 'ref.lipid.protective' },
      ];
    }
    case 'triglycerides':
      return [
        { from: 0, to: 150, level: 'normal', labelKey: 'ref.lipid.normal' },
        { from: 150, to: 200, level: 'elevated', labelKey: 'ref.lipid.borderline' },
        { from: 200, to: 500, level: 'high', labelKey: 'ref.lipid.high' },
        { from: 500, to: 2000, level: 'veryHigh', labelKey: 'ref.lipid.veryHigh' },
      ];
  }
}

export function classifyLipid(k: LipidKey, mgdl: number, sex: string): Classification {
  const bands = lipidBands(k, sex);
  const b = bands.find((x) => mgdl >= x.from && mgdl < x.to) ?? bands.at(-1)!;
  return { level: b.level, labelKey: b.labelKey };
}

// ---------------------------------------------------------------------------
// HbA1c (%), ADA
// ---------------------------------------------------------------------------

export const HBA1C_BANDS: Band[] = [
  { from: 3, to: 5.7, level: 'normal', labelKey: 'ref.a1c.normal' },
  { from: 5.7, to: 6.5, level: 'elevated', labelKey: 'ref.a1c.prediabetes' },
  { from: 6.5, to: 15, level: 'high', labelKey: 'ref.a1c.diabetes' },
];

export function classifyHba1c(pct: number): Classification {
  const b = HBA1C_BANDS.find((x) => pct >= x.from && pct < x.to) ?? (pct < 5.7 ? HBA1C_BANDS[0] : HBA1C_BANDS[2]);
  return { level: b.level, labelKey: b.labelKey };
}
