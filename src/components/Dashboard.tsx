import { DashNotes, ExtraCard } from './DashExtras';
import { latestLabFlags, useLabFormat, classifyLabReading } from './LabTests';
import { LAB_BY_ID, fromCanonical, labName, labUnits, searchLabs } from '../reference/labs';
import { useMemo, useState, type ReactNode } from 'react';
import { useApp, useUser } from '../store/AppContext';
import type { DashCard, Reading, UserData, VitalKind } from '../store/types';
import { adherence } from '../store/medication';
import { useI18n, type TKey } from '../i18n';
import type { Classification } from '../reference/ranges';
import { Sparkline } from './Charts';
import { useMetrics } from './metrics';
import { useChartPalette } from './theme';
import { ReadingModal } from './ReadingModal';
import { ScheduleList } from './Medications';
import {
  IconBody,
  IconCheck,
  IconDrop,
  IconEdit,
  IconGauge,
  IconHeartPulse,
  IconPill,
  IconPlus,
  IconPulse,
  IconScale,
  IconSearch,
  IconSmile,
  IconThermometer,
  IconWind,
  IconTestTube,
  IconX,
  IconCalendar,
  IconDoctor,
} from './Icons';
import { MOOD_FACES } from './ReadingModal';
import { DotLegend, LevelBadge, Ring, TrafficDot, toast, useNow } from './UI';
import { IconMic, VoiceModal } from './Voice';

// ---------------------------------------------------------------------------
// Which cards exist, and the default choice
// ---------------------------------------------------------------------------

/** Cards that are not a single lab test. */
export const BASE_CARDS = [
  'bloodPressure',
  'heartRate',
  'pulse',
  'bloodSugar',
  'weight',
  'bmi',
  'spo2',
  'temperature',
  'mood',
  'labFlags',
  'medications',
  'todayMeds',
  'lifestyle',
  'care',
] as const;
export type BaseCard = (typeof BASE_CARDS)[number];

export const CARD_LABEL: Record<BaseCard, TKey> = {
  bloodPressure: 'vital.bloodPressure',
  heartRate: 'vital.heartRate',
  pulse: 'vital.pulseRate',
  bloodSugar: 'vital.bloodSugar',
  weight: 'vital.weight',
  bmi: 'vital.bmi',
  spo2: 'vital.spo2',
  temperature: 'vital.temperature',
  mood: 'vital.mood',
  labFlags: 'dash.card.labFlags',
  medications: 'nav.medications',
  todayMeds: 'dash.todayMeds',
  lifestyle: 'nav.lifestyle',
  care: 'nav.care',
};

/** Things a person can choose to track when they set up (onboarding), and the cards each one adds. */
export const TRACK_CHOICES: { id: string; key: TKey; cards: BaseCard[] }[] = [
  { id: 'bp', key: 'vital.bloodPressure', cards: ['bloodPressure'] },
  { id: 'hr', key: 'vital.heartRate', cards: ['heartRate'] },
  { id: 'pulse', key: 'vital.pulseRate', cards: ['pulse'] },
  { id: 'bs', key: 'vital.bloodSugar', cards: ['bloodSugar'] },
  { id: 'weight', key: 'nav.weightBmi', cards: ['weight', 'bmi'] },
  { id: 'spo2', key: 'vital.spo2', cards: ['spo2'] },
  { id: 'temp', key: 'vital.temperature', cards: ['temperature'] },
  { id: 'mood', key: 'nav.mood', cards: ['mood'] },
  { id: 'labs', key: 'nav.labTests', cards: ['labFlags'] },
  { id: 'meds', key: 'nav.medications', cards: ['medications', 'todayMeds'] },
];
export const DEFAULT_TRACK = ['bp', 'hr', 'bs', 'weight', 'meds'];

export const cardsForChoices = (ids: string[]): DashCard[] =>
  BASE_CARDS.filter((c) => TRACK_CHOICES.some((x) => ids.includes(x.id) && x.cards.includes(c)));

