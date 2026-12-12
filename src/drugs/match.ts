// Pure helpers for medicine look-up: name clean-up, international aliases, and
// finding where one medicine's official label mentions another medicine.
// No network here so it can be unit tested.

/** The label sections we read, most serious first. */
export type LabelSection = 'boxed' | 'contra' | 'interactions' | 'warnings';
export const SECTIONS: LabelSection[] = ['boxed', 'contra', 'interactions', 'warnings'];

export interface LabelInfo {
  /** DailyMed set id, for the "open the full label" link. */
  setId?: string;
  /** Product title shown on the label (brand or generic). */
  title: string;
  /** Effective date of the label, YYYYMMDD. */
  date?: string;
  sections: Partial<Record<LabelSection, string>>;
  /** FDA established pharmacologic classes, e.g. "Nonsteroidal Anti-inflammatory Drug". */
  classes: string[];
}

export interface DrugInfo {
  /** What the person typed / saved. */
  query: string;
  /** RxNorm concept the name was matched to. */
  rxcui?: string;
  /** Generic ingredient names from RxNorm (lower case), e.g. ["ibuprofen"]. */
  ingredients: string[];
  /** Brand names from RxNorm. */
  brands: string[];
  /** One official label per ingredient set (may be missing when FDA has none). */
  label?: LabelInfo;
  /** True when RxNorm did not recognise the name. */
  unknown?: boolean;
}

/**
 * Common non-US (INN / BAN) names that RxNorm lists under the US name.
 * Keys and values are lower case.
 */
export const ALIASES: Record<string, string> = {
  paracetamol: 'acetaminophen',
  'co-codamol': 'acetaminophen / codeine',
  'co-amoxiclav': 'amoxicillin / clavulanate',
  'co-trimoxazole': 'sulfamethoxazole / trimethoprim',
  salbutamol: 'albuterol',
  levosalbutamol: 'levalbuterol',
  adrenaline: 'epinephrine',
  noradrenaline: 'norepinephrine',
  frusemide: 'furosemide',
  glibenclamide: 'glyburide',
  lignocaine: 'lidocaine',
  pethidine: 'meperidine',
  aciclovir: 'acyclovir',
  valaciclovir: 'valacyclovir',
  amoxycillin: 'amoxicillin',
  cefalexin: 'cephalexin',
  ciclosporin: 'cyclosporine',
  colecalciferol: 'cholecalciferol',
  'glyceryl trinitrate': 'nitroglycerin',
  gtn: 'nitroglycerin',
  hyoscine: 'scopolamine',
  'hyoscine butylbromide': 'butylscopolamine',
  isoprenaline: 'isoproterenol',
  thyroxine: 'levothyroxine',
  'l-thyroxine': 'levothyroxine',
  mesalazine: 'mesalamine',
  oxpentifylline: 'pentoxifylline',
  rifampicin: 'rifampin',
  'sodium valproate': 'valproic acid',
  sulphasalazine: 'sulfasalazine',
  'tri-iodothyronine': 'liothyronine',
  'aspirin low dose': 'aspirin',
  'acetylsalicylic acid': 'aspirin',
  asa: 'aspirin',
  'vitamin d': 'cholecalciferol',
  'vitamin d3': 'cholecalciferol',
  'vitamin b12': 'cyanocobalamin',
  'fish oil': 'omega-3 acid ethyl esters',
};

/** Lower-case, trim, drop doses/forms so "Metformin 500 mg tablets" → "metformin". */
export function cleanName(raw: string): string {
  let s = raw.toLowerCase().normalize('NFKC').trim();
  s = s.replace(/\(.*?\)/g, ' ');
  // Strip strengths such as 500 mg, 0.5mg/ml, 10 iu.
  s = s.replace(/\b\d+(?:[.,]\d+)?\s*(?:mg|mcg|µg|ug|g|ml|iu|units?|%)(?:\s*\/\s*\d*(?:[.,]\d+)?\s*(?:ml|g|l|dose|tab))?\b/g, ' ');
  s = s.replace(/\b(?:tablets?|tabs?|capsules?|caps?|syrup|suspension|injection|cream|ointment|gel|drops|inhaler|patch(?:es)?|sr|xr|er|cr|mr|la|xl|od|bd|tds|qds|once daily|twice daily)\b/g, ' ');
  s = s.replace(/[^\p{L}\p{N}\s\-\/]/gu, ' ').replace(/\s+/g, ' ').trim();
  return s;
}

