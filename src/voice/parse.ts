// Turns a spoken (or typed) sentence such as "blood pressure 120 over 80" into
// a reading to check before saving. Works for every app language: the words
// for each measurement are listed per language, and numbers may come as digits
// in any script (Arabic-Indic, Devanagari, full-width) or as Chinese numerals.

import type { GlucoseContext, Reading } from '../store/types';
import { fToC, toKg, toMgdl } from '../utils';

export type VoiceKind = 'bloodPressure' | 'heartRate' | 'pulse' | 'bloodSugar' | 'weight' | 'spo2' | 'temperature';
export const VOICE_KINDS: VoiceKind[] = ['bloodPressure', 'heartRate', 'pulse', 'bloodSugar', 'weight', 'spo2', 'temperature'];

/** Words that name each measurement. All languages are checked, whatever the app language. */
const WORDS: Record<VoiceKind, string[]> = {
  bloodPressure: [
    'blood pressure', 'pressure', 'bp',
    '血压', '血壓',
    'presión arterial', 'presión', 'tensión',
    'pressione', 'pressione arteriosa',
    'tension', 'pression artérielle', 'pression',
    'blutdruck', 'druck',
    'pressão arterial', 'pressão',
    '血圧',
    'रक्तचाप', 'ब्लड प्रेशर', 'बीपी', 'प्रेशर',
    'ضغط الدم', 'ضغط',
  ],
  heartRate: [
    'heart rate', 'heartrate', 'heart beat', 'heartbeat', 'heart',
    '心率', '心跳',
    'frecuencia cardíaca', 'frecuencia cardiaca', 'ritmo cardíaco', 'corazón',
    'frequenza cardiaca', 'battito', 'cuore',
    'fréquence cardiaque', 'rythme cardiaque', 'cœur', 'coeur',
    'herzfrequenz', 'herzschlag', 'herz',
    'frequência cardíaca', 'frequencia cardiaca', 'batimentos', 'coração',
    '心拍数', '心拍',
    'हृदय गति', 'दिल की धड़कन', 'धड़कन', 'हार्ट रेट',
    'معدل ضربات القلب', 'نبض القلب', 'ضربات القلب', 'القلب',
  ],
  pulse: [
    'pulse',
    '脉搏', '脈搏', '脉率',
    'pulso', 'pulsaciones',
    'polso', 'pulsazioni',
    'pouls',
    'puls',
    '脈拍', '脈',
    'नाड़ी', 'नब्ज़', 'नब्ज', 'पल्स',
    'النبض', 'نبض',
  ],
  bloodSugar: [
    'blood sugar', 'sugar', 'glucose',
    '血糖',
    'azúcar', 'azucar', 'glucosa', 'glucemia',
    'zucchero', 'glicemia', 'glucosio',
    'sucre', 'glycémie', 'glycemie',
    'blutzucker', 'zucker', 'glukose',
    'açúcar', 'acucar', 'glicose',
    'ब्लड शुगर', 'शुगर', 'शर्करा', 'ग्लूकोज',
    'سكر الدم', 'السكر', 'سكر', 'الجلوكوز', 'جلوكوز',
  ],
  weight: [
    'weight', 'weigh',
    '体重', '體重',
    'peso',
    'poids',
    'gewicht', 'wiege',
    'वजन', 'वज़न',
    'الوزن', 'وزني', 'وزن',
  ],
  spo2: [
    'oxygen', 'saturation', 'spo2', 'sp o2', 'sats',
    '血氧', '氧饱和', '氧氣', '氧气',
    'oxígeno', 'oxigeno', 'saturación',
    'ossigeno', 'saturazione',
    'oxygène', 'oxygene',
    'sauerstoff', 'sättigung',
    'oxigênio', 'oxigénio', 'saturação',
    '酸素', '血中酸素',
    'ऑक्सीजन', 'आक्सीजन',
    'الأكسجين', 'الاكسجين', 'أكسجين', 'اكسجين', 'تشبع',
  ],
  temperature: [
    'temperature', 'temp', 'fever',
    '体温', '體溫', '温度', '发烧', '發燒',
    'temperatura', 'fiebre',
    'febbre',
    'température', 'fièvre',
    'temperatur', 'fieber',
    'febre',
    '熱',
    'तापमान', 'बुखार',
    'درجة الحرارة', 'الحرارة', 'حرارة', 'الحمى',
  ],
};

