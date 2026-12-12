import { useMemo, useState } from 'react';
import { useUser } from '../store/AppContext';
import { useI18n, type TKey } from '../i18n';
import type { Classification } from '../reference/ranges';
import { slotsForDayAll } from '../store/medication';
import { addDays, localDateKey, startOfDay } from '../utils';
import { useMetrics } from './metrics';
import { PageHead } from './VitalPages';
import { DotLegend, Segmented, TrafficDot, trafficOf, worstTraffic, type Traffic } from './UI';
import { MOOD_FACES } from './ReadingModal';

export type MeasureId = 'bloodPressure' | 'heartRate' | 'pulse' | 'bloodSugar' | 'weight' | 'spo2' | 'temperature' | 'mood' | 'meds';

export interface Point {
  at: Date;
  /** Main number (systolic for BP). */
  v: number;
  /** Second number (diastolic for BP). */
  v2?: number;
  c?: Classification;
}

export interface Measure {
  id: MeasureId;
  key: TKey;
  points: Point[];
  /** Formats one value, or an average of values. */
  fmt: (v: number, v2?: number) => string;
}

/** Mood 4–5 counts as green, 3 as amber and 1–2 as red. */
export const moodClass = (m: number): Classification => ({ level: m >= 4 ? 'normal' : m === 3 ? 'elevated' : 'high', labelKey: `mood.${m}` });

/** Every measurement as dated points in the person's units, with reference categories. */
export function useMeasures(): Measure[] {
  const m = useMetrics();
  const { fmtNum } = useI18n();
  return useMemo(() => {
    const d = (s: string) => new Date(s);
    const bmiById = new Map(m.bmi.map((b) => [b.id, b.bmi]));
    return [
      {
        id: 'bloodPressure',
        key: 'vital.bloodPressure',
        points: m.bp.map((r) => ({ at: d(r.takenAt), v: r.systolic, v2: r.diastolic, c: m.classifyBP(r) })),
        fmt: (v, v2) => `${fmtNum(v)}/${fmtNum(v2 ?? 0)}`,
      },
      { id: 'heartRate', key: 'vital.heartRate', points: m.hr.map((r) => ({ at: d(r.takenAt), v: r.bpm, c: m.classifyHR(r.bpm) })), fmt: (v) => fmtNum(v) },
      { id: 'pulse', key: 'vital.pulseRate', points: m.pulse.map((r) => ({ at: d(r.takenAt), v: r.bpm, c: m.classifyHR(r.bpm) })), fmt: (v) => fmtNum(v) },
      { id: 'bloodSugar', key: 'vital.bloodSugar', points: m.bs.map((r) => ({ at: d(r.takenAt), v: m.showG(r.mgdl), c: m.classifyBS(r) })), fmt: (v) => fmtNum(v, m.gDp) },
      {
        id: 'weight',
        key: 'vital.weight',
        points: m.weight.map((r) => {
          const b = bmiById.get(r.id);
          return { at: d(r.takenAt), v: m.showW(r.kg), c: b ? m.classifyBMI(b) : undefined };
        }),
        fmt: (v) => fmtNum(v, 1),
      },
      { id: 'spo2', key: 'vital.spo2', points: m.spo2.map((r) => ({ at: d(r.takenAt), v: r.percent, c: m.classifySpo2(r.percent) })), fmt: (v) => `${fmtNum(v)}%` },
      { id: 'temperature', key: 'vital.temperature', points: m.temp.map((r) => ({ at: d(r.takenAt), v: m.showT(r.celsius), c: m.classifyTemp(r.celsius) })), fmt: (v) => fmtNum(v, 1) },
      { id: 'mood', key: 'vital.mood', points: m.mood.map((r) => ({ at: d(r.takenAt), v: r.mood, c: moodClass(r.mood) })), fmt: (v) => MOOD_FACES[Math.min(4, Math.max(0, Math.round(v) - 1))] },
    ] as Measure[];
  }, [m, fmtNum]);
}

const UNIT: Partial<Record<MeasureId, (m: ReturnType<typeof useMetrics>) => string>> = {
  bloodPressure: () => 'mmHg',
  heartRate: () => 'bpm',
  pulse: () => 'bpm',
  bloodSugar: (m) => m.gLabel,
  weight: (m) => m.wLabel,
  temperature: (m) => m.tLabel,
};

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

interface Cell {
  tone?: Traffic;
  text?: string;
  points: Point[];
  /** Medicines: taken / due. */
  doses?: { taken: number; due: number };
}

