// A short, hand-checked list of well-known serious medicine combinations.
// Each rule names the FDA-approved label (or NIH page) that states it, and the section.
// Reference only: this is NOT a complete interaction check.
import type { TKey } from '../i18n';

/** Generic (US RxNorm) ingredient names, lower case. */
export const GROUPS = {
  anticoag: ['warfarin', 'acenocoumarol', 'phenprocoumon', 'apixaban', 'rivaroxaban', 'edoxaban', 'dabigatran', 'dabigatran etexilate', 'heparin', 'enoxaparin', 'dalteparin', 'tinzaparin', 'fondaparinux'],
  warfarin: ['warfarin', 'acenocoumarol', 'phenprocoumon'],
  doac: ['apixaban', 'rivaroxaban', 'edoxaban', 'dabigatran', 'dabigatran etexilate'],
  nsaid: ['ibuprofen', 'naproxen', 'diclofenac', 'celecoxib', 'meloxicam', 'indomethacin', 'ketorolac', 'etoricoxib', 'piroxicam', 'ketoprofen', 'dexketoprofen', 'mefenamic acid', 'etodolac', 'nabumetone', 'flurbiprofen', 'aceclofenac', 'sulindac', 'oxaprozin', 'diflunisal', 'fenoprofen', 'tolmetin'],
  antiplatelet: ['aspirin', 'clopidogrel', 'prasugrel', 'ticagrelor', 'dipyridamole', 'ticlopidine'],
  ssri: ['sertraline', 'fluoxetine', 'citalopram', 'escitalopram', 'paroxetine', 'fluvoxamine', 'venlafaxine', 'desvenlafaxine', 'duloxetine', 'levomilnacipran', 'milnacipran', 'vortioxetine', 'vilazodone'],
  maoi: ['phenelzine', 'tranylcypromine', 'isocarboxazid', 'selegiline', 'rasagiline', 'safinamide', 'moclobemide'],
  serotonergic: ['tramadol', 'linezolid', 'methylene blue', 'fentanyl', 'methadone', 'meperidine', 'tapentadol', 'lithium', 'buspirone', 'sumatriptan', 'rizatriptan', 'zolmitriptan', 'eletriptan', 'naratriptan', 'almotriptan', 'frovatriptan', 'dextromethorphan', 'st. john\'s wort', 'hypericum perforatum'],
  stjohns: ['st. john\'s wort', 'hypericum perforatum', 'st john\'s wort'],
  acei: ['lisinopril', 'enalapril', 'ramipril', 'perindopril', 'captopril', 'benazepril', 'quinapril', 'fosinopril', 'trandolapril', 'moexipril', 'cilazapril', 'zofenopril', 'imidapril'],
  arb: ['losartan', 'valsartan', 'candesartan', 'irbesartan', 'telmisartan', 'olmesartan', 'azilsartan', 'eprosartan'],
  sacubitril: ['sacubitril'],
  kSparing: ['spironolactone', 'eplerenone', 'amiloride', 'triamterene', 'finerenone'],
  potassium: ['potassium chloride', 'potassium citrate', 'potassium bicarbonate', 'potassium gluconate'],
  diuretic: ['hydrochlorothiazide', 'chlorthalidone', 'indapamide', 'bendroflumethiazide', 'metolazone', 'chlorothiazide', 'furosemide', 'bumetanide', 'torsemide'],
  thiazideLoop: ['hydrochlorothiazide', 'chlorthalidone', 'indapamide', 'bendroflumethiazide', 'metolazone', 'chlorothiazide', 'furosemide', 'bumetanide', 'torsemide'],
  statin3a4: ['simvastatin', 'lovastatin'],
  strong3a4: ['clarithromycin', 'erythromycin', 'telithromycin', 'itraconazole', 'ketoconazole', 'posaconazole', 'voriconazole', 'ritonavir', 'cobicistat', 'nefazodone', 'nirmatrelvir'],
  gemfibrozil: ['gemfibrozil'],
  statinLimit: ['amiodarone', 'amlodipine', 'diltiazem', 'verapamil', 'ranolazine', 'dronedarone'],
  nitrate: ['nitroglycerin', 'isosorbide mononitrate', 'isosorbide dinitrate', 'amyl nitrite', 'riociguat'],
  pde5: ['sildenafil', 'tadalafil', 'vardenafil', 'avanafil'],
  opioid: ['morphine', 'oxycodone', 'hydrocodone', 'codeine', 'dihydrocodeine', 'tramadol', 'tapentadol', 'fentanyl', 'hydromorphone', 'oxymorphone', 'methadone', 'buprenorphine', 'meperidine', 'levorphanol'],
  sedative: ['diazepam', 'alprazolam', 'lorazepam', 'clonazepam', 'temazepam', 'midazolam', 'chlordiazepoxide', 'oxazepam', 'nitrazepam', 'triazolam', 'clobazam', 'clorazepate', 'zolpidem', 'zopiclone', 'eszopiclone', 'zaleplon'],
  gabapentinoid: ['gabapentin', 'pregabalin', 'gabapentin enacarbil'],
  methotrexate: ['methotrexate'],
  trimethoprim: ['trimethoprim', 'sulfamethoxazole'],
  lithium: ['lithium', 'lithium carbonate', 'lithium citrate'],
  digoxin: ['digoxin'],
  digoxinRaisers: ['amiodarone', 'dronedarone', 'verapamil', 'clarithromycin', 'erythromycin', 'itraconazole', 'propafenone', 'quinidine'],
  warfarinRaisers: ['amiodarone', 'fluconazole', 'miconazole', 'metronidazole', 'sulfamethoxazole', 'voriconazole'],
  clopidogrel: ['clopidogrel'],
  ppi2c19: ['omeprazole', 'esomeprazole'],
  thiopurine: ['azathioprine', 'mercaptopurine'],
  xoInhibitor: ['allopurinol', 'febuxostat'],
  colchicine: ['colchicine'],
  tizanidine: ['tizanidine'],
  cyp1a2Strong: ['ciprofloxacin', 'fluvoxamine'],
  theophylline: ['theophylline', 'aminophylline'],
  ciprofloxacin: ['ciprofloxacin'],
  levothyroxine: ['levothyroxine', 'liothyronine'],
  quinoloneTetra: ['ciprofloxacin', 'levofloxacin', 'moxifloxacin', 'ofloxacin', 'norfloxacin', 'doxycycline', 'tetracycline', 'minocycline', 'demeclocycline'],
  cations: ['calcium carbonate', 'calcium citrate', 'calcium acetate', 'ferrous sulfate', 'ferrous fumarate', 'ferrous gluconate', 'iron', 'magnesium hydroxide', 'magnesium oxide', 'aluminum hydroxide', 'zinc sulfate', 'zinc', 'sucralfate', 'sevelamer', 'lanthanum carbonate'],
  inducer: ['rifampin', 'rifabutin', 'carbamazepine', 'phenytoin', 'fosphenytoin', 'phenobarbital', 'primidone', 'st. john\'s wort', 'hypericum perforatum'],
  hormonalContra: ['ethinyl estradiol', 'levonorgestrel', 'norethindrone', 'desogestrel', 'drospirenone', 'norgestimate', 'etonogestrel', 'estradiol', 'dienogest', 'norgestrel', 'ulipristal'],
  lamotrigine: ['lamotrigine'],
  valproate: ['valproic acid', 'divalproex sodium', 'valproate'],
} as const satisfies Record<string, readonly string[]>;