const CONTEXT_WORDS: [GlucoseContext, string[]][] = [
  ['fasting', ['fasting', 'empty stomach', 'ayunas', 'digiuno', 'à jeun', 'a jeun', 'nüchtern', 'jejum', '空腹', 'खाली पेट', 'صائم', 'صيام', 'الصيام']],
  ['bedtime', ['bedtime', 'before bed', 'antes de dormir', 'prima di dormire', 'coucher', 'schlafen', 'antes de deitar', '睡前', '寝る前', 'सोने से पहले', 'قبل النوم']],
  ['afterMeal', ['after meal', 'after eating', 'after food', 'after lunch', 'after dinner', 'after breakfast', 'después de comer', 'dopo pranzo', 'dopo cena', 'dopo mangiato', 'après le repas', 'après manger', 'nach dem essen', 'depois de comer', 'depois da refeição', '饭后', '餐后', '食後', 'खाने के बाद', 'بعد الأكل', 'بعد الاكل', 'بعد الوجبة']],
  ['beforeMeal', ['before meal', 'before eating', 'before food', 'before lunch', 'before dinner', 'antes de comer', 'prima di mangiare', 'avant le repas', 'vor dem essen', 'antes da refeição', '饭前', '餐前', '食前', 'खाने से पहले', 'قبل الأكل', 'قبل الاكل']],
  ['random', ['random', 'aleatorio', 'casuale', 'au hasard', 'zufällig', 'aleatório', '随机', '随時', 'रैंडम', 'عشوائي']],
];

const LB_WORDS = ['lb', 'lbs', 'pound', 'pounds', 'libra', 'libras', 'livre', 'livres', 'pfund', '磅', 'ポンド', 'पाउंड', 'رطل', 'باوند'];
const KG_WORDS = ['kg', 'kilo', 'kilos', 'kilogram', 'kilograms', 'kilogramos', 'chili', 'chilogrammi', 'kilogrammes', 'kilogramm', 'quilos', '公斤', '千克', 'キロ', 'किलो', 'كيلو', 'كغ'];
const MMOL_WORDS = ['mmol', 'millimol', 'milimol', '毫摩尔', 'ミリモル', 'मिलीमोल', 'ملي مول'];
const F_WORDS = ['fahrenheit', '°f', '华氏', '華氏', '華氏', 'फ़ारेनहाइट', 'فهرنهايت'];

const DIGIT_SETS = ['٠١٢٣٤٥٦٧٨٩', '۰۱۲۳۴۵۶۷۸۹', '०१२३४५६७८९', '０１２３４５６７８９'];

