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
  /** A likely reading when the value looks like it lost its decimal point (never applied by itself). */
  suggest?: number;
  include: boolean;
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
    .replace(/\s+/g, '')
    .replace(/cumm|cmm|mm3|cu\.?mm/g, 'mm3')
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
  const k = unitKey(text);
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

const PCT_TO_ABS: Record<string, string> = { neutp: 'neut', lymphp: 'lymph', monop: 'mono', eosp: 'eos', basop: 'baso' };
const ABS_TO_PCT = Object.fromEntries(Object.entries(PCT_TO_ABS).map(([a, b]) => [b, a]));

/** Tests whose name is in `label`, best (longest) first. */
function matchTests(label: string): string[] {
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
    // Allow one misread letter in longer names ("Haemoglobln", "尿和蛋白").
    for (const al of aliases()) {
      if (al.a.length < (al.latin ? 7 : 3)) continue;
      if (nearIn(l, al.a)) hits.push({ id: al.id, len: al.a.length - 1 });
    }
    if (!hits.length) return [];
  }
  const max = Math.max(...hits.map((h) => h.len));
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
      // 4,500 → 4500 (thousands); 4,5 → 4.5 (decimal comma).
      .replace(/(\d),(\d{3})(?!\d)/g, '$1$2')
      .replace(/(\d),(\d{1,2})(?!\d)/g, '$1.$2')
      .replace(/(\d) (\d{3})(?!\d)/g, '$1$2')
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
  const s = cleanNumbers(text);
  let m = s.match(/\b(20\d{2})[-/.年](\d{1,2})[-/.月](\d{1,2})/);
  if (m) return mk(+m[1], +m[2], +m[3]);
  m = s.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2}|\d{2})\b/);
  if (m) {
    let a = +m[1];
    let b = +m[2];
    const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
    if (a > 12 || (!preferMonthFirst && b <= 12)) return mk(y, b, a);
    [a, b] = [b, a];
    return mk(y, b, a);
  }
  const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  m = s.match(/\b(\d{1,2})[\s-]*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s,-]*(20\d{2})/i);
  if (m) return mk(+m[3], months.indexOf(m[2].toLowerCase()) + 1, +m[1]);
  return undefined;
}
function mk(y: number, mo: number, d: number): Date | undefined {
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return undefined;
  const dt = new Date(y, mo - 1, d, 9, 0);
  return +dt > Date.now() + 86400000 ? undefined : dt;
}

/** Parses the whole text of a report. */
export function parseReport(text: string, opts: { preferMonthFirst?: boolean } = {}): ParseResult {
  const rows: ScanRow[] = [];
  let section: 'urine' | 'blood' | null = null;
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let n = 0;
  for (const raw of lines) {
    const line = cleanNumbers(raw).replace(/[|¦]/g, ' ').replace(/\s+/g, ' ');
    // The name ends where a stand-alone number starts; names such as "Free T4",
    // "CA 19-9" or "25-OH vitamin D" contain digits, so try each number in turn.
    const starts = [...line.matchAll(/(?:^|\s)[<>≤≥]?\d/g)].map((m) => (m.index ?? 0) + (m[0].length > 1 && /\s/.test(m[0][0]) ? 1 : 0));
    let ids: string[] = [];
    let cut = line.length;
    for (const st of [...starts.slice(0, 4), line.length]) {
      ids = matchTests(line.slice(0, st));
      if (ids.length) {
        cut = st;
        break;
      }
    }
    if (!ids.length) {
      if (URINE_HEAD.test(line) || URINE_HEAD_CJK.test(line)) section = 'urine';
      else if (BLOOD_HEAD.test(line)) section = 'blood';
      continue;
    }
    // Words such as "Negative" can sit right after the name with no number.
    const rest = line.slice(cut === line.length ? Math.min(line.length, nameLen(line, ids)) : cut);
    const row = readValue(ids, rest, section);
    if (!row) continue;
    rows.push({ ...row, raw, key: `r${n++}`, include: true });
  }
  // One row per test: keep the first.
  const seen = new Set<string>();
  const uniq = rows.filter((r) => (seen.has(r.testId) ? false : (seen.add(r.testId), true)));
  return { rows: uniq, date: findDate(text, opts.preferMonthFirst) };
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
  const numMatch = rest.match(new RegExp(`(?:^|[^\\d.])(${NUM})`));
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
    const value = Number(numMatch[1]);
    const after = rest.slice((numMatch.index ?? 0) + numMatch[0].length);
    let unit = findUnit(test, after.slice(0, 24));
    // "Neutrophils 3.5 ×10³/µL" is the count, "Neutrophils 60 %" the share.
    if (PCT_TO_ABS[test.id] && unit && unit !== '%') {
      const abs = LAB_BY_ID[PCT_TO_ABS[test.id]];
      unit = findUnit(abs, after.slice(0, 24));
      test = abs;
    } else if (ABS_TO_PCT[test.id] && unit === undefined && (value > 15 || /^\s*%/.test(after))) {
      test = LAB_BY_ID[ABS_TO_PCT[test.id]];
      unit = '%';
    } else if (PCT_TO_ABS[test.id] && !unit && /\d\s*%/.test(rest.slice(0, 12)) === false && value < 15 && /10|\/|lakh|cumm|µl|ul/i.test(after)) {
      test = LAB_BY_ID[PCT_TO_ABS[test.id]];
    }
    let v = value;
    if (unit === 'lakh/mm³') {
      v = value * 100;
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
    const builtIn = labLimits(test, 'unspecified');
    const conv = (x: number) => (unit ? x / Math.max(1e-9, toCanonical(test, 1, unit)) : x);
    const win: [number | undefined, number | undefined] = [builtIn.lo != null ? conv(builtIn.lo) : undefined, builtIn.hi != null ? conv(builtIn.hi) : undefined];
    const fixR = (x: number | undefined, raw: string | undefined): number | undefined => {
      if (x == null) return x;
      if (raw && /^0\d/.test(raw)) {
        fixed = true;
        x = Number(`0.${raw.slice(1)}`);
      }
      const f = fitDecimal(x, win, 3);
      if (f !== x) fixed = true;
      return f;
    };
    lo = fixR(lo, rg?.[1]);
    hi = fixR(hi, rg?.[2] ?? undefined);
    if (lo != null && hi != null && !(hi > lo)) lo = hi = undefined;
    const vWin: [number | undefined, number | undefined] = lo != null || hi != null ? [lo, hi] : win;
    const zero = /^0\d/.test(numMatch[1]) ? Number(`0.${numMatch[1].slice(1)}`) : undefined;
    const fit = fitDecimal(zero ?? v, vWin, 5);
    const suggest = zero ?? (fit !== v ? fit : undefined);
    return { testId: test.id, value: v, unit, lo, hi, unitGuessed: guessed, fixed, suggest };
  }
  return null;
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
