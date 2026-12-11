// Catalog of non-imaging laboratory tests (blood, serum, urine, serology…).
// Each test has a default (canonical) unit used for storage, other units it can
// be entered or shown in, an adult reference range with its source, names in
// every app language, and extra spellings that help read scanned reports.
//
// Reference ranges are for adults and are shown for reference only. Labs use
// different methods, so the range printed on the person's own report comes
// first: when one is entered, it is used instead of the built-in range.

import { HBA1C_BANDS, lipidBands, type Classification, type Band, type LipidKey } from './ranges';

export type LabCategory =
  | 'cbc'
  | 'coag'
  | 'diabetes'
  | 'kidney'
  | 'electrolytes'
  | 'liver'
  | 'pancreas'
  | 'lipids'
  | 'thyroid'
  | 'iron'
  | 'inflammation'
  | 'cardiac'
  | 'hormones'
  | 'immunology'
  | 'serology'
  | 'tumour'
  | 'urine';

export const LAB_CATEGORIES: LabCategory[] = [
  'cbc',
  'urine',
  'thyroid',
  'liver',
  'kidney',
  'electrolytes',
  'lipids',
  'diabetes',
  'iron',
  'inflammation',
  'cardiac',
  'coag',
  'pancreas',
  'hormones',
  'immunology',
  'serology',
  'tumour',
];

/** Sets of answers for tests whose result is a word, not a number. */
export type QualSet = 'posneg' | 'dip' | 'amount' | 'colour' | 'clarity' | 'ubg';
export const QUAL_OPTIONS: Record<QualSet, string[]> = {
  posneg: ['negative', 'positive', 'equivocal'],
  dip: ['negative', 'trace', '1+', '2+', '3+', '4+'],
  amount: ['nil', 'few', 'moderate', 'many'],
  colour: ['paleYellow', 'yellow', 'darkYellow', 'amber', 'red', 'brown', 'other'],
  clarity: ['clear', 'slightlyTurbid', 'turbid'],
  ubg: ['normal', '1+', '2+', '3+', '4+'],
};
/** The answers that count as expected (normal). */
export const QUAL_NORMAL: Record<QualSet, string[]> = {
  posneg: ['negative'],
  dip: ['negative'],
  amount: ['nil', 'few'],
  colour: ['paleYellow', 'yellow', 'darkYellow'],
  clarity: ['clear'],
  ubg: ['normal'],
};

/** Another unit: value in the default unit = value in this unit × factor. */
export interface AltUnit {
  u: string;
  f: number;
}

export interface LabRef {
  lo?: number;
  hi?: number;
  /** Sex-specific limits [lo, hi] (either may be undefined). */
  f?: [number | undefined, number | undefined];
  m?: [number | undefined, number | undefined];
  /** Source id in SOURCES. */
  src: string;
}

/** Tests that already have their own section are saved there (blood glucose → Blood sugar). */
export type LabRoute = 'bs:fasting' | 'bs:random';

export interface LabTest {
  id: string;
  cat: LabCategory;
  /** Default unit (storage). Empty for qualitative or unitless tests. */
  unit: string;
  alts: AltUnit[];
  dp: number;
  qual?: QualSet;
  /** Display numbers as a titre (1:80). */
  titer?: boolean;
  ref?: LabRef;
  route?: LabRoute;
  /** Names: en, zh, es, it, fr, de, pt, ja, hi, ar. */
  names: Record<string, string>;
  /** Abbreviations and other spellings seen on reports. */
  aliases: string[];
}

const LANGS = ['en', 'zh', 'es', 'it', 'fr', 'de', 'pt', 'ja', 'hi', 'ar'];

// Common unit sets.
const K_UL: AltUnit[] = [
  { u: '×10⁹/L', f: 1 },
  { u: '/µL', f: 0.001 },
  { u: '/mm³', f: 0.001 },
];
const GDL: AltUnit[] = [{ u: 'g/L', f: 0.1 }];
const MGDL_MGL: AltUnit[] = [{ u: 'mg/L', f: 0.1 }];
const NG_UG: AltUnit[] = [{ u: 'µg/L', f: 1 }];
const PG_NG: AltUnit[] = [{ u: 'ng/L', f: 1 }];
const IU_ML: AltUnit[] = [{ u: 'kIU/L', f: 1 }];

type Def = [
  id: string,
  cat: LabCategory,
  unit: string,
  alts: AltUnit[],
  dp: number,
  ref: LabRef | undefined,
  names: string,
  aliases: string,
  extra?: Partial<Pick<LabTest, 'qual' | 'titer' | 'route'>>,
];

const A = 'abim_lab';
const r = (lo: number | undefined, hi: number | undefined, src = A): LabRef => ({ lo, hi, src });
const rs = (f: [number | undefined, number | undefined], m: [number | undefined, number | undefined], src = A): LabRef => ({ f, m, src });

