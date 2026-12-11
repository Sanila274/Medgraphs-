import { useMemo, useState, type ReactNode } from 'react';
import { useApp } from '../store/AppContext';
import type { BloodSugarReading, GlucoseContext, PulseReading, PulseSite, Reading, VitalKind } from '../store/types';
import { useI18n, type TKey } from '../i18n';
import {
  DIASTOLIC_BANDS,
  SYSTOLIC_BANDS,
  bmiBands,
  bmiSchemeSources,
  bpUsesAdultThresholds,
  glucoseBands,
  healthyWeightRange,
  heartRateBands,
  heartRateRange,
  type Band,
  type Classification,
} from '../reference/ranges';
import { cmToFtIn, refGlucose, round } from '../utils';
import { TimeSeriesChart, type ChartRow, type RefLine } from './Charts';
import { avg, useMetrics } from './metrics';
import { HeightInput, ReadingModal, GLUCOSE_CONTEXTS, PULSE_SITES } from './ReadingModal';
import { useChartPalette } from './theme';
import { IconAlert, IconDrop, IconEdit, IconGauge, IconHeartPulse, IconPlus, IconPulse, IconScale, IconTrash } from './Icons';
import { EmptyState, LevelBadge, RANGE_DAYS, RangeSelector, Stat, inRange, useNow, type RangeKey } from './UI';
import { SourceList } from './Reference';
import { ReferenceBasis } from './Basis';

