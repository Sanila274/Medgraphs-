import { useMemo, useRef, useState } from 'react';
import { useApp, useUser } from '../store/AppContext';
import type { LabReading, NewReading, Reading } from '../store/types';
import { useI18n, type TKey } from '../i18n';
import {
  LAB_BY_ID,
  LAB_CATEGORIES,
  LAB_TESTS,
  QUAL_OPTIONS,
  classifyGraded,
  classifyLab,
  classifyQual,
  fromCanonical,
  gradedBands,
  hasSexRange,
  labBands,
  labDp,
  labLimits,
  labName,
  labUnits,
  searchLabs,
  toCanonical,
  type LabCategory,
  type LabTest,
} from '../reference/labs';
import type { Band, Classification } from '../reference/ranges';
import { fromLocalInput, round, toLocalInput } from '../utils';
import { TimeSeriesChart, type ChartRow } from './Charts';
import { useChartPalette } from './theme';
import { DateTimeField, EmptyState, LevelBadge, Modal, RangeSelector, Stat, inRange, toast, useNow, type RangeKey } from './UI';
import { BandList, PageHead } from './VitalPages';
import { SourceList } from './Reference';
import { IconCamera, IconEdit, IconPlus, IconSearch, IconTestTube, IconTrash } from './Icons';
import { ScanReportModal } from './ScanReport';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** One result to save (value in the test's default unit). */
export interface LabEntry {
  testId: string;
  value?: number;
  qual?: string;
  unit?: string;
  refLo?: number;
  refHi?: number;
  note?: string;
}

/**
 * Turns entries into readings. Blood glucose tests are saved in Blood sugar, so
 * every glucose chart stays in one place; everything else is a lab reading.
 */
export function entriesToReadings(entries: LabEntry[], takenAt: string, via: 'manual' | 'scan'): NewReading[] {
  const out: NewReading[] = [];
  for (const e of entries) {
    const test = LAB_BY_ID[e.testId];
    if (!test) continue;
    const note = e.note?.trim() || undefined;
    const v = e.value;
    if (test.route === 'bs:fasting' || test.route === 'bs:random') {
      if (v != null) out.push({ kind: 'bloodSugar', mgdl: round(v, 1), context: test.route === 'bs:fasting' ? 'fasting' : 'random', takenAt, note });
      continue;
    }
    out.push({
      kind: 'lab',
      test: test.id,
      value: v != null ? round(v, 4) : undefined,
      qual: e.qual,
      unit: e.unit || undefined,
      refLo: e.refLo,
      refHi: e.refHi,
      via,
      takenAt,
      note,
    });
  }
  return out;
}

/** Unit the person chose to see this test in (default unit otherwise). */
export function useLabUnit(test: LabTest | undefined): [string, (u: string) => void] {
  const { settings, setSettings } = useApp();
  const unit = test ? (settings.labUnits?.[test.id] ?? test.unit) : '';
  const set = (u: string) => test && setSettings({ labUnits: { ...(settings.labUnits ?? {}), [test.id]: u } });
  return [test && labUnits(test).includes(unit) ? unit : (test?.unit ?? ''), set];
}

/** Limits that apply to a reading: the report's own range first, then the built-in one. */
export function readingLimits(r: LabReading, test: LabTest, sex: string): { lo?: number; hi?: number; fromReport: boolean } {
  if (r.refLo != null || r.refHi != null) return { lo: r.refLo, hi: r.refHi, fromReport: true };
  return { ...labLimits(test, sex), fromReport: false };
}

export function classifyLabReading(r: LabReading, sex: string): Classification {
  const test = LAB_BY_ID[r.test];
  if (!test) return { level: 'info', labelKey: 'labs.noRange' };
  if (test.qual) return r.qual ? classifyQual(test, r.qual) : { level: 'info', labelKey: 'labs.noRange' };
  if (r.value == null) return { level: 'info', labelKey: 'labs.noRange' };
  if (r.refLo == null && r.refHi == null) {
    const g = classifyGraded(test.id, r.value, sex);
    if (g) return g;
  }
  return classifyLab(r.value, readingLimits(r, test, sex));
}

/** "1:80" for titres, a translated word for qualitative results, else a number. */
export function useLabFormat() {
  const { t, fmtNum } = useI18n();
  return (test: LabTest, r: { value?: number; qual?: string }, unit: string) => {
    if (test.qual) return r.qual ? t(`labs.q.${r.qual}` as TKey) : '–';
    if (r.value == null) return '–';
    if (test.titer) return r.value <= 0 ? t('labs.q.negative') : `1:${Math.round(r.value)}`;
    return fmtNum(fromCanonical(test, r.value, unit), labDp(test, unit));
  };
}

const TITERS = [0, 20, 40, 80, 160, 320, 640, 1280, 2560];

/** Search box plus a grouped list of tests. */
export function TestPicker({ value, onChange, autoFocus, id = 'lab-test' }: { value: string; onChange: (id: string) => void; autoFocus?: boolean; id?: string }) {
  const { t, lang } = useI18n();
  const [q, setQ] = useState('');
  const found = useMemo(() => searchLabs(q, lang.code), [q, lang.code]);
  const byCat = LAB_CATEGORIES.map((c) => [c, found.filter((x) => x.cat === c)] as const).filter(([, l]) => l.length);
  return (
    <div className="field">
      <label htmlFor={id}>{t('labs.test')}</label>
      <div className="search-box">
        <IconSearch size={16} />
        <input
          className="input"
          type="search"
          placeholder={t('labs.searchPh')}
          value={q}
          autoFocus={autoFocus}
          aria-label={t('labs.search')}
          onChange={(e) => {
            setQ(e.target.value);
            const first = searchLabs(e.target.value, lang.code)[0];
            if (e.target.value && first) onChange(first.id);
          }}
        />
      </div>
      <select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)} style={{ marginTop: 6 }}>
        {!value && <option value="">{t('labs.choose')}</option>}
        {byCat.map(([c, list]) => (
          <optgroup key={c} label={t(`labs.cat.${c}` as TKey)}>
            {list.map((x) => (
              <option key={x.id} value={x.id}>
                {labName(x, lang.code)}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      {q && !found.length && <span className="hint">{t('labs.noMatch')}</span>}
    </div>
  );
}

/** Value input for one test: number, titre or word. */
export function LabValueInput({
  test,
  value,
  onChange,
  id,
  big,
}: {
  test: LabTest;
  value: string;
  onChange: (v: string) => void;
  id?: string;
  big?: boolean;
}) {
  const { t } = useI18n();
  if (test.qual)
    return (
      <select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">–</option>
        {QUAL_OPTIONS[test.qual].map((o) => (
          <option key={o} value={o}>
            {t(`labs.q.${o}` as TKey)}
          </option>
        ))}
      </select>
    );
  if (test.titer)
    return (
      <select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">–</option>
        {TITERS.map((n) => (
          <option key={n} value={String(n)}>
            {n === 0 ? t('labs.q.negative') : `1:${n}`}
          </option>
        ))}
      </select>
    );
  return (
    <input
      id={id}
      className={`input${big ? ' big' : ''}`}
      type="number"
      inputMode="decimal"
      step="any"
      min={0}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

// ---------------------------------------------------------------------------
// Add / edit one result
// ---------------------------------------------------------------------------

export function LabEntryModal({
  existing,
  testId,
  past,
  defaultWhen,
  defaultNote,
  defaultValue,
  onClose,
  onSaved,
}: {
  existing?: LabReading;
  testId?: string;
  past?: boolean;
  defaultWhen?: string;
  defaultNote?: string;
  /** Result to start with (as typed, in the default unit). */
  defaultValue?: string;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const { t, lang } = useI18n();
  const { addReadings, updateReading } = useApp();
  const [tid, setTid] = useState(existing?.test ?? testId ?? '');
  const test = LAB_BY_ID[tid] as LabTest | undefined;
  const [prefUnit] = useLabUnit(test);
  const [unit, setUnit] = useState(existing?.unit ?? prefUnit);
  const u = test && labUnits(test).includes(unit) ? unit : (test ? prefUnit : '');
  const shown = (v?: number) => (v != null && test ? String(round(fromCanonical(test, v, u), labDp(test, u) + 1)) : '');
  const [val, setVal] = useState(() => (existing ? (existing.qual ?? (test?.titer ? String(existing.value ?? '') : shown(existing.value))) : (defaultValue ?? '')));
  const [lo, setLo] = useState(shown(existing?.refLo));
  const [hi, setHi] = useState(shown(existing?.refHi));
  const [when, setWhen] = useState(toLocalInput(existing?.takenAt ?? defaultWhen ?? (past ? new Date(Date.now() - 86400000) : new Date())));
  const [note, setNote] = useState(existing?.note ?? defaultNote ?? '');
  const another = useRef(false);

  const numeric = !!test && !test.qual && !test.titer;
  const valid = !!test && val !== '' && (!numeric || Number(val) >= 0);

  const pickTest = (id: string) => {
    setTid(id);
    setVal('');
    setLo('');
    setHi('');
    const nt = LAB_BY_ID[id];
    setUnit(nt ? labUnits(nt)[0] : '');
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid || !test) return;
    const conv = (s: string) => (s !== '' && Number.isFinite(Number(s)) ? toCanonical(test, Number(s), u) : undefined);
    const entry: LabEntry = {
      testId: test.id,
      value: test.qual ? undefined : test.titer ? Number(val) : conv(val),
      qual: test.qual ? val : undefined,
      unit: numeric ? u : undefined,
      refLo: numeric ? conv(lo) : undefined,
      refHi: numeric ? conv(hi) : undefined,
      note,
    };
    const takenAt = fromLocalInput(when);
    const rs = entriesToReadings([entry], takenAt, 'manual');
    if (existing && rs[0]?.kind === 'lab') updateReading({ ...(rs[0] as LabReading), id: existing.id, via: existing.via });
    else {
      addReadings(rs);
      onSaved?.();
    }
    toast(test.route ? t('labs.savedElsewhere', { name: labName(test, lang.code) }) : t('settings.saved'));
    if (another.current) {
      another.current = false;
      setVal('');
      setLo('');
      setHi('');
      setNote('');
      return;
    }
    onClose();
  };

  return (
    <Modal
      title={existing ? t('labs.editResult') : t('labs.addResult')}
      onClose={onClose}
      footer={
        <>
          <button className="btn" type="button" onClick={onClose}>
            {t('common.cancel')}
          </button>
          {!existing && (
            <button className="btn" type="submit" form="lab-form" disabled={!valid} onClick={() => (another.current = true)}>
              {t('past.saveAnother')}
            </button>
          )}
          <button className="btn primary" type="submit" form="lab-form" disabled={!valid}>
            {t('common.save')}
          </button>
        </>
      }
    >
      <form id="lab-form" onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {existing ? (
          <div className="field">
            <label>{t('labs.test')}</label>
            <b>{test ? labName(test, lang.code) : existing.test}</b>
          </div>
        ) : (
          <TestPicker value={tid} onChange={pickTest} autoFocus={!testId} />
        )}
        {test && (
          <>
            {test.route && <p className="hint" style={{ margin: 0 }}>{t('labs.routeHint')}</p>}
            <div className="form-grid">
              <div className="field">
                <label htmlFor="lab-val">{t('labs.result')}</label>
                <LabValueInput id="lab-val" test={test} value={val} onChange={setVal} big={numeric} />
              </div>
              {numeric && labUnits(test).length > 1 ? (
                <div className="field">
                  <label htmlFor="lab-unit">{t('labs.unit')}</label>
                  <select id="lab-unit" className="input" value={u} onChange={(e) => setUnit(e.target.value)}>
                    {labUnits(test).map((x) => (
                      <option key={x} value={x}>
                        {x || '–'}
                      </option>
                    ))}
                  </select>
                </div>
              ) : numeric ? (
                <div className="field">
                  <label>{t('labs.unit')}</label>
                  <span style={{ padding: '10px 0' }}>{u || '–'}</span>
                </div>
              ) : null}
            </div>
            {numeric && !test.route && (
              <div className="field">
                <label>
                  {t('labs.reportRange')} <span className="faint">({t('common.optional')})</span>
                </label>
                <div className="lab-range">
                  <input className="input" type="number" inputMode="decimal" step="any" aria-label={t('labs.rangeLow')} placeholder={t('labs.rangeLow')} value={lo} onChange={(e) => setLo(e.target.value)} />
                  <span>–</span>
                  <input className="input" type="number" inputMode="decimal" step="any" aria-label={t('labs.rangeHigh')} placeholder={t('labs.rangeHigh')} value={hi} onChange={(e) => setHi(e.target.value)} />
                  <span className="faint nowrap">{u}</span>
                </div>
                <span className="hint">{t('labs.reportRangeHint')}</span>
              </div>
            )}
          </>
        )}
        <DateTimeField value={when} onChange={setWhen} />
        <div className="field">
          <label htmlFor="lab-note">
            {t('common.note')} <span className="faint">({t('common.optional')})</span>
          </label>
          <input id="lab-note" className="input" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Reference card for one test
// ---------------------------------------------------------------------------

function LabReferenceCard({ test, unit }: { test: LabTest; unit: string }) {
  const { t, fmtNum, lang } = useI18n();
  const { profile } = useUser();
  const lim = labLimits(test, profile.sex);
  const dp = labDp(test, unit);
  const f = (v: number) => fromCanonical(test, v, unit);
  const src = test.ref?.src;
  const sexRange = hasSexRange(test);
  const fmtR = (r?: [number | undefined, number | undefined]) =>
    !r ? '–' : r[0] != null && r[1] != null ? `${fmtNum(f(r[0]), dp)}–${fmtNum(f(r[1]), dp)}` : r[1] != null ? `≤ ${fmtNum(f(r[1]), dp)}` : r[0] != null ? `≥ ${fmtNum(f(r[0]), dp)}` : '–';
  return (
    <div className="card">
      <div className="card-head">
        <h2>{t('common.yourReference')}</h2>
        <span className="pill">{t(`labs.cat.${test.cat}` as TKey)}</span>
      </div>
      {gradedBands(test.id, profile.sex) ? (
        <BandList
          bands={gradedBands(test.id, profile.sex)!.map((b) => ({ ...b, from: f(b.from), to: f(b.to) }))}
          unit={unit}
          dp={dp}
          minus={Math.pow(10, -dp)}
        />
      ) : test.qual ? (
        <p>{t('labs.expectedIs', { v: t(`labs.q.${test.qual === 'colour' ? 'yellow' : test.qual === 'clarity' ? 'clear' : test.qual === 'ubg' ? 'normal' : test.qual === 'amount' ? 'nil' : 'negative'}` as TKey) })}</p>
      ) : lim.lo != null || lim.hi != null ? (
        <>
          <BandList bands={labBands(lim).map((b) => ({ ...b, from: f(b.from), to: f(b.to) }))} unit={unit} dp={dp} minus={Math.pow(10, -dp)} />
          {sexRange && (
            <p className="faint" style={{ marginBottom: 0 }}>
              {t('labs.sexRanges', { f: fmtR(test.ref?.f), m: fmtR(test.ref?.m), unit })}
            </p>
          )}
        </>
      ) : (
        <p className="faint">{t('labs.noBuiltIn')}</p>
      )}
      <p className="faint">{t('labs.reportFirst')}</p>
      <p className="faint" style={{ marginBottom: 0 }}>
        {t('common.referenceOnly')}
      </p>
      <div className="basis">
        <div className="title">{t('basis.title')}</div>
        <span className="k">{t('basis.standard')}</span>
        <span>{src ? t(`labs.std.${src}` as TKey) : t('labs.std.report')}</span>
        <span className="k">{t('basis.ageGroup')}</span>
        <span>
          {t('labs.ageAdult')} <span className="faint">({t('basis.yourAge', { age: profile.age })})</span>
          {profile.age < 18 && <b> · {t('labs.childWarn')}</b>}
        </span>
        <span className="k">{t('basis.population')}</span>
        <span>
          {sexRange
            ? profile.sex === 'female' || profile.sex === 'male'
              ? t('labs.popSex', { sex: t(`sex.${profile.sex}` as TKey) })
              : t('labs.popSexUnknown')
            : t('labs.popAll')}
        </span>
      </div>
      {src && <SourceList ids={[src]} />}
      <span className="faint" style={{ fontSize: '0.75rem' }}>
        {labName(test, 'en') !== labName(test, lang.code) ? labName(test, 'en') : ''}
      </span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

const clipBands = (bands: Band[], lo: number, hi: number): Band[] =>
  bands.map((b) => ({ ...b, from: Math.max(b.from, lo), to: Math.min(b.to, hi) })).filter((b) => b.from < b.to);

function TestDetail({ test }: { test: LabTest }) {
  const { t, fmtNum, fmtDate, fmtDateTime, fmtRelative, lang } = useI18n();
  const { deleteReading } = useApp();
  const user = useUser();
  const p = useChartPalette();
  const now = useNow(30000);
  const [unit, setUnit] = useLabUnit(test);
  const [range, setRange] = useState<RangeKey>('all');
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<LabReading | null>(null);
  const fmt = useLabFormat();
  const sex = user.profile.sex;
  const dp = labDp(test, unit);
  const rows = useMemo(
    () =>
      user.readings
        .filter((r): r is LabReading => r.kind === 'lab' && r.test === test.id)
        .sort((a, b) => +new Date(a.takenAt) - +new Date(b.takenAt)),
    [user.readings, test.id],
  );
  const numeric = !test.qual;
  const list = inRange(rows, range, now).filter((r) => r.value != null);
  const vals = list.map((r) => fromCanonical(test, r.value!, unit));
  const latest = rows.at(-1);

  // Range shown on the chart: the latest report's own range, otherwise the built-in one.
  const lim = latest && numeric ? readingLimits(latest, test, sex) : labLimits(test, sex);
  const graded = gradedBands(test.id, sex);
  const bandsRaw = graded && !(lim as { fromReport?: boolean }).fromReport ? graded : labBands(lim);
  const bandsC = bandsRaw.map((b) => ({ ...b, from: fromCanonical(test, b.from, unit), to: fromCanonical(test, b.to, unit) }));
  const finite = [...vals, ...[lim.lo, lim.hi].filter((x): x is number => x != null).map((x) => fromCanonical(test, x, unit))];
  const yLo = finite.length ? Math.min(...finite) : 0;
  const yHi = finite.length ? Math.max(...finite) : 1;
  const pad = Math.max((yHi - yLo) * 0.15, Math.abs(yHi) * 0.05, Math.pow(10, -dp));
  const yDomain: [number, number] = [Math.max(0, yLo - pad), yHi + pad];
  const bands = clipBands(bandsC, yDomain[0], yDomain[1]);
  const data: ChartRow[] = list.map((r, i) => ({ t: +new Date(r.takenAt), v: vals[i] }));
  const levelOf = (_v: number, row: ChartRow) => {
    const r = list.find((x) => +new Date(x.takenAt) === row.t);
    return r ? classifyLabReading(r, sex).level : undefined;
  };

  return (
    <>
      <div className="card">
        <div className="card-head">
          <div>
            <h2 style={{ margin: 0 }}>{labName(test, lang.code)}</h2>
            <span className="faint">{t(`labs.cat.${test.cat}` as TKey)}</span>
          </div>
          <div className="row">
            {numeric && !test.titer && labUnits(test).length > 1 && (
              <select className="input" style={{ width: 'auto', padding: '6px 10px' }} aria-label={t('labs.unit')} value={unit} onChange={(e) => setUnit(e.target.value)}>
                {labUnits(test).map((x) => (
                  <option key={x} value={x}>
                    {x}
                  </option>
                ))}
              </select>
            )}
            <button className="btn primary sm" onClick={() => setAdding(true)}>
              <IconPlus size={16} /> {t('labs.addResult')}
            </button>
          </div>
        </div>
        {test.route ? (
          <div className="notice" role="note">
            <div>
              {t('labs.routeNote')}{' '}
              <a href="#/bloodSugar">{t('labs.openSection')}</a>
            </div>
          </div>
        ) : !rows.length ? (
          <p className="faint" style={{ margin: 0 }}>
            {t('labs.noResultsYet')}
          </p>
        ) : null}
      </div>

      {rows.length > 0 && (
        <>
          <div className="grid grid-4">
            <Stat
              label={t('common.latest')}
              value={fmt(test, latest!, unit)}
              unit={numeric && !test.titer ? unit : undefined}
              meta={
                <span className="row" style={{ gap: 6 }}>
                  <LevelBadge c={classifyLabReading(latest!, sex)} /> {fmtRelative(latest!.takenAt)}
                </span>
              }
            />
            <Stat label={t('labs.results')} value={String(rows.length)} meta={rows.length > 1 ? `${fmtDate(rows[0].takenAt)} →` : undefined} />
            {numeric && !test.titer && vals.length > 0 && (
              <>
                <Stat label={t('common.min')} value={fmtNum(Math.min(...vals), dp)} unit={unit} meta={t(`range.${range}` as TKey)} />
                <Stat label={t('common.max')} value={fmtNum(Math.max(...vals), dp)} unit={unit} meta={t(`range.${range}` as TKey)} />
              </>
            )}
          </div>
          {numeric && (
            <div className="card">
              <div className="card-head">
                <h2>{t('labs.trend')}</h2>
                <RangeSelector value={range} onChange={setRange} />
              </div>
              {data.length ? (
                <TimeSeriesChart
                  data={data}
                  bands={bands}
                  yDomain={yDomain}
                  series={[{ key: 'v', name: labName(test, lang.code), color: p.lab, unit: test.titer ? '' : unit, dp, levelOf }]}
                />
              ) : (
                <p className="faint">{t('labs.noneInRange')}</p>
              )}
              {latest && (lim as { fromReport?: boolean }).fromReport && <p className="faint" style={{ marginBottom: 0 }}>{t('labs.usingReportRange')}</p>}
            </div>
          )}
        </>
      )}

      <div className="grid grid-wide">
        {rows.length > 0 ? (
          <div className="card">
            <div className="card-head">
              <h2>{t('common.history')}</h2>
              <span className="pill">
                {rows.length} {t('labs.results').toLowerCase()}
              </span>
            </div>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>{t('common.date')}</th>
                    <th>{t('labs.result')}</th>
                    <th className="hide-mobile">{t('labs.reportRangeShort')}</th>
                    <th>{t('ref.category')}</th>
                    <th className="hide-mobile">{t('common.note')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {[...rows].reverse().map((r) => (
                    <tr key={r.id}>
                      <td className="nowrap">{fmtDateTime(r.takenAt)}</td>
                      <td className="num nowrap">
                        {fmt(test, r, unit)} {numeric && !test.titer && <span className="faint">{unit}</span>}
                        {r.via === 'scan' && (
                          <span className="faint" title={t('labs.fromScan')}>
                            {' '}
                            <IconCamera size={12} />
                          </span>
                        )}
                      </td>
                      <td className="hide-mobile num nowrap faint">
                        {r.refLo != null || r.refHi != null
                          ? `${r.refLo != null ? fmtNum(fromCanonical(test, r.refLo, unit), dp) : ''}–${r.refHi != null ? fmtNum(fromCanonical(test, r.refHi, unit), dp) : ''}`
                          : '–'}
                      </td>
                      <td>
                        <LevelBadge c={classifyLabReading(r, sex)} />
                      </td>
                      <td className="hide-mobile faint">{r.note}</td>
                      <td className="actions">
                        <button className="btn ghost icon" onClick={() => setEditing(r)} aria-label={t('common.edit')}>
                          <IconEdit size={16} />
                        </button>
                        <button className="btn ghost icon danger" onClick={() => confirm(t('common.confirmDelete')) && deleteReading(r.id)} aria-label={t('common.delete')}>
                          <IconTrash size={16} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div />
        )}
        <LabReferenceCard test={test} unit={unit} />
      </div>
      {adding && <LabEntryModal testId={test.id} onClose={() => setAdding(false)} />}
      {editing && <LabEntryModal existing={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

export function LabTestsPage() {
  const { t, lang } = useI18n();
  const user = useUser();
  const fmt = useLabFormat();
  const { settings } = useApp();
  const [q, setQ] = useState('');
  const params = new URLSearchParams(window.location.hash.split('?')[1] ?? '');
  const [cat, setCat] = useState<LabCategory | 'all'>(() => {
    const c = params.get('cat') as LabCategory | null;
    return c && LAB_CATEGORIES.includes(c) ? c : 'all';
  });
  const [sel, setSel] = useState<string>(() => params.get('test') ?? '');
  const [scanning, setScanning] = useState(() => params.get('scan') === '1');
  const [adding, setAdding] = useState(false);

  const labs = user.readings.filter((r): r is LabReading => r.kind === 'lab');
  const withData = useMemo(() => {
    const m = new Map<string, LabReading[]>();
    for (const r of labs) m.set(r.test, [...(m.get(r.test) ?? []), r]);
    return [...m.entries()]
      .filter(([id]) => LAB_BY_ID[id])
      .map(([id, rs]) => ({ test: LAB_BY_ID[id], rs: rs.sort((a, b) => +new Date(a.takenAt) - +new Date(b.takenAt)) }))
      .sort((a, b) => LAB_CATEGORIES.indexOf(a.test.cat) - LAB_CATEGORIES.indexOf(b.test.cat));
  }, [labs]);

  const found = searchLabs(q, lang.code).filter((x) => cat === 'all' || x.cat === cat);
  const test = LAB_BY_ID[sel];
  const choose = (id: string) => {
    setSel(id);
    setTimeout(() => document.getElementById('lab-detail')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30);
  };

  return (
    <>
      <PageHead
        title={t('nav.labTests')}
        subtitle={t('labs.subtitle')}
        action={
          <div className="row">
            <button className="btn" onClick={() => setScanning(true)}>
              <IconCamera size={16} /> {t('scan.button')} <span className="pill beta">{t('scan.beta')}</span>
            </button>
            <button className="btn primary" onClick={() => setAdding(true)}>
              <IconPlus size={16} /> {t('labs.addResult')}
            </button>
          </div>
        }
      />

      <div className="card">
        <div className="card-head">
          <h2>{t('labs.find')}</h2>
          <span className="pill">{t('labs.count', { n: LAB_TESTS.length })}</span>
        </div>
        <div className="lab-find">
          <div className="search-box">
            <IconSearch size={16} />
            <input className="input" type="search" placeholder={t('labs.searchPh')} aria-label={t('labs.search')} value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <select className="input" aria-label={t('labs.category')} value={cat} onChange={(e) => setCat(e.target.value as LabCategory | 'all')}>
            <option value="all">{t('labs.allCategories')}</option>
            {LAB_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {t(`labs.cat.${c}` as TKey)}
              </option>
            ))}
          </select>
          <select className="input" aria-label={t('labs.test')} value={found.some((x) => x.id === sel) ? sel : ''} onChange={(e) => e.target.value && choose(e.target.value)}>
            <option value="">{t('labs.chooseN', { n: found.length })}</option>
            {LAB_CATEGORIES.filter((c) => found.some((x) => x.cat === c)).map((c) => (
              <optgroup key={c} label={t(`labs.cat.${c}` as TKey)}>
                {found
                  .filter((x) => x.cat === c)
                  .map((x) => (
                    <option key={x.id} value={x.id}>
                      {labName(x, lang.code)}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </div>
        {(q || cat !== 'all') && (
          <div className="chips" style={{ marginTop: 10 }}>
            {found.slice(0, 40).map((x) => (
              <button key={x.id} className={`chip${x.id === sel ? ' on' : ''}`} onClick={() => choose(x.id)}>
                {labName(x, lang.code)}
              </button>
            ))}
            {!found.length && <span className="faint">{t('labs.noMatch')}</span>}
          </div>
        )}
      </div>

      {withData.length > 0 ? (
        <div className="card">
          <div className="card-head">
            <h2>{t('labs.yourTests')}</h2>
            <span className="pill">{labs.length}</span>
          </div>
          <div className="lab-list">
            {withData.map(({ test: x, rs }) => {
              const last = rs.at(-1)!;
              const u = settings.labUnits?.[x.id] && labUnits(x).includes(settings.labUnits[x.id]) ? settings.labUnits[x.id] : x.unit;
              return (
                <button key={x.id} className={`lab-item${x.id === sel ? ' on' : ''}`} onClick={() => choose(x.id)}>
                  <span className="lab-item-name">
                    <b>{labName(x, lang.code)}</b>
                    <span className="faint">
                      {t(`labs.cat.${x.cat}` as TKey)} · {rs.length}×
                    </span>
                  </span>
                  <span className="lab-item-val">
                    <b className="num">{fmt(x, last, u)}</b> {!x.qual && !x.titer && <span className="faint">{u}</span>}
                  </span>
                  <LevelBadge c={classifyLabReading(last, user.profile.sex)} />
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        !test && (
          <EmptyState
            icon={<IconTestTube size={26} />}
            title={t('labs.emptyTitle')}
            hint={t('labs.emptyHint')}
            action={
              <div className="row" style={{ justifyContent: 'center' }}>
                <button className="btn" onClick={() => setScanning(true)}>
                  <IconCamera size={16} /> {t('scan.button')} <span className="pill beta">{t('scan.beta')}</span>
                </button>
                <button className="btn primary" onClick={() => setAdding(true)}>
                  <IconPlus size={16} /> {t('labs.addResult')}
                </button>
              </div>
            }
          />
        )
      )}

      <div id="lab-detail" className="lab-detail">
        {test && <TestDetail key={test.id} test={test} />}
      </div>

      {adding && <LabEntryModal testId={sel || undefined} onClose={() => setAdding(false)} />}
      {scanning && <ScanReportModal onClose={() => setScanning(false)} />}
    </>
  );
}

/** Lab results that are not in the normal range, newest first (for the dashboard). */
export function latestLabFlags(readings: Reading[], sex: string, n = 4) {
  const latestBy = new Map<string, LabReading>();
  for (const r of readings) if (r.kind === 'lab' && (!latestBy.has(r.test) || +new Date(r.takenAt) > +new Date(latestBy.get(r.test)!.takenAt))) latestBy.set(r.test, r);
  return [...latestBy.values()]
    .map((r) => ({ r, c: classifyLabReading(r, sex) }))
    .sort((a, b) => +new Date(b.r.takenAt) - +new Date(a.r.takenAt))
    .slice(0, n);
}
