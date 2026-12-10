import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useI18n, type TKey } from '../i18n';
import { LEVEL_COLORS, type Band, type Level } from '../reference/ranges';
import { useChartPalette } from './theme';

export interface Series {
  key: string;
  name: string;
  color: string;
  unit?: string;
  dp?: number;
  /** Step line (for doses). */
  step?: boolean;
  /** Colour each point by its reference category. */
  levelOf?: (v: number, row: ChartRow) => Level | undefined;
  dashed?: boolean;
}

export type ChartRow = { t: number } & Record<string, number | string | undefined>;

export interface Marker {
  t: number;
  label: string;
  color: string;
}

export interface RefLine {
  y: number;
  label?: string;
  color: string;
}

interface Props {
  data: ChartRow[];
  series: Series[];
  bands?: Band[];
  refLines?: RefLine[];
  markers?: Marker[];
  xDomain?: [number, number];
  yDomain?: [number, number];
  size?: '' | 'sm' | 'xs' | 'xs-plus';
  syncId?: string;
  showLegend?: boolean;
  /** i18n key of an extra row shown in the tooltip, read from row[tooltipExtraKey]. */
  tooltipExtraKey?: string;
}

function niceDomain(data: ChartRow[], series: Series[], bands?: Band[]): [number, number] {
  const vals: number[] = [];
  for (const r of data) for (const s of series) if (typeof r[s.key] === 'number') vals.push(r[s.key] as number);
  if (!vals.length) return [0, 100];
  let lo = Math.min(...vals);
  let hi = Math.max(...vals);
  const normal = bands?.find((b) => b.level === 'normal');
  if (normal) {
    lo = Math.min(lo, normal.from);
    hi = Math.max(hi, normal.to);
  }
  const pad = Math.max((hi - lo) * 0.12, Math.abs(hi) * 0.02, 1);
  lo = Math.max(0, lo - pad);
  hi = hi + pad;
  const step = hi - lo > 50 ? 10 : hi - lo > 10 ? 5 : 1;
  return [Math.floor(lo / step) * step, Math.ceil(hi / step) * step];
}

/** Evenly spaced round ticks (1/2/5 × 10^n) covering the domain, at most ~6. */
function niceTicks([lo, hi]: [number, number]): number[] | undefined {
  const span = hi - lo;
  if (!(span > 0)) return undefined;
  const raw = span / 5;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(Math.round(v * 1000) / 1000);
  return out;
}

export function useTimeTick() {
  const { lang } = useI18n();
  return (span: number) => (v: number) => {
    const d = new Date(v);
    if (span <= 2 * 86400000) return new Intl.DateTimeFormat(lang.locale, { hour: '2-digit', minute: '2-digit' }).format(d);
    if (span <= 370 * 86400000) return new Intl.DateTimeFormat(lang.locale, { day: 'numeric', month: 'short' }).format(d);
    return new Intl.DateTimeFormat(lang.locale, { month: 'short', year: '2-digit' }).format(d);
  };
}

function ChartTooltip({
  active,
  payload,
  series,
  extraKey,
}: {
  active?: boolean;
  payload?: { payload: ChartRow }[];
  series: Series[];
  extraKey?: string;
}) {
  const { fmtDateTime, fmtNum, t } = useI18n();
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  const shown = series.filter((s) => typeof row[s.key] === 'number');
  if (!shown.length) return null;
  return (
    <div className="chart-tooltip">
      <div className="tt-time">{fmtDateTime(new Date(row.t))}</div>
      {shown.map((s) => {
        const v = row[s.key] as number;
        const lvl = s.levelOf?.(v, row);
        return (
          <div className="tt-row" key={s.key}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <i style={{ width: 10, height: 3, background: s.color, borderRadius: 2, display: 'inline-block' }} />
              {s.name}
            </span>
            <b>
              {fmtNum(v, s.dp ?? 0)} {s.unit}
              {lvl && (
                <span
                  style={{ width: 8, height: 8, borderRadius: 4, background: LEVEL_COLORS[lvl], display: 'inline-block', marginInlineStart: 6 }}
                />
              )}
            </b>
          </div>
        );
      })}
      {extraKey && row[extraKey] && <div className="faint" style={{ marginTop: 4 }}>{t(row[extraKey] as TKey)}</div>}
    </div>
  );
}