export function PageHead({ title, subtitle, action }: { title: string; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

function LiveTag() {
  const { t } = useI18n();
  return (
    <span className="pill" title={t('common.live')}>
      <span className="live-dot" /> {t('common.live')}
    </span>
  );
}

function xDomainFor(range: RangeKey, now: Date, times: number[]): [number, number] | undefined {
  const days = RANGE_DAYS[range];
  if (days) return [+now - days * 86400000, +now];
  if (!times.length) return undefined;
  return [Math.min(...times), Math.max(+now, ...times)];
}

interface Row {
  id: string;
  takenAt: string;
  cells: ReactNode[];
  c?: Classification;
  note?: string;
  reading?: Reading;
}

function ReadingsTable({ headers, rows, onEditKind }: { headers: string[]; rows: Row[]; onEditKind?: VitalKind }) {
  const { t, fmtDateTime } = useI18n();
  const { deleteReading } = useApp();
  const [editing, setEditing] = useState<Reading | null>(null);
  const [showAll, setShowAll] = useState(false);
  const list = [...rows].reverse();
  const shown = showAll ? list : list.slice(0, 15);
  return (
    <div className="card">
      <div className="card-head">
        <h2>{t('common.history')}</h2>
        <span className="pill">
          {rows.length} {t('common.readings').toLowerCase()}
        </span>
      </div>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>{t('common.date')}</th>
              {headers.map((h) => (
                <th key={h}>{h}</th>
              ))}
              <th>{t('ref.category')}</th>
              <th className="hide-mobile">{t('common.note')}</th>
              {onEditKind && <th />}
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.id}>
                <td className="nowrap">{fmtDateTime(r.takenAt)}</td>
                {r.cells.map((c, i) => (
                  <td key={i} className="num nowrap">
                    {c}
                  </td>
                ))}
                <td>{r.c && <LevelBadge c={r.c} />}</td>
                <td className="hide-mobile faint">{r.note}</td>
                {onEditKind && r.reading && (
                  <td className="actions">
                    <button className="btn ghost icon" onClick={() => setEditing(r.reading!)} aria-label={t('common.edit')}>
                      <IconEdit size={16} />
                    </button>
                    <button
                      className="btn ghost icon danger"
                      onClick={() => confirm(t('common.confirmDelete')) && deleteReading(r.id)}
                      aria-label={t('common.delete')}
                    >
                      <IconTrash size={16} />
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {list.length > 15 && (
        <div style={{ textAlign: 'center', marginTop: 10 }}>
          <button className="btn sm ghost" onClick={() => setShowAll((s) => !s)}>
            {showAll ? '−' : `+ ${list.length - 15}`}
          </button>
        </div>
      )}
      {editing && onEditKind && <ReadingModal kind={editing.kind} existing={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

export function BandList({
  bands,
  unit,
  dp = 0,
  factor = (v: number) => v,
  minus = 0,
}: {
  bands: Band[];
  unit: string;
  dp?: number;
  factor?: (v: number) => number;
  /** Subtract from upper bounds for display (e.g. 100 → 99) when bands are half-open. */
  minus?: number;
}) {
  const { fmtNum } = useI18n();
  return (
    <div>
      {bands.map((b, i) => {
        const lo = factor(b.from);
        const hi = factor(b.to);
        const range = i === 0 ? `< ${fmtNum(hi, dp)}` : i === bands.length - 1 ? `≥ ${fmtNum(lo, dp)}` : `${fmtNum(lo, dp)} – ${fmtNum(hi - minus, dp)}`;
        return (
          <div className="ref-row" key={b.labelKey + b.from}>
            <LevelBadge c={{ level: b.level, labelKey: b.labelKey }} />
            <span className="r">
              {range} <span className="faint">{unit}</span>
            </span>
          </div>
        );
      })}
    </div>
  );
}

function NoReadings({ kind, icon }: { kind: VitalKind; icon: ReactNode }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <div className="card">
      <EmptyState
        icon={icon}
        title={t('common.noData')}
        hint={t('common.noDataHint')}
        action={
          <button className="btn primary" onClick={() => setOpen(true)}>
            <IconPlus size={16} /> {t('vital.addReading')}
          </button>
        }
      />
      {open && <ReadingModal kind={kind} onClose={() => setOpen(false)} />}
    </div>
  );
}

function AddButton({ kind }: { kind: VitalKind }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="btn primary" onClick={() => setOpen(true)}>
        <IconPlus size={16} /> {t('vital.addReading')}
      </button>
      {open && <ReadingModal kind={kind} onClose={() => setOpen(false)} />}
    </>
  );
}

// ---------------------------------------------------------------------------
// Blood pressure
// ---------------------------------------------------------------------------

export function BloodPressurePage() {
  const { t, fmtNum, fmtRelative } = useI18n();
  const m = useMetrics();
  const p = useChartPalette();
  const now = useNow(30000);
  const [range, setRange] = useState<RangeKey>('30d');
  const adult = bpUsesAdultThresholds(m.profile.age);

  const list = inRange(m.bp, range, now);
  const data: ChartRow[] = list.map((r) => ({ t: +new Date(r.takenAt), sys: r.systolic, dia: r.diastolic, pp: r.systolic - r.diastolic }));
  const xd = xDomainFor(range, now, m.bp.map((r) => +new Date(r.takenAt)));
  const latest = m.bp.at(-1);
  const lc = latest && m.classifyBP(latest);

  const sysLevel = (v: number) => (adult ? SYSTOLIC_BANDS.find((b) => v >= b.from && v < b.to)?.level : undefined);
  const diaLevel = (v: number) => (adult ? DIASTOLIC_BANDS.find((b) => v >= b.from && v < b.to)?.level : undefined);
  const refLines: RefLine[] = adult
    ? [
        { y: 120, label: '120', color: p.sys },
        { y: 80, label: '80', color: p.dia },
      ]
    : [];

  return (
    <>
      <PageHead
        title={t('nav.bloodPressure')}
        subtitle={<>{t('vital.combined')} · mmHg</>}
        action={<AddButton kind="bloodPressure" />}
      />
      {!m.bp.length ? (
        <NoReadings kind="bloodPressure" icon={<IconGauge size={26} />} />
      ) : (
        <>
          {lc?.level === 'critical' && (
            <div className="notice warn" role="alert">
              <IconAlert size={18} />
              {t('ref.bp.crisisWarning')}
            </div>
          )}
          <div className="grid grid-4">
            <Stat
              label={t('common.latest')}
              value={`${latest!.systolic}/${latest!.diastolic}`}
              unit="mmHg"
              meta={
                <span className="row" style={{ gap: 6 }}>
                  {lc && <LevelBadge c={lc} />} {fmtRelative(latest!.takenAt)}
                </span>
              }
            />
            <Stat
              label={t('common.average')}
              value={list.length ? `${fmtNum(avg(list.map((r) => r.systolic)))}/${fmtNum(avg(list.map((r) => r.diastolic)))}` : '–'}
              unit="mmHg"
              meta={t(`range.${range}` as TKey)}
            />
            <Stat
              label={`${t('vital.systolic')} ${t('common.min').toLowerCase()}–${t('common.max').toLowerCase()}`}
              value={list.length ? `${Math.min(...list.map((r) => r.systolic))}–${Math.max(...list.map((r) => r.systolic))}` : '–'}
              unit="mmHg"
            />
            <Stat
              label={`${t('vital.diastolic')} ${t('common.min').toLowerCase()}–${t('common.max').toLowerCase()}`}
              value={list.length ? `${Math.min(...list.map((r) => r.diastolic))}–${Math.max(...list.map((r) => r.diastolic))}` : '–'}
              unit="mmHg"
            />
          </div>

          <div className="card">
            <div className="card-head">
              <div className="row">
                <h2>{t('vital.combined')}</h2>
                <LiveTag />
              </div>
              <RangeSelector value={range} onChange={setRange} />
            </div>
            <TimeSeriesChart
              data={data}
              xDomain={xd}
              syncId="bp"
              refLines={refLines}
              series={[
                { key: 'sys', name: t('vital.systolic'), color: p.sys, unit: 'mmHg', levelOf: sysLevel },
                { key: 'dia', name: t('vital.diastolic'), color: p.dia, unit: 'mmHg', levelOf: diaLevel },
              ]}
            />
          </div>

          <div className="grid grid-2">
            <div className="card">
              <div className="card-head">
                <h2>{t('vital.systolic')}</h2>
                <span className="faint">mmHg</span>
              </div>
              <TimeSeriesChart
                size="sm"
                data={data}
                xDomain={xd}
                syncId="bp"
                bands={adult ? SYSTOLIC_BANDS : undefined}
                series={[{ key: 'sys', name: t('vital.systolic'), color: p.sys, unit: 'mmHg', levelOf: sysLevel }]}
              />
            </div>
            <div className="card">
              <div className="card-head">
                <h2>{t('vital.diastolic')}</h2>
                <span className="faint">mmHg</span>
              </div>
              <TimeSeriesChart
                size="sm"
                data={data}
                xDomain={xd}
                syncId="bp"
                bands={adult ? DIASTOLIC_BANDS : undefined}
                series={[{ key: 'dia', name: t('vital.diastolic'), color: p.dia, unit: 'mmHg', levelOf: diaLevel }]}
              />
            </div>
          </div>

          <div className="grid grid-wide">
            <ReadingsTable
              onEditKind="bloodPressure"
              headers={[`${t('vital.systolic')}/${t('vital.diastolic')}`, t('vital.pulse')]}
              rows={m.bp.map((r) => ({
                id: r.id,
                takenAt: r.takenAt,
                cells: [`${r.systolic}/${r.diastolic}`, r.pulse ?? '–'],
                c: m.classifyBP(r),
                note: r.note,
                reading: r,
              }))}
            />
            <BpReferenceCard age={m.profile.age} />
          </div>
        </>
      )}
    </>
  );
}

export function BpReferenceCard({ age, title }: { age: number; title?: string }) {
  const { t } = useI18n();
  const adult = bpUsesAdultThresholds(age);
  return (
    <div className="card">
      <div className="card-head">
        <h2>{title ?? t('common.yourReference')}</h2>
        <span className="pill">{adult ? 'AHA/ACC' : 'AAP'}</span>
      </div>
      {adult ? (
        <>
          <div className="ref-row">
            <LevelBadge c={{ level: 'normal', labelKey: 'ref.bp.normal' }} />
            <span className="r">&lt; 120 / &lt; 80</span>
          </div>
          <div className="ref-row">
            <LevelBadge c={{ level: 'elevated', labelKey: 'ref.bp.elevated' }} />
            <span className="r">120–129 / &lt; 80</span>
          </div>
          <div className="ref-row">
            <LevelBadge c={{ level: 'high', labelKey: 'ref.bp.stage1' }} />
            <span className="r">130–139 / 80–89</span>
          </div>
          <div className="ref-row">
            <LevelBadge c={{ level: 'veryHigh', labelKey: 'ref.bp.stage2' }} />
            <span className="r">≥ 140 / ≥ 90</span>
          </div>
          <div className="ref-row">
            <LevelBadge c={{ level: 'critical', labelKey: 'ref.bp.severe' }} />
            <span className="r">&gt; 180 / &gt; 120</span>
          </div>
          <div className="ref-row">
            <LevelBadge c={{ level: 'low', labelKey: 'ref.bp.low' }} />
            <span className="r">&lt; 90 / &lt; 60</span>
          </div>
          {age >= 65 && <p className="faint">{t('ref.olderNote')}</p>}
        </>
      ) : (
        <p className="muted">{t('ref.bpChildNote')}</p>
      )}
      <p className="faint" style={{ marginBottom: 0 }}>
        {t('common.referenceOnly')}
      </p>
      <ReferenceBasis kind="bp" />
      <SourceList ids={adult ? ['aha_bp', 'aap_bp'] : ['aap_bp']} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Generic single-value page (heart rate, weight, BMI, blood sugar)
// ---------------------------------------------------------------------------

interface Point {
  id: string;
  takenAt: string;
  v: number;
  c?: Classification;
  extraLabelKey?: string;
  /** Splits the chart into one line per group (e.g. fasting vs after meal). */
  group?: string;
  reading?: Reading;
}

interface Group {
  key: string;
  name: string;
  color: string;
}

export function SingleVitalPage({
  title,
  kind,
  icon,
  color,
  unit,
  dp = 0,
  points,
  bands,
  refLines,
  reference,
  filters,
  before,
  extraHeader,
  extraCell,
  groups,
  after,
  defaultRange = '30d',
}: {
  defaultRange?: RangeKey;
  after?: ReactNode;
  groups?: Group[];
  title: string;
  kind: VitalKind;
  icon: ReactNode;
  color: string;
  unit: string;
  dp?: number;
  points: Point[];
  bands?: Band[];
  refLines?: RefLine[];
  reference: ReactNode;
  filters?: ReactNode;
  before?: ReactNode;
  extraHeader?: string;
  extraCell?: (p: Point) => ReactNode;
}) {
  const { t, fmtNum, fmtRelative } = useI18n();
  const now = useNow(30000);
  const [range, setRange] = useState<RangeKey>(defaultRange);
  const list = inRange(points, range, now);
  const data: ChartRow[] = list.map((p) => ({ t: +new Date(p.takenAt), [groups && p.group ? p.group : 'v']: p.v, x: p.extraLabelKey }));
  const latest = points.at(-1);
  const prev = groups ? points.slice(0, -1).filter((p) => p.group === latest?.group).at(-1) : points.at(-2);
  const delta = latest && prev ? latest.v - prev.v : null;
  const vals = list.map((p) => p.v);
  const levelOf = (_v: number, row: ChartRow) => list.find((p) => +new Date(p.takenAt) === row.t)?.c?.level;

  return (
    <>
      <PageHead title={title} subtitle={unit} action={kind && <AddButton kind={kind} />} />
      {before}
      {!points.length ? (
        <NoReadings kind={kind} icon={icon} />
      ) : (
        <>
          <div className="grid grid-4">
            <Stat
              label={t('common.latest')}
              value={fmtNum(latest!.v, dp)}
              unit={unit}
              meta={
                <span className="row" style={{ gap: 6 }}>
                  {latest!.c && <LevelBadge c={latest!.c} />} {fmtRelative(latest!.takenAt)}
                </span>
              }
            />
            <Stat
              label={t('common.average')}
              value={vals.length ? fmtNum(avg(vals), dp) : '–'}
              unit={unit}
              meta={
                delta != null ? (
                  <span className={delta > 0 ? 'delta-up' : 'delta-down'}>
                    {delta > 0 ? '▲' : delta < 0 ? '▼' : '■'} {fmtNum(Math.abs(delta), dp)} {t('common.vsPrevious')}
                  </span>
                ) : undefined
              }
            />
            <Stat label={t('common.min')} value={vals.length ? fmtNum(Math.min(...vals), dp) : '–'} unit={unit} meta={t(`range.${range}` as TKey)} />
            <Stat label={t('common.max')} value={vals.length ? fmtNum(Math.max(...vals), dp) : '–'} unit={unit} meta={t(`range.${range}` as TKey)} />
          </div>
          <div className="card">
            <div className="card-head">
              <div className="row">
                <h2>{title}</h2>
                <LiveTag />
              </div>
              <div className="row">
                {filters}
                <RangeSelector value={range} onChange={setRange} />
              </div>
            </div>
            <TimeSeriesChart
              data={data}
              xDomain={xDomainFor(range, now, points.map((p) => +new Date(p.takenAt)))}
              bands={bands}
              refLines={refLines}
              tooltipExtraKey="x"
              series={
                groups
                  ? groups.filter((g) => list.some((p) => p.group === g.key)).map((g) => ({ key: g.key, name: g.name, color: g.color, unit, dp, levelOf }))
                  : [{ key: 'v', name: title, color, unit, dp, levelOf }]
              }
            />
          </div>
          {after}
          <div className="grid grid-wide">
            <ReadingsTable
              onEditKind={kind}
              headers={extraHeader ? [unit, extraHeader] : [unit]}
              rows={points.map((p) => ({
                id: p.id,
                takenAt: p.takenAt,
                cells: extraCell ? [fmtNum(p.v, dp), extraCell(p)] : [fmtNum(p.v, dp)],
                c: p.c,
                note: p.reading?.note,
                reading: p.reading,
              }))}
            />
            {reference}
          </div>
        </>
      )}
      {!points.length && after}
    </>
  );
}

export function HeartRatePage() {
  const { t } = useI18n();
  const m = useMetrics();
  const p = useChartPalette();
  const r = heartRateRange(m.profile.age);
  return (
    <SingleVitalPage
      title={t('nav.heartRate')}
      kind="heartRate"
      icon={<IconPulse size={26} />}
      color={p.hr}
      unit="bpm"
      points={m.hr.map((x) => ({ id: x.id, takenAt: x.takenAt, v: x.bpm, c: m.classifyHR(x.bpm), reading: x }))}
      bands={heartRateBands(m.profile.age)}
      reference={
        <div className="card">
          <div className="card-head">
            <h2>{t('common.yourReference')}</h2>
            <span className="pill">{t(r.groupKey as TKey)}</span>
          </div>
          <BandList bands={heartRateBands(m.profile.age)} unit="bpm" />
          {m.profile.age >= 16 && <p className="faint">{t('ref.hr.athletes')}</p>}
          <p className="faint" style={{ marginBottom: 0 }}>
            {t('common.referenceOnly')}
          </p>
          <ReferenceBasis kind="hr" />
          <SourceList ids={[r.sourceId]} />
        </div>
      }
    />
  );
}

export function PulsePage() {
  const { t } = useI18n();
  const m = useMetrics();
  const p = useChartPalette();
  const [site, setSite] = useState<PulseSite | 'all'>('all');
  const pts = m.pulse.filter((x) => site === 'all' || (x.site ?? 'other') === site);
  const irregular = m.pulse.filter((x) => x.rhythm === 'irregular').length;
  return (
    <SingleVitalPage
      title={t('nav.pulse')}
      kind="pulse"
      icon={<IconHeartPulse size={26} />}
      color={p.pulse}
      unit="bpm"
      points={pts.map((x) => ({
        id: x.id,
        takenAt: x.takenAt,
        v: x.bpm,
        c: m.classifyHR(x.bpm),
        extraLabelKey: x.rhythm ? `pulse.rhythm.${x.rhythm}` : undefined,
        reading: x,
      }))}
      bands={heartRateBands(m.profile.age)}
      filters={
        <select className="input" style={{ width: 'auto', padding: '6px 10px' }} aria-label={t('pulse.site')} value={site} onChange={(e) => setSite(e.target.value as PulseSite | 'all')}>
          <option value="all">{t('pulse.allSites')}</option>
          {PULSE_SITES.map((s) => (
            <option key={s} value={s}>
              {t(`pulse.site.${s}` as TKey)}
            </option>
          ))}
        </select>
      }
      before={
        irregular > 0 ? (
          <div className="notice warn" role="note">
            <IconAlert size={18} />
            <div>{t('pulse.irregularNote', { n: irregular })}</div>
          </div>
        ) : undefined
      }
      extraHeader={t('pulse.siteRhythm')}
      extraCell={(pt) => {
        const x = pt.reading as PulseReading | undefined;
        if (!x) return '–';
        const parts = [x.site ? t(`pulse.site.${x.site}` as TKey) : null, x.rhythm ? t(`pulse.rhythm.${x.rhythm}` as TKey) : null].filter(Boolean);
        return parts.length ? parts.join(' · ') : '–';
      }}
      reference={<PulseReferenceCard age={m.profile.age} />}
    />
  );
}

export function PulseReferenceCard({ age, title }: { age: number; title?: string }) {
  const { t } = useI18n();
  const { groupKey, sourceId } = heartRateRange(age);
  return (
    <div className="card">
      <div className="card-head">
        <h2>{title ?? t('common.yourReference')}</h2>
        <span className="pill">{t(groupKey as TKey)}</span>
      </div>
      <BandList bands={heartRateBands(age)} unit="bpm" />
      <p className="faint">{t('pulse.refNote')}</p>
      {age >= 16 && <p className="faint">{t('ref.hr.athletes')}</p>}
      <p className="faint" style={{ marginBottom: 0 }}>
        {t('common.referenceOnly')}
      </p>
      <ReferenceBasis kind="pulse" />
      <SourceList ids={[sourceId]} />
    </div>
  );
}

export function WeightPage() {
  const { t } = useI18n();
  const { settings } = useApp();
  const m = useMetrics();
  const p = useChartPalette();
  const hw = m.profile.heightCm ? healthyWeightRange(m.profile.heightCm, m.scheme) : null;
  const heightLabel = m.profile.heightCm ? formatHeight(m.profile.heightCm, settings.heightUnit) : '';
  const { fmtNum } = useI18n();
  return (
    <SingleVitalPage
      title={t('nav.weightBmi')}
      kind="weight"
      icon={<IconScale size={26} />}
      color={p.weight}
      unit={m.wLabel}
      dp={1}
      points={m.weight.map((x) => {
        const b = m.bmi.find((y) => y.id === x.id);
        return { id: x.id, takenAt: x.takenAt, v: m.showW(x.kg), c: b ? m.classifyBMI(b.bmi) : undefined, reading: x };
      })}
      refLines={
        hw
          ? [
              { y: m.showW(hw[0]), label: 'BMI 18.5', color: p.bmi },
              { y: m.showW(hw[1]), label: `BMI ${m.scheme === 'who' ? '25' : '23'}`, color: p.bmi },
            ]
          : undefined
      }
      after={<BmiSection />}
      extraHeader={m.profile.heightCm ? 'BMI' : undefined}
      extraCell={(pt) => {
        const b = m.bmi.find((y) => y.id === pt.id);
        return b ? fmtNum(b.bmi, 1) : '–';
      }}
      reference={
        <div className="card">
          <div className="card-head">
            <h2>{t('vital.healthyWeight')}</h2>
            {heightLabel && <span className="pill">{heightLabel}</span>}
          </div>
          {hw ? (
            <div className="big-value">
              {fmtNum(m.showW(hw[0]), 1)} – {fmtNum(m.showW(hw[1]), 1)}
              <small>{m.wLabel}</small>
            </div>
          ) : (
            <p className="muted">{m.scheme === 'child' ? t('ref.bmi.childNote') : t('weight.needHeight')}</p>
          )}
          {bmiBands(m.scheme).length > 0 && (
            <>
              <h3 style={{ margin: '14px 0 4px' }}>{t('vital.bmi')}</h3>
              <BandList bands={bmiBands(m.scheme)} unit="kg/m²" dp={1} minus={0.1} />
            </>
          )}
          {bmiNote(m.scheme) && <p className="muted">{t(bmiNote(m.scheme)!)}</p>}
          <p className="faint" style={{ marginBottom: 0 }}>
            {t('common.referenceOnly')}
          </p>
          <ReferenceBasis kind="bmi" />
          <SourceList ids={bmiSchemeSources(m.scheme)} />
        </div>
      }
    />
  );
}

const bmiNote = (s: string): TKey | null =>
  s === 'asian' ? 'ref.bmi.asianNote' : s === 'niceLower' ? 'ref.bmi.niceNote' : s === 'child' ? 'ref.bmi.childNote' : null;

export function formatHeight(cm: number, unit: 'cm' | 'ftin') {
  if (unit === 'cm') return `${round(cm, 1)} cm`;
  const { ft, inch } = cmToFtIn(cm);
  return `${ft}′ ${inch}″`;
}

/** BMI over time, calculated from every weight reading and the person's height. Shown inside the weight section. */
function BmiSection() {
  const { t, fmtNum, fmtRelative } = useI18n();
  const { settings, updateProfile } = useApp();
  const m = useMetrics();
  const p = useChartPalette();
  const now = useNow(30000);
  const [range, setRange] = useState<RangeKey>('90d');
  const [h, setH] = useState('');
  const bands = bmiBands(m.scheme);

  if (!m.profile.heightCm) {
    return (
      <div className="card">
        <div className="card-head">
          <h2>{t('vital.bmi')}</h2>
        </div>
        <p className="muted">{t('weight.needHeight')}</p>
        <form
          className="row"
          style={{ gap: 10, alignItems: 'flex-end' }}
          onSubmit={(e) => {
            e.preventDefault();
            if (Number(h) > 0) updateProfile({ heightCm: round(Number(h), 1) });
          }}
        >
          <HeightInput id="bmi-height" unit={settings.heightUnit} value={h} onChange={setH} />
          <button className="btn primary" type="submit" disabled={!(Number(h) > 0)}>
            {t('common.save')}
          </button>
        </form>
      </div>
    );
  }

  const list = inRange(m.bmi, range, now);
  const latest = m.bmi.at(-1);
  const data: ChartRow[] = list.map((x) => ({ t: +new Date(x.takenAt), v: x.bmi }));
  const levelOf = (v: number) => m.classifyBMI(v).level;
  return (
    <div className="card">
      <div className="card-head">
        <div className="row">
          <h2>{t('vital.bmi')}</h2>
          <LiveTag />
          {latest && (
            <span className="row" style={{ gap: 6 }}>
              <b>{fmtNum(latest.bmi, 1)}</b> <span className="faint">kg/m²</span> <LevelBadge c={m.classifyBMI(latest.bmi)} />
              <span className="faint">{fmtRelative(latest.takenAt)}</span>
            </span>
          )}
        </div>
        <RangeSelector value={range} onChange={setRange} />
      </div>
      <p className="faint" style={{ marginTop: 0 }}>
        {t('vital.bmiFromWeight', { height: formatHeight(m.profile.heightCm, settings.heightUnit) })}
      </p>
      <TimeSeriesChart
        data={data}
        xDomain={xDomainFor(range, now, m.bmi.map((x) => +new Date(x.takenAt)))}
        bands={bands.length ? bands : undefined}
        series={[{ key: 'v', name: t('vital.bmi'), color: p.bmi, unit: 'kg/m²', dp: 1, levelOf }]}
      />
    </div>
  );
}

export function BloodSugarPage() {
  const { t } = useI18n();
  const m = useMetrics();
  const p = useChartPalette();
  const [filter, setFilter] = useState<GlucoseContext | 'all'>('all');
  const bsColors: Record<GlucoseContext, string> = { fasting: p.bs, beforeMeal: p.bmi, afterMeal: p.weight, random: p.muted, bedtime: p.dia };
  const filtered = useMemo(() => (filter === 'all' ? m.bs : m.bs.filter((r) => r.context === filter)), [m.bs, filter]);
  const bandsFor = (c: GlucoseContext) => glucoseBands(c).map((b) => ({ ...b, from: m.showG(b.from), to: m.showG(b.to) }));
  const bands = filter === 'all' ? undefined : bandsFor(filter);
  const refLines: RefLine[] | undefined =
    filter === 'all'
      ? [
          { y: m.showG(70), label: `${round(m.showG(70), m.gDp)}`, color: '#3b82f6' },
          { y: m.showG(140), label: `${round(m.showG(140), m.gDp)}`, color: '#ca8a04' },
        ]
      : undefined;

  return (
    <SingleVitalPage
      title={t('nav.bloodSugar')}
      kind="bloodSugar"
      icon={<IconDrop size={26} />}
      color={p.bs}
      unit={m.gLabel}
      dp={m.gDp}
      points={filtered.map((r: BloodSugarReading) => ({
        id: r.id,
        takenAt: r.takenAt,
        v: m.showG(r.mgdl),
        c: m.classifyBS(r),
        extraLabelKey: `bs.${r.context}`,
        group: r.context,
        reading: r,
      }))}
      bands={bands}
      refLines={refLines}
      extraHeader={t('vital.context')}
      extraCell={(pt) => t(pt.extraLabelKey as TKey)}
      groups={GLUCOSE_CONTEXTS.map((c) => ({ key: c, name: t(`bs.${c}` as TKey), color: bsColors[c] }))}
      filters={
        <select className="input" style={{ width: 'auto', padding: '6px 10px' }} value={filter} onChange={(e) => setFilter(e.target.value as GlucoseContext | 'all')}>
          <option value="all">{t('common.all')}</option>
          {GLUCOSE_CONTEXTS.map((c) => (
            <option key={c} value={c}>
              {t(`bs.${c}` as TKey)}
            </option>
          ))}
        </select>
      }
      reference={
        <div className="card">
          <div className="card-head">
            <h2>{t('common.yourReference')}</h2>
            <span className="pill">ADA</span>
          </div>
          <h3 style={{ margin: '4px 0' }}>{t('ref.fastingOrPre')}</h3>
          <BandList bands={glucoseBands('fasting')} unit={m.gLabel} dp={m.gDp} factor={(v) => refGlucose(v, m.gUnit)} minus={m.gDp ? 0.1 : 1} />
          <h3 style={{ margin: '14px 0 4px' }}>{t('ref.afterOrRandom')}</h3>
          <BandList bands={glucoseBands('afterMeal')} unit={m.gLabel} dp={m.gDp} factor={(v) => refGlucose(v, m.gUnit)} minus={m.gDp ? 0.1 : 1} />
          <p className="faint">{t('ref.bs.note')}</p>
          <ReferenceBasis kind="bs" />
          <SourceList ids={['ada', 'who_dm']} />
        </div>
      }
    />
  );
}