const DEFS: Def[] = [
  // ---- Complete blood count -------------------------------------------------
  ['hb', 'cbc', 'g/dL', [...GDL, { u: 'mmol/L', f: 1.611 }], 1, rs([12, 16], [14, 18]), 'Haemoglobin|血红蛋白|Hemoglobina|Emoglobina|Hémoglobine|Hämoglobin|Hemoglobina|ヘモグロビン|हीमोग्लोबिन|الهيموغلوبين', 'Hb|Hgb|Hemoglobin|HGB|Haemoglobin|血色素|血紅素|血红素|Hämoglobin|Hemoglobine|هيموجلوبين|هيموغلوبين|血色素量'],
  ['hct', 'cbc', '%', [{ u: 'L/L', f: 100 }], 1, rs([37, 47], [42, 50]), 'Haematocrit (PCV)|红细胞压积|Hematocrito|Ematocrito|Hématocrite|Hämatokrit|Hematócrito|ヘマトクリット|हीमैटोक्रिट|الهيماتوكريت', 'Hct|PCV|Hematocrit|Packed cell volume|HCT|Ht|压积|红细胞比容|ヘマトクリット値|Hkt|هيماتوكريت'],
  ['rbc', 'cbc', '×10⁶/µL', [{ u: '×10¹²/L', f: 1 }, { u: 'million/mm³', f: 1 }], 2, r(4.2, 5.9), 'Red blood cells (RBC)|红细胞计数|Glóbulos rojos (hematíes)|Globuli rossi|Globules rouges|Erythrozyten|Hemácias|赤血球数|लाल रक्त कोशिकाएं|كريات الدم الحمراء', 'RBC|Red cell count|Erythrocytes|Red blood cell count|Total RBC count|红细胞|紅血球|Hematíes|Eritrocitos|Eritrociti|Hématies|Érythrocytes|Ery|Eritrócitos|赤血球|RBC Count|كرات الدم الحمراء'],
  ['wbc', 'cbc', '×10³/µL', K_UL, 1, r(4, 11), 'White blood cells (WBC)|白细胞计数|Glóbulos blancos (leucocitos)|Globuli bianchi|Globules blancs|Leukozyten|Leucócitos|白血球数|श्वेत रक्त कोशिकाएं|كريات الدم البيضاء', 'WBC|TLC|White blood cell count|White cell count|Total leucocyte count|Total leukocyte count|Leukocytes|White cell count|WBC count|Total WBC count|白细胞|白血球|Leucocitos|Leucociti|Leucocytes|Leukos|Leuco|كرات الدم البيضاء'],
  ['plt', 'cbc', '×10³/µL', K_UL, 0, r(150, 450), 'Platelets|血小板计数|Plaquetas|Piastrine|Plaquettes|Thrombozyten|Plaquetas|血小板数|प्लेटलेट्स|الصفائح الدموية', 'PLT|Platelet count|Thrombocytes|血小板|Plaquettes|Thrombos|Piastrine|प्लेटलेट|صفائح'],
  ['mcv', 'cbc', 'fL', [], 1, r(80, 98), 'MCV (mean cell volume)|平均红细胞体积|VCM|MCV|VGM|MCV|VCM|MCV|एमसीवी|متوسط حجم الكرية', 'MCV|Mean corpuscular volume|VCM|VGM|平均红细胞体积|平均赤血球容積'],
  ['mch', 'cbc', 'pg', [], 1, r(28, 32), 'MCH (mean cell haemoglobin)|平均红细胞血红蛋白量|HCM|MCH|TCMH|MCH|HCM|MCH|एमसीएच|متوسط هيموغلوبين الكرية', 'MCH|Mean corpuscular hemoglobin|HCM|TCMH|平均赤血球ヘモグロビン量'],
  ['mchc', 'cbc', 'g/dL', GDL, 1, r(33, 36), 'MCHC|平均红细胞血红蛋白浓度|CHCM|MCHC|CCMH|MCHC|CHCM|MCHC|एमसीएचसी|تركيز هيموغلوبين الكرية', 'MCHC|CHCM|CCMH|平均赤血球ヘモグロビン濃度'],
  ['rdw', 'cbc', '%', [], 1, r(9, 14.5), 'RDW (red cell distribution width)|红细胞分布宽度|ADE (RDW)|RDW|IDR (RDW)|RDW|RDW|RDW|आरडीडब्ल्यू|عرض توزيع الكريات الحمراء', 'RDW|RDW-CV|Red cell distribution width|红细胞分布宽度|ADE|IDR'],
  ['mpv', 'cbc', 'fL', [], 1, undefined, 'MPV (mean platelet volume)|平均血小板体积|VPM|MPV|VPM|MPV|VPM|MPV|एमपीवी|متوسط حجم الصفائح', 'MPV|VPM|Mean platelet volume|平均血小板体积'],
  ['neut', 'cbc', '×10³/µL', K_UL, 2, r(2, 8.25), 'Neutrophils (absolute)|中性粒细胞绝对值|Neutrófilos (absolutos)|Neutrofili (assoluti)|Neutrophiles (absolus)|Neutrophile (absolut)|Neutrófilos (absolutos)|好中球数|न्यूट्रोफिल (कुल)|العدلات (مطلق)', 'ANC|Absolute neutrophil count|Neutrophils#|NEUT#|Neu#|中性粒细胞数|好中球数'],
  ['lymph', 'cbc', '×10³/µL', K_UL, 2, r(1.2, 4.95), 'Lymphocytes (absolute)|淋巴细胞绝对值|Linfocitos (absolutos)|Linfociti (assoluti)|Lymphocytes (absolus)|Lymphozyten (absolut)|Linfócitos (absolutos)|リンパ球数|लिम्फोसाइट (कुल)|الخلايا اللمفاوية (مطلق)', 'ALC|Absolute lymphocyte count|LYMPH#|Lym#|淋巴细胞数|リンパ球数'],
  ['mono', 'cbc', '×10³/µL', K_UL, 2, r(0, 0.66), 'Monocytes (absolute)|单核细胞绝对值|Monocitos (absolutos)|Monociti (assoluti)|Monocytes (absolus)|Monozyten (absolut)|Monócitos (absolutos)|単球数|मोनोसाइट (कुल)|الوحيدات (مطلق)', 'MONO#|Mon#|Absolute monocyte count|单核细胞数|単球数'],
  ['eos', 'cbc', '×10³/µL', K_UL, 2, r(0, 0.33), 'Eosinophils (absolute)|嗜酸性粒细胞绝对值|Eosinófilos (absolutos)|Eosinofili (assoluti)|Éosinophiles (absolus)|Eosinophile (absolut)|Eosinófilos (absolutos)|好酸球数|ईोसिनोफिल (कुल)|الحمضات (مطلق)', 'AEC|Absolute eosinophil count|EOS#|Eo#|嗜酸性粒细胞数|好酸球数'],
  ['baso', 'cbc', '×10³/µL', K_UL, 2, r(0, 0.11), 'Basophils (absolute)|嗜碱性粒细胞绝对值|Basófilos (absolutos)|Basofili (assoluti)|Basophiles (absolus)|Basophile (absolut)|Basófilos (absolutos)|好塩基球数|बेसोफिल (कुल)|القعدات (مطلق)', 'BASO#|Ba#|Absolute basophil count|嗜碱性粒细胞数|好塩基球数'],
  ['neutp', 'cbc', '%', [], 1, undefined, 'Neutrophils %|中性粒细胞百分比|Neutrófilos %|Neutrofili %|Neutrophiles %|Neutrophile %|Neutrófilos %|好中球 %|न्यूट्रोफिल %|العدلات %', 'Neutrophils|Neutrophil|NEUT%|Neu%|Polymorphs|Segmented|中性粒细胞|好中球|Neutrófilos|Neutrofili|Neutrophiles|Neutrophile|Segmentkernige|न्यूट्रोफिल|العدلات'],
  ['lymphp', 'cbc', '%', [], 1, undefined, 'Lymphocytes %|淋巴细胞百分比|Linfocitos %|Linfociti %|Lymphocytes %|Lymphozyten %|Linfócitos %|リンパ球 %|लिम्फोसाइट %|الخلايا اللمفاوية %', 'Lymphocytes|Lymphocyte|LYMPH%|Lym%|淋巴细胞|リンパ球|Linfocitos|Linfociti|Lymphozyten|Linfócitos|लिम्फोसाइट|اللمفاويات'],
  ['monop', 'cbc', '%', [], 1, undefined, 'Monocytes %|单核细胞百分比|Monocitos %|Monociti %|Monocytes %|Monozyten %|Monócitos %|単球 %|मोनोसाइट %|الوحيدات %', 'Monocytes|Monocyte|MONO%|Mon%|单核细胞|単球|Monocitos|Monociti|Monozyten|Monócitos|मोनोसाइट|الوحيدات'],
  ['eosp', 'cbc', '%', [], 1, r(0, 3), 'Eosinophils %|嗜酸性粒细胞百分比|Eosinófilos %|Eosinofili %|Éosinophiles %|Eosinophile %|Eosinófilos %|好酸球 %|ईोसिनोफिल %|الحمضات %', 'Eosinophils|Eosinophil|EOS%|Eo%|嗜酸性粒细胞|好酸球|Eosinófilos|Eosinofili|Éosinophiles|Eosinophile|ईोसिनोफिल|الحمضات'],
  ['basop', 'cbc', '%', [], 1, r(0, 1), 'Basophils %|嗜碱性粒细胞百分比|Basófilos %|Basofili %|Basophiles %|Basophile %|Basófilos %|好塩基球 %|बेसोफिल %|القعدات %', 'Basophils|Basophil|BASO%|Ba%|嗜碱性粒细胞|好塩基球|Basófilos|Basofili|Basophiles|Basophile|बेसोफिल|القعدات'],
  ['retic', 'cbc', '%', [], 1, r(0.5, 1.5), 'Reticulocytes|网织红细胞|Reticulocitos|Reticolociti|Réticulocytes|Retikulozyten|Reticulócitos|網赤血球|रेटिकुलोसाइट|الخلايا الشبكية', 'Retic|Reticulocyte count|RET%|网织红细胞|網状赤血球'],
  ['esr', 'cbc', 'mm/h', [], 0, rs([0, 20], [0, 15]), 'ESR (sed rate)|红细胞沉降率|VSG|VES|VS|BSG (Blutsenkung)|VHS|赤沈|ईएसआर|سرعة الترسيب', 'ESR|Erythrocyte sedimentation rate|Sed rate|血沉|赤血球沈降速度|VSG|VES|VS|BSG|BSR|Blutsenkung|VHS|ई.एस.आर|سرعة الترسب'],

  // ---- Coagulation -----------------------------------------------------------
  ['pt', 'coag', 's', [], 1, r(11, 13), 'Prothrombin time (PT)|凝血酶原时间|Tiempo de protrombina|Tempo di protrombina|Temps de prothrombine|Prothrombinzeit|Tempo de protrombina|プロトロンビン時間|प्रोथ्रोम्बिन टाइम|زمن البروثرومبين', 'PT|Prothrombin time|TP|PT sec|凝血酶原时间|プロトロンビン時間|Quick|TP|زمن البروثرومبين'],
  ['inr', 'coag', '', [], 2, undefined, 'INR|国际标准化比值|INR|INR|INR|INR|INR|INR|आईएनआर|INR', 'INR|PT-INR|International normalized ratio|国际标准化比值'],
  ['aptt', 'coag', 's', [], 1, r(25, 35), 'APTT|活化部分凝血活酶时间|TTPa|aPTT|TCA|aPTT (PTT)|TTPa|APTT|एपीटीटी|زمن الثرومبوبلاستين الجزئي', 'APTT|aPTT|PTT|Activated partial thromboplastin time|TTPa|TCA|TTPA|活化部分凝血活酶时间|活性化部分トロンボプラスチン時間'],
  ['fib', 'coag', 'mg/dL', [{ u: 'g/L', f: 100 }], 0, r(200, 400), 'Fibrinogen|纤维蛋白原|Fibrinógeno|Fibrinogeno|Fibrinogène|Fibrinogen|Fibrinogênio|フィブリノゲン|फाइब्रिनोजेन|الفيبرينوجين', 'Fibrinogen|FIB|纤维蛋白原|フィブリノーゲン'],
  ['ddimer', 'coag', 'µg/mL FEU', [{ u: 'mg/L FEU', f: 1 }, { u: 'ng/mL FEU', f: 0.001 }], 2, r(undefined, 0.5), 'D-dimer|D-二聚体|Dímero D|D-dimero|D-dimères|D-Dimere|D-dímero|Dダイマー|डी-डाइमर|دي-دايمر', 'D-dimer|D dimer|DDimer|D-二聚体|Dダイマー|D-Dimer'],

  // ---- Diabetes ----------------------------------------------------------------
  ['glu_f', 'diabetes', 'mg/dL', [{ u: 'mmol/L', f: 18.016 }], 0, r(70, 99, 'ada'), 'Fasting glucose|空腹血糖|Glucosa en ayunas|Glicemia a digiuno|Glycémie à jeun|Nüchternglukose|Glicemia de jejum|空腹時血糖|फास्टिंग ग्लूकोज|سكر صائم', 'FBS|FBG|FPG|Fasting blood sugar|Fasting plasma glucose|Glucose fasting|Glucose, fasting|空腹血糖|空腹時血糖|Glucosa basal|Glicemia basale|Nüchtern-Glukose|Glicose em jejum|फास्टिंग शुगर|سكر الصيام', { route: 'bs:fasting' }],
  ['glu_r', 'diabetes', 'mg/dL', [{ u: 'mmol/L', f: 18.016 }], 0, undefined, 'Glucose (random)|随机血糖|Glucosa (al azar)|Glicemia (casuale)|Glycémie (aléatoire)|Glukose (zufällig)|Glicemia (casual)|随時血糖|रैंडम ग्लूकोज|سكر عشوائي', 'RBS|RBG|Random blood sugar|Glucose random|Glucose|Blood glucose|Blood sugar|血糖|葡萄糖|Glucosa|Glicemia|Glycémie|Glucose|Glukose|Glicose|血糖値|ग्लूकोज|الجلوكوز|سكر الدم', { route: 'bs:random' }],
  ['hba1c', 'diabetes', '%', [{ u: 'mmol/mol', f: 0 }], 1, r(undefined, 5.6, 'ada'), 'HbA1c|糖化血红蛋白|HbA1c|HbA1c|HbA1c|HbA1c|HbA1c|HbA1c|एचबीए1सी|الهيموغلوبين السكري', 'HbA1c|A1c|HbA1C|Glycated haemoglobin|Glycosylated hemoglobin|Glycated hemoglobin|Hemoglobin A1c|糖化血红蛋白|糖化血色素|ヘモグロビンA1c|Hemoglobina glicada|Emoglobina glicata|Hémoglobine glyquée|Glykohämoglobin|Hemoglobina glicada|الهيموجلوبين السكري'],
  ['insulin', 'diabetes', 'µU/mL', [{ u: 'pmol/L', f: 1 / 6 }, { u: 'mU/L', f: 1 }], 1, r(undefined, 20), 'Insulin (fasting)|胰岛素(空腹)|Insulina (en ayunas)|Insulina (a digiuno)|Insuline (à jeun)|Insulin (nüchtern)|Insulina (jejum)|インスリン(空腹時)|इंसुलिन (उपवास)|الأنسولين (صائم)', 'Insulin|Fasting insulin|胰岛素|インスリン|Insulina|Insuline|इंसुलिन|الأنسولين'],
  ['cpep', 'diabetes', 'ng/mL', [{ u: 'nmol/L', f: 3.02 }, { u: 'pmol/L', f: 0.00302 }], 2, undefined, 'C-peptide|C肽|Péptido C|Peptide C|Peptide C|C-Peptid|Peptídeo C|Cペプチド|सी-पेप्टाइड|الببتيد سي', 'C-peptide|C peptide|C肽|Cペプチド|C-Peptid'],

  // ---- Kidney ------------------------------------------------------------------
  ['creat', 'kidney', 'mg/dL', [{ u: 'µmol/L', f: 1 / 88.4 }], 2, rs([0.5, 1.1], [0.7, 1.3]), 'Creatinine|肌酐|Creatinina|Creatinina|Créatinine|Kreatinin|Creatinina|クレアチニン|क्रिएटिनिन|الكرياتينين', 'Creatinine|S. Creatinine|Serum creatinine|Creat|CRE|Cr|SCr|肌酐|クレアチニン|Créat|Kreatinin|क्रिएटिनिन|كرياتينين'],
  ['bun', 'kidney', 'mg/dL', [{ u: 'mmol/L (urea)', f: 2.8 }], 0, r(8, 20), 'Urea nitrogen (BUN)|尿素氮|Nitrógeno ureico (BUN)|Azoto ureico (BUN)|Azote uréique (BUN)|Harnstoff-Stickstoff (BUN)|Nitrogênio ureico (BUN)|尿素窒素|ब्लड यूरिया नाइट्रोजन|نيتروجين اليوريا', 'BUN|Blood urea nitrogen|Urea nitrogen|尿素氮|尿素窒素|UN|نيتروجين يوريا الدم'],
  ['urea', 'kidney', 'mg/dL', [{ u: 'mmol/L', f: 6.006 }], 0, undefined, 'Urea|尿素|Urea|Urea (azotemia)|Urée|Harnstoff|Ureia|尿素|यूरिया|اليوريا', 'Urea|Blood urea|S. Urea|Serum urea|尿素|Urée|Harnstoff|Ureia|Azotemia|ब्लड यूरिया|يوريا'],
  ['egfr', 'kidney', 'mL/min/1.73m²', [], 0, { lo: 90, src: 'kdigo' }, 'eGFR|估算肾小球滤过率|TFGe|eGFR (VFG stimata)|DFGe|eGFR|TFGe|eGFR|ईजीएफआर|معدل الترشيح الكبيبي', 'eGFR|GFR|Estimated GFR|CKD-EPI|估算肾小球滤过率|eGFR|TFG|DFG|VFG|معدل الترشيح'],
  ['uric', 'kidney', 'mg/dL', [{ u: 'µmol/L', f: 1 / 59.48 }], 1, r(3, 7), 'Uric acid|尿酸|Ácido úrico|Acido urico|Acide urique|Harnsäure|Ácido úrico|尿酸|यूरिक एसिड|حمض اليوريك', 'Uric acid|S. Uric acid|UA|URIC|尿酸|Ácido úrico|Acido urico|Acide urique|Harnsäure|यूरिक एसिड|حمض البوليك'],
  ['cysc', 'kidney', 'mg/L', [], 2, undefined, 'Cystatin C|胱抑素C|Cistatina C|Cistatina C|Cystatine C|Cystatin C|Cistatina C|シスタチンC|सिस्टैटिन सी|سيستاتين سي', 'Cystatin C|CysC|胱抑素C|シスタチンC'],

  // ---- Electrolytes and minerals -----------------------------------------------
  ['na', 'electrolytes', 'mmol/L', [{ u: 'mEq/L', f: 1 }], 0, r(136, 145), 'Sodium|钠|Sodio|Sodio|Sodium|Natrium|Sódio|ナトリウム|सोडियम|الصوديوم', 'Sodium|Na|Na+|S. Sodium|钠|ナトリウム|Natrium|Sódio|सोडियम|صوديوم'],
  ['k', 'electrolytes', 'mmol/L', [{ u: 'mEq/L', f: 1 }], 1, r(3.5, 5), 'Potassium|钾|Potasio|Potassio|Potassium|Kalium|Potássio|カリウム|पोटैशियम|البوتاسيوم', 'Potassium|K|K+|S. Potassium|钾|カリウム|Kalium|Potasio|Potássio|पोटेशियम|بوتاسيوم'],
  ['cl', 'electrolytes', 'mmol/L', [{ u: 'mEq/L', f: 1 }], 0, r(98, 106), 'Chloride|氯|Cloruro|Cloruro|Chlorure|Chlorid|Cloreto|クロール|क्लोराइड|الكلوريد', 'Chloride|Cl|Cl-|氯|クロール|Chlorid|Cloreto|Chlorures|क्लोराइड|كلوريد'],
  ['hco3', 'electrolytes', 'mmol/L', [{ u: 'mEq/L', f: 1 }], 0, r(23, 28), 'Bicarbonate (CO₂)|碳酸氢盐|Bicarbonato|Bicarbonato|Bicarbonates|Bikarbonat|Bicarbonato|重炭酸|बाइकार्बोनेट|البيكربونات', 'Bicarbonate|HCO3|CO2|Total CO2|TCO2|碳酸氢根|重炭酸塩|Bicarbonatos|Hydrogencarbonat|بيكربونات'],
  ['ca', 'electrolytes', 'mg/dL', [{ u: 'mmol/L', f: 4.008 }], 1, r(8.6, 10.2), 'Calcium|钙|Calcio|Calcio|Calcium|Kalzium|Cálcio|カルシウム|कैल्शियम|الكالسيوم', 'Calcium|Ca|Total calcium|S. Calcium|钙|カルシウム|Calcio|Kalzium|Calcium total|Cálcio|कैल्शियम|كالسيوم'],
  ['phos', 'electrolytes', 'mg/dL', [{ u: 'mmol/L', f: 3.097 }], 1, r(3, 4.5), 'Phosphorus|磷|Fósforo|Fosforo|Phosphore|Phosphat|Fósforo|リン|फॉस्फोरस|الفوسفور', 'Phosphorus|Phosphate|PO4|P|Inorganic phosphorus|磷|无机磷|リン|無機リン|Fósforo|Fosfato|Phosphate|Phosphat|फास्फोरस|فوسفور'],
  ['mg', 'electrolytes', 'mg/dL', [{ u: 'mmol/L', f: 2.431 }], 1, r(1.6, 2.6), 'Magnesium|镁|Magnesio|Magnesio|Magnésium|Magnesium|Magnésio|マグネシウム|मैग्नीशियम|المغنيسيوم', 'Magnesium|Mg|镁|マグネシウム|Magnesio|Magnésio|मैग्नीशियम|مغنيسيوم'],
  ['osm', 'electrolytes', 'mOsm/kg', [], 0, r(275, 295), 'Osmolality (serum)|血浆渗透压|Osmolalidad|Osmolalità|Osmolalité|Osmolalität|Osmolalidade|浸透圧|ऑस्मोलैलिटी|الأسمولية', 'Osmolality|Serum osmolality|Osm|渗透压|浸透圧'],

  // ---- Liver -------------------------------------------------------------------
  ['alt', 'liver', 'U/L', [{ u: 'µkat/L', f: 60 }], 0, r(10, 40), 'ALT (SGPT)|丙氨酸氨基转移酶|ALT (GPT)|ALT (GPT)|ALAT (TGP)|ALT (GPT)|ALT (TGP)|ALT (GPT)|एएलटी (एसजीपीटी)|ALT', 'ALT|SGPT|ALAT|GPT|TGP|Alanine aminotransferase|Alanine transaminase|丙氨酸氨基转移酶|谷丙转氨酶|ALT(GPT)|GPT|ALT/SGPT'],
  ['ast', 'liver', 'U/L', [{ u: 'µkat/L', f: 60 }], 0, r(10, 40), 'AST (SGOT)|天门冬氨酸氨基转移酶|AST (GOT)|AST (GOT)|ASAT (TGO)|AST (GOT)|AST (TGO)|AST (GOT)|एएसटी (एसजीओटी)|AST', 'AST|SGOT|ASAT|GOT|TGO|Aspartate aminotransferase|Aspartate transaminase|天门冬氨酸氨基转移酶|谷草转氨酶|AST(GOT)|AST/SGOT'],
  ['alp', 'liver', 'U/L', [{ u: 'µkat/L', f: 60 }], 0, r(30, 120), 'Alkaline phosphatase (ALP)|碱性磷酸酶|Fosfatasa alcalina|Fosfatasi alcalina|Phosphatases alcalines|Alkalische Phosphatase|Fosfatase alcalina|ALP|क्षारीय फॉस्फेटेज|الفوسفاتاز القلوي', 'ALP|Alk Phos|Alkaline phosphatase|AP|SAP|PAL|FA|碱性磷酸酶|アルカリホスファターゼ|Fosfatasa alcalina|Phosphatase alcaline|AP|الفوسفاتيز القلوي'],
  ['ggt', 'liver', 'U/L', [], 0, rs([8, 40], [9, 50]), 'GGT (gamma-GT)|γ-谷氨酰转移酶|GGT|GGT (gamma GT)|GGT (gamma GT)|Gamma-GT|GGT|γ-GTP|जीजीटी|GGT', 'GGT|Gamma GT|GGTP|γ-GT|γ-GTP|Gamma-glutamyl transferase|γ-谷氨酰转移酶|谷氨酰转肽酶|Gamma-GT|γGT|جاما جي تي'],
  ['tbil', 'liver', 'mg/dL', [{ u: 'µmol/L', f: 1 / 17.1 }], 1, r(0.3, 1), 'Bilirubin (total)|总胆红素|Bilirrubina total|Bilirubina totale|Bilirubine totale|Bilirubin gesamt|Bilirrubina total|総ビリルビン|बिलीरुबिन (कुल)|البيليروبين الكلي', 'Total bilirubin|T. Bilirubin|Bilirubin total|TBIL|T-Bil|S. Bilirubin|Bilirubin|总胆红素|総ビリルビン|Bilirrubina total|Bilirubina totale|Bilirubine totale|Gesamtbilirubin|कुल बिलीरुबिन|البيليروبين الكلي'],
  ['dbil', 'liver', 'mg/dL', [{ u: 'µmol/L', f: 1 / 17.1 }], 1, r(0.1, 0.3), 'Bilirubin (direct)|直接胆红素|Bilirrubina directa|Bilirubina diretta|Bilirubine directe|Bilirubin direkt|Bilirrubina direta|直接ビリルビン|बिलीरुबिन (प्रत्यक्ष)|البيليروبين المباشر', 'Direct bilirubin|D. Bilirubin|Conjugated bilirubin|DBIL|D-Bil|直接胆红素|直接ビリルビン|Bilirrubina directa|Bilirubina diretta|Bilirubine conjuguée|Direktes Bilirubin|प्रत्यक्ष बिलीरुबिन'],
  ['alb', 'liver', 'g/dL', GDL, 1, r(3.5, 5.5), 'Albumin|白蛋白|Albúmina|Albumina|Albumine|Albumin|Albumina|アルブミン|एल्ब्यूमिन|الألبومين', 'Albumin|ALB|S. Albumin|白蛋白|白蛋白|アルブミン|Albúmina|Albumina|Albumine|एल्बुमिन|ألبومين'],
  ['tprot', 'liver', 'g/dL', GDL, 1, r(5.5, 9), 'Total protein|总蛋白|Proteínas totales|Proteine totali|Protéines totales|Gesamteiweiß|Proteínas totais|総蛋白|कुल प्रोटीन|البروتين الكلي', 'Total protein|TP|Protein total|S. Protein|总蛋白|総蛋白|総タンパク|Proteínas totales|Proteine totali|Protides totaux|Gesamtprotein|कुल प्रोटीन|البروتين الكلي'],
  ['glob', 'liver', 'g/dL', GDL, 1, undefined, 'Globulin|球蛋白|Globulina|Globuline|Globuline|Globulin|Globulina|グロブリン|ग्लोब्युलिन|الجلوبيولين', 'Globulin|GLOB|球蛋白|グロブリン|Globulina|Globulines'],
  ['ldh', 'liver', 'U/L', [], 0, r(80, 225), 'LDH|乳酸脱氢酶|LDH|LDH|LDH|LDH|LDH|LDH|एलडीएच|LDH', 'LDH|LD|Lactate dehydrogenase|乳酸脱氢酶|乳酸脱水素酵素|Lactato deshidrogenasa|Laktatdehydrogenase'],

  // ---- Pancreas ----------------------------------------------------------------
  ['amyl', 'pancreas', 'U/L', [], 0, r(25, 125), 'Amylase|淀粉酶|Amilasa|Amilasi|Amylase|Amylase|Amilase|アミラーゼ|एमाइलेज|الأميليز', 'Amylase|AMY|淀粉酶|アミラーゼ|Amilasa|Amilasi|Amilase|अमाइलेज|أميليز'],
  ['lip', 'pancreas', 'U/L', [], 0, r(10, 140), 'Lipase|脂肪酶|Lipasa|Lipasi|Lipase|Lipase|Lipase|リパーゼ|लाइपेज|الليباز', 'Lipase|LPS|脂肪酶|リパーゼ|Lipasa|Lipasi|लाइपेज|ليباز'],

  // ---- Lipids (saved in the Lab results section) ---------------------------------
  ['chol', 'lipids', 'mg/dL', [{ u: 'mmol/L', f: 38.67 }], 0, r(undefined, 199, 'ncep_atp3'), 'Total cholesterol|总胆固醇|Colesterol total|Colesterolo totale|Cholestérol total|Gesamtcholesterin|Colesterol total|総コレステロール|कुल कोलेस्ट्रॉल|الكوليسترول الكلي', 'Total cholesterol|Cholesterol total|Cholesterol|S. Cholesterol|TC|T-CHO|CHOL|总胆固醇|胆固醇|総コレステロール|Colesterol|Colesterolo|Cholestérol|Cholesterin|कोलेस्ट्रॉल|الكوليسترول'],
  ['ldl', 'lipids', 'mg/dL', [{ u: 'mmol/L', f: 38.67 }], 0, r(undefined, 129, 'ncep_atp3'), 'LDL cholesterol|低密度脂蛋白胆固醇|Colesterol LDL|Colesterolo LDL|Cholestérol LDL|LDL-Cholesterin|Colesterol LDL|LDLコレステロール|एलडीएल कोलेस्ट्रॉल|كوليسترول LDL', 'LDL|LDL-C|LDL cholesterol|LDL Direct|LDL-Cholesterol|低密度脂蛋白|LDL-コレステロール|LDLコレステロール|Colesterol LDL|एलडीएल'],
  ['hdl', 'lipids', 'mg/dL', [{ u: 'mmol/L', f: 38.67 }], 0, rs([50, undefined], [40, undefined], 'ncep_atp3'), 'HDL cholesterol|高密度脂蛋白胆固醇|Colesterol HDL|Colesterolo HDL|Cholestérol HDL|HDL-Cholesterin|Colesterol HDL|HDLコレステロール|एचडीएल कोलेस्ट्रॉल|كوليسترول HDL', 'HDL|HDL-C|HDL cholesterol|HDL-Cholesterol|高密度脂蛋白|HDL-コレステロール|HDLコレステロール|Colesterol HDL|एचडीएल'],
  ['tg', 'lipids', 'mg/dL', [{ u: 'mmol/L', f: 88.57 }], 0, r(undefined, 149, 'ncep_atp3'), 'Triglycerides|甘油三酯|Triglicéridos|Trigliceridi|Triglycérides|Triglyzeride|Triglicerídeos|中性脂肪|ट्राइग्लिसराइड्स|الدهون الثلاثية', 'Triglycerides|Triglyceride|TG|TRIG|S. Triglycerides|甘油三酯|中性脂肪|トリグリセリド|Triglicéridos|Trigliceridi|Triglycérides|Triglyceride|Triglyzeride|Triglicerídeos|ट्राइग्लिसराइड|الدهون الثلاثية|الشحوم الثلاثية'],
  ['vldl', 'lipids', 'mg/dL', [{ u: 'mmol/L', f: 38.67 }], 0, undefined, 'VLDL cholesterol|极低密度脂蛋白|Colesterol VLDL|Colesterolo VLDL|Cholestérol VLDL|VLDL-Cholesterin|Colesterol VLDL|VLDLコレステロール|वीएलडीएल|كوليسترول VLDL', 'VLDL|VLDL-C|VLDL cholesterol|极低密度脂蛋白'],
  ['nonhdl', 'lipids', 'mg/dL', [{ u: 'mmol/L', f: 38.67 }], 0, undefined, 'Non-HDL cholesterol|非高密度脂蛋白胆固醇|Colesterol no HDL|Colesterolo non-HDL|Cholestérol non-HDL|Non-HDL-Cholesterin|Colesterol não-HDL|non-HDLコレステロール|नॉन-एचडीएल|كوليسترول غير HDL', 'Non-HDL|Non HDL cholesterol|non-HDL-C|非高密度脂蛋白'],

  // ---- Thyroid -----------------------------------------------------------------
  ['tsh', 'thyroid', 'mU/L', [{ u: 'µIU/mL', f: 1 }], 2, r(0.5, 4), 'TSH|促甲状腺激素|TSH|TSH|TSH|TSH|TSH|TSH|टीएसएच|الهرمون المنبه للدرقية', 'TSH|Thyroid stimulating hormone|Thyrotropin|S. TSH|TSH 3rd generation|Ultrasensitive TSH|促甲状腺激素|甲状腺刺激ホルモン|Tirotropina|Tireotropina|Thyréostimuline|Thyreotropin|टीएसएच|هرمون TSH'],
  ['ft4', 'thyroid', 'ng/dL', [{ u: 'pmol/L', f: 1 / 12.87 }], 2, r(0.8, 1.8), 'Free T4|游离甲状腺素|T4 libre|FT4 (T4 libera)|T4 libre|Freies T4|T4 livre|遊離T4|फ्री टी4|T4 الحر', 'FT4|Free T4|Free thyroxine|fT4|F-T4|T4 libre|T4 libera|freies Thyroxin|游离T4|游离甲状腺素|遊離サイロキシン|T4 livre|फ्री T4|الثيروكسين الحر'],
  ['t4', 'thyroid', 'µg/dL', [{ u: 'nmol/L', f: 1 / 12.87 }], 1, r(5, 12), 'Total T4 (thyroxine)|总甲状腺素|T4 total|T4 totale|T4 totale|Gesamt-T4|T4 total|総T4|टी4 (कुल)|T4 الكلي', 'T4|Total T4|TT4|Thyroxine|Total thyroxine|总T4|甲状腺素|サイロキシン|Tiroxina|Thyroxine|Thyroxin|थायरोक्सिन|الثيروكسين'],
  ['t3', 'thyroid', 'ng/dL', [{ u: 'nmol/L', f: 65.1 }], 0, r(80, 180), 'Total T3|总三碘甲状腺原氨酸|T3 total|T3 totale|T3 totale|Gesamt-T3|T3 total|総T3|टी3 (कुल)|T3 الكلي', 'T3|Total T3|TT3|Triiodothyronine|总T3|三碘甲状腺原氨酸|トリヨードサイロニン|Triyodotironina|Triiodotironina|Triiodothyronine|Trijodthyronin|ट्राईआयोडोथायरोनिन|ثلاثي يود الثيرونين'],
  ['ft3', 'thyroid', 'pg/mL', [{ u: 'pmol/L', f: 0.651 }], 2, r(2.3, 4.2), 'Free T3|游离三碘甲状腺原氨酸|T3 libre|FT3 (T3 libera)|T3 libre|Freies T3|T3 livre|遊離T3|फ्री टी3|T3 الحر', 'FT3|Free T3|fT3|F-T3|T3 libre|T3 libera|freies T3|游离T3|遊離トリヨードサイロニン|T3 livre|फ्री T3'],
  ['tpo', 'thyroid', 'IU/mL', [{ u: 'U/mL', f: 1 }, { u: 'kIU/L', f: 1 }], 1, undefined, 'Anti-TPO antibodies|抗甲状腺过氧化物酶抗体|Anticuerpos anti-TPO|Anticorpi anti-TPO|Anticorps anti-TPO|TPO-Antikörper|Anticorpos anti-TPO|抗TPO抗体|एंटी-टीपीओ|أجسام مضادة TPO', 'Anti-TPO|TPO Ab|TPOAb|Anti thyroid peroxidase|Thyroid peroxidase antibodies|ATPO|TPO-AK|抗TPO|TPOAb|抗甲状腺ペルオキシダーゼ抗体'],
  ['tgab', 'thyroid', 'IU/mL', [{ u: 'U/mL', f: 1 }], 1, undefined, 'Anti-thyroglobulin antibodies|抗甲状腺球蛋白抗体|Anticuerpos antitiroglobulina|Anticorpi anti-tireoglobulina|Anticorps anti-thyroglobuline|Tg-Antikörper|Anticorpos antitireoglobulina|抗サイログロブリン抗体|एंटी-थायरोग्लोबुलिन|أجسام مضادة للثيروغلوبولين', 'Anti-Tg|TgAb|Anti thyroglobulin|ATG|TAK|Tg-AK|抗Tg|抗甲状腺球蛋白抗体'],
  ['thyroglob', 'thyroid', 'ng/mL', NG_UG, 1, r(undefined, 20), 'Thyroglobulin|甲状腺球蛋白|Tiroglobulina|Tireoglobulina|Thyroglobuline|Thyreoglobulin|Tireoglobulina|サイログロブリン|थायरोग्लोबुलिन|الثيروغلوبولين', 'Thyroglobulin|Tg|甲状腺球蛋白|サイログロブリン'],

  // ---- Iron and vitamins --------------------------------------------------------
  ['iron', 'iron', 'µg/dL', [{ u: 'µmol/L', f: 5.585 }], 0, r(50, 150), 'Iron (serum)|血清铁|Hierro sérico|Sideremia (ferro)|Fer sérique|Eisen|Ferro sérico|血清鉄|सीरम आयरन|الحديد', 'Iron|Serum iron|S. Iron|Fe|血清铁|血清鉄|Hierro|Ferro|Sideremia|Fer|Eisen|आयरन|حديد'],
  ['ferritin', 'iron', 'ng/mL', NG_UG, 0, rs([24, 307], [24, 336]), 'Ferritin|铁蛋白|Ferritina|Ferritina|Ferritine|Ferritin|Ferritina|フェリチン|फेरिटिन|الفيريتين', 'Ferritin|S. Ferritin|FER|铁蛋白|フェリチン|Ferritina|Ferritine|फेरिटिन|فيريتين'],
  ['tibc', 'iron', 'µg/dL', [{ u: 'µmol/L', f: 5.585 }], 0, r(250, 310), 'TIBC|总铁结合力|Capacidad total de fijación de hierro|TIBC|Capacité totale de fixation|Totale Eisenbindungskapazität|CTLF|総鉄結合能|टीआईबीसी|سعة ربط الحديد', 'TIBC|Total iron binding capacity|总铁结合力|総鉄結合能|CTFH|CTF|TEBK|CTLF'],
  ['tsat', 'iron', '%', [], 0, r(20, 50), 'Transferrin saturation|转铁蛋白饱和度|Saturación de transferrina|Saturazione della transferrina|Coefficient de saturation|Transferrinsättigung|Saturação da transferrina|トランスフェリン飽和度|ट्रांसफेरिन संतृप्ति|تشبع الترانسفيرين', 'Transferrin saturation|TSAT|Iron saturation|% saturation|转铁蛋白饱和度|Saturación|Transferrinsättigung|CST'],
  ['b12', 'iron', 'pg/mL', [{ u: 'pmol/L', f: 1.355 }, { u: 'ng/L', f: 1 }], 0, r(200, 800), 'Vitamin B12|维生素B12|Vitamina B12|Vitamina B12|Vitamine B12|Vitamin B12|Vitamina B12|ビタミンB12|विटामिन बी12|فيتامين ب12', 'Vitamin B12|B12|Vit B12|Cobalamin|Cyanocobalamin|维生素B12|ビタミンB12|Cobalamina|Vitamine B12|विटामिन B12|فيتامين B12'],
  ['folate', 'iron', 'ng/mL', [{ u: 'nmol/L', f: 1 / 2.266 }, { u: 'µg/L', f: 1 }], 1, r(1.8, 9), 'Folate (serum)|叶酸|Ácido fólico (folato)|Folati|Folates|Folsäure|Folato|葉酸|फोलेट|الفولات', 'Folate|Folic acid|Serum folate|叶酸|葉酸|Folato|Folati|Folates|Folsäure|फोलिक एसिड|حمض الفوليك'],
  ['vitd', 'iron', 'ng/mL', [{ u: 'nmol/L', f: 1 / 2.496 }], 1, r(30, 60), 'Vitamin D (25-OH)|25-羟基维生素D|Vitamina D (25-OH)|Vitamina D (25-OH)|Vitamine D (25-OH)|Vitamin D (25-OH)|Vitamina D (25-OH)|ビタミンD (25-OH)|विटामिन डी|فيتامين د', 'Vitamin D|25-OH Vitamin D|25(OH)D|25-hydroxy vitamin D|Vit D|Vit D3|Vitamin D3|Total vitamin D|25-羟基维生素D|维生素D|ビタミンD|Vitamina D|Vitamine D|विटामिन D|فيتامين D'],
  ['zinc', 'iron', 'µg/dL', [{ u: 'µmol/L', f: 6.54 }], 0, r(75, 140), 'Zinc|锌|Zinc|Zinco|Zinc|Zink|Zinco|亜鉛|जिंक|الزنك', 'Zinc|Zn|锌|亜鉛|Zinco|Zink|जिंक|زنك'],
  ['hcy', 'iron', 'µmol/L', [], 1, r(5, 15), 'Homocysteine|同型半胱氨酸|Homocisteína|Omocisteina|Homocystéine|Homocystein|Homocisteína|ホモシステイン|होमोसिस्टीन|الهوموسيستين', 'Homocysteine|Hcy|同型半胱氨酸|ホモシステイン|Homocisteína|Omocisteina|Homocystéine|Homocystein'],

  // ---- Inflammation --------------------------------------------------------------
  ['crp', 'inflammation', 'mg/dL', MGDL_MGL, 2, r(undefined, 0.8), 'CRP (C-reactive protein)|C反应蛋白|PCR (proteína C reactiva)|PCR (proteina C reattiva)|CRP (protéine C réactive)|CRP (C-reaktives Protein)|PCR (proteína C reativa)|CRP|सी-रिएक्टिव प्रोटीन|البروتين التفاعلي C', 'CRP|C-reactive protein|C reactive protein|hs-CRP|hsCRP|Quantitative CRP|C反应蛋白|超敏C反应蛋白|C反応性蛋白|PCR|Proteína C reactiva|Proteina C reattiva|Protéine C réactive|C-reaktives Protein|सीआरपी|البروتين المتفاعل'],
  ['pct', 'inflammation', 'ng/mL', NG_UG, 2, r(undefined, 0.1), 'Procalcitonin|降钙素原|Procalcitonina|Procalcitonina|Procalcitonine|Procalcitonin|Procalcitonina|プロカルシトニン|प्रोकैल्सीटोनिन|البروكالسيتونين', 'Procalcitonin|降钙素原|プロカルシトニン'],

  // ---- Heart and muscle -----------------------------------------------------------
  ['tropi', 'cardiac', 'ng/mL', [{ u: 'ng/L', f: 0.001 }, { u: 'pg/mL', f: 0.001 }], 3, r(undefined, 0.04), 'Troponin I|肌钙蛋白I|Troponina I|Troponina I|Troponine I|Troponin I|Troponina I|トロポニンI|ट्रोपोनिन आई|تروبونين I', 'Troponin I|TnI|cTnI|hs-TnI|hs Troponin I|肌钙蛋白I|トロポニンI'],
  ['tropt', 'cardiac', 'ng/mL', [{ u: 'ng/L', f: 0.001 }, { u: 'pg/mL', f: 0.001 }], 3, r(undefined, 0.01), 'Troponin T|肌钙蛋白T|Troponina T|Troponina T|Troponine T|Troponin T|Troponina T|トロポニンT|ट्रोपोनिन टी|تروبونين T', 'Troponin T|TnT|cTnT|hs-TnT|hs Troponin T|肌钙蛋白T|トロポニンT'],
  ['bnp', 'cardiac', 'pg/mL', PG_NG, 0, r(undefined, 100), 'BNP|B型利钠肽|BNP|BNP|BNP|BNP|BNP|BNP|बीएनपी|BNP', 'BNP|B-type natriuretic peptide|Brain natriuretic peptide|B型利钠肽|脳性ナトリウム利尿ペプチド'],
  ['ntprobnp', 'cardiac', 'pg/mL', PG_NG, 0, r(undefined, 300), 'NT-proBNP|N末端B型利钠肽原|NT-proBNP|NT-proBNP|NT-proBNP|NT-proBNP|NT-proBNP|NT-proBNP|एनटी-प्रोबीएनपी|NT-proBNP', 'NT-proBNP|NT proBNP|NTproBNP|N末端B型利钠肽原'],
  ['ck', 'cardiac', 'U/L', [], 0, rs([30, 135], [55, 170]), 'Creatine kinase (CK/CPK)|肌酸激酶|Creatina cinasa (CK)|Creatinchinasi (CK)|Créatine kinase (CPK)|Kreatinkinase (CK)|Creatinoquinase (CK)|CK|क्रिएटिन काइनेज|الكرياتين كيناز', 'CK|CPK|Creatine kinase|Creatine phosphokinase|CK total|肌酸激酶|クレアチンキナーゼ|CPK'],
  ['lact', 'cardiac', 'mmol/L', [{ u: 'mg/dL', f: 1 / 9.01 }], 1, r(0.7, 2.1), 'Lactate|乳酸|Lactato|Lattato|Lactate|Laktat|Lactato|乳酸|लैक्टेट|اللاكتات', 'Lactate|Lactic acid|乳酸|Lactato|Lattato|Laktat|لاكتات'],

  // ---- Hormones -------------------------------------------------------------------
  ['cortisol', 'hormones', 'µg/dL', [{ u: 'nmol/L', f: 1 / 27.59 }], 1, r(5, 25), 'Cortisol (morning)|皮质醇(早晨)|Cortisol (matutino)|Cortisolo (mattino)|Cortisol (matin)|Cortisol (morgens)|Cortisol (manhã)|コルチゾール(朝)|कोर्टिसोल (सुबह)|الكورتيزول (صباحاً)', 'Cortisol|Serum cortisol|AM cortisol|Morning cortisol|8 AM cortisol|皮质醇|コルチゾール|Cortisolo|Kortisol|कोर्टिसोल|كورتيزول'],
  ['prl', 'hormones', 'ng/mL', [{ u: 'mIU/L', f: 1 / 21.2 }, { u: 'µg/L', f: 1 }], 1, r(undefined, 20), 'Prolactin|催乳素|Prolactina|Prolattina|Prolactine|Prolaktin|Prolactina|プロラクチン|प्रोलैक्टिन|البرولاكتين', 'Prolactin|PRL|催乳素|泌乳素|プロラクチン|Prolactina|Prolattina|Prolaktin|प्रोलैक्टिन|برولاكتين'],
  ['testo', 'hormones', 'ng/dL', [{ u: 'nmol/L', f: 28.84 }, { u: 'ng/mL', f: 100 }], 0, rs([18, 54], [291, 1100]), 'Testosterone (total)|睾酮|Testosterona total|Testosterone totale|Testostérone totale|Testosteron gesamt|Testosterona total|テストステロン|टेस्टोस्टेरोन|التستوستيرون', 'Testosterone|Total testosterone|TESTO|睾酮|テストステロン|Testosterona|Testostérone|Testosteron|टेस्टोस्टेरोन|تستوستيرون'],
  ['e2', 'hormones', 'pg/mL', [{ u: 'pmol/L', f: 1 / 3.671 }], 0, { m: [20, 50], src: A }, 'Estradiol (E2)|雌二醇|Estradiol|Estradiolo|Œstradiol|Östradiol|Estradiol|エストラジオール|एस्ट्राडियोल|الإستراديول', 'Estradiol|E2|Oestradiol|雌二醇|エストラジオール|Estradiolo|Œstradiol|Oestradiol|Östradiol|एस्ट्राडियोल|استراديول'],
  ['fsh', 'hormones', 'mIU/mL', [{ u: 'IU/L', f: 1 }], 1, { m: [1, 7], src: A }, 'FSH|卵泡刺激素|FSH|FSH|FSH|FSH|FSH|FSH|एफएसएच|الهرمون المنبه للجريب', 'FSH|Follicle stimulating hormone|卵泡刺激素|卵胞刺激ホルモン|Folitropina|Follitropina|Follitropine|Follitropin'],
  ['lh', 'hormones', 'mIU/mL', [{ u: 'IU/L', f: 1 }], 1, { m: [2, 9], src: A }, 'LH|黄体生成素|LH|LH|LH|LH|LH|LH|एलएच|الهرمون الملوتن', 'LH|Luteinizing hormone|Luteinising hormone|黄体生成素|黄体形成ホルモン|Lutropina|Lutropine|Lutropin'],
  ['prog', 'hormones', 'ng/mL', [{ u: 'nmol/L', f: 1 / 3.18 }], 1, undefined, 'Progesterone|孕酮|Progesterona|Progesterone|Progestérone|Progesteron|Progesterona|プロゲステロン|प्रोजेस्टेरोन|البروجسترون', 'Progesterone|PROG|孕酮|黄体酮|プロゲステロン|Progesterona|Progestérone|Progesteron|प्रोजेस्टेरोन|بروجسترون'],
  ['pth', 'hormones', 'pg/mL', [{ u: 'pmol/L', f: 9.43 }, { u: 'ng/L', f: 1 }], 0, r(10, 65), 'Parathyroid hormone (PTH)|甲状旁腺激素|Paratohormona (PTH)|Paratormone (PTH)|Parathormone (PTH)|Parathormon (PTH)|Paratormônio (PTH)|副甲状腺ホルモン|पैराथायरॉइड हार्मोन|هرمون الغدة الجار درقية', 'PTH|Intact PTH|iPTH|Parathyroid hormone|Parathormone|甲状旁腺激素|副甲状腺ホルモン|Paratohormona|Paratormone|Parathormon|Paratormônio'],
  ['dheas', 'hormones', 'µg/dL', [{ u: 'µmol/L', f: 36.81 }], 0, rs([44, 332], [89, 457]), 'DHEA-S|硫酸脱氢表雄酮|DHEA-S|DHEA-S|SDHEA|DHEA-S|SDHEA|DHEA-S|डीएचईए-एस|DHEA-S', 'DHEA-S|DHEAS|DHEA sulfate|Dehydroepiandrosterone sulfate|SDHEA|硫酸脱氢表雄酮'],
  ['hcg', 'hormones', 'mIU/mL', [{ u: 'IU/L', f: 1 }], 1, rs([undefined, 1], [undefined, 1.4]), 'Beta-hCG (blood)|β-人绒毛膜促性腺激素|Beta-hCG|Beta-hCG|Bêta-hCG|Beta-hCG|Beta-hCG|β-hCG|बीटा एचसीजी|هرمون الحمل (بيتا)', 'Beta hCG|β-hCG|B-HCG|bHCG|hCG|Serum hCG|β-人绒毛膜促性腺激素|绒毛膜促性腺激素|β-HCG|Beta-HCG|हसीजी|هرمون الحمل'],
  ['igf1', 'hormones', 'ng/mL', [{ u: 'nmol/L', f: 7.649 }], 0, undefined, 'IGF-1|胰岛素样生长因子1|IGF-1|IGF-1|IGF-1|IGF-1|IGF-1|IGF-1|आईजीएफ-1|IGF-1', 'IGF-1|IGF1|Somatomedin C|胰岛素样生长因子|ソマトメジンC'],

  // ---- Immunology and rheumatology --------------------------------------------------
  ['rf', 'immunology', 'IU/mL', IU_ML, 1, r(undefined, 24), 'Rheumatoid factor (RF)|类风湿因子|Factor reumatoide|Fattore reumatoide|Facteur rhumatoïde|Rheumafaktor|Fator reumatoide|リウマトイド因子|रूमेटोइड फैक्टर|العامل الروماتويدي', 'RF|RA factor|RA test|Rheumatoid factor|R.A. Factor|类风湿因子|リウマチ因子|RF定量|Factor reumatoide|Fattore reumatoide|Facteur rhumatoïde|Rheumafaktor|Fator reumatoide|आरए फैक्टर|العامل الرثوي'],
  ['aso', 'immunology', 'IU/mL', [{ u: 'Todd units', f: 1 }], 0, r(undefined, 200), 'ASO (antistreptolysin O)|抗链球菌溶血素O|ASLO (antiestreptolisina O)|TAS (antistreptolisina O)|ASLO (antistreptolysine O)|ASL (Antistreptolysin O)|ASLO (antiestreptolisina O)|ASO|एएसओ टाइटर|الأجسام المضادة للستربتوليسين', 'ASO|ASOT|ASO titre|ASO titer|Antistreptolysin O|ASLO|ASL|TAS|抗链O|抗链球菌溶血素O|Antiestreptolisina|Antistreptolisina|Antistreptolysine|Antistreptolysin|एएसओ'],
  ['ana', 'immunology', 'titre', [], 0, r(undefined, 40), 'ANA (antinuclear antibodies)|抗核抗体|ANA (anticuerpos antinucleares)|ANA (anticorpi antinucleo)|AAN (anticorps antinucléaires)|ANA (antinukleäre Antikörper)|FAN (anticorpos antinucleares)|抗核抗体|एएनए|الأجسام المضادة للنواة', 'ANA|ANA titre|ANA titer|Antinuclear antibody|Antinuclear antibodies|ANA IFA|ANA-IF|抗核抗体|AAN|ANA-Titer|FAN|एंटीन्यूक्लियर|الأجسام المضادة للنواة', { titer: true }],
  ['dsdna', 'immunology', 'IU/mL', [], 0, r(0, 7), 'Anti-dsDNA|抗双链DNA抗体|Anti-ADN dc|Anti-dsDNA|Anti-ADN natif|Anti-dsDNA|Anti-DNA nativo|抗ds-DNA抗体|एंटी-डीएसडीएनए|أضداد DNA مزدوج', 'Anti-dsDNA|dsDNA|Anti ds DNA|Anti-DNA|抗双链DNA|抗dsDNA'],
  ['ccp', 'immunology', 'U/mL', [], 0, r(undefined, 20), 'Anti-CCP|抗环瓜氨酸肽抗体|Anti-CCP|Anti-CCP|Anti-CCP|Anti-CCP|Anti-CCP|抗CCP抗体|एंटी-सीसीपी|أضداد CCP', 'Anti-CCP|CCP|ACPA|Anti cyclic citrullinated peptide|抗CCP|抗环瓜氨酸肽'],
  ['c3', 'immunology', 'mg/dL', [{ u: 'g/L', f: 100 }], 0, r(100, 233), 'Complement C3|补体C3|Complemento C3|Complemento C3|Complément C3|Komplement C3|Complemento C3|補体C3|कॉम्प्लिमेंट सी3|المتمم C3', 'C3|Complement C3|补体C3|補体C3'],
  ['c4', 'immunology', 'mg/dL', [{ u: 'g/L', f: 100 }], 0, r(14, 48), 'Complement C4|补体C4|Complemento C4|Complemento C4|Complément C4|Komplement C4|Complemento C4|補体C4|कॉम्प्लिमेंट सी4|المتمم C4', 'C4|Complement C4|补体C4|補体C4'],
  ['igg', 'immunology', 'mg/dL', [{ u: 'g/L', f: 100 }], 0, r(800, 1500), 'Immunoglobulin G (IgG)|免疫球蛋白G|Inmunoglobulina G|Immunoglobulina G|Immunoglobuline G|Immunglobulin G|Imunoglobulina G|IgG|इम्युनोग्लोबुलिन जी|الغلوبولين المناعي G', 'IgG|Immunoglobulin G|免疫球蛋白G'],
  ['iga', 'immunology', 'mg/dL', [{ u: 'g/L', f: 100 }], 0, r(90, 325), 'Immunoglobulin A (IgA)|免疫球蛋白A|Inmunoglobulina A|Immunoglobulina A|Immunoglobuline A|Immunglobulin A|Imunoglobulina A|IgA|इम्युनोग्लोबुलिन ए|الغلوبولين المناعي A', 'IgA|Immunoglobulin A|免疫球蛋白A'],
  ['igm', 'immunology', 'mg/dL', [{ u: 'g/L', f: 100 }], 0, r(45, 150), 'Immunoglobulin M (IgM)|免疫球蛋白M|Inmunoglobulina M|Immunoglobulina M|Immunoglobuline M|Immunglobulin M|Imunoglobulina M|IgM|इम्युनोग्लोबुलिन एम|الغلوبولين المناعي M', 'IgM|Immunoglobulin M|免疫球蛋白M'],
  ['ige', 'immunology', 'IU/mL', IU_ML, 0, r(undefined, 380), 'Immunoglobulin E (IgE, total)|总IgE|IgE total|IgE totali|IgE totales|Gesamt-IgE|IgE total|IgE (総)|इम्युनोग्लोबुलिन ई|الغلوبولين المناعي E', 'IgE|Total IgE|Serum IgE|总IgE|免疫球蛋白E|IgE RIST'],

  // ---- Serology and infection (results are words) -------------------------------------
  ['hbsag', 'serology', '', [], 0, { src: 'medline_sero' }, 'Hepatitis B surface antigen (HBsAg)|乙肝表面抗原|HBsAg (antígeno de superficie)|HBsAg|Ag HBs|HBs-Antigen|HBsAg|HBs抗原|हेपेटाइटिस बी (HBsAg)|المستضد السطحي لالتهاب الكبد B', 'HBsAg|Hepatitis B surface antigen|HBs Ag|Australia antigen|乙肝表面抗原|HBs抗原|Ag HBs|HBs-Ag', { qual: 'posneg' }],
  ['hcv', 'serology', '', [], 0, { src: 'medline_sero' }, 'Hepatitis C antibody (anti-HCV)|丙肝抗体|Anticuerpos anti-VHC|Anti-HCV|Anticorps anti-VHC|Anti-HCV|Anti-HCV|HCV抗体|हेपेटाइटिस सी एंटीबॉडी|أضداد التهاب الكبد C', 'Anti-HCV|HCV|HCV antibody|Hepatitis C antibody|丙肝抗体|HCV抗体|Anti-VHC', { qual: 'posneg' }],
  ['hiv', 'serology', '', [], 0, { src: 'medline_sero' }, 'HIV 1 & 2 antibody / antigen|HIV抗体/抗原|VIH 1 y 2|HIV 1 e 2|VIH 1 et 2|HIV 1/2|HIV 1 e 2|HIV抗体/抗原|एचआईवी 1 और 2|فيروس نقص المناعة', 'HIV|HIV 1 & 2|HIV I & II|HIV Ab|HIV Ag/Ab|HIV combo|VIH|艾滋病抗体|एचआईवी|فيروس نقص المناعة البشرية', { qual: 'posneg' }],
  ['vdrl', 'serology', '', [], 0, { src: 'medline_sero' }, 'Syphilis test (VDRL/RPR)|梅毒试验 (RPR)|Sífilis (VDRL/RPR)|Sifilide (VDRL/RPR)|Syphilis (VDRL/RPR)|Syphilis (VDRL/RPR)|Sífilis (VDRL/RPR)|梅毒検査 (RPR)|सिफलिस (वीडीआरएल)|الزهري (VDRL)', 'VDRL|RPR|TPHA|Syphilis|梅毒|梅毒血清反応|Sífilis|Sifilide|Lues', { qual: 'posneg' }],
  ['ns1', 'serology', '', [], 0, { src: 'medline_sero' }, 'Dengue NS1 antigen|登革热NS1抗原|Dengue antígeno NS1|Dengue antigene NS1|Dengue antigène NS1|Dengue NS1-Antigen|Dengue antígeno NS1|デング熱NS1抗原|डेंगू एनएस1|حمى الضنك NS1', 'NS1|Dengue NS1|NS1 antigen|NS1 Ag|登革热NS1|डेंगू NS1', { qual: 'posneg' }],
  ['dengue_igm', 'serology', '', [], 0, { src: 'medline_sero' }, 'Dengue IgM|登革热IgM|Dengue IgM|Dengue IgM|Dengue IgM|Dengue IgM|Dengue IgM|デング熱IgM|डेंगू आईजीएम|حمى الضنك IgM', 'Dengue IgM|登革热IgM|डेंगू IgM', { qual: 'posneg' }],
  ['dengue_igg', 'serology', '', [], 0, { src: 'medline_sero' }, 'Dengue IgG|登革热IgG|Dengue IgG|Dengue IgG|Dengue IgG|Dengue IgG|Dengue IgG|デング熱IgG|डेंगू आईजीजी|حمى الضنك IgG', 'Dengue IgG|登革热IgG|डेंगू IgG', { qual: 'posneg' }],
  ['malaria', 'serology', '', [], 0, { src: 'medline_sero' }, 'Malaria test|疟疾检测|Malaria|Malaria|Paludisme|Malaria|Malária|マラリア検査|मलेरिया जांच|اختبار الملاريا', 'Malaria|Malaria parasite|MP|Malaria antigen|Plasmodium|疟原虫|Paludisme|Malária|मलेरिया|ملاريا', { qual: 'posneg' }],
  ['typhoid', 'serology', '', [], 0, { src: 'medline_sero' }, 'Typhoid test (Widal / IgM)|伤寒检测|Fiebre tifoidea|Tifo|Typhoïde|Typhus abdominalis|Febre tifoide|腸チフス検査|टाइफाइड जांच|اختبار التيفوئيد', 'Widal|Typhidot|Typhoid|Salmonella typhi|伤寒|肥达|टाइफाइड|التيفوئيد', { qual: 'posneg' }],
  ['hpylori', 'serology', '', [], 0, { src: 'medline_sero' }, 'H. pylori test|幽门螺杆菌|H. pylori|H. pylori|H. pylori|H. pylori|H. pylori|ピロリ菌検査|एच. पाइलोरी|جرثومة المعدة', 'H. pylori|H pylori|Helicobacter pylori|Helicobacter|幽门螺杆菌|ピロリ菌|एच पाइलोरी|جرثومة المعدة', { qual: 'posneg' }],
  ['covid', 'serology', '', [], 0, { src: 'medline_sero' }, 'COVID-19 test|新冠检测|COVID-19|COVID-19|COVID-19|COVID-19|COVID-19|新型コロナ検査|कोविड-19 जांच|اختبار كوفيد-19', 'COVID|COVID-19|SARS-CoV-2|Coronavirus|新冠|新型コロナ|कोविड|كوفيد', { qual: 'posneg' }],
  ['tb', 'serology', '', [], 0, { src: 'medline_sero' }, 'TB test (IGRA / Mantoux)|结核检测|Tuberculosis (IGRA)|Tubercolosi (IGRA)|Tuberculose (IGRA)|Tuberkulose (IGRA)|Tuberculose (IGRA)|結核検査 (IGRA)|टीबी जांच|اختبار السل', 'IGRA|QuantiFERON|Mantoux|TST|T-SPOT|Tuberculosis|TB|结核|結核|Tuberculosis|Tuberkulose|टीबी|السل', { qual: 'posneg' }],
  ['upt', 'serology', '', [], 0, { src: 'medline_sero' }, 'Pregnancy test (urine hCG)|尿妊娠试验|Prueba de embarazo|Test di gravidanza|Test de grossesse|Schwangerschaftstest|Teste de gravidez|妊娠検査|गर्भावस्था परीक्षण|اختبار الحمل', 'UPT|Urine pregnancy test|Pregnancy test|Urine hCG|尿妊娠|妊娠反応|Prueba de embarazo|Test di gravidanza|Test de grossesse|Schwangerschaftstest|गर्भावस्था|اختبار الحمل', { qual: 'posneg' }],

  // ---- Tumour markers -----------------------------------------------------------------
  ['psa', 'tumour', 'ng/mL', NG_UG, 2, undefined, 'PSA (prostate-specific antigen)|前列腺特异性抗原|PSA (antígeno prostático)|PSA|PSA|PSA|PSA|PSA|पीएसए|مستضد البروستاتا النوعي', 'PSA|Total PSA|tPSA|Prostate specific antigen|前列腺特异性抗原|前立腺特異抗原|APE|Antígeno prostático'],
  ['cea', 'tumour', 'ng/mL', NG_UG, 1, r(undefined, 2.5), 'CEA|癌胚抗原|CEA (antígeno carcinoembrionario)|CEA|ACE|CEA|CEA|CEA|सीईए|المستضد السرطاني المضغي', 'CEA|Carcinoembryonic antigen|癌胚抗原|ACE|Antígeno carcinoembrionario'],
  ['afp', 'tumour', 'ng/mL', [{ u: 'IU/mL', f: 1.21 }, { u: 'µg/L', f: 1 }], 1, r(undefined, 10), 'AFP (alpha-fetoprotein)|甲胎蛋白|AFP (alfafetoproteína)|AFP (alfa-fetoproteina)|AFP (alphafœtoprotéine)|AFP (Alpha-Fetoprotein)|AFP (alfafetoproteína)|AFP|एएफपी|ألفا فيتو بروتين', 'AFP|Alpha fetoprotein|Alpha-fetoprotein|甲胎蛋白|αフェトプロテイン|Alfafetoproteína|Alfa-fetoproteina|Alphafoetoprotéine'],
  ['ca125', 'tumour', 'U/mL', [{ u: 'kU/L', f: 1 }], 1, r(undefined, 35), 'CA-125|糖类抗原125|CA 125|CA 125|CA 125|CA 125|CA 125|CA125|सीए-125|CA-125', 'CA-125|CA 125|CA125|糖类抗原125'],
  ['ca199', 'tumour', 'U/mL', [{ u: 'kU/L', f: 1 }], 1, r(0, 37), 'CA 19-9|糖类抗原19-9|CA 19-9|CA 19-9|CA 19-9|CA 19-9|CA 19-9|CA19-9|सीए 19-9|CA 19-9', 'CA 19-9|CA19-9|CA 19.9|糖类抗原19-9'],
  ['ca153', 'tumour', 'U/mL', [{ u: 'kU/L', f: 1 }], 1, undefined, 'CA 15-3|糖类抗原15-3|CA 15-3|CA 15-3|CA 15-3|CA 15-3|CA 15-3|CA15-3|सीए 15-3|CA 15-3', 'CA 15-3|CA15-3|CA 15.3|糖类抗原15-3'],

  // ---- Urine (UFR / urinalysis) -----------------------------------------------------------
  ['u_colour', 'urine', '', [], 0, { src: 'medline_ua' }, 'Urine colour|尿颜色|Color de la orina|Colore delle urine|Couleur des urines|Farbe (Urin)|Cor da urina|尿の色|मूत्र का रंग|لون البول', 'Colour|Color|Urine colour|颜色|色調|Color|Colore|Couleur|Farbe|Cor|रंग|اللون', { qual: 'colour' }],
  ['u_clarity', 'urine', '', [], 0, { src: 'medline_ua' }, 'Urine appearance|尿透明度|Aspecto de la orina|Aspetto delle urine|Aspect des urines|Aussehen (Urin)|Aspecto da urina|尿の混濁|मूत्र की स्पष्टता|مظهر البول', 'Appearance|Clarity|Transparency|透明度|混濁|Aspecto|Aspetto|Aspect|Trübung|Klarheit|स्पष्टता|المظهر|الشفافية', { qual: 'clarity' }],
  ['u_sg', 'urine', '', [], 3, r(1.002, 1.03), 'Urine specific gravity|尿比重|Densidad urinaria|Peso specifico urinario|Densité urinaire|Spezifisches Gewicht (Urin)|Densidade urinária|尿比重|मूत्र विशिष्ट गुरुत्व|الكثافة النوعية للبول', 'Specific gravity|SG|Sp. gravity|Sp gr|比重|尿比重|Densidad|Peso specifico|Densité|Spez. Gewicht|Densidade|विशिष्ट गुरुत्व|الكثافة النوعية'],
  ['u_ph', 'urine', '', [], 1, r(4.5, 8), 'Urine pH|尿pH|pH urinario|pH urinario|pH urinaire|Urin-pH|pH urinário|尿pH|मूत्र पीएच|حموضة البول', 'pH|Reaction|Urine pH|酸碱度|尿pH|Reacción|Reazione|Réaction|Reaktion|पीएच|درجة الحموضة'],
  ['u_protein', 'urine', '', [], 0, { src: 'medline_ua' }, 'Urine protein (dipstick)|尿蛋白|Proteínas en orina|Proteine urinarie|Protéines urinaires|Eiweiß im Urin|Proteína na urina|尿蛋白|मूत्र प्रोटीन|البروتين في البول', 'Protein|Albumin (urine)|Urine albumin|Proteins|PRO|尿蛋白|蛋白质|蛋白|Proteínas|Proteine|Protéines|Eiweiß|Protein (Urin)|Proteína|प्रोटीन|زلال|بروتين', { qual: 'dip' }],
  ['u_glucose', 'urine', '', [], 0, { src: 'medline_ua' }, 'Urine glucose (sugar)|尿糖|Glucosa en orina|Glucosio urinario|Glucose urinaire|Glukose im Urin|Glicose na urina|尿糖|मूत्र शर्करा|السكر في البول', 'Sugar|Glucose (urine)|Urine sugar|GLU|尿糖|葡萄糖|Glucosa|Glucosio|Glucose|Glukose|Zucker|Glicose|शर्करा|شوگر|سكر', { qual: 'dip' }],
  ['u_ketones', 'urine', '', [], 0, { src: 'medline_ua' }, 'Urine ketones|尿酮体|Cetonas en orina|Chetoni urinari|Cétones urinaires|Ketone im Urin|Cetonas na urina|尿ケトン体|मूत्र कीटोन|الكيتونات في البول', 'Ketones|Ketone bodies|Acetone|KET|酮体|ケトン体|Cetonas|Cuerpos cetónicos|Chetoni|Corps cétoniques|Ketonkörper|Ketone|Corpos cetônicos|कीटोन|الكيتونات|أسيتون', { qual: 'dip' }],
  ['u_blood', 'urine', '', [], 0, { src: 'medline_ua' }, 'Urine blood (dipstick)|尿潜血|Sangre en orina|Sangue nelle urine|Sang dans les urines|Blut im Urin|Sangue na urina|尿潜血|मूत्र में रक्त|الدم في البول', 'Blood|Occult blood|BLD|Hemoglobin (urine)|潜血|隐血|尿潜血|Sangre|Sangue|Sang|Blut|Hämoglobin (Urin)|रक्त|دم', { qual: 'dip' }],
  ['u_bili', 'urine', '', [], 0, { src: 'medline_ua' }, 'Urine bilirubin|尿胆红素|Bilirrubina en orina|Bilirubina urinaria|Bilirubine urinaire|Bilirubin im Urin|Bilirrubina na urina|尿ビリルビン|मूत्र बिलीरुबिन|البيليروبين في البول', 'Bile pigments|Bile salts|BIL (urine)|胆红素|尿胆红素|Bilirrubina|Pigmentos biliares|Pigmenti biliari|Pigments biliaires|Gallenfarbstoffe|पित्त वर्णक|أملاح الصفراء', { qual: 'dip' }],
  ['u_ubg', 'urine', '', [], 0, { src: 'medline_ua' }, 'Urobilinogen|尿胆原|Urobilinógeno|Urobilinogeno|Urobilinogène|Urobilinogen|Urobilinogênio|ウロビリノーゲン|यूरोबिलिनोजेन|اليوروبيلينوجين', 'Urobilinogen|UBG|URO|尿胆原|ウロビリノーゲン|Urobilinógeno|Urobilinogeno|Urobilinogène|यूरोबिलिनोजेन', { qual: 'ubg' }],
  ['u_nitrite', 'urine', '', [], 0, { src: 'medline_ua' }, 'Urine nitrite|尿亚硝酸盐|Nitritos|Nitriti|Nitrites|Nitrit|Nitrito|亜硝酸塩|नाइट्राइट|النتريت', 'Nitrite|Nitrites|NIT|亚硝酸盐|亜硝酸塩|Nitritos|Nitriti|Nitrit|Nitrito|नाइट्राइट|نتريت', { qual: 'posneg' }],
  ['u_le', 'urine', '', [], 0, { src: 'medline_ua' }, 'Leukocyte esterase|白细胞酯酶|Esterasa leucocitaria|Esterasi leucocitaria|Estérase leucocytaire|Leukozytenesterase|Esterase leucocitária|白血球エステラーゼ|ल्यूकोसाइट एस्टरेज़|استراز الكريات البيض', 'Leukocyte esterase|Leucocyte esterase|LEU|Leukocytes (dipstick)|白细胞酯酶|白血球反応|Esterasa leucocitaria|Leukozyten (Streifen)|ल्यूकोसाइट', { qual: 'dip' }],
  ['u_pus', 'urine', '/hpf', [], 0, undefined, 'Pus cells / WBC (urine)|尿白细胞 (镜检)|Leucocitos en sedimento|Leucociti (sedimento)|Leucocytes (culot)|Leukozyten (Sediment)|Leucócitos (sedimento)|尿沈渣白血球|मवाद कोशिकाएं|خلايا الصديد', 'Pus cells|Pus cell|WBC/hpf|Leucocytes/hpf|Urine WBC|白细胞(镜检)|脓细胞|白血球(沈渣)|Piocitos|Leucocitos|Leucociti|Leucocytes|Leukozyten|Piócitos|मवाद|خلايا صديد'],
  ['u_rbc', 'urine', '/hpf', [], 0, undefined, 'Red cells (urine)|尿红细胞 (镜检)|Hematíes en sedimento|Emazie (sedimento)|Hématies (culot)|Erythrozyten (Sediment)|Hemácias (sedimento)|尿沈渣赤血球|मूत्र में लाल कोशिकाएं|كريات الدم الحمراء في البول', 'Red cells|RBC/hpf|Urine RBC|Erythrocytes/hpf|红细胞(镜检)|赤血球(沈渣)|Hematíes|Emazie|Hématies|Erythrozyten|Hemácias|लाल रक्त कोशिकाएं|كريات حمراء'],
  ['u_epi', 'urine', '/hpf', [], 0, undefined, 'Epithelial cells (urine)|上皮细胞|Células epiteliales|Cellule epiteliali|Cellules épithéliales|Epithelzellen|Células epiteliais|上皮細胞|उपकला कोशिकाएं|الخلايا الظهارية', 'Epithelial cells|Epithelial|Epi cells|Squamous epithelial cells|上皮细胞|上皮細胞|Células epiteliales|Cellule epiteliali|Cellules épithéliales|Epithelien|Plattenepithelien|उपकला|خلايا طلائية'],
  ['u_casts', 'urine', '', [], 0, { src: 'medline_ua' }, 'Casts (urine)|管型|Cilindros|Cilindri|Cylindres|Zylinder|Cilindros|円柱|कास्ट्स|الأسطوانات', 'Casts|Cast|管型|円柱|Cilindros|Cilindri|Cylindres|Zylinder|कास्ट|أسطوانات', { qual: 'amount' }],
  ['u_crystals', 'urine', '', [], 0, { src: 'medline_ua' }, 'Crystals (urine)|结晶|Cristales|Cristalli|Cristaux|Kristalle|Cristais|結晶|क्रिस्टल|البلورات', 'Crystals|Crystal|结晶|結晶|Cristales|Cristalli|Cristaux|Kristalle|Cristais|क्रिस्टल|بلورات', { qual: 'amount' }],
  ['u_bact', 'urine', '', [], 0, { src: 'medline_ua' }, 'Bacteria (urine)|细菌|Bacterias|Batteri|Bactéries|Bakterien|Bactérias|細菌|बैक्टीरिया|البكتيريا', 'Bacteria|细菌|細菌|Bacterias|Batteri|Bactéries|Bakterien|Bactérias|बैक्टीरिया|بكتيريا', { qual: 'amount' }],
  ['uacr', 'urine', 'mg/g', [{ u: 'mg/mmol', f: 8.84 }], 0, r(undefined, 30), 'Urine albumin/creatinine ratio (ACR)|尿白蛋白/肌酐比|Cociente albúmina/creatinina|Rapporto albumina/creatinina|Rapport albumine/créatinine|Albumin-Kreatinin-Quotient|Relação albumina/creatinina|尿アルブミン/クレアチニン比|यूरिन एसीआर|نسبة الألبومين إلى الكرياتينين', 'ACR|UACR|Albumin creatinine ratio|Microalbumin/creatinine|Microalbumin|尿微量白蛋白|白蛋白肌酐比|ACR|Cociente albúmina|Albumin/Kreatinin|نسبة الألبومين'],
  ['u_prot24', 'urine', 'mg/24h', [{ u: 'g/24h', f: 1000 }], 0, r(undefined, 100), 'Urine protein (24 h)|24小时尿蛋白|Proteinuria de 24 h|Proteinuria 24 h|Protéinurie des 24 h|Eiweiß im 24-h-Urin|Proteinúria de 24 h|24時間尿蛋白|24 घंटे मूत्र प्रोटीन|بروتين البول 24 ساعة', '24 hour urine protein|24h urine protein|Proteinuria|24小时尿蛋白|Proteinuria|Protéinurie|Proteinurie|Proteinúria'],
];

