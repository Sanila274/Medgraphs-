// Common vaccines, with names in the app's languages and, where a guideline
// gives a fixed interval, a suggested next dose. Reference only: schedules
// differ by country, age and health, so the person can always change the date.

export interface Vaccine {
  id: string;
  /** en|zh|es|it|fr|de|pt|ja|hi|ar */
  names: Record<string, string>;
  /** Months to the next dose, by the dose just given (index 0 = after dose 1). A single number applies to every dose. */
  next?: number | number[];
  /** Short source for the interval. */
  src?: string;
}

const L = ['en', 'zh', 'es', 'it', 'fr', 'de', 'pt', 'ja', 'hi', 'ar'];
const v = (id: string, names: string, next?: number | number[], src?: string): Vaccine => ({
  id,
  names: Object.fromEntries(names.split('|').map((n, i) => [L[i], n])),
  next,
  src,
});

export const VACCINES: Vaccine[] = [
  v('flu', 'Influenza (flu)|流感疫苗|Gripe (influenza)|Influenza|Grippe|Grippe (Influenza)|Gripe (influenza)|インフルエンザ|इन्फ्लुएंजा (फ्लू)|الإنفلونزا', 12, 'WHO / CDC: every year'),
  v('covid', 'COVID-19|新冠疫苗|COVID-19|COVID-19|COVID-19|COVID-19|COVID-19|新型コロナ|कोविड-19|كوفيد-19'),
  v('td', 'Tetanus, diphtheria (Td/Tdap)|破伤风、白喉 (Td/Tdap)|Tétanos, difteria (Td/Tdap)|Tetano, difterite (Td/Tdap)|Tétanos, diphtérie (dTca)|Tetanus, Diphtherie (Td/Tdap)|Tétano, difteria (Td/dTpa)|破傷風・ジフテリア (Td/Tdap)|टिटनेस, डिप्थीरिया (Td/Tdap)|الكزاز والدفتيريا (Td/Tdap)', 120, 'CDC: Td/Tdap booster every 10 years'),
  v('hepb', 'Hepatitis B|乙型肝炎|Hepatitis B|Epatite B|Hépatite B|Hepatitis B|Hepatite B|B型肝炎|हेपेटाइटिस बी|التهاب الكبد B', [1, 5], 'CDC: 3 doses at 0, 1 and 6 months'),
  v('hepa', 'Hepatitis A|甲型肝炎|Hepatitis A|Epatite A|Hépatite A|Hepatitis A|Hepatite A|A型肝炎|हेपेटाइटिस ए|التهاب الكبد A', [6], 'CDC: 2 doses, 6 months apart'),
  v('hpv', 'HPV (human papillomavirus)|HPV 人乳头瘤病毒|VPH (virus del papiloma humano)|HPV (papillomavirus)|HPV (papillomavirus)|HPV (Humane Papillomviren)|HPV (papilomavírus)|HPV（ヒトパピローマウイルス）|एचपीवी|فيروس الورم الحليمي البشري'),
  v('mmr', 'Measles, mumps, rubella (MMR)|麻腮风 (MMR)|Sarampión, paperas, rubéola (SRP)|Morbillo, parotite, rosolia (MPR)|Rougeole, oreillons, rubéole (ROR)|Masern, Mumps, Röteln (MMR)|Sarampo, caxumba, rubéola (SCR)|麻疹・おたふく・風疹 (MMR)|खसरा, कण्ठमाला, रूबेला (MMR)|الحصبة والنكاف والحصبة الألمانية'),
  v('varicella', 'Chickenpox (varicella)|水痘|Varicela|Varicella|Varicelle|Windpocken (Varizellen)|Varicela|水痘|चिकनपॉक्स (वैरिसेला)|جدري الماء'),
  v('zoster', 'Shingles (zoster)|带状疱疹|Herpes zóster|Herpes zoster|Zona (zoster)|Gürtelrose (Herpes zoster)|Herpes-zóster|帯状疱疹|दाद (ज़ोस्टर)|الهربس النطاقي', [2], 'CDC (Shingrix): 2 doses, 2–6 months apart'),
  v('pneumo', 'Pneumococcal|肺炎球菌|Neumococo|Pneumococco|Pneumocoque|Pneumokokken|Pneumocócica|肺炎球菌|न्यूमोकोकल|المكورات الرئوية'),
  v('mening', 'Meningococcal|脑膜炎球菌|Meningococo|Meningococco|Méningocoque|Meningokokken|Meningocócica|髄膜炎菌|मेनिंगोकोकल|المكورات السحائية'),
  v('rsv', 'RSV|呼吸道合胞病毒|VRS|VRS|VRS|RSV|VSR|RSウイルス|आरएसवी|الفيروس المخلوي التنفسي'),
  v('polio', 'Polio|脊髓灰质炎|Polio|Polio|Polio|Polio|Pólio|ポリオ|पोलियो|شلل الأطفال'),
  v('bcg', 'BCG (tuberculosis)|卡介苗 (结核)|BCG (tuberculosis)|BCG (tubercolosi)|BCG (tuberculose)|BCG (Tuberkulose)|BCG (tuberculose)|BCG（結核）|बीसीजी (टीबी)|BCG (السل)'),
  v('dtap', 'DTaP / 5-in-1 / 6-in-1 (child)|百白破 / 五联 / 六联 (儿童)|DTPa / pentavalente / hexavalente (niño)|DTPa / esavalente (bambini)|DTCaP / hexavalent (enfant)|DTaP / 6-fach (Kind)|DTPa / penta / hexa (criança)|DTaP / 五種・六種混合（小児）|डीटीएपी / पेंटावैलेंट (बच्चे)|اللقاح الخماسي / السداسي (للأطفال)'),
  v('rotavirus', 'Rotavirus|轮状病毒|Rotavirus|Rotavirus|Rotavirus|Rotaviren|Rotavírus|ロタウイルス|रोटावायरस|فيروس الروتا'),
  v('typhoid', 'Typhoid (injection)|伤寒 (注射)|Fiebre tifoidea (inyectable)|Febbre tifoide (iniettabile)|Typhoïde (injectable)|Typhus (Injektion)|Febre tifoide (injetável)|腸チフス（注射）|टाइफाइड (इंजेक्शन)|التيفوئيد (حقن)', 24, 'CDC: injectable typhoid booster every 2 years if still at risk'),
  v('yf', 'Yellow fever|黄热病|Fiebre amarilla|Febbre gialla|Fièvre jaune|Gelbfieber|Febre amarela|黄熱|पीत ज्वर|الحمى الصفراء'),
  v('je', 'Japanese encephalitis|乙型脑炎|Encefalitis japonesa|Encefalite giapponese|Encéphalite japonaise|Japanische Enzephalitis|Encefalite japonesa|日本脳炎|जापानी एन्सेफलाइटिस|التهاب الدماغ الياباني'),
  v('rabies', 'Rabies|狂犬病|Rabia|Rabbia|Rage|Tollwut|Raiva|狂犬病|रेबीज़|داء الكلب'),
  v('cholera', 'Cholera|霍乱|Cólera|Colera|Choléra|Cholera|Cólera|コレラ|हैजा|الكوليرا'),
  v('dengue', 'Dengue|登革热|Dengue|Dengue|Dengue|Dengue|Dengue|デング熱|डेंगू|حمى الضنك'),
  v('tbe', 'Tick-borne encephalitis|蜱传脑炎|Encefalitis por garrapatas|Encefalite da zecca (TBE)|Encéphalite à tiques|FSME|Encefalite transmitida por carrapatos|ダニ媒介脳炎|टिक-जनित एन्सेफलाइटिस|التهاب الدماغ المنقول بالقراد'),
];

export const VACCINE_BY_ID: Record<string, Vaccine> = Object.fromEntries(VACCINES.map((x) => [x.id, x]));

export const vaccineName = (id: string, lang: string, custom?: string) => {
  const x = VACCINE_BY_ID[id];
  if (!x) return custom || id;
  const n = x.names[lang] ?? x.names.en;
  return custom ? `${n} · ${custom}` : n;
};

/** Suggested next dose date after a dose given on `date` (dose number 1-based), or undefined. */
export function suggestNextDose(id: string, date: Date, doseNo = 1): Date | undefined {
  const x = VACCINE_BY_ID[id];
  if (!x?.next) return undefined;
  const months = Array.isArray(x.next) ? x.next[doseNo - 1] : x.next;
  if (months == null) return undefined;
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d;
}
