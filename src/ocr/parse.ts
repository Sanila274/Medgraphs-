// Turns the text read from a photo of a lab report into suggested results.
// Nothing here is saved: every row is shown to the person to check first.

import { LAB_BY_ID, LAB_TESTS, labLimits, labUnits, norm, toCanonical, type LabTest } from '../reference/labs';

export interface ScanRow {
  key: string;
  testId: string;
  /** Value as printed (in `unit`). */
  value?: number;
  qual?: string;
  unit: string;
  /** Report range as printed (in `unit`). */
  lo?: number;
  hi?: number;
  raw: string;
  /** True when the unit was guessed rather than read. */
  unitGuessed: boolean;
  /** True when a number looked misread (for example a lost decimal point) and was corrected. */
  fixed?: boolean;
  /**
   * A likely reading when the value looks like it lost its decimal point. When
   * `corrected` is set, the value was already changed and this is the number as read.
   */
  suggest?: number;
  /** True when a lost decimal point was put back (the value read is in `suggest`). */
  corrected?: boolean;
  include: boolean;
  /** True when the value is far outside anything usual for this test: likely misread. */
  implausible?: boolean;
}

// ---------------------------------------------------------------------------
// Words for results in the app's languages
// ---------------------------------------------------------------------------

const QUAL_WORDS: [string, RegExp][] = [
  ['nonreactive', /\b(non[- ]?reactive|not detected|non[- ]?detected|undetected)\b/i],
  ['negative', /\b(negative|neg|nil|absent|none seen|not seen|negativo|negativa|n[ée]gati(f|ve)|negativ|nicht nachweisbar|ausente|assente)\b|阴性|陰性|未检出|नकारात्मक|ऋणात्मक|سلبي|سالب|لا يوجد/i],
  ['positive', /\b(positive|pos|reactive|detected|present|positivo|positiva|positi(f|ve)|positiv|nachweisbar|presente)\b|阳性|陽性|检出|सकारात्मक|धनात्मक|إيجابي|موجب/i],
  ['equivocal', /\b(equivocal|borderline|indeterminate|dudoso|dubbio|[ée]quivoque|grenzwertig)\b|可疑|判定保留/i],
  ['trace', /\b(trace|traces|traza|tracce|traccia|spuren)\b|微量|±/i],
  ['4+', /(\+\+\+\+|\b4\s?\+)/],
  ['3+', /(\+\+\+|\b3\s?\+)/],
  ['2+', /(\+\+|\b2\s?\+)/],
  ['1+', /((?<![+\d])\+(?!\+)|\b1\s?\+)/],
  ['normal', /\b(normal|normale|norm|nl)\b|正常|सामान्य|طبيعي/i],
  ['clear', /\b(clear|transparent|limpid[oa]|limpide|klar|l[íi]mpido)\b|透明|清澈|साफ|صافي/i],
  ['slightlyTurbid', /\b(slightly (turbid|cloudy|hazy)|hazy|ligeramente turbi[oa]|leggermente torbid[oa]|l[ée]g[èe]rement trouble|leicht tr[üu]be)\b|微浑|微濁/i],
  ['turbid', /\b(turbid|cloudy|turbi[oa]|torbid[oa]|trouble|tr[üu]be)\b|浑浊|混濁|गंदला|عكر/i],
  ['paleYellow', /\b(pale yellow|light yellow|straw|amarillo claro|giallo paglierino|jaune p[âa]le|hellgelb|amarelo claro)\b|淡黄|淡黄色|हल्का पीला|أصفر فاتح/i],
  ['darkYellow', /\b(dark yellow|deep yellow|amarillo oscuro|giallo scuro|jaune fonc[ée]|dunkelgelb|amarelo escuro)\b|深黄|濃黄|गहरा पीला|أصفر غامق/i],
  ['amber', /\b(amber|[áa]mbar|ambra|ambr[ée]|bernstein)\b|琥珀/i],
  ['red', /\b(red|reddish|rojo|rosso|rouge|rot|vermelho)\b|红色|赤色|लाल|أحمر/i],
  ['brown', /\b(brown|marr[óo]n|marrone|brun|braun|castanho)\b|棕色|褐色|भूरा|بني/i],
  ['yellow', /\b(yellow|amarillo|giallo|jaune|gelb|amarelo)\b|黄色|黄|पीला|أصفر/i],
  ['many', /\b(many|plenty|numerous|abundant|loaded|full field|muchos|numerosi|nombreux|zahlreiche|muitos)\b|大量|多数|बहुत|كثير/i],
  ['moderate', /\b(moderate|moderad[oa]|moderat[oi]|mod[ée]r[ée]|m[äa]ßig)\b|中等|中等量|मध्यम|متوسط/i],
  ['few', /\b(few|occasional|rare|scanty|pocos|scarsi|rares|vereinzelt|raros)\b|少量|少数|कुछ|قليل/i],
];