/** The name to send to RxNorm: the cleaned name, swapped for its US name when we know one. */
export function searchName(raw: string): string {
  const c = cleanName(raw);
  return ALIASES[c] ?? c;
}

/**
 * Extra words labels use for a whole drug class. FDA class names
 * ("Nonsteroidal Anti-inflammatory Drug [EPC]") are matched as written too.
 */
const CLASS_WORDS: [RegExp, string[]][] = [
  [/nonsteroidal anti-?inflammatory/i, ['NSAID', 'NSAIDs', 'nonsteroidal anti-inflammatory', 'non-steroidal anti-inflammatory']],
  [/vitamin k antagonist/i, ['anticoagulant', 'anticoagulants', 'warfarin', 'coumarin']],
  [/factor xa inhibitor|thrombin inhibitor/i, ['anticoagulant', 'anticoagulants']],
  [/platelet aggregation inhibitor|p2y12/i, ['antiplatelet', 'platelet inhibitor', 'platelet inhibitors', 'antiplatelet agents']],
  [/angiotensin converting enzyme inhibitor/i, ['ACE inhibitor', 'ACE inhibitors', 'angiotensin converting enzyme', 'angiotensin-converting enzyme']],
  [/angiotensin 2 receptor blocker/i, ['angiotensin receptor blocker', 'angiotensin receptor blockers', 'ARB', 'ARBs', 'angiotensin II receptor']],
  [/beta-?adrenergic blocker/i, ['beta blocker', 'beta blockers', 'beta-blocker', 'beta-blockers', 'beta-adrenergic blocking', 'beta-adrenergic blockers']],
  [/calcium channel blocker/i, ['calcium channel blocker', 'calcium channel blockers']],
  [/thiazide/i, ['thiazide', 'thiazides', 'diuretic', 'diuretics']],
  [/loop diuretic/i, ['loop diuretic', 'loop diuretics', 'diuretic', 'diuretics']],
  [/potassium-sparing diuretic|aldosterone antagonist/i, ['potassium-sparing', 'potassium sparing', 'diuretic', 'diuretics']],
  [/serotonin reuptake inhibitor|serotonin and norepinephrine reuptake/i, ['SSRI', 'SSRIs', 'SNRI', 'SNRIs', 'serotonergic', 'antidepressant', 'antidepressants']],
  [/tricyclic antidepressant/i, ['tricyclic', 'tricyclic antidepressant', 'TCA', 'TCAs', 'antidepressant', 'antidepressants']],
  [/monoamine oxidase inhibitor/i, ['MAOI', 'MAOIs', 'MAO inhibitor', 'MAO inhibitors', 'monoamine oxidase inhibitor']],
  [/hmg-?coa reductase inhibitor/i, ['statin', 'statins', 'HMG-CoA reductase inhibitor', 'HMG-CoA reductase inhibitors']],
  [/opioid agonist/i, ['opioid', 'opioids', 'opiate', 'CNS depressant', 'CNS depressants']],
  [/benzodiazepine/i, ['benzodiazepine', 'benzodiazepines', 'CNS depressant', 'CNS depressants']],
  [/corticosteroid/i, ['corticosteroid', 'corticosteroids', 'steroid', 'steroids']],
  [/sulfonylurea/i, ['sulfonylurea', 'sulfonylureas', 'insulin secretagogue', 'insulin secretagogues', 'antidiabetic']],
  [/insulin/i, ['insulin', 'antidiabetic']],
  [/biguanide/i, ['antidiabetic']],
  [/sodium-glucose cotransporter|glucagon-like peptide|dipeptidyl peptidase/i, ['antidiabetic']],
  [/proton pump inhibitor/i, ['proton pump inhibitor', 'proton pump inhibitors', 'PPI', 'PPIs']],
  [/macrolide/i, ['macrolide', 'macrolides']],
  [/fluoroquinolone|quinolone/i, ['fluoroquinolone', 'fluoroquinolones', 'quinolone', 'quinolones']],
  [/azole antifungal/i, ['azole antifungal', 'azole antifungals', 'azole']],
  [/antiepileptic|anti-epileptic/i, ['antiepileptic', 'antiepileptics', 'anticonvulsant', 'anticonvulsants']],
  [/atypical antipsychotic|typical antipsychotic/i, ['antipsychotic', 'antipsychotics']],
  [/cardiac glycoside/i, ['digitalis', 'cardiac glycoside', 'cardiac glycosides']],
  [/nitrate vasodilator/i, ['nitrate', 'nitrates', 'organic nitrate']],
  [/phosphodiesterase 5 inhibitor/i, ['PDE5 inhibitor', 'PDE5 inhibitors', 'phosphodiesterase']],
  [/thyroid/i, ['thyroid hormone', 'thyroid hormones']],
  [/potassium salt|potassium supplement/i, ['potassium supplement', 'potassium supplements', 'potassium-containing']],
  [/estrogen|progestin/i, ['oral contraceptive', 'oral contraceptives', 'hormonal contraceptive', 'hormonal contraceptives', 'estrogen', 'estrogens']],
];