const HAS_DATA: Partial<Record<BaseCard, VitalKind>> = {
  bloodPressure: 'bloodPressure',
  heartRate: 'heartRate',
  pulse: 'pulse',
  bloodSugar: 'bloodSugar',
  weight: 'weight',
  bmi: 'weight',
  spo2: 'spo2',
  temperature: 'temperature',
  mood: 'mood',
  labFlags: 'lab',
};

/**
 * Cards to show. People who set up before cards could be chosen get the
 * sections they already use (plus medicines), or the default set if they have
 * no data yet.
 */
export function dashboardCards(u: UserData): DashCard[] {
  if (u.dashboard) return u.dashboard;
  const kinds = new Set(u.readings.map((r) => r.kind));
  const used = BASE_CARDS.filter((c) => {
    const k = HAS_DATA[c];
    if (c === 'bmi') return kinds.has('weight') && !!u.profile.heightCm;
    return k ? kinds.has(k) : false;
  });
  if (!used.length) return cardsForChoices(DEFAULT_TRACK);
  return [...used, 'medications', 'todayMeds'];
}

const isLabCard = (c: DashCard) => c.startsWith('lab:');

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

function VitalCard({
  title,
  icon,
  color,
  value,
  unit,
  c,
  when,
  spark,
  onClick,
}: {
  title: string;
  icon: ReactNode;
  color: string;
  value?: string;
  unit: string;
  c?: Classification;
  when?: string;
  spark: { t: number; v: number }[];
  onClick: () => void;
}) {
  const { t, fmtRelative } = useI18n();
  return (
    <div className="card vital-card" onClick={onClick} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onClick()}>
      <div className="top">
        <div className="title">
          <span className="icon-bubble" style={{ background: `color-mix(in srgb, ${color} 15%, transparent)`, color }}>
            {icon}
          </span>
          {title}
        </div>
        {c && <LevelBadge c={c} />}
      </div>
      <div className="big-value">
        {c && value && <TrafficDot c={c} />}
        {value ?? '–'}
        <small>{unit}</small>
      </div>
      <div className="faint">{when ? t('dash.lastUpdated', { time: fmtRelative(when) }) : t('common.noData')}</div>
      <Sparkline values={spark} color={color} />
    </div>
  );
}

