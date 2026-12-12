// Online medicine look-up, free and without an account:
//  - RxNorm (US National Library of Medicine, rxnav.nlm.nih.gov) recognises drug and brand names
//    and gives the generic ingredients.
//  - openFDA (US Food and Drug Administration, api.fda.gov) gives the official drug label text.
// Only the medicine name is sent. Answers are kept in the browser's Cache Storage for 30 days,
// so the check still works offline afterwards.
import { searchName, type DrugInfo, type LabelInfo, type LabelSection } from './match';

const RXNAV = 'https://rxnav.nlm.nih.gov/REST';
const FDA = 'https://api.fda.gov/drug/label.json';
const CACHE = 'medanalytics-drugs-v1';
const TTL = 30 * 86400000;
const ONLINE_KEY = 'medanalytics:drugLookup';

/** Has the person agreed to look medicine names up online? */
export function onlineLookupOn(): boolean {
  try {
    return localStorage.getItem(ONLINE_KEY) === 'on';
  } catch {
    return false;
  }
}

export function setOnlineLookup(on: boolean) {
  try {
    localStorage.setItem(ONLINE_KEY, on ? 'on' : 'off');
  } catch {
    /* private mode */
  }
  window.dispatchEvent(new Event('medanalytics:drugLookup'));
}

const memory = new Map<string, unknown>();

/** GET JSON with a 30-day cache. Falls back to an older cached copy when offline. 404 → null. */
async function getJson<T>(url: string, signal?: AbortSignal): Promise<T | null> {
  if (memory.has(url)) return memory.get(url) as T | null;
  let cache: Cache | null = null;
  let stale: Response | undefined;
  try {
    cache = 'caches' in globalThis ? await caches.open(CACHE) : null;
    const hit = await cache?.match(url);
    if (hit) {
      const at = Number(hit.headers.get('x-fetched-at') ?? 0);
      if (Date.now() - at < TTL) {
        const v = hit.status === 404 ? null : ((await hit.json()) as T);
        memory.set(url, v);
        return v;
      }
      stale = hit;
    }
  } catch {
    cache = null;
  }
  try {
    const res = await fetch(url, { signal });
    if (res.status === 404) {
      cache?.put(url, new Response('null', { status: 404, headers: { 'x-fetched-at': String(Date.now()) } })).catch(() => undefined);
      memory.set(url, null);
      return null;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    cache?.put(url, new Response(text, { headers: { 'content-type': 'application/json', 'x-fetched-at': String(Date.now()) } })).catch(() => undefined);
    const v = JSON.parse(text) as T;
    memory.set(url, v);
    return v;
  } catch (e) {
    if (stale) return stale.status === 404 ? null : ((await stale.json()) as T);
    throw e;
  }
}

// ---------------------------------------------------------------------------
// RxNorm
// ---------------------------------------------------------------------------

export interface Suggestion {
  rxcui: string;
  name: string;
}

interface ApproxResp {
  approximateGroup?: { candidate?: { rxcui: string; name?: string; source?: string; rank: string; score?: string }[] };
}

/** Names that look like what the person is typing, for the name field. */
export async function suggest(term: string, signal?: AbortSignal): Promise<Suggestion[]> {
  const q = searchName(term);
  if (q.length < 3) return [];
  const data = await getJson<ApproxResp>(`${RXNAV}/approximateTerm.json?term=${encodeURIComponent(q)}&maxEntries=30&option=1`, signal);
  const out: Suggestion[] = [];
  const seen = new Set<string>();
  for (const c of data?.approximateGroup?.candidate ?? []) {
    if (!c.name || (c.source && c.source !== 'RXNORM')) continue;
    const key = c.name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ rxcui: c.rxcui, name: c.name });
  }
  // Short names (ingredients and brands) first, then products with strengths.
  return out.sort((a, b) => a.name.length - b.name.length).slice(0, 8);
}

interface PropsResp {
  properties?: { rxcui: string; name: string; tty: string };
}
interface RelatedResp {
  relatedGroup?: { conceptGroup?: { tty: string; conceptProperties?: { rxcui: string; name: string; tty: string }[] }[] };
}

/** Edit distance, for "is this RxNorm match really the medicine that was typed?". */
export function distance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const d = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = d[0];
    d[0] = i;
    for (let j = 1; j <= n; j++) {
      const tmp = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return d[n];
}

/** True when the typed name plausibly is this concept (ingredient, brand or product). */
export function plausible(typed: string, names: string[]): boolean {
  const q = searchName(typed);
  if (!q) return false;
  const first = q.split(/[\s\/]+/)[0];
  return names.some((n) => {
    const l = n.toLowerCase();
    if (l.includes(first) || q.includes(l)) return true;
    return l.split(/[\s\/\[\]]+/).some((w) => w.length >= 4 && distance(w, first) <= Math.max(1, Math.floor(first.length / 4)));
  });
}

