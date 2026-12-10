import { useMemo, useRef, useState } from 'react';
import { useApp, useUser } from '../store/AppContext';
import type { GlucoseContext, Medication } from '../store/types';
import { sortedRegimens, dailyDose } from '../store/medication';
import { useI18n, type TKey } from '../i18n';
import { METRICS, buildReport, isLabMetric, labMetricTest, labMetricUnit, type BaseMetric, metricSeries, metricUnit, type DrugMetricReport, type MetricKey, type MetricOptions, type Period } from '../analysis/report';
import { mean } from '../analysis/stats';
import { downloadFile, fromLocalInput, localDateKey, toLocalInput } from '../utils';
import { TimeSeriesChart, type ChartRow, type Marker } from './Charts';
import { useChartPalette, type ChartPalette } from './theme';
import { PageHead } from './VitalPages';
import { GLUCOSE_CONTEXTS } from './ReadingModal';
import { unitLabel } from './Medications';
import { EmptyState, Segmented } from './UI';
import { LAB_BY_ID, labDp, labName } from '../reference/labs';
import type { LabReading } from '../store/types';
import { IconAlert, IconDownload, IconPulse } from './Icons';

export const METRIC_LABEL: Record<BaseMetric, TKey> = {
  sys: 'vital.systolic',
  dia: 'vital.diastolic',
  hr: 'vital.heartRate',
  pulse: 'vital.pulseRate',
  bs: 'vital.bloodSugar',
  weight: 'vital.weight',
  bmi: 'vital.bmi',
  spo2: 'vital.spo2',
  temp: 'vital.temperature',
  chol: 'lab.total',
  ldl: 'lab.ldl',
  hdl: 'lab.hdl',
  tg: 'lab.tg',
  a1c: 'vital.hba1c',
  mood: 'vital.mood',
};

const metricColor = (k: MetricKey, p: ChartPalette) => (isLabMetric(k) ? p.lab : baseColor(k as BaseMetric, p));
const baseColor = (k: BaseMetric, p: ChartPalette) => ({
    sys: p.sys,
    dia: p.dia,
    hr: p.hr,
    pulse: p.pulse,
    spo2: p.spo2,
    temp: p.temp,
    bs: p.bs,
    weight: p.weight,
    bmi: p.bmi,
    chol: p.lipid,
    ldl: p.lipid,
    hdl: p.lipid,
    tg: p.lipid,
    a1c: p.a1c,
    mood: p.mood,
  })[k];

/** Label of any metric, lab tests included. */
function useMetricLabel() {
  const { t, lang } = useI18n();
  return (k: MetricKey) => {
    const test = labMetricTest(k);
    return test ? labName(test, lang.code) : t(METRIC_LABEL[k as BaseMetric]);
  };
}

const metricDp = (k: MetricKey, mgdl: boolean, opts: MetricOptions) => {
  const test = labMetricTest(k);
  if (test) return test.titer ? 0 : labDp(test, labMetricUnit(k, opts));
  return ['sys', 'dia', 'hr', 'pulse', 'spo2', 'mood'].includes(k) ? 0 : ['tg', 'chol', 'ldl', 'hdl'].includes(k) && mgdl ? 0 : ['tg', 'chol', 'ldl', 'hdl'].includes(k) ? 2 : 1;
};

type Window = '30d' | '90d' | '1y' | 'all' | 'custom';

function Disclaimer() {
  const { t } = useI18n();
  return (
    <div className="notice warn" role="note">
      <IconAlert size={18} />
      <div>
        <b>{t('an.disclaimerTitle')}</b>
        <div>{t('an.disclaimer')}</div>
      </div>
    </div>
  );
}

function Chip({ on, color, children, onClick }: { on: boolean; color?: string; children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      className={`chip ${on ? 'on' : ''}`}
      onClick={onClick}
      aria-pressed={on}
      style={on && color ? { borderColor: color, background: `color-mix(in srgb, ${color} 14%, transparent)` } : undefined}
    >
      {color && <span className="med-dot" style={{ background: color }} />}
      {children}
    </button>
  );
}

