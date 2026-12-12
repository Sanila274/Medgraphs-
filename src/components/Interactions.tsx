// Medicine interaction checks (reference only):
//  1. a hand-checked list of well-known serious combinations (works offline),
//  2. what the official US FDA labels of the medicines say about each other (online, free),
// plus name recognition through RxNorm for the medicine name field.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useI18n, type TKey } from '../i18n';
import type { Medication, MedicationRx } from '../store/types';
import { KNOWN_INGREDIENTS, checkCurated, ruleKey, type CuratedHit } from '../drugs/curated';
import { checkPairs, cleanName, offlineIngredients, termsFor, termRegex, type DrugInfo, type LabelSection, type Mention } from '../drugs/match';
import { dailyMedUrl, lookUp, onlineLookupOn, recognise, setOnlineLookup, suggest, type Suggestion } from '../drugs/lookup';
import { IconAlert, IconCheck, IconInfo, IconSearch } from './Icons';

// ---------------------------------------------------------------------------
// Hooks
// ---------------------------------------------------------------------------

/** Whether online look-up is on; updates everywhere when it is switched. */
export function useOnlineLookup(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(onlineLookupOn);
  useEffect(() => {
    const f = () => setOn(onlineLookupOn());
    window.addEventListener('medanalytics:drugLookup', f);
    return () => window.removeEventListener('medanalytics:drugLookup', f);
  }, []);
  return [on, setOnlineLookup];
}

export interface MedItem {
  key: string;
  name: string;
  rx?: MedicationRx;
}

type LookupState = { status: 'loading' } | { status: 'done'; info: DrugInfo } | { status: 'error' };

/** Look every medicine up online, one after another (answers are cached for 30 days). */
function useLookups(items: MedItem[], enabled: boolean) {
  const [map, setMap] = useState<Record<string, LookupState>>({});
  const [nonce, setNonce] = useState(0);
  const sig = items.map((i) => `${i.key}=${i.name}#${i.rx?.rxcui ?? ''}`).join('|');
  useEffect(() => {
    if (!enabled || !items.length) return;
    const ac = new AbortController();
    (async () => {
      for (const it of items) {
        if (ac.signal.aborted) return;
        setMap((m) => (m[it.key]?.status === 'done' && nonce === 0 ? m : { ...m, [it.key]: { status: 'loading' } }));
        try {
          const info = await lookUp(it.name, it.rx?.rxcui, ac.signal);
          if (!ac.signal.aborted) setMap((m) => ({ ...m, [it.key]: { status: 'done', info } }));
        } catch {
          if (!ac.signal.aborted) setMap((m) => ({ ...m, [it.key]: { status: 'error' } }));
        }
      }
    })();
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, enabled, nonce]);
  return { map, retry: () => setNonce((n) => n + 1) };
}

/** Best known ingredients: online answer, then the saved recognition, then the name alone. */
function ingredientsOf(it: MedItem, st?: LookupState): string[] {
  if (st?.status === 'done' && !st.info.unknown && st.info.ingredients.length) return st.info.ingredients;
  if (it.rx?.ingredients.length) return it.rx.ingredients;
  return offlineIngredients(it.name, KNOWN_INGREDIENTS);
}

/** A DrugInfo for matching, even when the medicine was not found online. */
function drugOf(it: MedItem, st?: LookupState): DrugInfo {
  if (st?.status === 'done' && !st.info.unknown) return { ...st.info, query: it.name };
  const ings = ingredientsOf(it, st);
  const c = cleanName(it.name);
  return { query: it.name, ingredients: ings.length ? ings : c.length >= 4 ? [c] : [], brands: [], unknown: true };
}

// ---------------------------------------------------------------------------
// Small pieces
// ---------------------------------------------------------------------------

const SECTION_KEY: Record<LabelSection, TKey> = {
  boxed: 'ix.sec.boxed',
  contra: 'ix.sec.contra',
  interactions: 'ix.sec.interactions',
  warnings: 'ix.sec.warnings',
};