/** Ingredients and brands for a name (or a concept picked from the suggestions). */
export async function recognise(name: string, rxcui?: string, signal?: AbortSignal): Promise<Omit<DrugInfo, 'label'>> {
  let id = rxcui;
  if (!id) {
    const data = await getJson<ApproxResp>(`${RXNAV}/approximateTerm.json?term=${encodeURIComponent(searchName(name))}&maxEntries=5&option=1`, signal);
    const best = (data?.approximateGroup?.candidate ?? []).find((c) => c.rank === '1') ?? data?.approximateGroup?.candidate?.[0];
    id = best?.rxcui;
  }
  if (!id) return { query: name, ingredients: [], brands: [], unknown: true };
  const [props, rel] = await Promise.all([
    getJson<PropsResp>(`${RXNAV}/rxcui/${id}/properties.json`, signal),
    getJson<RelatedResp>(`${RXNAV}/rxcui/${id}/related.json?tty=IN+MIN+BN`, signal),
  ]);
  const self = props?.properties;
  const groups = rel?.relatedGroup?.conceptGroup ?? [];
  const names = (tty: string) => groups.filter((g) => g.tty === tty).flatMap((g) => g.conceptProperties ?? []).map((c) => c.name);
  let ingredients = names('IN').map((s) => s.toLowerCase());
  if (self?.tty === 'IN') ingredients = [self.name.toLowerCase()];
  if (self?.tty === 'MIN' && !ingredients.length) ingredients = self.name.toLowerCase().split(' / ');
  let brands = names('BN');
  if (self?.tty === 'BN') brands = [self.name, ...brands.filter((b) => b !== self.name)];
  const all = [...ingredients, ...brands, self?.name ?? ''];
  // A picked suggestion is always right; a free-typed name must look like the match.
  if (!rxcui && !plausible(name, all)) return { query: name, ingredients: [], brands: [], unknown: true };
  return {
    query: name,
    rxcui: id,
    ingredients: [...new Set(ingredients)].sort(),
    brands: brands.slice(0, 12),
  };
}

// ---------------------------------------------------------------------------
// openFDA drug labels
// ---------------------------------------------------------------------------

interface FdaLabel {
  set_id?: string;
  effective_time?: string;
  boxed_warning?: string[];
  contraindications?: string[];
  drug_interactions?: string[];
  warnings_and_cautions?: string[];
  warnings?: string[];
  precautions?: string[];
  do_not_use?: string[];
  ask_doctor_or_pharmacist?: string[];
  stop_use?: string[];
  openfda?: {
    generic_name?: string[];
    brand_name?: string[];
    substance_name?: string[];
    product_type?: string[];
    pharm_class_epc?: string[];
  };
}

const MAX_SECTION = 30000;
const join = (xs?: string[]) => (xs?.length ? xs.join(' ').replace(/\s+/g, ' ').trim().slice(0, MAX_SECTION) : undefined);

/** Pick the label that best fits exactly these ingredients, preferring full prescription labels. */
export function pickLabel(labels: FdaLabel[], ingredients: string[]): FdaLabel | undefined {
  const score = (l: FdaLabel) => {
    const generic = (l.openfda?.generic_name?.[0] ?? '').toLowerCase();
    const subs = l.openfda?.substance_name ?? [];
    const matched = ingredients.filter((i) => generic.includes(i) || subs.some((s) => s.toLowerCase().includes(i))).length;
    const extra = Math.max(0, subs.length - ingredients.length);
    return (
      matched * 100 -
      extra * 40 +
      (l.drug_interactions ? 30 : 0) +
      (l.openfda?.product_type?.[0]?.includes('PRESCRIPTION') ? 10 : 0) +
      (l.ask_doctor_or_pharmacist ? 5 : 0)
    );
  };
  return [...labels].sort((a, b) => score(b) - score(a) || (b.effective_time ?? '').localeCompare(a.effective_time ?? ''))[0];
}

export function toLabelInfo(l: FdaLabel): LabelInfo {
  const sections: Partial<Record<LabelSection, string>> = {
    boxed: join(l.boxed_warning),
    contra: join([...(l.contraindications ?? []), ...(l.do_not_use ?? [])]),
    interactions: join([...(l.drug_interactions ?? []), ...(l.ask_doctor_or_pharmacist ?? [])]),
    warnings: join(l.warnings_and_cautions ?? [...(l.warnings ?? []), ...(l.precautions ?? [])]),
  };
  for (const k of Object.keys(sections) as LabelSection[]) if (!sections[k]) delete sections[k];
  const title = l.openfda?.brand_name?.[0] ?? l.openfda?.generic_name?.[0] ?? '';
  return {
    setId: l.set_id,
    title: title.replace(/\b\w+/g, (w) => w[0] + w.slice(1).toLowerCase()),
    date: l.effective_time,
    sections,
    classes: [...new Set(l.openfda?.pharm_class_epc ?? [])],
  };
}

/** The official FDA label for a medicine's ingredients, or undefined when there is none. */
export async function fetchLabel(ingredients: string[], signal?: AbortSignal): Promise<LabelInfo | undefined> {
  if (!ingredients.length) return undefined;
  const q = ingredients.map((i) => `openfda.generic_name:%22${encodeURIComponent(i)}%22`).join('+AND+');
  let data = await getJson<{ results?: FdaLabel[] }>(`${FDA}?search=${q}&limit=20`, signal);
  if (!data?.results?.length) {
    const q2 = ingredients.map((i) => `openfda.substance_name:%22${encodeURIComponent(i)}%22`).join('+AND+');
    data = await getJson<{ results?: FdaLabel[] }>(`${FDA}?search=${q2}&limit=20`, signal);
  }
  const best = data?.results?.length ? pickLabel(data.results, ingredients) : undefined;
  return best ? toLabelInfo(best) : undefined;
}

/** Everything about one medicine: recognised name, ingredients, brands and label. */
export async function lookUp(name: string, rxcui?: string, signal?: AbortSignal): Promise<DrugInfo> {
  const rec = await recognise(name, rxcui, signal);
  if (rec.unknown) return rec;
  let label: LabelInfo | undefined;
  try {
    label = await fetchLabel(rec.ingredients, signal);
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    label = undefined;
  }
  return { ...rec, label };
}

export const dailyMedUrl = (setId: string) => `https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=${encodeURIComponent(setId)}`;