export const LAB_TESTS: LabTest[] = DEFS.map(([id, cat, unit, alts, dp, ref, names, aliases, extra]) => {
  const parts = names.split('|');
  const n: Record<string, string> = {};
  LANGS.forEach((l, i) => (n[l] = parts[i] || parts[0]));
  return { id, cat, unit, alts, dp, ref, names: n, aliases: aliases.split('|').filter(Boolean), ...extra };
});

export const LAB_BY_ID: Record<string, LabTest> = Object.fromEntries(LAB_TESTS.map((x) => [x.id, x]));

export const labName = (test: LabTest, lang: string) => test.names[lang] ?? test.names.en;

/** Units a test can be shown or entered in (default first). */
export const labUnits = (test: LabTest): string[] => (test.unit || test.alts.length ? [test.unit, ...test.alts.map((a) => a.u)] : ['']);

/** HbA1c % (NGSP) ↔ mmol/mol (IFCC) is not a plain factor. */
const A1C_IFCC = (pct: number) => (pct - 2.15) * 10.929;
const A1C_NGSP = (mmol: number) => mmol / 10.929 + 2.15;

/** Converts a value entered in `unit` to the default unit. */
export function toCanonical(test: LabTest, value: number, unit: string): number {
  if (!unit || unit === test.unit) return value;
  if (test.id === 'hba1c' && unit === 'mmol/mol') return A1C_NGSP(value);
  const a = test.alts.find((x) => x.u === unit);
  return a ? value * a.f : value;
}