/** Names of this medicine (ingredients, brands) and words for its drug classes. */
export function termGroups(d: DrugInfo): { names: string[]; classes: string[] } {
  const names = new Set<string>();
  for (const i of d.ingredients) {
    names.add(i);
    // "metformin hydrochloride" is written "metformin" in most labels.
    const base = i.replace(/\s+(hydrochloride|hcl|sodium|potassium|calcium|maleate|besylate|besilate|mesylate|succinate|tartrate|citrate|sulfate|phosphate|acetate|fumarate|bromide)$/i, '');
    if (base.length >= 4) names.add(base);
  }
  for (const b of d.brands) if (b.length >= 4) names.add(b);
  const classes = new Set<string>();
  for (const c of d.label?.classes ?? []) {
    const plain = c.replace(/\s*\[.*?\]\s*/g, '').trim();
    if (plain.length >= 5) classes.add(plain);
    for (const [re, words] of CLASS_WORDS) if (re.test(plain)) words.forEach((w) => classes.add(w));
  }
  // Offline guesses have no label: use the hand-checked groups' class words for known ingredients.
  return { names: [...names], classes: [...classes].filter((w) => !names.has(w)) };
}

/** Words in a label that refer to this medicine: its ingredients, brands and drug classes. */
export function termsFor(d: DrugInfo): string[] {
  const g = termGroups(d);
  return [...g.names, ...g.classes];
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** One sentence of a label that mentions the other medicine, with the matched word. */
export interface Mention {
  section: LabelSection;
  term: string;
  text: string;
}

/** Sentences of a label section (labels are long running text with numbered headings). */
export function sentences(text: string): string[] {
  const parts = text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.;!?])\s+(?=[A-Z0-9(•\-])|\s+(?=\d+(?:\.\d+)+\s+[A-Z])/)
    .map((s) => s.trim())
    .filter(Boolean);
  // Join very short pieces (headings such as "7.3 Anticoagulants") to the sentence after them.
  const out: string[] = [];
  let carry = '';
  for (const p of parts) {
    const cur = carry ? `${carry} ${p}` : p;
    if (cur.length < 25 && !/[.;!?]$/.test(cur)) carry = cur;
    else {
      out.push(cur);
      carry = '';
    }
  }
  if (carry) out.push(carry);
  return out;
}

/** Regex that finds any of the terms as a whole word. Short all-caps acronyms must match case. */
export function termRegex(terms: string[]): { long: RegExp | null; short: RegExp | null } {
  const sorted = [...new Set(terms)].sort((a, b) => b.length - a.length);
  const isAcr = (w: string) => w.length <= 5 && /^[A-Z0-9]+s?$/.test(w);
  const longs = sorted.filter((w) => !isAcr(w)).map(escapeRe);
  const shorts = sorted.filter(isAcr).map(escapeRe);
  return {
    long: longs.length ? new RegExp(`(?<![\\p{L}\\p{N}])(${longs.join('|')})(?![\\p{L}\\p{N}])`, 'iu') : null,
    short: shorts.length ? new RegExp(`(?<![\\p{L}\\p{N}])(${shorts.join('|')})(?![\\p{L}\\p{N}])`, 'u') : null,
  };
}