export type Group = keyof typeof GROUPS;
export type Severity = 'avoid' | 'caution';

export interface Source {
  /** Short description: whose label and which section. */
  label: string;
  url: string;
}

export interface Rule {
  id: string;
  a: Group;
  b: Group;
  severity: Severity;
  sources: Source[];
}

const dm = (drug: string, section: string): Source => ({
  label: `FDA label: ${drug} — ${section}`,
  url: `https://dailymed.nlm.nih.gov/dailymed/search.cfm?labeltype=all&query=${encodeURIComponent(drug)}`,
});

export const RULES: Rule[] = [
  { id: 'nitratePde5', a: 'nitrate', b: 'pde5', severity: 'avoid', sources: [dm('sildenafil', 'Contraindications'), dm('tadalafil', 'Contraindications')] },
  { id: 'opioidSedative', a: 'opioid', b: 'sedative', severity: 'avoid', sources: [dm('oxycodone', 'Boxed warning'), dm('alprazolam', 'Boxed warning')] },
  { id: 'opioidGabapentinoid', a: 'opioid', b: 'gabapentinoid', severity: 'caution', sources: [dm('gabapentin', 'Warnings and precautions: respiratory depression'), dm('pregabalin', 'Warnings and precautions: respiratory depression')] },
  { id: 'ssriMaoi', a: 'ssri', b: 'maoi', severity: 'avoid', sources: [dm('sertraline', 'Contraindications'), dm('phenelzine', 'Contraindications')] },
  { id: 'maoiSerotonergic', a: 'maoi', b: 'serotonergic', severity: 'avoid', sources: [dm('tramadol', 'Contraindications / Drug interactions'), dm('selegiline', 'Contraindications')] },
  { id: 'ssriSerotonergic', a: 'ssri', b: 'serotonergic', severity: 'caution', sources: [dm('sertraline', 'Warnings and precautions: serotonin syndrome'), dm('tramadol', 'Warnings and precautions: serotonin syndrome')] },
  { id: 'twoSsri', a: 'ssri', b: 'ssri', severity: 'caution', sources: [dm('sertraline', 'Warnings and precautions: serotonin syndrome')] },
  { id: 'twoAnticoag', a: 'anticoag', b: 'anticoag', severity: 'avoid', sources: [dm('apixaban', 'Drug interactions: anticoagulants'), dm('warfarin', 'Drug interactions')] },
  { id: 'anticoagNsaid', a: 'anticoag', b: 'nsaid', severity: 'avoid', sources: [dm('warfarin', 'Drug interactions'), dm('ibuprofen', 'Warnings: gastrointestinal bleeding')] },
  { id: 'anticoagAntiplatelet', a: 'anticoag', b: 'antiplatelet', severity: 'caution', sources: [dm('warfarin', 'Drug interactions'), dm('apixaban', 'Drug interactions')] },
  { id: 'anticoagSsri', a: 'anticoag', b: 'ssri', severity: 'caution', sources: [dm('warfarin', 'Drug interactions'), dm('sertraline', 'Warnings and precautions: abnormal bleeding')] },
  { id: 'warfarinRaisers', a: 'warfarin', b: 'warfarinRaisers', severity: 'avoid', sources: [dm('warfarin', 'Drug interactions (CYP2C9 / CYP3A4 inhibitors)')] },
  { id: 'doacInducer', a: 'doac', b: 'inducer', severity: 'avoid', sources: [dm('apixaban', 'Drug interactions: strong CYP3A4 and P-gp inducers'), dm('rivaroxaban', 'Drug interactions')] },
  { id: 'antiplateletNsaid', a: 'antiplatelet', b: 'nsaid', severity: 'caution', sources: [dm('clopidogrel', 'Drug interactions: NSAIDs'), dm('ibuprofen', 'Drug interactions: aspirin')] },
  { id: 'ssriNsaid', a: 'ssri', b: 'nsaid', severity: 'caution', sources: [dm('sertraline', 'Warnings and precautions: abnormal bleeding')] },
  { id: 'twoNsaid', a: 'nsaid', b: 'nsaid', severity: 'caution', sources: [dm('naproxen', 'Drug interactions: other NSAIDs')] },
  { id: 'nsaidAceArb', a: 'nsaid', b: 'acei', severity: 'caution', sources: [dm('ibuprofen', 'Drug interactions: ACE inhibitors, ARBs, diuretics'), dm('lisinopril', 'Drug interactions: NSAIDs')] },
  { id: 'nsaidArb', a: 'nsaid', b: 'arb', severity: 'caution', sources: [dm('ibuprofen', 'Drug interactions: ACE inhibitors, ARBs, diuretics'), dm('losartan', 'Drug interactions: NSAIDs')] },
  { id: 'nsaidDiuretic', a: 'nsaid', b: 'diuretic', severity: 'caution', sources: [dm('ibuprofen', 'Drug interactions: diuretics'), dm('furosemide', 'Drug interactions: NSAIDs')] },
  { id: 'aceArb', a: 'acei', b: 'arb', severity: 'caution', sources: [dm('lisinopril', 'Warnings: dual blockade of the renin-angiotensin system')] },
  { id: 'aceSacubitril', a: 'acei', b: 'sacubitril', severity: 'avoid', sources: [dm('sacubitril and valsartan', 'Contraindications')] },
  { id: 'aceKsparing', a: 'acei', b: 'kSparing', severity: 'caution', sources: [dm('lisinopril', 'Drug interactions: potassium'), dm('spironolactone', 'Warnings: hyperkalemia')] },
  { id: 'arbKsparing', a: 'arb', b: 'kSparing', severity: 'caution', sources: [dm('losartan', 'Drug interactions: potassium'), dm('spironolactone', 'Warnings: hyperkalemia')] },
  { id: 'aceKsupp', a: 'acei', b: 'potassium', severity: 'caution', sources: [dm('lisinopril', 'Drug interactions: potassium supplements')] },
  { id: 'arbKsupp', a: 'arb', b: 'potassium', severity: 'caution', sources: [dm('losartan', 'Drug interactions: potassium supplements')] },
  { id: 'ksparingKsupp', a: 'kSparing', b: 'potassium', severity: 'avoid', sources: [dm('spironolactone', 'Warnings / Drug interactions: potassium supplements')] },
  { id: 'statinStrong3a4', a: 'statin3a4', b: 'strong3a4', severity: 'avoid', sources: [dm('simvastatin', 'Contraindications'), dm('lovastatin', 'Contraindications')] },
  { id: 'statinGemfibrozil', a: 'statin3a4', b: 'gemfibrozil', severity: 'avoid', sources: [dm('simvastatin', 'Contraindications')] },
  { id: 'statinLimit', a: 'statin3a4', b: 'statinLimit', severity: 'caution', sources: [dm('simvastatin', 'Dosage: dose limits with other medicines')] },
  { id: 'methotrexateTmp', a: 'methotrexate', b: 'trimethoprim', severity: 'avoid', sources: [dm('methotrexate', 'Drug interactions')] },
  { id: 'methotrexateNsaid', a: 'methotrexate', b: 'nsaid', severity: 'caution', sources: [dm('methotrexate', 'Drug interactions: NSAIDs')] },
  { id: 'lithiumNsaid', a: 'lithium', b: 'nsaid', severity: 'caution', sources: [dm('lithium', 'Drug interactions: NSAIDs')] },
  { id: 'lithiumAcei', a: 'lithium', b: 'acei', severity: 'caution', sources: [dm('lithium', 'Drug interactions: ACE inhibitors')] },
  { id: 'lithiumArb', a: 'lithium', b: 'arb', severity: 'caution', sources: [dm('lithium', 'Drug interactions: angiotensin receptor blockers')] },
  { id: 'lithiumDiuretic', a: 'lithium', b: 'thiazideLoop', severity: 'caution', sources: [dm('lithium', 'Drug interactions: diuretics')] },
  { id: 'digoxinRaisers', a: 'digoxin', b: 'digoxinRaisers', severity: 'caution', sources: [dm('digoxin', 'Drug interactions')] },
  { id: 'clopidogrelPpi', a: 'clopidogrel', b: 'ppi2c19', severity: 'caution', sources: [dm('clopidogrel', 'Warnings and precautions: CYP2C19 inhibitors')] },
  { id: 'thiopurineXo', a: 'thiopurine', b: 'xoInhibitor', severity: 'avoid', sources: [dm('febuxostat', 'Contraindications'), dm('azathioprine', 'Drug interactions: allopurinol')] },
  { id: 'colchicineStrong3a4', a: 'colchicine', b: 'strong3a4', severity: 'avoid', sources: [dm('colchicine', 'Drug interactions / Warnings')] },
  { id: 'tizanidineCyp1a2', a: 'tizanidine', b: 'cyp1a2Strong', severity: 'avoid', sources: [dm('tizanidine', 'Contraindications')] },
  { id: 'theophyllineCipro', a: 'theophylline', b: 'ciprofloxacin', severity: 'avoid', sources: [dm('ciprofloxacin', 'Warnings and precautions: theophylline')] },
  { id: 'levothyroxineCations', a: 'levothyroxine', b: 'cations', severity: 'caution', sources: [dm('levothyroxine', 'Drug interactions: calcium, iron, antacids')] },
  { id: 'antibioticCations', a: 'quinoloneTetra', b: 'cations', severity: 'caution', sources: [dm('ciprofloxacin', 'Drug interactions: multivalent cations'), dm('doxycycline', 'Drug interactions: antacids, iron')] },
  { id: 'inducerContraceptive', a: 'inducer', b: 'hormonalContra', severity: 'caution', sources: [dm('ethinyl estradiol and levonorgestrel', 'Drug interactions: enzyme inducers')] },
  {
    id: 'stjohnsSsri',
    a: 'stjohns',
    b: 'ssri',
    severity: 'avoid',
    sources: [{ label: "NIH NCCIH: St. John's Wort", url: 'https://www.nccih.nih.gov/health/st-johns-wort' }, dm('sertraline', 'Warnings: serotonin syndrome')],
  },
  { id: 'lamotrigineValproate', a: 'lamotrigine', b: 'valproate', severity: 'caution', sources: [dm('lamotrigine', 'Boxed warning: serious skin rashes')] },
];