/** Converts a value in the default unit to `unit`. */
export function fromCanonical(test: LabTest, value: number, unit: string): number {
  if (!unit || unit === test.unit) return value;
  if (test.id === 'hba1c' && unit === 'mmol/mol') return A1C_IFCC(value);
  const a = test.alts.find((x) => x.u === unit);
  return a && a.f ? value / a.f : value;
}

/** Decimal places for a test shown in a unit. */
export function labDp(test: LabTest, unit: string): number {
  if (!unit || unit === test.unit) return test.dp;
  if (unit === 'mmol/mol') return 0;
  const a = test.alts.find((x) => x.u === unit);
  if (!a || !a.f) return test.dp;
  // Bigger numbers need fewer decimals.
  const shift = Math.round(Math.log10(a.f));
  return Math.max(0, Math.min(3, test.dp + shift));
}

/** Built-in limits for this person (default unit). */
export function labLimits(test: LabTest, sex: string): { lo?: number; hi?: number } {
  const ref = test.ref;
  if (!ref) return {};
  if (sex === 'female' && ref.f) return { lo: ref.f[0], hi: ref.f[1] };
  if (sex === 'male' && ref.m) return { lo: ref.m[0], hi: ref.m[1] };
  if (ref.f && ref.m && !ref.lo && !ref.hi) {
    // Sex not given: the widest span of both.
    const los = [ref.f[0], ref.m[0]].filter((v): v is number => v != null);
    const his = [ref.f[1], ref.m[1]].filter((v): v is number => v != null);
    return { lo: los.length ? Math.min(...los) : undefined, hi: his.length ? Math.max(...his) : undefined };
  }
  return { lo: ref.lo, hi: ref.hi };
}