function Highlight({ text, term }: { text: string; term: string }) {
  const re = termRegex([term]);
  const m = (re.long && text.match(re.long)) || (re.short && text.match(re.short));
  if (!m || m.index == null) return <>{text}</>;
  return (
    <>
      {text.slice(0, m.index)}
      <mark>{m[0]}</mark>
      {text.slice(m.index + m[0].length)}
    </>
  );
}

function Mentions({ owner, other, list, setId }: { owner: string; other: string; list: Mention[]; setId?: string }) {
  const { t } = useI18n();
  if (!list.length) return null;
  return (
    <div className="ix-mentions">
      <div className="faint">{t('ix.labelSays', { a: owner, b: other })}</div>
      {list.map((m, k) => (
        <blockquote key={k} lang="en" dir="ltr">
          <span className={`ix-sec ${m.section}`}>{t(SECTION_KEY[m.section])}</span> <Highlight text={m.text} term={m.term} />
        </blockquote>
      ))}
      {setId && (
        <a href={dailyMedUrl(setId)} target="_blank" rel="noreferrer" className="faint">
          {t('ix.openLabel')} ↗
        </a>
      )}
    </div>
  );
}

function CuratedItem({ hit, names }: { hit: CuratedHit; names: string[] }) {
  const { t } = useI18n();
  const { rule } = hit;
  return (
    <div className={`ix-item ${rule.severity}`}>
      <div className="ix-head">
        <IconAlert size={16} />
        <b>
          {names[hit.i]} + {names[hit.j]}
        </b>
        <span className={`ix-badge ${rule.severity}`}>{t(rule.severity === 'avoid' ? 'ix.avoid' : 'ix.caution')}</span>
      </div>
      <p>{t(ruleKey(rule))}</p>
      <div className="ix-src faint">
        {t('ix.source')}{' '}
        {rule.sources.map((s, k) => (
          <span key={k}>
            {k > 0 && ' · '}
            <a href={s.url} target="_blank" rel="noreferrer" lang="en">
              {s.label}
            </a>
          </span>
        ))}
      </div>
    </div>
  );
}