/** Maps a found word to an answer allowed for this test, if any. */
function qualFor(test: LabTest, text: string): string | undefined {
  if (!test.qual) return undefined;
  for (const [word, re] of QUAL_WORDS) {
    if (!re.test(text)) continue;
    const w = word === 'nonreactive' ? 'negative' : word;
    if (test.qual === 'amount' && w === 'negative') return 'nil';
    if (test.qual === 'ubg' && w === 'negative') return 'normal';
    if (test.qual === 'dip' && w === 'positive') return '1+';
    if (test.qual === 'posneg' && /^\d\+$/.test(w)) return 'positive';
    if (test.qual === 'posneg' && w === 'trace') return 'positive';
    const allowed = QUAL_ALLOWED[test.qual];
    if (allowed.includes(w)) return w;
  }
  return undefined;
}
const QUAL_ALLOWED: Record<string, string[]> = {
  posneg: ['negative', 'positive', 'equivocal'],
  dip: ['negative', 'trace', '1+', '2+', '3+', '4+'],
  amount: ['nil', 'few', 'moderate', 'many'],
  colour: ['paleYellow', 'yellow', 'darkYellow', 'amber', 'red', 'brown'],
  clarity: ['clear', 'slightlyTurbid', 'turbid'],
  ubg: ['normal', '1+', '2+', '3+', '4+'],
};

// ---------------------------------------------------------------------------
// Units
// ---------------------------------------------------------------------------

const unitKey = (u: string) =>
  u
    .toLowerCase()
    .replace(/[μµ]/g, 'u')
    .replace(/³/g, '3')
    .replace(/⁶/g, '6')
    .replace(/⁹/g, '9')
    .replace(/¹²/g, '12')
    .replace(/²/g, '2')
    .replace(/×|\*/g, 'x')
    .replace(/\^/g, '')
    // A unit wrapped in its cell: "Mil- lion/cumm".
    .replace(/-\s+(?=\p{L})/gu, '')
    .replace(/\s+/g, '')
    .replace(/[ce]umm|cmm|mm3|cu\.?mm/g, 'mm3')
    .replace(/mcl|ul/g, 'ul');

/** Spellings seen on reports → a unit the catalog knows. */
const UNIT_SYNONYMS: Record<string, string> = {
  'x103/ul': '×10³/µL',
  'x10e3/ul': '×10³/µL',
  '103/ul': '×10³/µL',
  'k/ul': '×10³/µL',
  'thou/ul': '×10³/µL',
  'x1000/ul': '×10³/µL',
  'x103/mm3': '×10³/µL',
  '103/mm3': '×10³/µL',
  'x109/l': '×10⁹/L',
  '109/l': '×10⁹/L',
  'x10e9/l': '×10⁹/L',
  'g/l': 'g/L',
  '/ul': '/µL',
  'cells/ul': '/µL',
  '/mm3': '/mm³',
  'cells/mm3': '/mm³',
  'x106/ul': '×10⁶/µL',
  '106/ul': '×10⁶/µL',
  'm/ul': '×10⁶/µL',
  'mill/ul': '×10⁶/µL',
  'million/ul': '×10⁶/µL',
  'mill/mm3': 'million/mm³',
  'million/mm3': 'million/mm³',
  'x1012/l': '×10¹²/L',
  '1012/l': '×10¹²/L',
  'x10e12/l': '×10¹²/L',
  'mg/dl': 'mg/dL',
  'g/dl': 'g/dL',
  'gm/dl': 'g/dL',
  'gms/dl': 'g/dL',
  'gm%': 'g/dL',
  'mmol/l': 'mmol/L',
  'umol/l': 'µmol/L',
  'meq/l': 'mEq/L',
  'iu/l': 'IU/L',
  'u/l': 'U/L',
  'ng/ml': 'ng/mL',
  'pg/ml': 'pg/mL',
  'ng/dl': 'ng/dL',
  'ug/dl': 'µg/dL',
  'ug/l': 'µg/L',
  'ng/l': 'ng/L',
  'pmol/l': 'pmol/L',
  'nmol/l': 'nmol/L',
  'miu/ml': 'mIU/mL',
  'miu/l': 'mIU/L',
  'uiu/ml': 'µIU/mL',
  'mu/l': 'mU/L',
  'uu/ml': 'µU/mL',
  'iu/ml': 'IU/mL',
  'u/ml': 'U/mL',
  'mg/l': 'mg/L',
  'fl': 'fL',
  'pg': 'pg',
  'mm/hr': 'mm/h',
  'mm/h': 'mm/h',
  'mm/1sthr': 'mm/h',
  'mm/1sthour': 'mm/h',
  'sec': 's',
  'seconds': 's',
  '%': '%',
  'l/l': 'L/L',
  'mmol/mol': 'mmol/mol',
  'mg/g': 'mg/g',
  'mg/mmol': 'mg/mmol',
  '/hpf': '/hpf',
  'ml/min/1.73m2': 'mL/min/1.73m²',
};
const UNIT_TOKENS = Object.keys(UNIT_SYNONYMS).sort((a, b) => b.length - a.length);