export const hasSexRange = (test: LabTest) => !!(test.ref?.f || test.ref?.m);

export function classifyLab(value: number, lim: { lo?: number; hi?: number }): Classification {
  if (lim.lo == null && lim.hi == null) return { level: 'info', labelKey: 'labs.noRange' };
  if (lim.lo != null && value < lim.lo) return { level: 'low', labelKey: 'labs.low' };
  if (lim.hi != null && value > lim.hi) return { level: 'high', labelKey: 'labs.high' };
  return { level: 'normal', labelKey: 'labs.inRange' };
}

export function classifyQual(test: LabTest, v: string): Classification {
  if (!test.qual) return { level: 'info', labelKey: 'labs.noRange' };
  return QUAL_NORMAL[test.qual].includes(v) ? { level: 'normal', labelKey: 'labs.expected' } : { level: 'high', labelKey: 'labs.notExpected' };
}

/** Low / in range / high bands for charts and lists (default unit). */
export function labBands(lim: { lo?: number; hi?: number }): Band[] {
  const out: Band[] = [];
  if (lim.lo == null && lim.hi == null) return out;
  const lo = lim.lo ?? 0;
  const hi = lim.hi ?? Infinity;
  if (lim.lo != null && lim.lo > 0) out.push({ from: 0, to: lo, level: 'low', labelKey: 'labs.low' });
  out.push({ from: lo, to: hi, level: 'normal', labelKey: 'labs.inRange' });
  if (lim.hi != null) out.push({ from: hi, to: Infinity, level: 'high', labelKey: 'labs.high' });
  return out;
}