/** Time-of-day rows in the week view. */
const PARTS: { key: TKey; from: number; to: number }[] = [
  { key: 'cal.morning', from: 5, to: 12 },
  { key: 'cal.afternoon', from: 12, to: 17 },
  { key: 'cal.evening', from: 17, to: 22 },
  { key: 'cal.night', from: 22, to: 29 },
];
const partOf = (d: Date) => {
  const h = d.getHours() < 5 ? d.getHours() + 24 : d.getHours();
  return PARTS.findIndex((p) => h >= p.from && h < p.to);
};

const mondayOf = (d: Date) => {
  const x = startOfDay(d);
  return addDays(x, -((x.getDay() + 6) % 7));
};

export function CalendarPage() {
  const { t, fmtDate, fmtTime } = useI18n();
  const user = useUser();
  const m = useMetrics();
  const measures = useMeasures();
  const withData = measures.filter((x) => x.points.length);
  const hasMeds = user.medications.length > 0;
  const [view, setView] = useState<'week' | 'month'>('month');
  const [which, setWhich] = useState<MeasureId>(withData[0]?.id ?? (hasMeds ? 'meds' : 'bloodPressure'));
  const [anchor, setAnchor] = useState(() => startOfDay(new Date()));
  const [picked, setPicked] = useState<string | null>(null);
  const now = new Date();

  const measure = measures.find((x) => x.id === which);

  const cellFor = (points: Point[]): Cell => {
    if (!measure || !points.length) return { points };
    const tone = worstTraffic(points.map((p) => (p.c ? trafficOf(p.c.level) : 'grey')));
    const v2s = points.map((p) => p.v2).filter((x): x is number => x != null);
    return { points, tone, text: measure.fmt(avg(points.map((p) => p.v)), v2s.length ? avg(v2s) : undefined) };
  };

  const doseCell = (day: Date): Cell => {
    if (day > now) return { points: [] };
    const slots = slotsForDayAll(user.medications, day, user.doseLogs).filter((s) => s.time <= now);
    if (!slots.length) return { points: [] };
    const taken = slots.filter((s) => s.log?.status === 'taken').length;
    const pct = taken / slots.length;
    return { points: [], doses: { taken, due: slots.length }, tone: pct >= 1 ? 'green' : pct >= 0.5 ? 'amber' : 'red', text: `${taken}/${slots.length}` };
  };

  // Points grouped by day.
  const byDay = useMemo(() => {
    const map = new Map<string, Point[]>();
    for (const p of measure?.points ?? []) {
      const k = localDateKey(p.at);
      map.set(k, [...(map.get(k) ?? []), p]);
    }
    return map;
  }, [measure]);

  const dayCell = (day: Date): Cell => (which === 'meds' ? doseCell(day) : cellFor(byDay.get(localDateKey(day)) ?? []));

  const options = [...measures.filter((x) => x.points.length || x.id === which), ...(hasMeds ? [{ id: 'meds' as MeasureId, key: 'cal.meds' as TKey }] : [])];

  // ---- month ----
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const gridStart = mondayOf(first);
  const monthDays = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const rows = monthDays.at(35)!.getMonth() === first.getMonth() ? 6 : 5;
  const weekdayNames = Array.from({ length: 7 }, (_, i) => fmtDate(addDays(mondayOf(new Date(2024, 0, 1)), i), { weekday: 'short' }));

  // ---- week ----
  const weekStart = mondayOf(anchor);
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  const shift = (n: number) => {
    setPicked(null);
    setAnchor((a) => (view === 'month' ? new Date(a.getFullYear(), a.getMonth() + n, 1) : addDays(a, 7 * n)));
  };

  const title =
    view === 'month'
      ? fmtDate(first, { month: 'long', year: 'numeric' })
      : `${fmtDate(weekStart, { day: 'numeric', month: 'short' })} – ${fmtDate(addDays(weekStart, 6), { day: 'numeric', month: 'short', year: 'numeric' })}`;

  const pickedDay = picked ? monthDays.concat(weekDays).find((d) => localDateKey(d) === picked) : undefined;
  const pickedCell = pickedDay ? dayCell(pickedDay) : undefined;
  const unit = UNIT[which]?.(m) ?? '';

  const tile = (c: Cell, label: React.ReactNode, key: string, extra = '', onClick?: () => void) => (
    <button
      key={key}
      className={`cal-cell ${c.tone ? `tone-${c.tone}` : 'empty'} ${extra} ${picked === key ? 'picked' : ''}`}
      onClick={onClick}
      disabled={!onClick}
      aria-label={typeof label === 'string' ? `${label}${c.text ? `: ${c.text}` : ''}` : undefined}
    >
      <span className="cal-day">{label}</span>
      {c.text && <span className="cal-val">{c.text}</span>}
      {c.points.length > 1 && <span className="cal-n">×{c.points.length}</span>}
    </button>
  );

  return (
    <>
      <PageHead title={t('cal.title')} subtitle={t('cal.subtitle')} />
      <div className="card cal-card">
        <div className="cal-controls">
          <select className="input" value={which} onChange={(e) => { setWhich(e.target.value as MeasureId); setPicked(null); }} aria-label={t('cal.measure')}>
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {t(o.key)}
              </option>
            ))}
          </select>
          <Segmented<'week' | 'month'>
            value={view}
            onChange={(v) => { setView(v); setPicked(null); }}
            options={[
              { value: 'week', label: t('cal.week') },
              { value: 'month', label: t('cal.month') },
            ]}
          />
        </div>
        <div className="cal-nav">
          <button className="btn icon" onClick={() => shift(-1)} aria-label={t('cal.prev')}>
            <span className="flip-rtl">‹</span>
          </button>
          <b>{title}</b>
          <button className="btn icon" onClick={() => shift(1)} aria-label={t('cal.next')}>
            <span className="flip-rtl">›</span>
          </button>
          <button className="btn sm ghost" onClick={() => { setAnchor(startOfDay(new Date())); setPicked(null); }}>
            {t('cal.today')}
          </button>
        </div>

        {!withData.length && !hasMeds ? (
          <p className="muted">{t('cal.empty')}</p>
        ) : view === 'month' ? (
          <div className="cal-month" style={{ gridTemplateRows: `auto repeat(${rows}, 1fr)` }}>
            {weekdayNames.map((n) => (
              <div key={n} className="cal-wd">
                {n}
              </div>
            ))}
            {monthDays.slice(0, rows * 7).map((d) => {
              const k = localDateKey(d);
              const c = dayCell(d);
              const out = d.getMonth() !== first.getMonth();
              const today = k === localDateKey(now);
              return tile(c, String(d.getDate()), k, `${out ? 'out' : ''} ${today ? 'today' : ''}`, c.text ? () => setPicked(picked === k ? null : k) : undefined);
            })}
          </div>
        ) : (
          <div className="cal-week">
            <div />
            {weekDays.map((d) => (
              <div key={d.toISOString()} className={`cal-wd ${localDateKey(d) === localDateKey(now) ? 'today' : ''}`}>
                {fmtDate(d, { weekday: 'short' })}
                <br />
                <b>{d.getDate()}</b>
              </div>
            ))}
            {which === 'meds' ? (
              <>
                <div className="cal-part">{t('cal.allDay')}</div>
                {weekDays.map((d) => {
                  const k = localDateKey(d);
                  const c = dayCell(d);
                  return tile(c, '', k, '', c.text ? () => setPicked(picked === k ? null : k) : undefined);
                })}
              </>
            ) : (
              PARTS.map((p, pi) => (
                <div key={p.key} style={{ display: 'contents' }}>
                  <div className="cal-part">{t(p.key)}</div>
                  {weekDays.map((d) => {
                    const k = localDateKey(d);
                    const pts = (byDay.get(k) ?? []).filter((x) => partOf(x.at) === pi);
                    const c = cellFor(pts);
                    return tile(c, '', `${k}-${pi}`, '', c.text ? () => setPicked(picked === k ? null : k) : undefined);
                  })}
                </div>
              ))
            )}
          </div>
        )}
        {unit && <div className="faint cal-unit">{t('cal.unitNote', { unit })}</div>}
        <DotLegend />
        <p className="faint" style={{ margin: '6px 0 0', fontSize: '0.8rem' }}>
          {which === 'meds' ? t('cal.medsHint') : t('cal.worstHint')}
        </p>
      </div>

      {pickedDay && pickedCell && (
        <div className="card">
          <div className="card-head">
            <h2>{fmtDate(pickedDay, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
          </div>
          {which === 'meds' && pickedCell.doses ? (
            <p style={{ margin: 0 }}>{t('cal.dosesTaken', { taken: pickedCell.doses.taken, due: pickedCell.doses.due })}</p>
          ) : (
            <div className="cal-list">
              {pickedCell.points.map((p, i) => (
                <div key={i} className="cal-list-row">
                  <span className="faint">{fmtTime(p.at)}</span>
                  <span className="num">
                    <TrafficDot c={p.c} /> <b>{measure!.fmt(p.v, p.v2)}</b> <small className="faint">{unit}</small>
                  </span>
                  {p.c && <span className="faint">{t(p.c.labelKey as TKey)}</span>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
}