/** Time-series chart with reference bands, threshold lines and event markers. Single y-axis by design. */
export function TimeSeriesChart({
  data,
  series,
  bands,
  refLines,
  markers,
  xDomain,
  yDomain,
  size = '',
  syncId,
  showLegend = true,
  tooltipExtraKey,
}: Props) {
  const p = useChartPalette();
  const tick = useTimeTick();
  const { t } = useI18n();
  const xs = data.map((d) => d.t);
  const dom: [number, number] = xDomain ?? (xs.length ? [Math.min(...xs), Math.max(...xs)] : [Date.now() - 7 * 86400000, Date.now()]);
  if (dom[0] === dom[1]) {
    dom[0] -= 86400000;
    dom[1] += 86400000;
  }
  const yd = yDomain ?? niceDomain(data, series, bands);
  const yTicks = niceTicks(yd);
  const compact = size === 'xs';

  return (
    <div>
      {showLegend && !compact && (series.length > 1 || bands?.length) ? (
        <div className="legend" style={{ marginBottom: 8 }}>
          {series.map((s) => (
            <span key={s.key}>
              <i style={{ background: s.color }} />
              {s.name}
            </span>
          ))}
          {bands?.some((b) => b.level === 'normal') && (
            <span>
              <i className="box" style={{ background: LEVEL_COLORS.normal }} />
              {t('ref.bp.normal')}
            </span>
          )}
        </div>
      ) : null}
      <div className={`chart-box ${size}`}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} syncId={syncId} margin={compact ? { top: 4, right: 2, bottom: 0, left: 2 } : { top: 8, right: 16, bottom: 0, left: -8 }}>
            {!compact && <CartesianGrid stroke={p.grid} vertical={false} />}
            <XAxis
              dataKey="t"
              type="number"
              scale="time"
              domain={dom}
              hide={compact}
              tickFormatter={tick(dom[1] - dom[0])}
              stroke={p.axis}
              tickLine={false}
              axisLine={{ stroke: p.grid }}
              minTickGap={28}
              allowDataOverflow
            />
            <YAxis domain={yd} ticks={yTicks} hide={compact} stroke={p.axis} tickLine={false} axisLine={false} width={48} allowDataOverflow />
            {bands?.map((b) => (
              <ReferenceArea
                key={b.labelKey + b.from}
                y1={Math.max(b.from, yd[0])}
                y2={Math.min(b.to, yd[1])}
                fill={LEVEL_COLORS[b.level]}
                fillOpacity={b.level === 'normal' ? 0.1 : 0.045}
                stroke="none"
                ifOverflow="hidden"
              />
            ))}
            {refLines?.map((r) => (
              <ReferenceLine
                key={`${r.y}-${r.label}`}
                y={r.y}
                stroke={r.color}
                strokeOpacity={0.7}
                ifOverflow="hidden"
                label={compact || !r.label ? undefined : { value: r.label, position: 'insideTopRight', fill: p.muted, fontSize: 10 }}
              />
            ))}
            {markers?.map((m) => (
              <ReferenceLine
                key={`m-${m.t}`}
                x={m.t}
                stroke={m.color}
                strokeWidth={1.5}
                ifOverflow="hidden"
                label={compact ? undefined : { value: m.label, position: 'insideTopLeft', fill: p.text, fontSize: 11, fontWeight: 600 }}
              />
            ))}
            {!compact && (
              <Tooltip
                content={<ChartTooltip series={series} extraKey={tooltipExtraKey} />}
                cursor={{ stroke: p.axis, strokeDasharray: '3 3' }}
              />
            )}
            {series.map((s) => (
              <Line
                key={s.key}
                dataKey={s.key}
                name={s.name}
                type={s.step ? 'stepAfter' : 'monotone'}
                stroke={s.color}
                strokeWidth={compact ? 2 : 2.25}
                strokeDasharray={s.dashed ? '5 4' : undefined}
                connectNulls
                isAnimationActive
                animationDuration={500}
                dot={
                  compact || s.step
                    ? false
                    : (props: { cx?: number; cy?: number; value?: number; payload?: ChartRow; index?: number }) => {
                        const { cx, cy, value, payload, index } = props;
                        if (cx == null || cy == null || value == null) return <g key={`${s.key}-${index}`} />;
                        const lvl = s.levelOf?.(value, payload!);
                        return (
                          <circle
                            key={`${s.key}-${index}`}
                            cx={cx}
                            cy={cy}
                            r={4.5}
                            fill={lvl ? LEVEL_COLORS[lvl] : s.color}
                            stroke={p.surface}
                            strokeWidth={2}
                          />
                        );
                      }
                }
                activeDot={{ r: 6, stroke: p.surface, strokeWidth: 2 }}
              />
            ))}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/** Tiny sparkline for dashboard cards. */
export function Sparkline({ values, color }: { values: { t: number; v: number }[]; color: string }) {
  if (values.length < 2) return <div className="chart-box xs" />;
  const id = `sg-${color.replace('#', '')}`;
  return (
    <div className="chart-box xs">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={values} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.3} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <XAxis dataKey="t" type="number" domain={['dataMin', 'dataMax']} hide />
          <YAxis domain={['dataMin - 2', 'dataMax + 2']} hide />
          <Area dataKey="v" type="monotone" stroke={color} strokeWidth={2} fill={`url(#${id})`} isAnimationActive animationDuration={500} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export interface AdherenceBar {
  label: string;
  taken: number;
  missed: number;
  unrecorded: number;
}

/** Stacked bars: taken / not taken / not recorded per day. */
export function AdherenceChart({ data }: { data: AdherenceBar[] }) {
  const p = useChartPalette();
  const { t } = useI18n();
  return (
    <div>
      <div className="legend" style={{ marginBottom: 8 }}>
        <span>
          <i className="box" style={{ background: p.taken, opacity: 1 }} />
          {t('med.taken')}
        </span>
        <span>
          <i className="box" style={{ background: p.missed, opacity: 1 }} />
          {t('med.missed')}
        </span>
        <span>
          <i className="box" style={{ background: p.unrecorded, opacity: 1 }} />
          {t('med.unrecorded')}
        </span>
      </div>
      <div className="chart-box sm">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: -20 }} barCategoryGap={2}>
            <CartesianGrid stroke={p.grid} vertical={false} />
            <XAxis dataKey="label" stroke={p.axis} tickLine={false} axisLine={{ stroke: p.grid }} minTickGap={16} />
            <YAxis allowDecimals={false} stroke={p.axis} tickLine={false} axisLine={false} />
            <Tooltip
              cursor={{ fill: p.grid, opacity: 0.5 }}
              contentStyle={{ background: p.surface, border: `1px solid ${p.grid}`, borderRadius: 10, color: p.text }}
              labelStyle={{ color: p.muted }}
            />
            <Bar dataKey="taken" name={t('med.taken')} stackId="a" fill={p.taken} stroke={p.surface} strokeWidth={1} />
            <Bar dataKey="missed" name={t('med.missed')} stackId="a" fill={p.missed} stroke={p.surface} strokeWidth={1} />
            <Bar dataKey="unrecorded" name={t('med.unrecorded')} stackId="a" fill={p.unrecorded} stroke={p.surface} strokeWidth={1} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