function findTerm(s: string, res: ReturnType<typeof termRegex>[]): string | null {
  // The medicine's own name wins over its drug class when a sentence has both.
  for (const re of res) {
    const m = (re.long && s.match(re.long)) || (re.short && s.match(re.short));
    if (m) return m[1];
  }
  return null;
}

/** Where `a`'s label mentions `b`. At most `max` sentences per section. */
export function mentions(a: DrugInfo, b: DrugInfo, max = 3): Mention[] {
  if (!a.label) return [];
  // The same ingredient (e.g. a medicine entered twice) is not an interaction to report.
  const own = new Set(a.ingredients);
  const g = termGroups(b);
  const names = g.names.filter((w) => !own.has(w.toLowerCase()));
  const classes = g.classes;
  if (!names.length && !classes.length) return [];
  const re = [termRegex(names), termRegex(classes)];
  const out: Mention[] = [];
  for (const section of SECTIONS) {
    const text = a.label.sections[section];
    if (!text) continue;
    let n = 0;
    for (const s of sentences(text)) {
      const term = findTerm(s, re);
      if (!term) continue;
      out.push({ section, term, text: s.length > 600 ? s.slice(0, 600) + '…' : s });
      if (++n >= max) break;
    }
  }
  return out;
}

export interface PairResult {
  a: DrugInfo;
  b: DrugInfo;
  /** Mentions in a's label of b, then in b's label of a. */
  aMentionsB: Mention[];
  bMentionsA: Mention[];
  /** Highest section that mentions the other: boxed > contra > interactions > warnings. */
  level: LabelSection;
}

/** Every pair of medicines whose labels mention each other, most serious first. */
export function checkPairs(drugs: DrugInfo[]): PairResult[] {
  const out: PairResult[] = [];
  for (let i = 0; i < drugs.length; i++) {
    for (let j = i + 1; j < drugs.length; j++) {
      const a = drugs[i];
      const b = drugs[j];
      // Same medicine twice: skip.
      if (a.ingredients.length && a.ingredients.join('|') === b.ingredients.join('|')) continue;
      const ab = mentions(a, b);
      const ba = mentions(b, a);
      if (!ab.length && !ba.length) continue;
      const level = SECTIONS.find((s) => ab.some((m) => m.section === s) || ba.some((m) => m.section === s))!;
      out.push({ a, b, aMentionsB: ab, bMentionsA: ba, level });
    }
  }
  const n = (p: PairResult) => p.aMentionsB.length + p.bMentionsA.length;
  return out.sort((x, y) => SECTIONS.indexOf(x.level) - SECTIONS.indexOf(y.level) || n(y) - n(x));
}

/**
 * A few very common brand names, so the hand-checked list still works offline
 * or before the online look-up is switched on. Online, RxNorm knows every US brand.
 */