/** Translation key for a rule's plain-language explanation. */
export const ruleKey = (r: Rule) => `ix.rule.${r.id}` as TKey;

export interface CuratedHit {
  rule: Rule;
  /** Indexes into the list of medicines that was checked. */
  i: number;
  j: number;
}

const inGroup = (g: Group, ings: string[]) => ings.some((x) => (GROUPS[g] as readonly string[]).includes(x));

/**
 * Check medicines (each given as its list of generic ingredient names) against the list.
 * A medicine with several ingredients can match both sides with another medicine.
 */
export function checkCurated(meds: string[][]): CuratedHit[] {
  const hits: CuratedHit[] = [];
  for (let i = 0; i < meds.length; i++) {
    for (let j = i + 1; j < meds.length; j++) {
      const A = meds[i];
      const B = meds[j];
      // The same ingredient twice (e.g. one medicine entered twice) is not a pair.
      if (A.length && A.length === B.length && A.every((x) => B.includes(x))) continue;
      for (const rule of RULES) {
        const hit =
          (inGroup(rule.a, A) && inGroup(rule.b, B) && (rule.a !== rule.b || !A.some((x) => B.includes(x)))) ||
          (inGroup(rule.a, B) && inGroup(rule.b, A) && rule.a !== rule.b);
        if (hit) hits.push({ rule, i, j });
      }
    }
  }
  return hits.sort((x, y) => (x.rule.severity === y.rule.severity ? 0 : x.rule.severity === 'avoid' ? -1 : 1));
}

/** Every ingredient the list knows, for name recognition when offline. */
export const KNOWN_INGREDIENTS: string[] = [...new Set(Object.values(GROUPS).flat())].sort();
