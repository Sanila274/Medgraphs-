import { useMemo, useState, type ReactNode } from 'react';
import { useApp, useUser } from '../store/AppContext';
import type { ActivityReading, ActivityType, Intensity, MealReading, MealTag, MealType, NewReading, Reading, SleepReading } from '../store/types';
import { dailySeries, recentDailyAverage, weeklyActiveMinutes, WHO_ACTIVE_MIN_WEEK, type DailyMetric } from '../store/lifestyle';
import { useI18n, type TKey } from '../i18n';
import { fromLocalInput, localDateKey, round, toLocalInput } from '../utils';
import { DateTimeField, EmptyState, LevelBadge, Modal, Segmented, toast, type RangeKey, RangeSelector, RANGE_DAYS } from './UI';
import { PageHead } from './VitalPages';
import { TimeSeriesChart } from './Charts';
import { useMetrics } from './metrics';
import { useLabFormat, classifyLabReading } from './LabTests';
import { LAB_BY_ID, labName } from '../reference/labs';
import { MOOD_FACES } from './ReadingModal';
import { useFeatureColors } from './featureColors';
import { IconBed, IconMeal, IconRun } from './IconsMore';
import { IconEdit, IconPlus, IconTrash } from './Icons';
import type { Classification } from '../reference/ranges';

export const ACTIVITY_TYPES: ActivityType[] = ['walk', 'run', 'cycle', 'swim', 'gym', 'yoga', 'sport', 'dance', 'housework', 'steps', 'other'];
export const ACTIVITY_EMOJI: Record<ActivityType, string> = {
  walk: '🚶',
  run: '🏃',
  cycle: '🚴',
  swim: '🏊',
  gym: '🏋️',
  yoga: '🧘',
  sport: '⚽',
  dance: '💃',
  housework: '🧹',
  steps: '👣',
  other: '✨',
};
export const MEAL_TYPES: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack', 'drink'];
export const MEAL_EMOJI: Record<MealType, string> = { breakfast: '🍳', lunch: '🍱', dinner: '🍽️', snack: '🍎', drink: '🥤' };
export const MEAL_TAGS: MealTag[] = ['vegetables', 'highFibre', 'homemade', 'salty', 'sugary', 'fatty', 'fried', 'takeaway', 'caffeine', 'alcohol'];
const SLEEP_FACES = ['😫', '😕', '😐', '🙂', '😴'];

/** Guess the meal from the time of day. */
function mealFor(d: Date): MealType {
  const h = d.getHours();
  return h < 11 ? 'breakfast' : h < 15 ? 'lunch' : h < 17 ? 'snack' : h < 22 ? 'dinner' : 'snack';
}

const num = (s: string) => (s.trim() === '' ? undefined : Number(s));