/** Lipid tests graded by NCEP ATP III, and HbA1c by ADA, instead of a plain low/high range. */
const LIPID_KEY: Record<string, LipidKey> = { chol: 'total', ldl: 'ldl', hdl: 'hdl', tg: 'triglycerides' };
export const GRADED_TESTS = ['hba1c', 'chol', 'ldl', 'hdl', 'tg', 'egfr'];

/** Graded bands for tests that have them (default unit), else undefined. */
export function gradedBands(testId: string, sex: string): Band[] | undefined {
  if (testId === 'hba1c') return HBA1C_BANDS;
  if (testId === 'egfr') return EGFR_BANDS;
  const k = LIPID_KEY[testId];
  return k ? lipidBands(k, sex) : undefined;
}

export function classifyGraded(testId: string, v: number, sex: string): Classification | undefined {
  const bands = gradedBands(testId, sex);
  if (!bands) return undefined;
  const b = bands.find((x) => v >= x.from && v < x.to) ?? (v < bands[0].from ? bands[0] : bands.at(-1)!);
  return { level: b.level, labelKey: b.labelKey };
}

/** eGFR stages (KDIGO G1–G5), mL/min/1.73m². */
export const EGFR_BANDS: Band[] = [
  { from: 0, to: 15, level: 'critical', labelKey: 'labs.egfr.g5' },
  { from: 15, to: 30, level: 'veryHigh', labelKey: 'labs.egfr.g4' },
  { from: 30, to: 45, level: 'high', labelKey: 'labs.egfr.g3b' },
  { from: 45, to: 60, level: 'elevated', labelKey: 'labs.egfr.g3a' },
  { from: 60, to: 90, level: 'normal', labelKey: 'labs.egfr.g2' },
  { from: 90, to: Infinity, level: 'normal', labelKey: 'labs.egfr.g1' },
];