/** One dashboard card by id. */
function Card({ id, go }: { id: DashCard; go: (page: string) => void }) {
  const { t, fmtNum, lang } = useI18n();
  const user = useUser();
  const { settings } = useApp();
  const m = useMetrics();
  const p = useChartPalette();
  const now = useNow(60000);
  const fmtLab = useLabFormat();
  const last = <T,>(xs: T[]) => xs.at(-1);
  const tail = <T extends { takenAt: string }>(xs: T[], f: (x: T) => number) => xs.slice(-20).map((x) => ({ t: +new Date(x.takenAt), v: f(x) }));

  if (isLabCard(id)) {
    const test = LAB_BY_ID[id.slice(4)];
    if (!test) return null;
    const rs = m.labs.filter((r) => r.test === test.id);
    const r = rs.at(-1);
    const u = settings.labUnits?.[test.id] && labUnits(test).includes(settings.labUnits[test.id]) ? settings.labUnits[test.id] : test.unit;
    const nums = rs.filter((x) => x.value != null);
    return (
      <VitalCard
        title={labName(test, lang.code)}
        icon={<IconTestTube size={16} />}
        color={p.lab}
        value={r ? fmtLab(test, r, u) : undefined}
        unit={test.qual || test.titer ? '' : u}
        c={r && classifyLabReading(r, user.profile.sex)}
        when={r?.takenAt}
        spark={test.qual ? [] : tail(nums, (x) => fromCanonical(test, x.value!, u))}
        onClick={() => go(`labTests?test=${test.id}`)}
      />
    );
  }

  switch (id as BaseCard) {
    case 'bloodPressure': {
      const bp = last(m.bp);
      return (
        <VitalCard
          title={t('vital.bloodPressure')}
          icon={<IconGauge size={16} />}
          color={p.sys}
          value={bp ? `${bp.systolic}/${bp.diastolic}` : undefined}
          unit="mmHg"
          c={bp && m.classifyBP(bp)}
          when={bp?.takenAt}
          spark={tail(m.bp, (x) => x.systolic)}
          onClick={() => go('bloodPressure')}
        />
      );
    }
    case 'heartRate': {
      const hr = last(m.hr);
      return (
        <VitalCard
          title={t('vital.heartRate')}
          icon={<IconPulse size={16} />}
          color={p.hr}
          value={hr ? String(hr.bpm) : undefined}
          unit="bpm"
          c={hr && m.classifyHR(hr.bpm)}
          when={hr?.takenAt}
          spark={tail(m.hr, (x) => x.bpm)}
          onClick={() => go('heartRate')}
        />
      );
    }
    case 'pulse': {
      const pr = last(m.pulse);
      return (
        <VitalCard
          title={t('vital.pulseRate')}
          icon={<IconHeartPulse size={16} />}
          color={p.pulse}
          value={pr ? String(pr.bpm) : undefined}
          unit="bpm"
          c={pr && m.classifyHR(pr.bpm)}
          when={pr?.takenAt}
          spark={tail(m.pulse, (x) => x.bpm)}
          onClick={() => go('pulse')}
        />
      );
    }
    case 'bloodSugar': {
      const bs = last(m.bs);
      return (
        <VitalCard
          title={t('vital.bloodSugar')}
          icon={<IconDrop size={16} />}
          color={p.bs}
          value={bs ? fmtNum(m.showG(bs.mgdl), m.gDp) : undefined}
          unit={bs ? `${m.gLabel} · ${t(`bs.${bs.context}` as TKey)}` : m.gLabel}
          c={bs && m.classifyBS(bs)}
          when={bs?.takenAt}
          spark={tail(m.bs, (x) => m.showG(x.mgdl))}
          onClick={() => go('bloodSugar')}
        />
      );
    }
    case 'weight': {
      const w = last(m.weight);
      return (
        <VitalCard
          title={t('vital.weight')}
          icon={<IconScale size={16} />}
          color={p.weight}
          value={w ? fmtNum(m.showW(w.kg), 1) : undefined}
          unit={m.wLabel}
          when={w?.takenAt}
          spark={tail(m.weight, (x) => m.showW(x.kg))}
          onClick={() => go('weight')}
        />
      );
    }
    case 'bmi': {
      const b = last(m.bmi);
      return (
        <VitalCard
          title={t('vital.bmi')}
          icon={<IconBody size={16} />}
          color={p.bmi}
          value={b ? fmtNum(b.bmi, 1) : undefined}
          unit="kg/m²"
          c={b && m.classifyBMI(b.bmi)}
          when={b?.takenAt}
          spark={m.bmi.slice(-20).map((x) => ({ t: +new Date(x.takenAt), v: x.bmi }))}
          onClick={() => go('weight')}
        />
      );
    }
    case 'spo2': {
      const o2 = last(m.spo2);
      return (
        <VitalCard
          title={t('vital.spo2')}
          icon={<IconWind size={16} />}
          color={p.spo2}
          value={o2 ? String(o2.percent) : undefined}
          unit="%"
          c={o2 && m.classifySpo2(o2.percent)}
          when={o2?.takenAt}
          spark={tail(m.spo2, (x) => x.percent)}
          onClick={() => go('spo2')}
        />
      );
    }
    case 'temperature': {
      const tp = last(m.temp);
      return (
        <VitalCard
          title={t('vital.temperature')}
          icon={<IconThermometer size={16} />}
          color={p.temp}
          value={tp ? fmtNum(m.showT(tp.celsius), 1) : undefined}
          unit={m.tLabel}
          c={tp && m.classifyTemp(tp.celsius)}
          when={tp?.takenAt}
          spark={tail(m.temp, (x) => m.showT(x.celsius))}
          onClick={() => go('temperature')}
        />
      );
    }
    case 'mood': {
      const md = last(m.mood);
      return (
        <VitalCard
          title={t('vital.mood')}
          icon={<IconSmile size={16} />}
          color={p.mood}
          value={md ? `${MOOD_FACES[md.mood - 1]} ${t(`mood.${md.mood}` as TKey)}` : undefined}
          unit={md?.symptoms.length ? t('mood.nSymptoms', { n: md.symptoms.length }) : ''}
          when={md?.takenAt}
          spark={tail(m.mood, (x) => x.mood)}
          onClick={() => go('mood')}
        />
      );
    }
    case 'labFlags': {
      const labFlags = latestLabFlags(user.readings, user.profile.sex, 4);
      return (
        <div className="card vital-card" onClick={() => go('labTests')} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && go('labTests')}>
          <div className="top">
            <div className="title">
              <span className="icon-bubble" style={{ background: `color-mix(in srgb, ${p.lab} 14%, transparent)`, color: p.lab }}>
                <IconTestTube size={16} />
              </span>
              {t('dash.card.labFlags')}
            </div>
          </div>
          {labFlags.length ? (
            <div className="dash-labs">
              {labFlags.map(({ r, c }) => {
                const test = LAB_BY_ID[r.test];
                const u = settings.labUnits?.[test.id] && labUnits(test).includes(settings.labUnits[test.id]) ? settings.labUnits[test.id] : test.unit;
                return (
                  <div key={r.id} className="dash-lab">
                    <span className="name">{labName(test, lang.code)}</span>
                    <b className="num nowrap">
                      {fmtLab(test, r, u)} {!test.qual && !test.titer && <small className="faint">{u}</small>}
                    </b>
                    <LevelBadge c={c} />
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="faint">{t('common.noData')}</div>
          )}
        </div>
      );
    }
    case 'medications': {
      const activeMeds = user.medications.filter((x) => !x.stoppedAt);
      const adh = adherence(activeMeds, user.doseLogs, 7, now);
      const sched = adh.reduce((a, d) => a + d.scheduled, 0);
      const taken = adh.reduce((a, d) => a + d.taken, 0);
      return (
        <div className="card vital-card" onClick={() => go('medications')} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && go('medications')}>
          <div className="top">
            <div className="title">
              <span className="icon-bubble" style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}>
                <IconPill size={16} />
              </span>
              {t('nav.medications')}
            </div>
          </div>
          <div className="row" style={{ gap: 16, marginTop: 4 }}>
            <Ring pct={sched ? Math.round((taken / sched) * 100) : null} />
            <div>
              <div className="big-value">
                {activeMeds.length}
                <small>{t('med.active').toLowerCase()}</small>
              </div>
              <div className="faint">{t('dash.adherence7')}</div>
            </div>
          </div>
        </div>
      );
    }
    case 'todayMeds':
      return (
        <div className="card">
          <div className="card-head">
            <h2>{t('dash.todayMeds')}</h2>
            <button className="btn sm ghost" onClick={() => go('medications')}>
              {t('nav.medications')} <span className="fwd">→</span>
            </button>
          </div>
          <ScheduleList day={now} compact />
        </div>
      );
  }
  return <ExtraCard id={id} go={go} />;
}

// ---------------------------------------------------------------------------
// Choosing cards
// ---------------------------------------------------------------------------

function AddCardPanel({ cards, onAdd }: { cards: DashCard[]; onAdd: (c: DashCard) => void }) {
  const { t, lang } = useI18n();
  const m = useMetrics();
  const [q, setQ] = useState('');
  const missing = BASE_CARDS.filter((c) => !cards.includes(c));
  // Lab tests the person already has results for come first.
  const withData = useMemo(() => [...new Set(m.labs.map((r) => r.test))].filter((id) => LAB_BY_ID[id] && !cards.includes(`lab:${id}`)), [m.labs, cards]);
  const found = q.trim() ? searchLabs(q, lang.code).filter((x) => !cards.includes(`lab:${x.id}`)).slice(0, 24) : [];
  return (
    <div className="card dash-add">
      <div className="card-head">
        <h2>{t('dash.addCard')}</h2>
      </div>
      {missing.length > 0 ? (
        <div className="chips">
          {missing.map((c) => (
            <button key={c} className="chip" onClick={() => onAdd(c)}>
              <IconPlus size={14} /> {t(CARD_LABEL[c])}
            </button>
          ))}
        </div>
      ) : (
        <p className="faint" style={{ margin: 0 }}>
          {t('dash.allAdded')}
        </p>
      )}
      <h3 style={{ margin: '16px 0 8px' }}>{t('dash.addLabCard')}</h3>
      {withData.length > 0 && (
        <div className="chips" style={{ marginBottom: 10 }}>
          {withData.map((id) => (
            <button key={id} className="chip" onClick={() => onAdd(`lab:${id}`)}>
              <IconPlus size={14} /> {labName(LAB_BY_ID[id], lang.code)}
            </button>
          ))}
        </div>
      )}
      <div className="search-box">
        <IconSearch size={16} />
        <input className="input" type="search" placeholder={t('labs.searchPh')} aria-label={t('labs.search')} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {found.length > 0 && (
        <div className="chips" style={{ marginTop: 10 }}>
          {found.map((x) => (
            <button key={x.id} className="chip" onClick={() => onAdd(`lab:${x.id}`)}>
              <IconPlus size={14} /> {labName(x, lang.code)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

const QUICK: { kind: VitalKind; key: TKey; icon: (size: number) => ReactNode; color: keyof ReturnType<typeof useChartPalette> }[] = [
  { kind: 'bloodPressure', key: 'vital.bloodPressure', icon: (s) => <IconGauge size={s} />, color: 'sys' },
  { kind: 'heartRate', key: 'vital.heartRate', icon: (s) => <IconPulse size={s} />, color: 'hr' },
  { kind: 'pulse', key: 'vital.pulseRate', icon: (s) => <IconHeartPulse size={s} />, color: 'pulse' },
  { kind: 'bloodSugar', key: 'vital.bloodSugar', icon: (s) => <IconDrop size={s} />, color: 'bs' },
  { kind: 'weight', key: 'vital.weight', icon: (s) => <IconScale size={s} />, color: 'weight' },
  { kind: 'spo2', key: 'vital.spo2', icon: (s) => <IconWind size={s} />, color: 'spo2' },
  { kind: 'temperature', key: 'vital.temperature', icon: (s) => <IconThermometer size={s} />, color: 'temp' },
  { kind: 'mood', key: 'vital.mood', icon: (s) => <IconSmile size={s} />, color: 'mood' },
  { kind: 'lab', key: 'dash.labResult', icon: (s) => <IconTestTube size={s} />, color: 'lab' },
];

/** Which reading each dashboard card is about (for the big Quick add buttons). */
const CARD_KIND: Partial<Record<string, VitalKind>> = {
  bloodPressure: 'bloodPressure',
  heartRate: 'heartRate',
  pulse: 'pulse',
  bloodSugar: 'bloodSugar',
  weight: 'weight',
  bmi: 'weight',
  spo2: 'spo2',
  temperature: 'temperature',
  mood: 'mood',
};
const DEFAULT_TILES: VitalKind[] = ['bloodPressure', 'bloodSugar', 'weight', 'heartRate'];

/** Big buttons for the readings a person tracks: the dashboard cards they chose. */
export function trackedKinds(cards: DashCard[]): VitalKind[] {
  const ks = [...new Set(cards.map((c) => CARD_KIND[c]).filter(Boolean) as VitalKind[])];
  return ks.length ? ks : DEFAULT_TILES;
}

export interface LastValue {
  r?: Reading;
  text?: string;
  c?: Classification;
}

/** The latest reading of each kind, as text in the person's units, with its reference category. */
export function useLastValues(): (kind: VitalKind) => LastValue {
  const m = useMetrics();
  const { t, fmtNum } = useI18n();
  return (kind) => {
    switch (kind) {
      case 'bloodPressure': {
        const r = m.bp.at(-1);
        return r ? { r, text: `${r.systolic}/${r.diastolic} mmHg`, c: m.classifyBP(r) } : {};
      }
      case 'heartRate': {
        const r = m.hr.at(-1);
        return r ? { r, text: `${r.bpm} bpm`, c: m.classifyHR(r.bpm) } : {};
      }
      case 'pulse': {
        const r = m.pulse.at(-1);
        return r ? { r, text: `${r.bpm} bpm`, c: m.classifyHR(r.bpm) } : {};
      }
      case 'bloodSugar': {
        const r = m.bs.at(-1);
        return r ? { r, text: `${fmtNum(m.showG(r.mgdl), m.gDp)} ${m.gLabel}`, c: m.classifyBS(r) } : {};
      }
      case 'weight': {
        const r = m.weight.at(-1);
        const b = m.bmi.at(-1);
        return r ? { r, text: `${fmtNum(m.showW(r.kg), 1)} ${m.wLabel}`, c: b ? m.classifyBMI(b.bmi) : undefined } : {};
      }
      case 'spo2': {
        const r = m.spo2.at(-1);
        return r ? { r, text: `${r.percent}%`, c: m.classifySpo2(r.percent) } : {};
      }
      case 'temperature': {
        const r = m.temp.at(-1);
        return r ? { r, text: `${fmtNum(m.showT(r.celsius), 1)} ${m.tLabel}`, c: m.classifyTemp(r.celsius) } : {};
      }
      case 'mood': {
        const r = m.mood.at(-1);
        return r ? { r, text: `${MOOD_FACES[r.mood - 1]} ${t(`mood.${r.mood}` as TKey)}` } : {};
      }
      default:
        return {};
    }
  };
}

/** Quick add: big buttons with the last value shown (and filled in), plus voice entry. */
function QuickAdd({ cards, simple, onAdd, onVoice }: { cards: DashCard[]; simple?: boolean; onAdd: (k: VitalKind, last?: Reading) => void; onVoice: () => void }) {
  const { t } = useI18n();
  const p = useChartPalette();
  const lastOf = useLastValues();
  const tiles = trackedKinds(cards);
  const others = QUICK.filter((q) => !tiles.includes(q.kind));
  return (
    <div className="card quick-add" data-tour="quick-add">
      <div className="qa-head">
        <div>
          <h2>{t('dash.quickAdd')}</h2>
          <span className="faint qa-sub">{t('dash.quickHint')}</span>
        </div>
        <button className="btn voice-btn" data-tour="voice" onClick={onVoice}>
          <IconMic size={18} /> {t('voice.button')} <span className="pill beta">{t('scan.beta')}</span>
        </button>
      </div>
      <div className="qa-tiles">
        {tiles.map((k) => {
          const q = QUICK.find((x) => x.kind === k)!;
          const last = lastOf(k);
          const color = p[q.color] as string;
          return (
            <button key={k} className="qa-tile" onClick={() => onAdd(k, k === 'mood' ? undefined : last.r)}>
              <span className="icon-bubble" style={{ background: `color-mix(in srgb, ${color} 15%, transparent)`, color }}>
                {q.icon(simple ? 24 : 20)}
              </span>
              <span className="qa-text">
                <span className="qa-name">{t(q.key)}</span>
                <span className="qa-last">
                  {last.text ? (
                    <>
                      {last.c && <TrafficDot c={last.c} />} {t('dash.lastValue', { v: `\u2066${last.text}\u2069` })}
                    </>
                  ) : (
                    t('dash.noneYet')
                  )}
                </span>
              </span>
              <span className="qa-plus" aria-hidden="true">
                <IconPlus size={simple ? 24 : 20} />
              </span>
            </button>
          );
        })}
      </div>
      {!simple && others.length > 0 && (
        <div className="row qa-more">
          <span className="faint">{t('dash.alsoAdd')}</span>
          {others.map((q) => (
            <button key={q.kind} className="btn sm" onClick={() => onAdd(q.kind)}>
              {q.icon(14)} {t(q.key)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Links to the calendar view and the doctor visit summary. */
function ToolLinks({ big }: { big?: boolean }) {
  const { t } = useI18n();
  return (
    <div className={`row tool-links ${big ? 'big' : ''}`}>
      <a className={`btn ${big ? 'lg' : 'sm'}`} href="#/calendar">
        <IconCalendar size={big ? 22 : 15} /> {t('nav.calendar')}
      </a>
      <a className={`btn ${big ? 'lg' : 'sm'}`} href="#/summary">
        <IconDoctor size={big ? 22 : 15} /> {t('nav.summary')}
      </a>
    </div>
  );
}

interface Adding {
  kind: VitalKind;
  prefill?: Reading;
  hint?: string;
}

function useAdding() {
  const { t } = useI18n();
  const [adding, setAdding] = useState<Adding | null>(null);
  const [voice, setVoice] = useState(false);
  const onAdd = (kind: VitalKind, last?: Reading) => setAdding({ kind, prefill: last, hint: last ? t('dash.prefillHint') : undefined });
  const modals = (
    <>
      {adding && <ReadingModal kind={adding.kind} prefill={adding.prefill} prefillHint={adding.hint} onClose={() => setAdding(null)} />}
      {voice && (
        <VoiceModal
          onClose={() => setVoice(false)}
          onReading={(r) => {
            setVoice(false);
            setAdding({ kind: r.kind, prefill: r, hint: t('voice.checkHint') });
          }}
        />
      )}
    </>
  );
  return { onAdd, openVoice: () => setVoice(true), modals };
}

/** Simple mode: big buttons, the latest values and today's medicines. Nothing else. */
function SimpleDashboard({ go }: { go: (page: string) => void }) {
  const { t, fmtRelative } = useI18n();
  const user = useUser();
  const cards = dashboardCards(user);
  const { onAdd, openVoice, modals } = useAdding();
  const lastOf = useLastValues();
  const kinds = trackedKinds(cards);
  const page: Partial<Record<VitalKind, string>> = { mood: 'mood' };
  return (
    <div className="simple-dash">
      <div className="page-head">
        <div>
          <h1>{t('dash.greeting', { name: user.profile.username })}</h1>
          <p>{t('simple.subtitle')}</p>
        </div>
      </div>
      <QuickAdd cards={cards} simple onAdd={onAdd} onVoice={openVoice} />
      <div className="card">
        <div className="card-head">
          <h2>{t('simple.latest')}</h2>
        </div>
        <div className="simple-latest">
          {kinds.map((k) => {
            const l = lastOf(k);
            const q = QUICK.find((x) => x.kind === k)!;
            return (
              <button key={k} className="simple-row" onClick={() => go(page[k] ?? k)}>
                <span className="simple-name">{t(q.key)}</span>
                <span className="simple-val">
                  {l.c && <TrafficDot c={l.c} />}
                  <b>{l.text ?? '–'}</b>
                </span>
                <span className="faint simple-when">{l.r ? fmtRelative(l.r.takenAt) : t('dash.noneYet')}</span>
              </button>
            );
          })}
        </div>
        <DotLegend />
      </div>
      <div className="card">
        <div className="card-head">
          <h2>{t('dash.todayMeds')}</h2>
        </div>
        <ScheduleList day={new Date()} compact />
      </div>
      <ToolLinks big />
      {modals}
    </div>
  );
}

export function Dashboard({ go }: { go: (page: string) => void }) {
  const { t, fmtDate, lang } = useI18n();
  const user = useUser();
  const { setDashboard, settings } = useApp();
  const now = useNow(60000);
  const { onAdd, openVoice, modals } = useAdding();
  const [editing, setEditing] = useState(false);
  const cards = dashboardCards(user);

  if (settings.simpleMode) return <SimpleDashboard go={go} />;

  const save = (next: DashCard[]) => setDashboard(next);
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= cards.length) return;
    const next = [...cards];
    [next[i], next[j]] = [next[j], next[i]];
    save(next);
  };
  const remove = (c: DashCard) => save(cards.filter((x) => x !== c));
  const add = (c: DashCard) => {
    // Today's medicines stays at the bottom as a wide card; others go before it.
    const at = cards.indexOf('todayMeds');
    save(at >= 0 && c !== 'todayMeds' ? [...cards.slice(0, at), c, ...cards.slice(at)] : [...cards, c]);
    toast(t('dash.cardAdded'));
  };
  const cardName = (c: DashCard) => (isLabCard(c) ? (LAB_BY_ID[c.slice(4)] ? labName(LAB_BY_ID[c.slice(4)], lang.code) : c) : t(CARD_LABEL[c as BaseCard]));

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{t('dash.greeting', { name: user.profile.username })}</h1>
          <p>
            {fmtDate(now, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · {t('dash.subtitle')}
          </p>
          <a href="#/about" className="about-link">
            {t('dash.howTo')} <span className="fwd">→</span>
          </a>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <span className="pill">{t('dash.years', { n: user.profile.age })}</span>
          <span className="pill">{t(`eth.${user.profile.ethnicity}` as TKey)}</span>
          <button className={`btn sm ${editing ? 'primary' : ''}`} data-tour="customise" onClick={() => setEditing((e) => !e)} aria-pressed={editing}>
            {editing ? <IconCheck size={15} /> : <IconEdit size={15} />} {editing ? t('dash.doneEditing') : t('dash.customise')}
          </button>
        </div>
      </div>

      <QuickAdd cards={cards} onAdd={onAdd} onVoice={openVoice} />

      {!editing && <DashNotes go={go} />}

      {editing && <div className="notice">{t('dash.editHint')}</div>}

      {cards.length === 0 && !editing ? (
        <div className="card empty">
          <p className="muted" style={{ marginTop: 0 }}>
            {t('dash.noCards')}
          </p>
          <button className="btn primary" onClick={() => setEditing(true)}>
            <IconPlus size={16} /> {t('dash.addCard')}
          </button>
        </div>
      ) : (
        <div className={`grid grid-3 dash-grid ${editing ? 'editing' : ''}`}>
          {cards.map((c, i) => (
            <div key={c} className={`dash-cell ${c === 'todayMeds' ? 'wide' : ''}`}>
              {editing && (
                <div className="dash-tools">
                  <span className="dash-tools-name">{cardName(c)}</span>
                  <button className="btn icon sm" onClick={() => move(i, -1)} disabled={i === 0} aria-label={t('dash.moveEarlier', { name: cardName(c) })} title={t('dash.moveEarlier', { name: cardName(c) })}>
                    <span className="flip-rtl">←</span>
                  </button>
                  <button
                    className="btn icon sm"
                    onClick={() => move(i, 1)}
                    disabled={i === cards.length - 1}
                    aria-label={t('dash.moveLater', { name: cardName(c) })}
                    title={t('dash.moveLater', { name: cardName(c) })}
                  >
                    <span className="flip-rtl">→</span>
                  </button>
                  <button className="btn icon sm danger" onClick={() => remove(c)} aria-label={t('dash.removeCard', { name: cardName(c) })} title={t('dash.removeCard', { name: cardName(c) })}>
                    <IconX size={15} />
                  </button>
                </div>
              )}
              <div className="dash-card-body" inert={editing ? true : undefined}>
                <Card id={c} go={go} />
              </div>
            </div>
          ))}
        </div>
      )}

      {!editing && cards.length > 0 && <DotLegend />}
      {!editing && <ToolLinks />}

      {editing && (
        <>
          <AddCardPanel cards={cards} onAdd={add} />
          <div className="row">
            <button className="btn primary" onClick={() => setEditing(false)}>
              <IconCheck size={16} /> {t('dash.doneEditing')}
            </button>
            {user.dashboard && (
              <button className="btn ghost" onClick={() => setDashboard(undefined)}>
                {t('dash.resetCards')}
              </button>
            )}
          </div>
        </>
      )}

      {modals}
    </>
  );
}