export function AnalysisPage() {
  const { t, fmtDate } = useI18n();
  const user = useUser();
  const { settings } = useApp();
  const p = useChartPalette();
  const [metrics, setMetrics] = useState<MetricKey[]>(['sys', 'dia']);
  const [medIds, setMedIds] = useState<string[]>(() => user.medications.slice(0, 1).map((m) => m.id));
  const [bsContext, setBsContext] = useState<GlucoseContext | 'all'>('fasting');
  const [win, setWin] = useState<Window>('90d');
  const [customFrom, setCustomFrom] = useState(toLocalInput(new Date(Date.now() - 90 * 86400000)));
  const [customTo, setCustomTo] = useState(toLocalInput(new Date()));
  const [view, setView] = useState<'combined' | 'panels'>('panels');
  const [washout, setWashout] = useState(0);
  const [showReport, setShowReport] = useState(false);

  const opts: MetricOptions = { bsContext, weightUnit: settings.weightUnit, glucoseUnit: settings.glucoseUnit, tempUnit: settings.tempUnit, labUnits: settings.labUnits };
  const label = useMetricLabel();
  const labKeys = useMemo(
    () => [...new Set(user.readings.filter((r) => r.kind === 'lab' && r.value != null && LAB_BY_ID[r.test] && !LAB_BY_ID[r.test].qual).map((r) => `lab:${(r as LabReading).test}` as MetricKey))],
    [user.readings],
  );
  const now = Date.now();
  const allTimes = user.readings.map((r) => +new Date(r.takenAt)).concat(user.medications.flatMap((m) => m.regimens.map((r) => +new Date(r.effectiveFrom))));
  const from =
    win === 'custom'
      ? +new Date(fromLocalInput(customFrom))
      : win === 'all'
        ? allTimes.length
          ? Math.min(...allTimes)
          : now - 30 * 86400000
        : now - { '30d': 30, '90d': 90, '1y': 365 }[win] * 86400000;
  const to = win === 'custom' ? +new Date(fromLocalInput(customTo)) : now;
  const xd: [number, number] = [from, to];

  const meds = user.medications.filter((m) => medIds.includes(m.id));
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const markers: Marker[] = meds.flatMap((m) =>
    sortedRegimens(m).map((r, i) => ({
      t: +new Date(r.effectiveFrom),
      label: `${m.name} ${i === 0 ? '' : '→ '}${r.dose} ${r.unit} ${r.frequency}`,
      color: m.color,
    })),
  );
  meds.forEach((m) => m.stoppedAt && markers.push({ t: +new Date(m.stoppedAt), label: `${m.name} ${t('med.stopped')}`, color: m.color }));

  const series = useMemo(
    () => Object.fromEntries(metrics.map((k) => [k, metricSeries(user, k, opts).filter((pt) => pt.t >= from && pt.t <= to)])) as Record<MetricKey, { t: number; v: number }[]>,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user, metrics, bsContext, settings.weightUnit, settings.glucoseUnit, settings.tempUnit, from, to],
  );

  const doseRows = (m: Medication): ChartRow[] => {
    const regs = sortedRegimens(m);
    const rows: ChartRow[] = [];
    const first = +new Date(regs[0].effectiveFrom);
    if (first > from) rows.push({ t: from, dose: 0 });
    for (const r of regs) rows.push({ t: +new Date(r.effectiveFrom), dose: dailyDose(r) });
    if (m.stoppedAt) rows.push({ t: +new Date(m.stoppedAt), dose: 0 });
    rows.push({ t: to, dose: rows.at(-1)!.dose });
    return rows;
  };

  const combinedData: ChartRow[] = useMemo(() => {
    // One row per timestamp so readings taken together (e.g. systolic + diastolic) share a row.
    const byT = new Map<number, ChartRow>();
    for (const k of metrics) {
      const s = series[k];
      if (!s.length) continue;
      const base = mean(s.slice(0, Math.min(3, s.length)).map((x) => x.v));
      for (const pt of s) {
        const row: ChartRow = byT.get(pt.t) ?? { t: pt.t };
        row[k] = ((pt.v - base) / base) * 100;
        byT.set(pt.t, row);
      }
    }
    return [...byT.values()].sort((a, b) => a.t - b.t);
  }, [series, metrics]);

  const report = useMemo(
    () => (showReport ? buildReport(user, medIds, metrics, { ...opts, from, to, washoutDays: washout }) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [showReport, user, medIds, metrics, bsContext, from, to, washout, settings.weightUnit, settings.glucoseUnit],
  );

  const hasData = metrics.some((k) => series[k]?.length);

  return (
    <>
      <PageHead title={t('an.title')} subtitle={t('an.subtitle')} />
      <Disclaimer />

      <div className="card no-print">
        <div className="card-head">
          <h2>{t('an.choose')}</h2>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="field">
            <span className="field-label">{t('an.measurements')}</span>
            <div className="row" style={{ gap: 8 }}>
              {[...METRICS.filter((k) => metrics.includes(k) || ['sys', 'dia', 'hr', 'pulse', 'bs', 'weight', 'bmi'].includes(k) || metricSeries(user, k, opts).length > 0), ...labKeys].map((k) => (
                <Chip key={k} on={metrics.includes(k)} color={metricColor(k, p)} onClick={() => setMetrics((l) => toggle(l, k))}>
                  {label(k)}
                </Chip>
              ))}
            </div>
            {metrics.includes('bs') && (
              <div className="row" style={{ gap: 8, marginTop: 4 }}>
                <span className="faint">{t('vital.bloodSugar')}:</span>
                <select className="input" style={{ width: 'auto', padding: '6px 10px' }} value={bsContext} onChange={(e) => setBsContext(e.target.value as GlucoseContext | 'all')}>
                  <option value="all">{t('common.all')}</option>
                  {GLUCOSE_CONTEXTS.map((c) => (
                    <option key={c} value={c}>
                      {t(`bs.${c}` as TKey)}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
          <div className="field">
            <span className="field-label">{t('an.drugs')}</span>
            {user.medications.length ? (
              <div className="row" style={{ gap: 8 }}>
                {user.medications.map((m) => (
                  <Chip key={m.id} on={medIds.includes(m.id)} color={m.color} onClick={() => setMedIds((l) => toggle(l, m.id))}>
                    {m.name}
                  </Chip>
                ))}
              </div>
            ) : (
              <span className="faint">{t('med.empty')}</span>
            )}
          </div>
          <div className="row" style={{ gap: 16, alignItems: 'flex-end' }}>
            <div className="field">
              <span className="field-label">{t('an.period')}</span>
              <Segmented<Window>
                value={win}
                onChange={setWin}
                options={[
                  { value: '30d', label: t('range.30d') },
                  { value: '90d', label: t('range.90d') },
                  { value: '1y', label: t('range.1y') },
                  { value: 'all', label: t('range.all') },
                  { value: 'custom', label: t('an.custom') },
                ]}
              />
            </div>
            {win === 'custom' && (
              <>
                <input className="input" style={{ width: 'auto' }} type="datetime-local" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} aria-label="from" />
                <input className="input" style={{ width: 'auto' }} type="datetime-local" value={customTo} onChange={(e) => setCustomTo(e.target.value)} aria-label="to" />
              </>
            )}
            <div className="field">
              <span className="field-label">{t('an.view')}</span>
              <Segmented<'combined' | 'panels'>
                value={view}
                onChange={setView}
                options={[
                  { value: 'panels', label: t('an.panels') },
                  { value: 'combined', label: t('an.combined') },
                ]}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="card no-print">
        <div className="card-head">
          <h2>{t('an.chartTitle')}</h2>
          <span className="faint">
            {fmtDate(new Date(from))} – {fmtDate(new Date(to))}
          </span>
        </div>
        {!hasData && !meds.length ? (
          <EmptyState icon={<IconPulse size={26} />} title={t('common.noData')} hint={t('an.pickSomething')} />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {view === 'combined' ? (
              <div>
                <h3 style={{ marginBottom: 4 }}>{t('an.combinedTitle')}</h3>
                <p className="faint" style={{ margin: '0 0 8px' }}>
                  {t('an.combinedHint')}
                </p>
                <TimeSeriesChart
                  data={combinedData}
                  xDomain={xd}
                  syncId="analysis"
                  markers={markers}
                  refLines={[{ y: 0, color: p.axis }]}
                  series={metrics.map((k) => ({ key: k, name: label(k), color: metricColor(k, p), unit: '%', dp: 1 }))}
                />
              </div>
            ) : (
              metrics.map((k) => (
                <div key={k}>
                  <h3 style={{ marginBottom: 6 }}>
                    {label(k)} <span className="faint">({metricUnit(k, opts)})</span>
                  </h3>
                  {series[k].length ? (
                    <TimeSeriesChart
                      size="sm"
                      showLegend={false}
                      data={series[k].map((pt) => ({ t: pt.t, v: pt.v }))}
                      xDomain={xd}
                      syncId="analysis"
                      markers={markers}
                      series={[{ key: 'v', name: label(k), color: metricColor(k, p), unit: metricUnit(k, opts), dp: metricDp(k, settings.glucoseUnit === 'mgdl', opts) }]}
                    />
                  ) : (
                    <p className="faint">{t('common.noData')}</p>
                  )}
                </div>
              ))
            )}
            {meds.map((m) => (
              <div key={m.id}>
                <h3 style={{ marginBottom: 6 }}>
                  {m.name} · {t('med.dailyDose')} <span className="faint">({unitLabel(sortedRegimens(m).at(-1)!.unit, t)})</span>
                </h3>
                <TimeSeriesChart
                  size="xs-plus"
                  showLegend={false}
                  data={doseRows(m)}
                  xDomain={xd}
                  syncId="analysis"
                  markers={markers.filter((mk) => mk.color === m.color)}
                  series={[{ key: 'dose', name: t('med.dailyDose'), color: m.color, unit: sortedRegimens(m).at(-1)!.unit, dp: 2, step: true }]}
                />
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card no-print">
        <div className="card-head">
          <div>
            <h2>{t('an.reportTitle')}</h2>
            <div className="card-sub">{t('an.reportIntro')}</div>
          </div>
        </div>
        <div className="row" style={{ gap: 12, alignItems: 'flex-end' }}>
          <div className="field" style={{ maxWidth: 260 }}>
            <label htmlFor="an-wash">{t('an.washout')}</label>
            <div className="input-unit">
              <input id="an-wash" className="input" type="number" min={0} max={60} value={washout} onChange={(e) => setWashout(Math.max(0, Number(e.target.value) || 0))} />
              <span>{t('an.days')}</span>
            </div>
          </div>
          <button className="btn primary" disabled={!metrics.length || !medIds.length} onClick={() => setShowReport(true)}>
            {t('an.generate')}
          </button>
        </div>
        <p className="faint" style={{ marginBottom: 0 }}>
          {t('an.washoutHint')}
        </p>
      </div>

      {showReport && report.length > 0 && (
        <StatisticalReport report={report} from={from} to={to} washout={washout} opts={opts} onClose={() => setShowReport(false)} />
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

const fmtP = (p: number) => (isNaN(p) ? '–' : p < 0.001 ? '< 0.001' : p.toFixed(3));
/** "p = 0.012" or "p < 0.001". */
const pEq = (p: number) => (p < 0.001 ? 'p < 0.001' : `p = ${fmtP(p)}`);

function StatisticalReport({
  report,
  from,
  to,
  washout,
  opts,
  onClose,
}: {
  report: DrugMetricReport[];
  from: number;
  to: number;
  washout: number;
  opts: MetricOptions;
  onClose: () => void;
}) {
  const { t, fmtDate, fmtDateTime, fmtNum } = useI18n();
  const label = useMetricLabel();
  const user = useUser();
  const ref = useRef<HTMLDivElement>(null);
  const generated = new Date();
  // Avoid showing "-0" after rounding.
  const num = (v: number, dp: number) => fmtNum(Math.abs(v) < 0.5 * Math.pow(10, -dp) ? 0 : v, dp);
  const others = (m: Medication) => {
    const list = user.medications
      .filter((o) => o.id !== m.id)
      .flatMap((o) => [
        ...o.regimens.map((r) => ({ name: o.name, t: +new Date(r.effectiveFrom) })),
        ...(o.stoppedAt ? [{ name: o.name, t: +new Date(o.stoppedAt) }] : []),
      ])
      .filter((x) => x.t >= from && x.t <= to)
      .sort((a, b) => a.t - b.t);
    return list.map((x) => `${x.name} (${fmtDate(new Date(x.t))})`).join(', ');
  };

  const periodLabel = (pd: Period, m: Medication) =>
    pd.kind === 'before'
      ? t('an.beforeDrug', { drug: m.name })
      : pd.kind === 'after'
        ? t('an.afterStop', { drug: m.name })
        : `${fmtNum(pd.regimen!.dose, 2)} ${unitLabel(pd.regimen!.unit, t)} ${pd.regimen!.frequency}`;

  const verdict = (p: number | undefined) =>
    p == null || isNaN(p) ? t('an.notEnough') : p < 0.05 ? t('an.significant') : t('an.notSignificant');

  const download = () => {
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>MedAnalytics statistical report</title>
<style>body{font-family:system-ui,sans-serif;color:#0f172a;max-width:960px;margin:24px auto;padding:0 16px;line-height:1.45}
table{border-collapse:collapse;width:100%;margin:8px 0 16px;font-size:13px}th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left}
th{background:#f1f5f9}.notice{border:2px solid #d97706;background:#fffbeb;padding:12px;border-radius:8px}.no-export{display:none}
.badge{font-weight:600}h1{font-size:22px}h2{font-size:17px;margin-top:24px}h3{font-size:14px}footer{margin-top:32px;text-align:center;color:#64748b;font-size:12px}</style>
</head><body>${ref.current?.innerHTML ?? ''}<footer>MedAnalytics · by Sanila.N.K.</footer></body></html>`;
    downloadFile(`medanalytics-statistical-report-${user.profile.username}-${localDateKey(generated)}.html`, html, 'text/html');
  };

  return (
    <div className="card report">
      <div className="row no-print no-export" style={{ justifyContent: 'flex-end', gap: 8, marginBottom: 12 }}>
        <button className="btn sm" onClick={() => window.print()}>
          {t('an.print')}
        </button>
        <button className="btn sm" onClick={download}>
          <IconDownload size={14} /> {t('an.download')}
        </button>
        <button className="btn sm ghost" onClick={onClose}>
          {t('common.close')}
        </button>
      </div>
      <div ref={ref}>
        <div className="notice warn" role="note" style={{ marginBottom: 16 }}>
          <IconAlert size={18} />
          <div>
            <b>{t('an.disclaimerTitle')}</b>
            <div>{t('an.disclaimer')}</div>
          </div>
        </div>
        <h1 style={{ fontSize: '1.35rem' }}>{t('an.reportTitle')}</h1>
        <table className="table" style={{ marginTop: 10 }}>
          <tbody>
            <tr>
              <th>{t('onboarding.username')}</th>
              <td>
                {user.profile.username} · {t('dash.years', { n: user.profile.age })} · {t(`eth.${user.profile.ethnicity}` as TKey)}
              </td>
            </tr>
            <tr>
              <th>{t('an.period')}</th>
              <td>
                {fmtDate(new Date(from))} – {fmtDate(new Date(to))}
              </td>
            </tr>
            <tr>
              <th>{t('an.washout')}</th>
              <td>
                {washout} {t('an.days')}
              </td>
            </tr>
            <tr>
              <th>{t('an.generated')}</th>
              <td>{fmtDateTime(generated)}</td>
            </tr>
            <tr>
              <th>{t('an.methods')}</th>
              <td>{t('an.methodsText')}</td>
            </tr>
          </tbody>
        </table>

        {report.map((r) => {
          const unit = metricUnit(r.metric, opts);
          const dp = r.metric === 'sys' || r.metric === 'dia' || r.metric === 'hr' || r.metric === 'pulse' ? 1 : 2;
          return (
            <section key={r.medication.id + r.metric} style={{ marginTop: 22 }}>
              <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="med-dot" style={{ background: r.medication.color, width: 10, height: 10, borderRadius: 5, display: 'inline-block' }} />
                {r.medication.name} × {label(r.metric)}
                {r.metric === 'bs' && opts.bsContext !== 'all' && <span className="faint"> ({t(`bs.${opts.bsContext}` as TKey)})</span>}
              </h2>
              <h3 style={{ margin: '10px 0 4px' }}>{t('an.descriptive')}</h3>
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>{t('an.periodCol')}</th>
                      <th>{t('an.dates')}</th>
                      <th>n</th>
                      <th>
                        {t('common.average')} ± SD ({unit})
                      </th>
                      <th>{t('an.median')}</th>
                      <th>
                        {t('common.min')}–{t('common.max')}
                      </th>
                      <th>{t('med.adherence')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.periods.map((pd, i) => (
                      <tr key={i}>
                        <td>
                          <b>{periodLabel(pd, r.medication)}</b>
                        </td>
                        <td className="nowrap">
                          {fmtDate(new Date(pd.start))} – {fmtDate(new Date(pd.end))}
                        </td>
                        <td className="num">{pd.summary?.n ?? 0}</td>
                        <td className="num nowrap">
                          {pd.summary ? `${fmtNum(pd.summary.mean, dp)}${isNaN(pd.summary.sd) ? '' : ` ± ${fmtNum(pd.summary.sd, dp)}`}` : '–'}
                        </td>
                        <td className="num">{pd.summary ? fmtNum(pd.summary.median, dp) : '–'}</td>
                        <td className="num nowrap">{pd.summary ? `${fmtNum(pd.summary.min, dp)}–${fmtNum(pd.summary.max, dp)}` : '–'}</td>
                        <td className="num">{pd.adherencePct != null ? `${pd.adherencePct}%` : '–'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <h3 style={{ margin: '10px 0 4px' }}>{t('an.comparisons')}</h3>
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>{t('an.change')}</th>
                      <th>
                        {t('an.diff')} ({unit})
                      </th>
                      <th>95% CI</th>
                      <th>p</th>
                      <th>Cohen&apos;s d</th>
                      <th>{t('an.result')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.comparisons.map((c, i) => (
                      <tr key={i}>
                        <td>
                          {periodLabel(r.periods[c.from], r.medication)} → {periodLabel(r.periods[c.to], r.medication)}
                        </td>
                        <td className="num">{c.cmp ? `${c.cmp.diff > 0 ? '+' : ''}${num(c.cmp.diff, dp)}` : '–'}</td>
                        <td className="num nowrap">{c.cmp ? `${num(c.cmp.ciLow, dp)} … ${num(c.cmp.ciHigh, dp)}` : '–'}</td>
                        <td className="num">{c.cmp ? fmtP(c.cmp.p) : '–'}</td>
                        <td className="num">{c.cmp ? num(c.cmp.cohensD, 2) : '–'}</td>
                        <td>
                          <span className="badge" style={{ color: c.cmp && c.cmp.p < 0.05 ? 'var(--primary)' : 'var(--text-2)' }}>
                            {verdict(c.cmp?.p)}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {!r.comparisons.length && (
                      <tr>
                        <td colSpan={6} className="faint">
                          {t('an.noComparison')}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <p style={{ margin: '6px 0 0' }}>
                <b>{t('an.doseResponse')}:</b>{' '}
                {r.doseCorrelation
                  ? `Pearson r = ${num(r.doseCorrelation.r, 2)}, ${pEq(r.doseCorrelation.p)}, n = ${r.doseCorrelation.n} · ${verdict(r.doseCorrelation.p)}`
                  : t('an.notEnough')}
              </p>
              {others(r.medication) && (
                <p className="faint" style={{ margin: '6px 0 0' }}>
                  ⚠ {t('an.confounders', { list: others(r.medication) })}
                </p>
              )}
            </section>
          );
        })}

        <h2 style={{ marginTop: 24 }}>{t('an.limitations')}</h2>
        <ul className="muted" style={{ paddingInlineStart: 20 }}>
          <li>{t('an.lim1')}</li>
          <li>{t('an.lim2')}</li>
          <li>{t('an.lim3')}</li>
          <li>{t('an.lim4')}</li>
        </ul>
        <div className="notice warn" role="note" style={{ marginTop: 12 }}>
          <IconAlert size={18} />
          <div>{t('an.disclaimer')}</div>
        </div>
      </div>
    </div>
  );
}