/** Finds a unit in `text` that this test accepts. */
function findUnit(test: LabTest, text: string): string | undefined {
  // OCR reads µ as p or u, and "/" as l or I ("pg/dL" for µg/dL, "gldL", "mmoliL").
  const k = unitKey(text)
    .replace(/^(p|µ)(?=g\/dl|g\/l|iu|lu|mol)/, 'u')
    .replace(/^(plu|ulu|piu)/, 'uiu')
    // "/" read as f, J, l or | before a count unit ("fcumm", "Jcumm").
    .replace(/(?<![a-z/])[fjli|](?=mm3|ul(?![a-z]))/g, '/')
    // g read as Q or q ("Q/dL"); f read as l ("lL").
    .replace(/(?<![a-z])q(?=\/dl|\/l(?![a-z])|m\/dl)/g, 'g')
    .replace(/(?<![a-z])ll(?![a-z])/g, 'fl')
    .replace(/^(m?g|mmol|umol|ng|pg|ug|iu|u|meq)[il1](?=dl|l(?![a-z])|ml)/, '$1/');
  const allowed = labUnits(test);
  // Lakhs per cubic mm (South Asian reports): 1 lakh/mm³ = 100 ×10³/µL.
  if (/lakh/i.test(text) && allowed.includes('×10³/µL')) return 'lakh/mm³';
  for (const tok of UNIT_TOKENS) {
    if (k.includes(tok)) {
      const u = UNIT_SYNONYMS[tok];
      if (allowed.includes(u)) return u;
      // mmol/L where the test says mmol/L (urea) etc.
      const hit = allowed.find((a) => unitKey(a) === tok || unitKey(a).startsWith(tok));
      if (hit) return hit;
    }
  }
  return undefined;
}

/** Picks the unit that puts the value closest to the usual range. */
function guessUnit(test: LabTest, value: number): string {
  const units = labUnits(test);
  const lim = labLimits(test, 'unspecified');
  const lo = lim.lo ?? (lim.hi != null ? lim.hi / 4 : undefined);
  const hi = lim.hi ?? (lim.lo != null ? lim.lo * 4 : undefined);
  if (units.length < 2 || lo == null || hi == null || !(lo > 0)) return units[0];
  const mid = Math.sqrt(lo * hi);
  let best = units[0];
  let bestD = Infinity;
  for (const u of units) {
    const c = toCanonical(test, value, u);
    if (!(c > 0)) continue;
    const d = Math.abs(Math.log(c / mid));
    if (d < bestD - 0.5) {
      best = u;
      bestD = d;
    }
  }
  return best;
}

// ---------------------------------------------------------------------------
// Test names
// ---------------------------------------------------------------------------

interface Alias {
  a: string;
  id: string;
  latin: boolean;
}