export function classifyEgfr(v: number): Classification {
  const b = EGFR_BANDS.find((x) => v >= x.from && v < x.to) ?? EGFR_BANDS[5];
  return { level: b.level, labelKey: b.labelKey };
}

/** Formats a value; titres show as 1:80. */
export const fmtLab = (test: LabTest, v: number, fmt: (n: number, dp: number) => string, dp: number) =>
  test.titer ? (v <= 0 ? '<1:20' : `1:${Math.round(v)}`) : fmt(v, dp);

/** Search by any name, abbreviation or spelling, in any language. */
export function searchLabs(q: string, lang: string): LabTest[] {
  const s = norm(q);
  if (!s) return LAB_TESTS;
  const scored: [number, LabTest][] = [];
  for (const tst of LAB_TESTS) {
    const all = [labName(tst, lang), tst.names.en, ...tst.aliases, ...Object.values(tst.names)].map(norm);
    let best = -1;
    for (const a of all) {
      if (a === s) best = Math.max(best, 3);
      else if (a.startsWith(s)) best = Math.max(best, 2);
      else if (a.includes(s)) best = Math.max(best, 1);
    }
    if (best >= 0) scored.push([best, tst]);
  }
  return scored.sort((a, b) => b[0] - a[0]).map((x) => x[1]);
}

export const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