export const BRANDS: Record<string, string[]> = {
  coumadin: ['warfarin'], jantoven: ['warfarin'], marevan: ['warfarin'],
  eliquis: ['apixaban'], xarelto: ['rivaroxaban'], pradaxa: ['dabigatran'], lixiana: ['edoxaban'], savaysa: ['edoxaban'], clexane: ['enoxaparin'], lovenox: ['enoxaparin'],
  plavix: ['clopidogrel'], brilinta: ['ticagrelor'], brilique: ['ticagrelor'], effient: ['prasugrel'], disprin: ['aspirin'], ecotrin: ['aspirin'], bayer: ['aspirin'],
  advil: ['ibuprofen'], motrin: ['ibuprofen'], nurofen: ['ibuprofen'], brufen: ['ibuprofen'], aleve: ['naproxen'], naprosyn: ['naproxen'], voltaren: ['diclofenac'], voltarol: ['diclofenac'], celebrex: ['celecoxib'], mobic: ['meloxicam'], arcoxia: ['etoricoxib'],
  tylenol: ['acetaminophen'], panadol: ['acetaminophen'], calpol: ['acetaminophen'], crocin: ['acetaminophen'], dolo: ['acetaminophen'],
  zoloft: ['sertraline'], lustral: ['sertraline'], prozac: ['fluoxetine'], celexa: ['citalopram'], cipramil: ['citalopram'], lexapro: ['escitalopram'], cipralex: ['escitalopram'], paxil: ['paroxetine'], seroxat: ['paroxetine'], effexor: ['venlafaxine'], cymbalta: ['duloxetine'],
  ultram: ['tramadol'], zydol: ['tramadol'], oxycontin: ['oxycodone'], percocet: ['acetaminophen', 'oxycodone'], vicodin: ['acetaminophen', 'hydrocodone'], norco: ['acetaminophen', 'hydrocodone'],
  valium: ['diazepam'], xanax: ['alprazolam'], ativan: ['lorazepam'], klonopin: ['clonazepam'], rivotril: ['clonazepam'], ambien: ['zolpidem'], stilnox: ['zolpidem'],
  neurontin: ['gabapentin'], lyrica: ['pregabalin'],
  zestril: ['lisinopril'], prinivil: ['lisinopril'], vasotec: ['enalapril'], altace: ['ramipril'], tritace: ['ramipril'], coversyl: ['perindopril'],
  cozaar: ['losartan'], diovan: ['valsartan'], atacand: ['candesartan'], micardis: ['telmisartan'], benicar: ['olmesartan'], avapro: ['irbesartan'], entresto: ['sacubitril', 'valsartan'],
  aldactone: ['spironolactone'], inspra: ['eplerenone'], lasix: ['furosemide'], microzide: ['hydrochlorothiazide'],
  zocor: ['simvastatin'], mevacor: ['lovastatin'], lipitor: ['atorvastatin'], crestor: ['rosuvastatin'], lopid: ['gemfibrozil'],
  norvasc: ['amlodipine'], istin: ['amlodipine'], cordarone: ['amiodarone'], pacerone: ['amiodarone'], lanoxin: ['digoxin'],
  viagra: ['sildenafil'], revatio: ['sildenafil'], cialis: ['tadalafil'], levitra: ['vardenafil'], nitrostat: ['nitroglycerin'], imdur: ['isosorbide mononitrate'],
  biaxin: ['clarithromycin'], klaricid: ['clarithromycin'], diflucan: ['fluconazole'], flagyl: ['metronidazole'], bactrim: ['sulfamethoxazole', 'trimethoprim'], septra: ['sulfamethoxazole', 'trimethoprim'], cipro: ['ciprofloxacin'], ciproxin: ['ciprofloxacin'],
  prilosec: ['omeprazole'], losec: ['omeprazole'], nexium: ['esomeprazole'],
  imuran: ['azathioprine'], zyloprim: ['allopurinol'], zyloric: ['allopurinol'], uloric: ['febuxostat'], adenuric: ['febuxostat'], colcrys: ['colchicine'],
  zanaflex: ['tizanidine'], synthroid: ['levothyroxine'], levoxyl: ['levothyroxine'], eltroxin: ['levothyroxine'], euthyrox: ['levothyroxine'],
  tegretol: ['carbamazepine'], dilantin: ['phenytoin'], epanutin: ['phenytoin'], lamictal: ['lamotrigine'], depakote: ['valproic acid'], epilim: ['valproic acid'], depakine: ['valproic acid'],
  rifadin: ['rifampin'], glucophage: ['metformin'], trexall: ['methotrexate'], 'lithium carbonate': ['lithium'],
};

/**
 * Best guess of the generic ingredients from the name alone, with no network:
 * known brands, international names, and any known ingredient written in the name.
 */
export function offlineIngredients(raw: string, known: string[]): string[] {
  const c = cleanName(raw);
  if (!c) return [];
  const out = new Set<string>();
  const alias = ALIASES[c];
  if (alias) alias.split(' / ').forEach((x) => out.add(x));
  for (const w of c.split(/[\s\/+,-]+/)) {
    if (BRANDS[w]) BRANDS[w].forEach((x) => out.add(x));
    if (ALIASES[w]) ALIASES[w].split(' / ').forEach((x) => out.add(x));
  }
  if (BRANDS[c]) BRANDS[c].forEach((x) => out.add(x));
  for (const k of known) {
    if (new RegExp(`(?<![\\p{L}])${escapeRe(k)}(?![\\p{L}])`, 'u').test(c)) out.add(k);
  }
  // "valsartan" is inside "sacubitril/valsartan"; "lithium" inside "lithium carbonate" etc. are fine as both.
  return [...out].sort();
}