let ALIASES: Alias[] | null = null;
function aliases(): Alias[] {
  if (ALIASES) return ALIASES;
  const out: Alias[] = [];
  const seen = new Set<string>();
  for (const t of LAB_TESTS) {
    const names = [...Object.values(t.names), ...t.aliases];
    for (const n of names) {
      // Use the name and, if it has a bracket, the parts in and out of it.
      const parts = [n, n.replace(/\s*\(.*?\)\s*/g, ' ').trim(), ...(n.match(/\(([^)]+)\)/g) ?? []).map((x) => x.slice(1, -1))];
      for (const p of parts) {
        const a = norm(p);
        // Words in brackets such as "(blood)" or "(fasting)" qualify a name;
        // alone they would match far too much ("White Blood Cell Count").
        if (GENERIC.has(a)) continue;
        if (a.length < 2 && !/^[kp]$/.test(a)) continue;
        const key = `${a}|${t.id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ a, id: t.id, latin: /^[\x20-\x7eÀ-ɏ]+$/.test(a) });
      }
    }
  }
  ALIASES = out.sort((x, y) => y.a.length - x.a.length);
  return ALIASES;
}

const GENERIC = new Set(
  'blood serum plasma urine fasting random total free direct indirect absolute count mean ratio level test adult children male female spot 24h 24 h random urine'.split(' '),
);

/** Letters OCR often swaps (l/1/I, O/0, rn/m, e/c), folded together for a second, looser match. */
export function ocrFold(s: string): string {
  return norm(s)
    .replace(/rn/g, 'm')
    .replace(/vv/g, 'w')
    .replace(/[€]/g, 'e')
    .replace(/[1il|!]/g, 'l')
    .replace(/[0o]/g, 'o')
    .replace(/[e]/g, 'c')
    .replace(/[^\p{L}\p{N}+%/ ]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

let FOLDED: { a: string; id: string }[] | null = null;
function folded() {
  if (!FOLDED) FOLDED = aliases().filter((x) => x.latin).map((x) => ({ a: ocrFold(x.a), id: x.id })).filter((x) => x.a.length >= 3);
  return FOLDED;
}

const PCT_TO_ABS: Record<string, string> = { neutp: 'neut', lymphp: 'lymph', monop: 'mono', eosp: 'eos', basop: 'baso' };
const ABS_TO_PCT = Object.fromEntries(Object.entries(PCT_TO_ABS).map(([a, b]) => [b, a]));

/** Length of the longest test name found by the last matchTests call. */
let lastLen = 0;

/** Tests whose name is in `label`, best (longest) first. */
export function matchTests(label: string): string[] {
  lastLen = 0;
  const l = norm(label);
  if (!l) return [];
  const hits: { id: string; len: number }[] = [];
  for (const al of aliases()) {
    if (al.a.length <= 2) {
      // Very short names (K, Na, Hb…) only when they are the whole label or in brackets.
      const whole = l.replace(/[^\p{L}\p{N}+]/gu, ' ').trim();
      if (whole === al.a || new RegExp(`[(\\[]\\s*${escape(al.a)}\\s*[)\\]]`).test(l) || whole.split(' ')[0] === al.a) hits.push({ id: al.id, len: al.a.length });
      continue;
    }
    if (al.latin) {
      const re = new RegExp(`(^|[^\\p{L}\\p{N}])${escape(al.a)}($|[^\\p{L}\\p{N}])`, 'u');
      if (re.test(l)) hits.push({ id: al.id, len: al.a.length });
    } else if (l.includes(al.a)) hits.push({ id: al.id, len: al.a.length });
  }
  if (!hits.length) {
    // Letters OCR confuses ("HbAlc", "Mev", "€GFR").
    const f = ` ${ocrFold(label)} `;
    for (const al of folded()) if (f.includes(` ${al.a} `)) hits.push({ id: al.id, len: al.a.length });
  }
  if (!hits.length) {
    // Allow one misread letter in longer names ("Haemoglobln", "尿和蛋白").
    for (const al of aliases()) {
      if (al.a.length < (al.latin ? 7 : 3)) continue;
      // "尿pH" is one edit from "ph" (in "Phone"): a name in another script
      // must share at least two of its own letters with the text.
      if (!al.latin && [...al.a].filter((ch) => ch > '\u024f' && l.includes(ch)).length < 2) continue;
      if (nearIn(l, al.a)) hits.push({ id: al.id, len: al.a.length - 1 });
    }
    if (!hits.length) {
      // Short folded names with one extra or wrong letter ("HbA1lc").
      const f = ocrFold(label);
      for (const al of folded()) if (al.a.length >= 5 && !al.a.includes(' ') && f.split(' ').some((w) => w.length >= al.a.length && within1(w, al.a))) hits.push({ id: al.id, len: al.a.length - 1 });
    }
    if (!hits.length) {
      // Long names with two misread letters ("Haernog1obin", "Triglyceridcs",
      // "Alkaline Phosphtase"): compare whole words, allowing two edits.
      const words = ocrFold(label).split(' ').filter(Boolean);
      for (const al of folded()) {
        if (al.a.length < 10) continue;
        const k = al.a.split(' ').length;
        for (let i = 0; i + k <= words.length; i++) {
          const w = words.slice(i, i + k).join(' ');
          if (Math.abs(w.length - al.a.length) <= 2 && editDistance(w, al.a, 2) <= 2) {
            hits.push({ id: al.id, len: al.a.length - 2 });
            break;
          }
        }
      }
    }
    if (!hits.length) return [];
  }
  const max = Math.max(...hits.map((h) => h.len));
  lastLen = max;
  return [...new Set(hits.filter((h) => h.len >= max - 1).sort((a, b) => b.len - a.len).map((h) => h.id))];
}

/** True if some part of `text` is within one edit of `word`. */
function nearIn(text: string, word: string): boolean {
  const n = word.length;
  for (let len = n - 1; len <= n + 1; len++)
    for (let i = 0; i + len <= text.length; i++) if (within1(text.slice(i, i + len), word)) return true;
  return false;
}

function within1(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++edits > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else {
      i++;
      j++;
    }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

/** Edits (insert, delete, change, swap two letters) to turn a into b; stops counting above `max`. */
export function editDistance(a: string, b: string, max: number): number {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > max) return max + 1;
  let pp = new Array<number>(n + 1).fill(0);
  let p = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const c = new Array<number>(n + 1);
    c[0] = i;
    let rowMin = c[0];
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], pp[j - 2] + 1);
      rowMin = Math.min(rowMin, c[j]);
    }
    if (rowMin > max) return max + 1;
    pp = p;
    p = c;
  }
  return p[n];
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ---------------------------------------------------------------------------
// Numbers
// ---------------------------------------------------------------------------

/** Normalises decimal commas and digit look-alikes. */
export function cleanNumbers(s: string): string {
  return (
    s
      // Full-width digits and Arabic-Indic / Devanagari digits.
      .replace(/[０-９]/g, (d) => String(d.charCodeAt(0) - 0xff10))
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
      .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
      .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966))
      .replace(/[٫]/g, '.')
      .replace(/．/g, '.')
      .replace(/，/g, ',')
      // "2:5" → 2.5 (a misread point); titres such as 1:80 are left alone.
      .replace(/(?<![\d:])([02-9]|\d{2,}):(\d)(?![\d:])/g, '$1.$2')
      // 4,500 → 4500 (thousands); 4,5 → 4.5 (decimal comma).
      .replace(/(\d),(\d{3})(?!\d)/g, '$1$2')
      .replace(/(\d),(\d{1,2})(?!\d)/g, '$1.$2')
      // "4 500" → 4500, but not "B12 312" (a name, then the value).
      .replace(/(?<![\p{L}\d.])(\d{1,3}) (\d{3})(?![\d.])/gu, '$1$2')
  );
}

const NUM = String.raw`\d+(?:\.\d+)?`;

export interface ParseResult {
  rows: ScanRow[];
  date?: Date;
}

const URINE_HEAD = /\b(urine|urinalysis|ufr|u\.?f\.?r|uri?ne? (full|routine|analysis)|orina|urine|urin|urina|harn|sedimento|sediment|microscop)/i;
const URINE_HEAD_CJK = /尿常规|尿检|尿液|尿検査|尿一般|मूत्र|البول/;
const BLOOD_HEAD = /\b(haematology|hematology|full blood count|complete blood count|cbc|fbc|hemograma|emocromo|h[ée]mogramme|blutbild|biochemistry|serum|chemistry|lipid profile|liver function|renal function|thyroid)\b|血常规|血液|生化|रक्त|الدم/i;

/** Reads a report date like 2026-03-14, 14/03/2026 or 14.03.26. */
export function findDate(text: string, preferMonthFirst = false): Date | undefined {
  const all = cleanNumbers(text);
  // Lines that name a date ("Collected", "Reported", "Date") come first, so a
  // range such as "5.1-14.1" is never taken for a date.
  const keyed = all.split('\n').filter((l) => DATE_WORD.test(l)).join('\n');
  return (keyed && dateIn(keyed, preferMonthFirst)) || dateIn(all, preferMonthFirst);
}
const DATE_WORD = /\b(date|dated|collected|collection|reported|report|received|registered|sample|drawn|fecha|data|datum|date de)\b|日期|日付|採取|तारीख|التاريخ/i;
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
function dateIn(s: string, preferMonthFirst: boolean): Date | undefined {
  for (const m of s.matchAll(/\b(20\d{2})([-/.年])(\d{1,2})[-/.月](\d{1,2})(?![\d.])/g)) {
    const d = mk(+m[1], +m[3], +m[4]);
    if (d) return d;
  }
  for (const m of s.matchAll(/\b(\d{1,2})[\s-]*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?[\s,-]*(20\d{2})/gi)) {
    const d = mk(+m[3], MONTHS.indexOf(m[2].toLowerCase()) + 1, +m[1]);
    if (d) return d;
  }
  for (const m of s.matchAll(/(?<![\d.])(\d{1,2})([-/.])(\d{1,2})\2(20\d{2}|\d{2})(?![\d.])/g)) {
    let a = +m[1];
    let b = +m[3];
    const y = m[4].length === 2 ? 2000 + +m[4] : +m[4];
    if (!(a > 12 || (!preferMonthFirst && b <= 12))) [a, b] = [b, a];
    const d = mk(y, b, a);
    if (d) return d;
  }
  return undefined;
}
function mk(y: number, mo: number, d: number): Date | undefined {
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return undefined;
  const dt = new Date(y, mo - 1, d, 9, 0);
  return +dt > Date.now() + 86400000 ? undefined : dt;
}

type Section = 'urine' | 'blood' | null;
type Found = Omit<ScanRow, 'raw' | 'key' | 'include'>;

const tidy = (raw: string) => cleanNumbers(raw).replace(/[|¦]/g, ' ').replace(/\s+/g, ' ').trim();

/** Reads one line (or a few lines joined): the tests named in it and, if found, its result. */
/** Column headings ("Test Result Units Reference Range") and patient details, never results. */
const HEADER_WORDS = /\b(test|tests|result|results|units?|reference|range|flag|parameters?|investigations?|value|specimen|method|patient|name|age|sex|gender|dob|collected|collection|reported|report|received|registered|doctor|physician|referred|ref\.? by|sample|lab no|uhid|mrn|barcode|page|phone|mobile|email|address|date|id)\b/gi;
function isHeader(line: string): boolean {
  return (line.match(HEADER_WORDS)?.length ?? 0) >= 3;
}

function readLine(line: string, section: Section): { ids: string[]; row: Found | null; len: number } {
  if (isHeader(line)) return { ids: [], row: null, len: 0 };
  // The name ends where a stand-alone number starts; names such as "Free T4",
  // "CA 19-9" or "25-OH vitamin D" contain digits, so try each number in turn.
  // "25-Hydroxy", "25-OH" are part of a name, never the result.
  const starts = [...line.matchAll(/(?:^|\s)[<>≤≥]?\d(?!\d*-\p{L})/gu)].map((m) => (m.index ?? 0) + (m[0].length > 1 && /\s/.test(m[0][0]) ? 1 : 0));
  let ids: string[] = [];
  let cut = line.length;
  let len = 0;
  for (const st of [...starts.slice(0, 4), line.length]) {
    ids = matchTests(line.slice(0, st));
    if (ids.length) {
      len = lastLen;
      cut = st;
      break;
    }
  }
  if (!ids.length) return { ids, row: null, len };
  // "Rheumatoid Factor   IU/mL   < 14": the value was not read and the
  // number is the range after the unit; never take it for the result.
  if (cut < line.length && (/[<>≤≥]\s*$/.test(line.slice(0, cut)) || /^[<>≤≥]/.test(line.slice(cut))) && /\p{L}\s*\/\s*\p{L}|%/u.test(line.slice(nameLen(line, ids), cut).replace(/[<>≤≥]\s*$/, ''))) return { ids, row: null, len };
  // Words such as "Negative" can sit right after the name with no number.
  const rest = line.slice(cut === line.length ? Math.min(line.length, nameLen(line, ids)) : cut);
  return { ids, row: readValue(ids, rest, section), len };
}

const REF_WORD = /\b(ref|reference|range|normal|interval|expected|bio\.? ?ref|rango|intervallo|valori|valeurs|referenz|norm)|参考|基準|संदर्भ|مرجع|المرجع/i;
const RANGE_ONLY = new RegExp(`^[([]?\\s*(?:${NUM}\\s*(?:-|–|—|~|to)\\s*${NUM}|[<>≤≥]\\s*${NUM})`);

/** True for a line that only gives the reference range of the result above it. */
function isRangeLine(line: string): boolean {
  if (matchTests(line.replace(/[\d.,:;()[\]<>≤≥%/-]+/g, ' ')).length) return false;
  return (REF_WORD.test(line) && /\d/.test(line)) || RANGE_ONLY.test(line);
}

/**
 * Parses the whole text of a report. Results may sit on one line (tables) or
 * across lines (phone apps and narrow screenshots: the name, then the value,
 * then "Reference: 13.0 - 17.0"); long names may wrap onto a second line.
 */
export function parseReport(text: string, opts: { preferMonthFirst?: boolean } = {}): ParseResult {
  const rows: ScanRow[] = [];
  let section: Section = null;
  const raws = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const lines = raws.map(tidy);
  let n = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    let raw = raws[i];
    let got = readLine(line, section);
    if (i + 1 < lines.length && !isRangeLine(lines[i + 1])) {
      // The value, or the rest of a long name, may be on the next line.
      const nextLine = lines[i + 1];
      const next = readLine(nextLine, section);
      const joined = readLine(`${line} ${nextLine}`, section);
      const firstNum = line.search(/(?:^|\s)[<>≤≥]?\d/);
      // "Red Blood 4.52 x10^12/L 4.50 - 5.50" / "Cell Count": the name goes on below the value.
      const spliced =
        !got.ids.length && firstNum > 0 && !/\d/.test(nextLine) && !REF_WORD.test(line) && /\p{L}{2}/u.test(line.slice(0, firstNum)) ? readLine(`${line.slice(0, firstNum)} ${nextLine} ${line.slice(firstNum)}`, section) : null;
      const pick =
        // "Haemoglobin" / "13.2 g/dL": a name, then a line with only the value.
        !got.row && joined.row && !next.ids.length
          ? joined
          : // "HDL" / "Cholesterol 42", "Glucose," / "Fasting 104": the name spans both lines.
            joined.row && joined.len > Math.max(got.len, next.len)
            ? joined
            : spliced?.row && spliced.len > got.len && spliced.len > next.len
              ? spliced
              : null;
      if (pick) {
        got = pick;
        raw = `${raw} ${raws[i + 1]}`;
        i++;
      }
    }
    if (!got.row) {
      if (!got.ids.length) {
        if (URINE_HEAD.test(line) || URINE_HEAD_CJK.test(line)) section = 'urine';
        else if (BLOOD_HEAD.test(line)) section = 'blood';
      }
      continue;
    }
    let row = got.row;
    // "Reference: 13.0 - 17.0 g/dL" on the line below.
    if (row.value != null && row.lo == null && row.hi == null && i + 1 < lines.length && isRangeLine(lines[i + 1])) {
      const withRange = readLine(`${raw.includes(raws[i]) ? tidy(raw) : line} ${lines[i + 1].replace(REF_WORD, ' ').replace(/^[^\d<>≤≥]*/, ' ')}`, section).row;
      if (withRange && (withRange.value === row.value || (withRange.corrected && withRange.suggest === row.value)) && (withRange.lo != null || withRange.hi != null)) {
        row = withRange;
        raw = `${raw} ${raws[i + 1]}`;
        i++;
      }
    }
    rows.push({ ...row, raw, key: `r${n++}`, include: true });
  }
  // One row per test: keep the first, unless a later one also read the report's range.
  const best = new Map<string, ScanRow>();
  for (const r of rows) {
    const had = best.get(r.testId);
    if (!had || (had.lo == null && had.hi == null && (r.lo != null || r.hi != null))) best.set(r.testId, r);
  }
  const uniq = rows.filter((r) => best.get(r.testId) === r);
  fixDifferentialUnits(uniq);
  checkDifferential(uniq);
  for (const r of uniq) r.implausible = implausible(r) || undefined;
  return { rows: uniq, date: findDate(text, opts.preferMonthFirst) };
}

/**
 * "Eosinophils 4" with no unit read, next to "Neutrophils 62 %": a share in
 * per cent like the others, not a count.
 */
function fixDifferentialUnits(rows: ScanRow[]) {
  const pctRows = rows.filter((r) => r.testId in PCT_TO_ABS && r.unit === '%' && !r.unitGuessed);
  if (pctRows.length < 2) return;
  for (const r of rows) {
    const pid = ABS_TO_PCT[r.testId];
    if (!pid || !r.unitGuessed || r.value == null || r.value > 100 || rows.some((x) => x.testId === pid)) continue;
    r.testId = pid;
    r.unit = '%';
  }
}

/**
 * True when a value is far outside what the test can usually be: more than
 * 100 %, or twenty times above the report's own range, or fifty times above
 * the usual range. Such numbers are usually misread or in another unit, so
 * the review screen asks to check them (a few, such as a high CRP, can be real).
 */
export function implausible(r: Pick<ScanRow, 'testId' | 'value' | 'unit' | 'lo' | 'hi'>): boolean {
  const test = LAB_BY_ID[r.testId];
  if (!test || test.qual || test.titer || r.value == null || !Number.isFinite(r.value)) return false;
  const v = r.value;
  if (v < 0 || (r.unit === '%' && v > 100)) return true;
  // Only the high side: very low values (a suppressed TSH) are often real.
  if (r.hi != null && r.hi > 0 && v > r.hi * 20) return true;
  const lim = labLimits(test, 'unspecified');
  const c = toCanonical(test, v, r.unit);
  return lim.hi != null && lim.hi > 0 && c > lim.hi * 50;
}

/**
 * The five white cell shares add up to about 100 %. If they do not, and one
 * whole number divided by 10 makes them add up ("15" read for 1.5), suggest it.
 */
function checkDifferential(rows: ScanRow[]) {
  const pct = rows.filter((r) => ['neutp', 'lymphp', 'monop', 'eosp', 'basop'].includes(r.testId) && r.value != null && r.unit === '%');
  if (pct.length < 4) return;
  const sum = pct.reduce((n, r) => n + (r.value ?? 0), 0);
  if (Math.abs(sum - 100) <= 3) return;
  const fits = pct.filter((r) => Number.isInteger(r.value) && r.suggest == null && Math.abs(sum - (r.value as number) * 0.9 - 100) <= 2);
  if (fits.length === 1) fits[0].suggest = (fits[0].value as number) / 10;
}

/** Rough end of the test name in a line that has no number (qualitative results). */
function nameLen(line: string, ids: string[]): number {
  const l = norm(line);
  let best = 0;
  for (const al of aliases()) if (ids.includes(al.id) && l.includes(al.a)) best = Math.max(best, l.indexOf(al.a) + al.a.length);
  return best;
}

function readValue(ids: string[], rest: string, section: 'urine' | 'blood' | null): Omit<ScanRow, 'raw' | 'key' | 'include'> | null {
  // Prefer urine tests in a urine section, other tests elsewhere.
  const ordered = [...ids].sort((a, b) => {
    const ua = LAB_BY_ID[a].cat === 'urine' ? 1 : 0;
    const ub = LAB_BY_ID[b].cat === 'urine' ? 1 : 0;
    return section === 'urine' ? ub - ua : ua - ub;
  });
  const numMatch = rest.match(new RegExp(`(?:^|[^\\d.])(${NUM})(?!\\d*-\\p{L})`, 'u'));
  const titerMatch = rest.match(/1\s*[:：]\s*(\d{2,5})/);
  for (const id of ordered) {
    let test = LAB_BY_ID[id];
    if (test.qual) {
      const q = qualFor(test, rest);
      if (q) return { testId: test.id, qual: q, unit: '', unitGuessed: false };
      continue;
    }
    if (test.titer) {
      if (titerMatch) return { testId: test.id, value: Number(titerMatch[1]), unit: '', unitGuessed: false };
      if (/negative|neg|nil|阴性|陰性|negativ/i.test(rest)) return { testId: test.id, value: 0, unit: '', unitGuessed: false };
      continue;
    }
    if (!numMatch) {
      if (test.unit === '/hpf' && /\b(nil|none|absent|negative|not seen)\b/i.test(rest)) return { testId: test.id, value: 0, unit: '/hpf', unitGuessed: false };
      continue;
    }
    // A date ("24/06/2023") or a time is never a result.
    if (/^\d{1,4}[/.-]\d{1,2}[/.-]\d{2,4}|^\d{1,2}:\d{2}/.test(rest.slice(rest.indexOf(numMatch[1])))) continue;
    const value = Number(numMatch[1]);
    const after = rest.slice((numMatch.index ?? 0) + numMatch[0].length);
    let unit = findUnit(test, after.slice(0, 40));
    // "Neutrophils 3.5 ×10³/µL" is the count, "Neutrophils 60 %" the share.
    if (PCT_TO_ABS[test.id] && unit && unit !== '%') {
      const abs = LAB_BY_ID[PCT_TO_ABS[test.id]];
      unit = findUnit(abs, after.slice(0, 40));
      test = abs;
    } else if (ABS_TO_PCT[test.id] && unit === undefined && (value > 15 || /%/.test(after) || pctByRange(test, after))) {
      test = LAB_BY_ID[ABS_TO_PCT[test.id]];
      unit = '%';
    } else if (PCT_TO_ABS[test.id] && !unit && /\d\s*%/.test(rest.slice(0, 12)) === false && value < 15 && /10|\/|lakh|cumm|µl|ul/i.test(after)) {
      test = LAB_BY_ID[PCT_TO_ABS[test.id]];
    }
    let v = value;
    if (unit === 'lakh/mm³') {
      v = Math.round(value * 100 * 1000) / 1000;
      unit = '×10³/µL';
    }
    const guessed = !unit;
    if (!unit) unit = test.unit ? guessUnit(test, v) : '';
    // A range printed after the value, such as "12.0 - 16.0", "(3.5–5.0)", "< 5" or "up to 40".
    const tail = after;
    let lo: number | undefined;
    let hi: number | undefined;
    const rg = tail.match(new RegExp(`(${NUM})\\s*(?:-|–|—|~|to|a|bis|à|至|～|〜)\\s*(${NUM})`));
    if (rg) {
      lo = Number(rg[1]);
      hi = Number(rg[2]);
      if (unit === '×10³/µL' && /lakh/i.test(tail)) {
        lo *= 100;
        hi *= 100;
      }
      if (!(hi > lo)) lo = hi = undefined;
    } else {
      const up = tail.match(new RegExp(`(?:<|≤|<=|up to|upto|less than|bis|hasta|fino a|jusqu'?à|以下|未満)\\s*(${NUM})`, 'i'));
      if (up) hi = Number(up[1]);
      const dn = tail.match(new RegExp(`(?:>|≥|>=|more than|greater than|以上)\\s*(${NUM})`, 'i'));
      if (dn) lo = Number(dn[1]);
    }
    // Lost decimal points are the most common misreading ("112" for 11.2, "05" for 0.5).
    let fixed = false;
    // Zero-padded columns ("03" with a range "01 - 06") are whole numbers, not lost decimals.
    const padded = !!rg && /^0\d$/.test(rg[1]) && /^\d{2}$/.test(rg[2]);
    const builtIn = labLimits(test, 'unspecified');
    const conv = (x: number) => (unit ? x / Math.max(1e-9, toCanonical(test, 1, unit)) : x);
    const win: [number | undefined, number | undefined] = [builtIn.lo != null ? conv(builtIn.lo) : undefined, builtIn.hi != null ? conv(builtIn.hi) : undefined];
    const fixR = (x: number | undefined, raw: string | undefined): number | undefined => {
      if (x == null) return x;
      if (raw && /^0\d/.test(raw) && !padded) {
        fixed = true;
        x = Number(`0.${raw.slice(1)}`);
      }
      const f = fitDecimal(x, win, 3);
      if (f !== x) fixed = true;
      return f;
    };
    lo = fixR(lo, rg?.[1]);
    hi = fixR(hi, rg?.[2] ?? undefined);
    // "MPV 8   75 - 115": both range numbers lost their decimal point (7.5 - 11.5).
    if (rg && lo != null && hi != null && /^\d{2,}$/.test(rg[1]) && /^\d{2,}$/.test(rg[2]) && v < lo / 5 && v >= lo / 10 && v <= (hi / 10) * 1.5 && !/^0\d/.test(rg[1])) {
      lo /= 10;
      hi /= 10;
      fixed = true;
    }
    if (lo != null && hi != null && !(hi > lo)) lo = hi = undefined;
    const vWin: [number | undefined, number | undefined] = lo != null || hi != null ? [lo, hi] : win;
    const zero = /^0\d/.test(numMatch[1]) && !padded ? Number(`0.${numMatch[1].slice(1)}`) : undefined;
    const fit = fitDecimal(zero ?? v, vWin, 5);
    const suggest = zero ?? (fit !== v ? fit : undefined);
    // With the report's own range printed beside it, a 3-digit "401" next to
    // "40 - 50" is 40.1: put the point back, and keep the number as read.
    if (
      suggest != null &&
      lo != null &&
      hi != null &&
      ((/^\d{3,}$/.test(numMatch[1]) && suggest >= lo * 0.75 && suggest <= hi * 1.33) || (/^\d{2}$/.test(numMatch[1]) && v > hi * 3 && suggest >= lo && suggest <= hi))
    )
      return { testId: test.id, value: suggest, unit, lo, hi, unitGuessed: guessed, fixed, suggest: v, corrected: true };
    return { testId: test.id, value: v, unit, lo, hi, unitGuessed: guessed, fixed, suggest };
  }
  return null;
}

/**
 * "Eosinophils 1   1 - 6" with no unit: a range up to 100 that is far above
 * any count in ×10³/µL is a range of shares in per cent.
 */
function pctByRange(abs: LabTest, after: string): boolean {
  const rg = after.match(new RegExp(`(${NUM})\\s*(?:-|–|—|to)\\s*(${NUM})`));
  if (!rg) return false;
  const hi = Number(rg[2]);
  const absHi = labLimits(abs, 'unspecified').hi;
  return hi <= 100 && absHi != null && hi > absHi * 3 && Number(rg[1]) < hi;
}

/**
 * If `x` is far outside the usual window but x/10 or x/100 sits inside it,
 * a decimal point was probably lost: return the corrected number.
 */
export function fitDecimal(x: number, [lo, hi]: [number | undefined, number | undefined], k: number): number {
  if (lo == null && hi == null) return x;
  const ok = (y: number, f: number) => (lo == null || y >= lo / f) && (hi == null || y <= hi * f);
  if (ok(x, k) || !Number.isInteger(x)) return x;
  for (const d of [10, 100]) if (ok(x / d, Math.min(k, 3))) return x / d;
  return x;
}

/** Map of app language → OCR language model. */
export const OCR_LANG: Record<string, string> = {
  en: 'eng',
  zh: 'chi_sim',
  es: 'spa',
  it: 'ita',
  fr: 'fra',
  de: 'deu',
  pt: 'por',
  ja: 'jpn',
  hi: 'hin',
  ar: 'ara',
};