/** Chinese / Japanese numerals such as 一百二十 → 120. */
function cjkToNumber(s: string): number {
  const D: Record<string, number> = { 零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
  const U: Record<string, number> = { 十: 10, 百: 100, 千: 1000 };
  let total = 0;
  let cur = 0;
  for (const ch of s) {
    if (ch in D) cur = D[ch];
    else if (ch in U) {
      total += (cur || 1) * U[ch];
      cur = 0;
    }
  }
  return total + cur;
}

/** Lower case, digits in any script → 0-9, spoken decimal points → ".". */
export function normalise(text: string): string {
  let s = text.toLowerCase().normalize('NFC');
  for (const set of DIGIT_SETS) s = s.replace(new RegExp(`[${set}]`, 'g'), (c) => String(set.indexOf(c)));
  // Chinese numerals, also with a spoken decimal point: 三十六点八 → 36.8
  s = s.replace(/([零〇一二两兩三四五六七八九十百千]+)[点點]([零〇一二两兩三四五六七八九]+)/g, (_m, a: string, b: string) => `${cjkToNumber(a)}.${[...b].map((c) => cjkToNumber(c)).join('')}`);
  s = s.replace(/[零〇一二两兩三四五六七八九十百千]+/g, (m) => ` ${cjkToNumber(m)} `);
  // Spoken decimal points between digits: "36 point 8", "36 virgola 8", "36点8"
  s = s.replace(/(\d)\s*(?:point|punto|coma|virgola|virgule|komma|vírgula|virgula|ponto|点|點|ポイント|दशमलव|فاصلة|نقطة)\s*(\d)/g, '$1.$2');
  s = s.replace(/٫/g, '.');
  return s;
}

function findKind(s: string): VoiceKind | undefined {
  let best: { kind: VoiceKind; at: number; len: number } | undefined;
  for (const kind of VOICE_KINDS) {
    for (const w of WORDS[kind]) {
      const at = wordIndex(s, w);
      if (at < 0) continue;
      if (!best || at < best.at || (at === best.at && w.length > best.len)) best = { kind, at, len: w.length };
    }
  }
  return best?.kind;
}

/** Index of a word in the text; short Latin words must stand alone ("bp", not inside "bpm"). */
function wordIndex(s: string, w: string): number {
  if (!/^[a-z0-9 ]+$/.test(w)) return s.indexOf(w);
  const m = new RegExp(`(^|[^a-z0-9])${w.replace(/ /g, '\\s+')}(?![a-z0-9])`).exec(s);
  return m ? m.index + m[1].length : -1;
}

const hasAny = (s: string, ws: string[]) => ws.some((w) => wordIndex(s, w) >= 0);

export interface VoiceResult {
  /** What was understood. Undefined when no measurement word was heard. */
  kind?: VoiceKind;
  /** Numbers in the order they were said. */
  numbers: number[];
  context?: GlucoseContext;
  /** Unit that was said, if any. */
  unit?: 'kg' | 'lb' | 'mmol' | 'mgdl' | 'f' | 'c';
}

export function parseSpeech(text: string): VoiceResult {
  const s = normalise(text);
  let kind = findKind(s);
  const bpLike = /\d{2,3}\s*(?:\/|over|sobre|su|sur|zu|por|à|a)\s*\d{2,3}/.test(s);
  if (!kind && bpLike) kind = 'bloodPressure';
  // Blood pressure is whole numbers ("120,80" is two numbers); others may have decimals ("36,8").
  const numbers =
    kind === 'bloodPressure'
      ? [...s.matchAll(/\d+/g)].map((m) => Number(m[0]))
      : [...s.matchAll(/\d+(?:[.,]\d+)?/g)].map((m) => Number(m[0].replace(',', '.')));
  const out: VoiceResult = { kind, numbers: numbers.filter((n) => Number.isFinite(n) && n > 0) };
  if (kind === 'bloodSugar') {
    out.context = CONTEXT_WORDS.find(([, ws]) => hasAny(s, ws))?.[0];
    if (hasAny(s, MMOL_WORDS)) out.unit = 'mmol';
  }
  if (kind === 'weight') {
    if (hasAny(s, LB_WORDS)) out.unit = 'lb';
    else if (hasAny(s, KG_WORDS)) out.unit = 'kg';
  }
  if (kind === 'temperature' && hasAny(s, F_WORDS)) out.unit = 'f';
  return out;
}

export interface VoiceDefaults {
  weightUnit: 'kg' | 'lb';
  glucoseUnit: 'mgdl' | 'mmol';
}

/**
 * Builds a reading to show on the check screen (never saved by itself).
 * Returns undefined when the numbers do not fit the measurement.
 */
export function toReading(kind: VoiceKind, r: VoiceResult, d: VoiceDefaults, takenAt = new Date().toISOString()): Reading | undefined {
  const [a, b, c] = r.numbers;
  if (a == null) return undefined;
  const base = { id: '', takenAt };
  switch (kind) {
    case 'bloodPressure':
      if (b == null || !(a > b) || a > 300 || b < 20) return undefined;
      return { ...base, kind, systolic: Math.round(a), diastolic: Math.round(b), pulse: c && c >= 20 && c <= 250 ? Math.round(c) : undefined };
    case 'heartRate':
    case 'pulse':
      return a >= 20 && a <= 250 ? { ...base, kind, bpm: Math.round(a) } : undefined;
    case 'spo2':
      return a >= 50 && a <= 100 ? { ...base, kind, percent: Math.round(a) } : undefined;
    case 'temperature': {
      const celsius = r.unit === 'f' || a > 45 ? fToC(a) : a;
      return celsius >= 30 && celsius <= 45 ? { ...base, kind, celsius: Math.round(celsius * 100) / 100 } : undefined;
    }
    case 'weight': {
      const kg = toKg(a, r.unit === 'lb' || r.unit === 'kg' ? r.unit : d.weightUnit);
      return kg > 1 && kg < 400 ? { ...base, kind, kg } : undefined;
    }
    case 'bloodSugar': {
      // Without a unit, small numbers are mmol/L and larger ones mg/dL.
      const unit = r.unit === 'mmol' ? 'mmol' : r.unit === 'mgdl' ? 'mgdl' : a < 35 ? 'mmol' : 'mgdl';
      const mgdl = toMgdl(a, unit);
      return mgdl >= 10 && mgdl <= 900 ? { ...base, kind, mgdl, context: r.context ?? 'random' } : undefined;
    }
  }
  return undefined;
}

/** Locale for the browser's speech recogniser for each app language. */
export const SPEECH_LOCALE: Record<string, string> = {
  en: 'en-US',
  zh: 'zh-CN',
  es: 'es-ES',
  it: 'it-IT',
  fr: 'fr-FR',
  de: 'de-DE',
  pt: 'pt-BR',
  ja: 'ja-JP',
  hi: 'hi-IN',
  ar: 'ar-SA',
};

export function speechLocale(code: string): string {
  const nav = typeof navigator !== 'undefined' ? navigator.language : '';
  // Keep the person's own region (en-GB, pt-PT…) when it is the same language.
  if (nav && nav.split('-')[0] === code && nav.includes('-')) return nav;
  return SPEECH_LOCALE[code] ?? 'en-US';
}