export function LifeModal({
  kind,
  existing,
  defaultWhen,
  defaultNote,
  onClose,
  onSaved,
}: {
  kind: 'activity' | 'meal' | 'sleep';
  existing?: Reading;
  defaultWhen?: string;
  defaultNote?: string;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const { t } = useI18n();
  const { addReading, updateReading } = useApp();
  const ex = existing;
  const [when, setWhen] = useState(toLocalInput(ex?.takenAt ?? defaultWhen ?? new Date()));
  const [note, setNote] = useState(ex?.note ?? defaultNote ?? '');
  // Meal
  const [meal, setMeal] = useState<MealType>(ex?.kind === 'meal' ? ex.meal : mealFor(new Date()));
  const [text, setText] = useState(ex?.kind === 'meal' ? ex.text : '');
  const [carbs, setCarbs] = useState(ex?.kind === 'meal' && ex.carbsG != null ? String(ex.carbsG) : '');
  const [kcal, setKcal] = useState((ex?.kind === 'meal' || ex?.kind === 'activity') && ex.kcal != null ? String(ex.kcal) : '');
  const [tags, setTags] = useState<MealTag[]>(ex?.kind === 'meal' ? (ex.tags ?? []) : []);
  // Activity
  const [activity, setActivity] = useState<ActivityType>(ex?.kind === 'activity' ? ex.activity : 'walk');
  const [minutes, setMinutes] = useState(ex?.kind === 'activity' && ex.minutes != null ? String(ex.minutes) : '');
  const [steps, setSteps] = useState(ex?.kind === 'activity' && ex.steps != null ? String(ex.steps) : '');
  const [dist, setDist] = useState(ex?.kind === 'activity' && ex.distanceKm != null ? String(ex.distanceKm) : '');
  const [intensity, setIntensity] = useState<Intensity>(ex?.kind === 'activity' && ex.intensity ? ex.intensity : 'moderate');
  // Sleep
  const [hours, setHours] = useState(ex?.kind === 'sleep' ? String(ex.hours) : '');
  const [quality, setQuality] = useState(ex?.kind === 'sleep' ? (ex.quality ?? 0) : 0);
  const [bed, setBed] = useState('');

  const isSteps = kind === 'activity' && activity === 'steps';
  const valid =
    kind === 'meal'
      ? text.trim().length > 0 || carbs !== '' || kcal !== ''
      : kind === 'activity'
        ? isSteps
          ? Number(steps) > 0
          : Number(minutes) > 0 || Number(steps) > 0 || Number(dist) > 0
        : Number(hours) > 0 && Number(hours) <= 24;

  // Bed time → hours slept, using the wake-up time.
  const fromBed = (b: string) => {
    setBed(b);
    if (!b) return;
    const wake = new Date(fromLocalInput(when));
    const [h, m] = b.split(':').map(Number);
    const start = new Date(wake);
    start.setHours(h, m, 0, 0);
    if (+start >= +wake) start.setDate(start.getDate() - 1);
    setHours(String(round((+wake - +start) / 3600000, 2)));
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    let takenAt = fromLocalInput(when);
    if (isSteps) {
      const d = new Date(takenAt);
      d.setHours(12, 0, 0, 0);
      takenAt = d.toISOString();
    }
    const base = { takenAt, note: note.trim() || undefined, src: ex?.src };
    let r: NewReading;
    if (kind === 'meal') r = { ...base, kind, meal, text: text.trim(), carbsG: num(carbs), kcal: num(kcal), tags: tags.length ? tags : undefined };
    else if (kind === 'activity')
      r = isSteps
        ? { ...base, kind, activity, steps: Math.round(Number(steps)) }
        : { ...base, kind, activity, minutes: num(minutes), intensity: Number(minutes) > 0 ? intensity : undefined, steps: num(steps), distanceKm: num(dist), kcal: num(kcal) };
    else r = { ...base, kind, hours: round(Number(hours), 2), quality: quality || undefined };
    if (ex) updateReading({ ...(r as Reading), id: ex.id });
    else {
      addReading(r);
      onSaved?.();
    }
    toast(t('settings.saved'));
    onClose();
  };

  const title = t(kind === 'meal' ? 'life.meal' : kind === 'activity' ? 'life.activity' : 'life.sleep');
  return (
    <Modal
      title={`${t(ex ? 'vital.editReading' : 'vital.addReading')} · ${title}`}
      onClose={onClose}
      footer={
        <>
          <button className="btn" type="button" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button className="btn primary" type="submit" form="life-form" disabled={!valid}>
            {t('common.save')}
          </button>
        </>
      }
    >
      <form id="life-form" onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {kind === 'meal' && (
          <>
            <div className="chips" role="group" aria-label={t('life.mealType')}>
              {MEAL_TYPES.map((m) => (
                <button type="button" key={m} className={`chip ${meal === m ? 'on' : ''}`} aria-pressed={meal === m} onClick={() => setMeal(m)}>
                  {MEAL_EMOJI[m]} {t(`life.mealType.${m}` as TKey)}
                </button>
              ))}
            </div>
            <div className="field">
              <label htmlFor="life-text">{t('life.whatEaten')}</label>
              <input id="life-text" className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder={t('life.whatEatenPh')} autoFocus />
            </div>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="life-carbs">
                  {t('life.carbs')} <span className="faint">({t('common.optional')})</span>
                </label>
                <input id="life-carbs" className="input" type="number" inputMode="decimal" min={0} value={carbs} onChange={(e) => setCarbs(e.target.value)} placeholder="g" />
              </div>
              <div className="field">
                <label htmlFor="life-kcal">
                  {t('life.kcal')} <span className="faint">({t('common.optional')})</span>
                </label>
                <input id="life-kcal" className="input" type="number" inputMode="numeric" min={0} value={kcal} onChange={(e) => setKcal(e.target.value)} placeholder="kcal" />
              </div>
            </div>
            <div className="field">
              <span className="field-label">{t('life.tags')}</span>
              <div className="chips">
                {MEAL_TAGS.map((g) => (
                  <button type="button" key={g} className={`chip ${tags.includes(g) ? 'on' : ''}`} aria-pressed={tags.includes(g)} onClick={() => setTags((l) => (l.includes(g) ? l.filter((x) => x !== g) : [...l, g]))}>
                    {t(`life.tag.${g}` as TKey)}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
        {kind === 'activity' && (
          <>
            <div className="chips" role="group" aria-label={t('life.activityType')}>
              {ACTIVITY_TYPES.map((a) => (
                <button type="button" key={a} className={`chip ${activity === a ? 'on' : ''}`} aria-pressed={activity === a} onClick={() => setActivity(a)}>
                  {ACTIVITY_EMOJI[a]} {t(`life.act.${a}` as TKey)}
                </button>
              ))}
            </div>
            {isSteps ? (
              <div className="field">
                <label htmlFor="life-steps">{t('life.dailySteps')}</label>
                <input id="life-steps" className="input big" type="number" inputMode="numeric" min={0} value={steps} onChange={(e) => setSteps(e.target.value)} autoFocus />
                <span className="hint">{t('life.dailyStepsHint')}</span>
              </div>
            ) : (
              <>
                <div className="form-grid">
                  <div className="field">
                    <label htmlFor="life-min">{t('life.minutes')}</label>
                    <input id="life-min" className="input" type="number" inputMode="numeric" min={0} value={minutes} onChange={(e) => setMinutes(e.target.value)} autoFocus />
                  </div>
                  <div className="field">
                    <span className="field-label">{t('life.intensity')}</span>
                    <Segmented<Intensity>
                      value={intensity}
                      onChange={setIntensity}
                      options={(['light', 'moderate', 'vigorous'] as Intensity[]).map((i) => ({ value: i, label: t(`life.int.${i}` as TKey) }))}
                    />
                  </div>
                </div>
                <span className="hint" style={{ marginTop: -8 }}>
                  {t('life.intensityHint')}
                </span>
                <div className="form-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0,1fr))' }}>
                  <div className="field">
                    <label htmlFor="life-steps2">{t('life.steps')}</label>
                    <input id="life-steps2" className="input" type="number" inputMode="numeric" min={0} value={steps} onChange={(e) => setSteps(e.target.value)} />
                  </div>
                  <div className="field">
                    <label htmlFor="life-dist">{t('life.distance')}</label>
                    <input id="life-dist" className="input" type="number" inputMode="decimal" min={0} step="0.1" value={dist} onChange={(e) => setDist(e.target.value)} placeholder="km" />
                  </div>
                  <div className="field">
                    <label htmlFor="life-kcal2">{t('life.kcalBurned')}</label>
                    <input id="life-kcal2" className="input" type="number" inputMode="numeric" min={0} value={kcal} onChange={(e) => setKcal(e.target.value)} placeholder="kcal" />
                  </div>
                </div>
              </>
            )}
          </>
        )}
        {kind === 'sleep' && (
          <>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="life-bed">
                  {t('life.bedTime')} <span className="faint">({t('common.optional')})</span>
                </label>
                <input id="life-bed" className="input" type="time" value={bed} onChange={(e) => fromBed(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="life-hours">{t('life.hoursSlept')}</label>
                <input id="life-hours" className="input big" type="number" inputMode="decimal" min={0} max={24} step="0.25" value={hours} onChange={(e) => setHours(e.target.value)} />
              </div>
            </div>
            <div className="field">
              <span className="field-label">{t('life.sleepQuality')}</span>
              <div className="chips">
                {SLEEP_FACES.map((f, i) => (
                  <button type="button" key={i} className={`chip ${quality === i + 1 ? 'on' : ''}`} aria-pressed={quality === i + 1} onClick={() => setQuality(quality === i + 1 ? 0 : i + 1)}>
                    {f} {t(`life.q.${i + 1}` as TKey)}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
        <DateTimeField label={kind === 'sleep' ? t('life.wokeUp') : isSteps ? t('life.day') : undefined} value={when} onChange={setWhen} />
        <div className="field">
          <label htmlFor="life-note">
            {t('common.note')} <span className="faint">({t('common.optional')})</span>
          </label>
          <input id="life-note" className="input" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Short text for any reading, for day timelines and the caregiver view
// ---------------------------------------------------------------------------

export function useReadingText() {
  const { t, fmtNum, lang } = useI18n();
  const m = useMetrics();
  const fmtLab = useLabFormat();
  const { profile } = useUser();
  return (r: Reading): { label: string; value: string; c?: Classification } => {
    switch (r.kind) {
      case 'bloodPressure':
        return { label: t('vital.bloodPressure'), value: `${r.systolic}/${r.diastolic} mmHg`, c: m.classifyBP(r) };
      case 'heartRate':
        return { label: t('vital.heartRate'), value: `${r.bpm} bpm`, c: m.classifyHR(r.bpm) };
      case 'pulse':
        return { label: t('vital.pulseRate'), value: `${r.bpm} bpm`, c: m.classifyHR(r.bpm) };
      case 'bloodSugar':
        return { label: `${t('vital.bloodSugar')} · ${t(`bs.${r.context}` as TKey)}`, value: `${fmtNum(m.showG(r.mgdl), m.gDp)} ${m.gLabel}`, c: m.classifyBS(r) };
      case 'weight':
        return { label: t('vital.weight'), value: `${fmtNum(m.showW(r.kg), 1)} ${m.wLabel}` };
      case 'spo2':
        return { label: t('vital.spo2'), value: `${r.percent}%`, c: m.classifySpo2(r.percent) };
      case 'temperature':
        return { label: t('vital.temperature'), value: `${fmtNum(m.showT(r.celsius), 1)} ${m.tLabel}`, c: m.classifyTemp(r.celsius) };
      case 'mood':
        return { label: t('vital.mood'), value: `${MOOD_FACES[r.mood - 1]} ${t(`mood.${r.mood}` as TKey)}` };
      case 'lab': {
        const test = LAB_BY_ID[r.test];
        if (!test) return { label: r.test, value: String(r.value ?? r.qual ?? '') };
        const u = m.labUnit(test.id).unit;
        return { label: labName(test, lang.code), value: `${fmtLab(test, r, u)}${test.qual || test.titer ? '' : ` ${u}`}`, c: classifyLabReading(r, profile.sex) };
      }
      case 'activity':
        return {
          label: `${ACTIVITY_EMOJI[r.activity]} ${t(`life.act.${r.activity}` as TKey)}`,
          value: [r.minutes ? t('life.nMin', { n: fmtNum(r.minutes) }) : '', r.steps ? t('life.nSteps', { n: fmtNum(r.steps) }) : '', r.distanceKm ? `${fmtNum(r.distanceKm, 1)} km` : '', r.kcal ? `${fmtNum(r.kcal)} kcal` : '']
            .filter(Boolean)
            .join(' · '),
        };
      case 'meal':
        return {
          label: `${MEAL_EMOJI[r.meal]} ${t(`life.mealType.${r.meal}` as TKey)}`,
          value: [r.text, r.carbsG != null ? t('life.nCarbs', { n: fmtNum(r.carbsG) }) : '', r.kcal != null ? `${fmtNum(r.kcal)} kcal` : ''].filter(Boolean).join(' · '),
        };
      case 'sleep':
        return { label: `🛏️ ${t('life.sleep')}`, value: `${t('life.nHours', { n: fmtNum(r.hours, 1) })}${r.quality ? ` · ${SLEEP_FACES[r.quality - 1]}` : ''}` };
    }
  };
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

const LIFE_KINDS = new Set(['activity', 'meal', 'sleep']);
const CHARTS: { id: DailyMetric; key: TKey; unit: string; ref?: number; refKey?: TKey }[] = [
  { id: 'steps', key: 'life.chart.steps', unit: 'steps', ref: 8000, refKey: 'life.ref.steps' },
  { id: 'activityMin', key: 'life.chart.activityMin', unit: 'min', ref: 30, refKey: 'life.ref.active' },
  { id: 'sleep', key: 'life.chart.sleep', unit: 'h', ref: 7, refKey: 'life.ref.sleep' },
  { id: 'carbs', key: 'life.chart.carbs', unit: 'g' },
  { id: 'kcalIn', key: 'life.chart.kcalIn', unit: 'kcal' },
  { id: 'kcalBurned', key: 'life.chart.kcalBurned', unit: 'kcal' },
];

function Bar({ pct, color }: { pct: number; color: string }) {
  return (
    <span className="life-bar" aria-hidden="true">
      <span style={{ width: `${Math.max(0, Math.min(100, pct))}%`, background: color }} />
    </span>
  );
}

export function LifestylePage() {
  const { t, fmtNum, fmtDate, fmtTime } = useI18n();
  const user = useUser();
  const { deleteReading } = useApp();
  const fc = useFeatureColors();
  const text = useReadingText();
  const [adding, setAdding] = useState<'activity' | 'meal' | 'sleep' | null>(null);
  const [editing, setEditing] = useState<Reading | null>(null);
  const [chart, setChart] = useState<DailyMetric>('steps');
  const [range, setRange] = useState<RangeKey>('30d');
  const [days, setDays] = useState(7);
  const [filter, setFilter] = useState<'all' | 'meal' | 'activity' | 'sleep'>('all');
  const now = new Date();

  const readings = user.readings;
  const life = readings.filter((r) => LIFE_KINDS.has(r.kind));
  const stepsAvg = recentDailyAverage(readings, 'steps');
  const activeWeek = weeklyActiveMinutes(readings);
  const sleepAvg = recentDailyAverage(readings, 'sleep');
  const todayKey = localDateKey(now);
  const mealsToday = readings.filter((r) => r.kind === 'meal' && localDateKey(new Date(r.takenAt)) === todayKey).length;

  const cdef = CHARTS.find((c) => c.id === chart)!;
  const series = useMemo(() => dailySeries(readings, chart), [readings, chart]);
  const rd = RANGE_DAYS[range];
  const shown = rd ? series.filter((p) => p.t >= +now - rd * 86400000) : series;
  const xd: [number, number] | undefined = rd ? [+now - rd * 86400000, +now] : undefined;

  // Days that have any food, activity or sleep entry, newest first.
  const dayKeys = useMemo(() => [...new Set(life.map((r) => localDateKey(new Date(r.takenAt))))].sort().reverse(), [life]);
  const byDay = useMemo(() => {
    const m = new Map<string, Reading[]>();
    for (const r of readings) {
      const k = localDateKey(new Date(r.takenAt));
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(r);
    }
    for (const xs of m.values()) xs.sort((a, b) => +new Date(a.takenAt) - +new Date(b.takenAt));
    return m;
  }, [readings]);

  const stat = (icon: ReactNode, label: string, value: string, sub: ReactNode, color: string) => (
    <div className="card stat">
      <div className="label">
        <span style={{ color }}>{icon}</span> {label}
      </div>
      <div className="value">{value}</div>
      <div className="meta">{sub}</div>
    </div>
  );

  return (
    <>
      <PageHead
        title={t('nav.lifestyle')}
        subtitle={t('life.subtitle')}
        action={
          <div className="row" style={{ gap: 8 }}>
            <button className="btn primary" onClick={() => setAdding('meal')}>
              <IconMeal size={16} /> {t('life.addMeal')}
            </button>
            <button className="btn primary" onClick={() => setAdding('activity')}>
              <IconRun size={16} /> {t('life.addActivity')}
            </button>
            <button className="btn" onClick={() => setAdding('sleep')}>
              <IconBed size={16} /> {t('life.addSleep')}
            </button>
          </div>
        }
      />

      <div className="grid grid-4">
        {stat(<IconRun size={15} />, t('life.stat.steps'), Number.isFinite(stepsAvg) ? fmtNum(stepsAvg) : '–', t('life.stat.stepsSub'), fc.steps)}
        {stat(
          <IconRun size={15} />,
          t('life.stat.active'),
          `${fmtNum(activeWeek)} / ${WHO_ACTIVE_MIN_WEEK}`,
          <>
            <Bar pct={(activeWeek / WHO_ACTIVE_MIN_WEEK) * 100} color={fc.active} />
            <span>{t('life.stat.activeSub')}</span>
          </>,
          fc.active,
        )}
        {stat(<IconBed size={15} />, t('life.stat.sleep'), Number.isFinite(sleepAvg) ? t('life.nHours', { n: fmtNum(sleepAvg, 1) }) : '–', t('life.stat.sleepSub'), fc.sleep)}
        {stat(<IconMeal size={15} />, t('life.stat.meals'), fmtNum(mealsToday), t('life.stat.mealsSub'), fc.meal)}
      </div>

      <div className="card">
        <div className="card-head" style={{ flexWrap: 'wrap', gap: 8 }}>
          <div className="chips">
            {CHARTS.map((c) => (
              <button key={c.id} className={`chip ${chart === c.id ? 'on' : ''}`} aria-pressed={chart === c.id} onClick={() => setChart(c.id)}>
                {t(c.key)}
              </button>
            ))}
          </div>
          <RangeSelector value={range} onChange={setRange} />
        </div>
        {shown.length ? (
          <TimeSeriesChart
            data={shown.map((p) => ({ t: p.t, v: p.v }))}
            series={[{ key: 'v', name: t(cdef.key), color: chart === 'sleep' ? fc.sleep : chart === 'activityMin' ? fc.active : chart === 'steps' ? fc.steps : fc.kcal, unit: cdef.unit, dp: chart === 'sleep' ? 1 : 0 }]}
            refLines={cdef.ref ? [{ y: cdef.ref, label: t(cdef.refKey!), color: fc.ref }] : undefined}
            xDomain={xd}
          />
        ) : (
          <p className="muted">{t('life.noChart')}</p>
        )}
        {cdef.refKey && (
          <p className="faint" style={{ marginBottom: 0 }}>
            {t(`${cdef.refKey}.src` as TKey)} {t('common.referenceOnly')}
          </p>
        )}
      </div>

      <div className="card">
        <div className="card-head" style={{ flexWrap: 'wrap', gap: 8 }}>
          <h2>{t('life.days')}</h2>
          <Segmented<typeof filter>
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: t('common.all') },
              { value: 'meal', label: t('life.meal') },
              { value: 'activity', label: t('life.activity') },
              { value: 'sleep', label: t('life.sleep') },
            ]}
          />
        </div>
        <p className="faint" style={{ marginTop: 0 }}>
          {t('life.daysHint')}
        </p>
        {dayKeys.length === 0 ? (
          <EmptyState icon={<IconMeal size={26} />} title={t('life.emptyTitle')} hint={t('life.emptyHint')} />
        ) : (
          <div className="day-list">
            {dayKeys.slice(0, days).map((k) => {
              const items = (byDay.get(k) ?? []).filter((r) => filter === 'all' || r.kind === filter);
              const [y, mo, d] = k.split('-').map(Number);
              const date = new Date(y, mo - 1, d, 12);
              const daySteps = dailySeries(byDay.get(k) ?? [], 'steps')[0]?.v;
              const dayMin = dailySeries(byDay.get(k) ?? [], 'activityMin')[0]?.v;
              const daySleep = dailySeries(byDay.get(k) ?? [], 'sleep')[0]?.v;
              return (
                <section key={k} className="day">
                  <header>
                    <b>{fmtDate(date, { weekday: 'long', day: 'numeric', month: 'short' })}</b>
                    <span className="row" style={{ gap: 6 }}>
                      {daySteps != null && <span className="pill">👣 {fmtNum(daySteps)}</span>}
                      {dayMin != null && <span className="pill">⏱ {t('life.nMin', { n: fmtNum(dayMin) })}</span>}
                      {daySleep != null && <span className="pill">🛏️ {t('life.nHours', { n: fmtNum(daySleep, 1) })}</span>}
                    </span>
                  </header>
                  <ul>
                    {items.map((r) => {
                      const x = text(r);
                      const own = LIFE_KINDS.has(r.kind);
                      return (
                        <li key={r.id} className={own ? 'own' : 'other'}>
                          <span className="time">{r.kind === 'activity' && r.activity === 'steps' ? '' : fmtTime(r.takenAt)}</span>
                          <span className="what">
                            <span className="lbl">{x.label}</span>
                            <span className="val">{x.value}</span>
                            {r.kind === 'meal' && r.tags?.length ? <span className="faint tags">{r.tags.map((g) => t(`life.tag.${g}` as TKey)).join(', ')}</span> : null}
                            {r.kind === 'meal' && <AfterMeal meal={r} all={byDay.get(k) ?? []} />}
                            {r.note && <span className="faint">{r.note}</span>}
                            {r.src && <span className="faint">{t('imp.from', { app: r.src })}</span>}
                          </span>
                          {x.c && <LevelBadge c={x.c} />}
                          {own && (
                            <span className="actions">
                              <button className="btn ghost icon sm" onClick={() => setEditing(r)} aria-label={t('common.edit')}>
                                <IconEdit size={14} />
                              </button>
                              <button className="btn ghost icon sm" onClick={() => confirm(t('common.confirmDelete')) && deleteReading(r.id)} aria-label={t('common.delete')}>
                                <IconTrash size={14} />
                              </button>
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
            {dayKeys.length > days && (
              <button className="btn" onClick={() => setDays((n) => n + 14)}>
                <IconPlus size={14} /> {t('life.olderDays')}
              </button>
            )}
          </div>
        )}
      </div>

      {adding && <LifeModal kind={adding} onClose={() => setAdding(null)} />}
      {editing && (editing.kind === 'activity' || editing.kind === 'meal' || editing.kind === 'sleep') && <LifeModal kind={editing.kind} existing={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

/** Blood sugar measured up to 4 hours after this meal. */
function AfterMeal({ meal, all }: { meal: MealReading; all: Reading[] }) {
  const { t, fmtNum } = useI18n();
  const m = useMetrics();
  const t0 = +new Date(meal.takenAt);
  const next = all.find((r) => r.kind === 'bloodSugar' && +new Date(r.takenAt) > t0 && +new Date(r.takenAt) - t0 <= 4 * 3600000);
  if (!next || next.kind !== 'bloodSugar') return null;
  const h = (+new Date(next.takenAt) - t0) / 3600000;
  return (
    <span className="after-meal">
      ↳ {t('life.afterMeal', { h: fmtNum(h, 1), v: `${fmtNum(m.showG(next.mgdl), m.gDp)} ${m.gLabel}` })}
    </span>
  );
}

export type { ActivityReading, SleepReading };