function OnlineSwitch() {
  const { t } = useI18n();
  const [on, setOn] = useOnlineLookup();
  if (on) return null;
  return (
    <div className="notice" style={{ margin: 0 }}>
      <IconInfo size={16} />
      <div>
        <div>{t('ix.onlineWhy')}</div>
        <button type="button" className="btn sm primary" style={{ marginTop: 8 }} onClick={() => setOn(true)}>
          {t('ix.turnOn')}
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Results for a list of medicines
// ---------------------------------------------------------------------------

function Results({ items, focus, empty }: { items: MedItem[]; focus?: string; empty?: ReactNode }) {
  const { t, fmtDate } = useI18n();
  const [online] = useOnlineLookup();
  const { map, retry } = useLookups(items, online);
  const names = items.map((i) => i.name);
  const ings = items.map((it) => ingredientsOf(it, map[it.key]));
  // When checking one new medicine, only pairs that include it matter.
  const keep = (i: number, j: number) => !focus || items[i].key === focus || items[j].key === focus;
  const curated = checkCurated(ings).filter((h) => keep(h.i, h.j));

  const drugs = items.map((it) => drugOf(it, map[it.key]));
  const loading = online && items.some((it) => !map[it.key] || map[it.key].status === 'loading');
  const failed = online && items.some((it) => map[it.key]?.status === 'error');
  const pairs = online ? checkPairs(drugs).filter((p) => keep(drugs.indexOf(p.a), drugs.indexOf(p.b))) : [];
  const unknown = items.filter((it, i) => !ings[i].length || (online && map[it.key]?.status === 'done' && (map[it.key] as { info: DrugInfo }).info.unknown));

  return (
    <div className="ix-results">
      <h3>{t('ix.curatedTitle')}</h3>
      <p className="faint" style={{ marginTop: 0 }}>
        {t('ix.curatedHint')}
      </p>
      {curated.length ? (
        curated.map((h, k) => <CuratedItem key={k} hit={h} names={names} />)
      ) : (
        <div className="ix-none">
          <IconCheck size={16} /> {empty ?? t('ix.curatedNone')}
        </div>
      )}
      {unknown.length > 0 && (
        <p className="faint">
          {t('ix.notRecognised', { names: unknown.map((u) => u.name).join(', ') })}
        </p>
      )}

      <h3 style={{ marginTop: 18 }}>{t('ix.labelsTitle')}</h3>
      <p className="faint" style={{ marginTop: 0 }}>
        {t('ix.labelsHint')}
      </p>
      {!online ? (
        <OnlineSwitch />
      ) : (
        <>
          {loading && <div className="faint">{t('ix.checking')}</div>}
          {failed && (
            <div className="notice warn" style={{ margin: '6px 0' }}>
              <IconAlert size={16} />
              <div>
                {t('ix.failed')}{' '}
                <button type="button" className="btn sm" onClick={retry}>
                  {t('ix.retry')}
                </button>
              </div>
            </div>
          )}
          {pairs.map((p, k) => (
            <details key={k} className={`ix-item label ${p.level === 'boxed' || p.level === 'contra' ? 'avoid' : 'caution'}`} open={k < 2}>
              <summary className="ix-head">
                <IconAlert size={16} />
                <b>
                  {p.a.query} + {p.b.query}
                </b>
                <span className={`ix-badge ${p.level === 'boxed' || p.level === 'contra' ? 'avoid' : 'caution'}`}>{t(SECTION_KEY[p.level])}</span>
              </summary>
              <Mentions owner={p.a.query} other={p.b.query} list={p.aMentionsB} setId={p.a.label?.setId} />
              <Mentions owner={p.b.query} other={p.a.query} list={p.bMentionsA} setId={p.b.label?.setId} />
            </details>
          ))}
          {!loading && !pairs.length && (
            <div className="ix-none">
              <IconCheck size={16} /> {t('ix.labelsNone')}
            </div>
          )}
          <details className="ix-recognised">
            <summary>{t('ix.recognisedTitle')}</summary>
            {items.map((it, i) => {
              const st = map[it.key];
              const info = st?.status === 'done' ? st.info : undefined;
              const terms = info && !info.unknown ? termsFor(info).filter((w) => !info.ingredients.includes(w)) : [];
              return (
                <div key={it.key} className="ix-med">
                  <b>{it.name}</b>
                  {!st || st.status === 'loading' ? (
                    <span className="faint"> · {t('ix.checking')}</span>
                  ) : st.status === 'error' ? (
                    <span className="faint"> · {t('ix.failedShort')}</span>
                  ) : info?.unknown ? (
                    <span className="faint"> · {t('ix.unknownOne')}</span>
                  ) : (
                    <>
                      <span className="faint">
                        {' '}
                        · {t('ix.recognisedAs')} <span lang="en">{ings[i].join(' + ')}</span>
                        {info?.label ? (
                          <>
                            {' · '}
                            {t('ix.labelFrom', { title: info.label.title, date: info.label.date ? fmtDate(`${info.label.date.slice(0, 4)}-${info.label.date.slice(4, 6)}-${info.label.date.slice(6, 8)}`) : '' })}
                          </>
                        ) : (
                          <> · {t('ix.noLabel')}</>
                        )}
                      </span>
                      {terms.length > 0 && (
                        <div className="faint" lang="en" style={{ fontSize: '0.78rem' }}>
                          {t('ix.alsoKnownAs')} {terms.slice(0, 10).join(', ')}
                        </div>
                      )}
                      {info?.label?.sections.interactions && (
                        <details className="ix-full">
                          <summary>{t('ix.readSection')}</summary>
                          <div className="ix-full-text" lang="en" dir="ltr">
                            {info.label.sections.interactions}
                          </div>
                          {info.label.setId && (
                            <a href={dailyMedUrl(info.label.setId)} target="_blank" rel="noreferrer" className="faint">
                              {t('ix.openLabel')} ↗
                            </a>
                          )}
                        </details>
                      )}
                    </>
                  )}
                </div>
              );
            })}
            <p className="faint" style={{ marginBottom: 0 }}>
              {t('ix.privacy')}{' '}
              <button type="button" className="btn ghost sm" onClick={() => setOnlineLookup(false)}>
                {t('ix.turnOff')}
              </button>
            </p>
          </details>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Medicine name field with suggestions
// ---------------------------------------------------------------------------

export function MedNameField({
  id,
  value,
  onChange,
  rx,
  onRx,
  autoFocus,
  placeholder,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  rx?: MedicationRx;
  onRx: (rx: MedicationRx | undefined) => void;
  autoFocus?: boolean;
  placeholder?: string;
}) {
  const { t } = useI18n();
  const [online] = useOnlineLookup();
  const [list, setList] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [checking, setChecking] = useState(false);
  const typed = useRef(false);

  useEffect(() => {
    if (!online || !typed.current || cleanName(value).length < 3) {
      setList([]);
      return;
    }
    const ac = new AbortController();
    const h = setTimeout(() => {
      suggest(value, ac.signal)
        .then((s) => {
          setList(s);
          setActive(-1);
        })
        .catch(() => setList([]));
    }, 350);
    return () => {
      clearTimeout(h);
      ac.abort();
    };
  }, [value, online]);

  const pick = async (s: Suggestion) => {
    const nice = s.name.length <= 60 ? s.name.charAt(0).toUpperCase() + s.name.slice(1) : value;
    typed.current = false;
    onChange(nice);
    setOpen(false);
    setList([]);
    setChecking(true);
    try {
      const r = await recognise(s.name, s.rxcui);
      onRx(r.ingredients.length ? { rxcui: s.rxcui, ingredients: r.ingredients } : undefined);
    } catch {
      onRx(undefined);
    } finally {
      setChecking(false);
    }
  };

  // Typed without picking: recognise when leaving the field.
  const onBlur = () => {
    setTimeout(() => setOpen(false), 150);
    if (!online || rx || cleanName(value).length < 3) return;
    setChecking(true);
    recognise(value)
      .then((r) => onRx(!r.unknown && r.rxcui && r.ingredients.length ? { rxcui: r.rxcui, ingredients: r.ingredients } : undefined))
      .catch(() => undefined)
      .finally(() => setChecking(false));
  };

  const offline = !rx ? offlineIngredients(value, KNOWN_INGREDIENTS) : [];

  return (
    <div className="field medname">
      <label htmlFor={id}>{t('med.name')}</label>
      <div style={{ position: 'relative' }}>
        <input
          id={id}
          className="input"
          value={value}
          autoFocus={autoFocus}
          required
          maxLength={80}
          placeholder={placeholder}
          autoComplete="off"
          role="combobox"
          aria-expanded={open && list.length > 0}
          aria-controls={`${id}-list`}
          onChange={(e) => {
            typed.current = true;
            onChange(e.target.value);
            onRx(undefined);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={onBlur}
          onKeyDown={(e) => {
            if (!list.length || !open) return;
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActive((a) => Math.min(list.length - 1, a + 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActive((a) => Math.max(0, a - 1));
            } else if (e.key === 'Enter' && active >= 0) {
              e.preventDefault();
              pick(list[active]);
            } else if (e.key === 'Escape') setOpen(false);
          }}
        />
        {open && list.length > 0 && (
          <ul className="suggest" id={`${id}-list`} role="listbox">
            {list.map((s, k) => (
              <li
                key={s.rxcui + s.name}
                role="option"
                aria-selected={k === active}
                className={k === active ? 'active' : ''}
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(s);
                }}
              >
                {s.name}
              </li>
            ))}
          </ul>
        )}
      </div>
      {checking ? (
        <span className="faint">{t('ix.checking')}</span>
      ) : rx ? (
        <span className="faint ok">
          <IconCheck size={13} /> {t('ix.recognisedAs')} <span lang="en">{rx.ingredients.join(' + ')}</span>
        </span>
      ) : offline.length ? (
        <span className="faint ok">
          <IconCheck size={13} /> {t('ix.recognisedAs')} <span lang="en">{offline.join(' + ')}</span>
        </span>
      ) : !online ? (
        <button type="button" className="linklike faint" onClick={() => setOnlineLookup(true)}>
          <IconSearch size={13} /> {t('ix.turnOnShort')}
        </button>
      ) : null}
    </div>
  );
}

/** Warning shown in the add/edit medicine form when the new medicine is on the hand-checked list with a current one. */
export function NewMedWarning({ name, rx, others }: { name: string; rx?: MedicationRx; others: Medication[] }) {
  const { t } = useI18n();
  const me: MedItem = { key: '__new', name, rx };
  const items = [me, ...others.map((m) => ({ key: m.id, name: m.name, rx: m.rx }))];
  const ings = items.map((it) => ingredientsOf(it));
  const hits = useMemo(() => (ings[0].length ? checkCurated(ings).filter((h) => h.i === 0) : []), [JSON.stringify(ings)]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!hits.length) return null;
  return (
    <div className="notice warn" style={{ margin: 0, flexDirection: 'column' }}>
      <b>
        <IconAlert size={15} /> {t('ix.beforeSave')}
      </b>
      {hits.map((h, k) => (
        <div key={k}>
          <b>{items[h.j].name}</b> ({t(h.rule.severity === 'avoid' ? 'ix.avoid' : 'ix.caution')}): {t(ruleKey(h.rule))}
        </div>
      ))}
      <span className="faint">{t('ix.askPharmacist')}</span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// The card on the Medications page
// ---------------------------------------------------------------------------

export function InteractionsCard({ meds }: { meds: Medication[] }) {
  const { t } = useI18n();
  const active = meds.filter((m) => !m.stoppedAt);
  const items: MedItem[] = active.map((m) => ({ key: m.id, name: m.name, rx: m.rx }));
  const [extra, setExtra] = useState('');
  const [extraRx, setExtraRx] = useState<MedicationRx | undefined>();
  const [checkName, setCheckName] = useState<{ name: string; rx?: MedicationRx } | null>(null);

  return (
    <div className="card ix-card" id="interactions">
      <div className="card-head">
        <h2>{t('ix.title')}</h2>
        <span className="pill">{t('ix.referenceOnly')}</span>
      </div>
      <div className="notice warn" style={{ marginBottom: 12 }}>
        <IconAlert size={16} />
        <div>{t('ix.disclaimer')}</div>
      </div>
      {items.length >= 2 ? (
        <Results items={items} />
      ) : (
        <p className="muted" style={{ marginTop: 0 }}>
          {t('ix.needTwo')}
        </p>
      )}

      <details className="ix-new" open={items.length < 2}>
        <summary>
          <h3 style={{ display: 'inline' }}>{t('ix.checkNewTitle')}</h3>
        </summary>
        <p className="faint" style={{ marginTop: 4 }}>
          {t('ix.checkNewHint')}
        </p>
        <form
          className="row"
          style={{ gap: 8, alignItems: 'flex-end' }}
          onSubmit={(e) => {
            e.preventDefault();
            if (extra.trim()) setCheckName({ name: extra.trim(), rx: extraRx });
          }}
        >
          <div style={{ flex: 1, minWidth: 200 }}>
            <MedNameField id="ix-new" value={extra} onChange={setExtra} rx={extraRx} onRx={setExtraRx} placeholder="Ibuprofen" />
          </div>
          <button className="btn primary" type="submit" disabled={!extra.trim()} style={{ marginBottom: 22 }}>
            {t('ix.check')}
          </button>
        </form>
        {checkName && (
          <Results
            key={checkName.name + (checkName.rx?.rxcui ?? '')}
            items={[{ key: '__new', name: checkName.name, rx: checkName.rx }, ...items]}
            focus="__new"
            empty={t('ix.newNone', { name: checkName.name })}
          />
        )}
      </details>
      <p className="faint" style={{ marginBottom: 0 }}>
        {t('ix.askPharmacist')}
      </p>
    </div>
  );
}
