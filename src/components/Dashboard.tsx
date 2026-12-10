import { latestLabFlags, useLabFormat } from './LabTests';
import { LAB_BY_ID, labName, labUnits } from '../reference/labs';
import { useState, type ReactNode } from 'react';
import { useApp, useUser } from '../store/AppContext';
import type { VitalKind } from '../store/types';
import { adherence } from '../store/medication';
import { useI18n, type TKey } from '../i18n';
import type { Classification } from '../reference/ranges';
import { Sparkline } from './Charts';
import { useMetrics } from './metrics';
import { useChartPalette } from './theme';
import { ReadingModal } from './ReadingModal';
import { ScheduleList } from './Medications';
import { IconBody, IconDrop, IconFlask, IconGauge, IconHeartPulse, IconPill, IconPulse, IconScale, IconSmile, IconThermometer, IconWind, IconTestTube } from './Icons';
import { MOOD_FACES } from './ReadingModal';
import { LevelBadge, Ring, useNow } from './UI';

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
        {value ?? '–'}
        <small>{unit}</small>
      </div>
      <div className="faint">{when ? t('dash.lastUpdated', { time: fmtRelative(when) }) : t('common.noData')}</div>
      <Sparkline values={spark} color={color} />
    </div>
  );
}

export function Dashboard({ go }: { go: (page: string) => void }) {
  const { t, fmtNum, fmtDate, lang } = useI18n();
  const user = useUser();
  const m = useMetrics();
  const p = useChartPalette();
  const now = useNow(60000);
  const [adding, setAdding] = useState<VitalKind | null>(null);
  const last = <T,>(xs: T[]) => xs.at(-1);
  const tail = <T extends { takenAt: string }>(xs: T[], f: (x: T) => number) => xs.slice(-20).map((x) => ({ t: +new Date(x.takenAt), v: f(x) }));

  const bp = last(m.bp);
  const hr = last(m.hr);
  const pr = last(m.pulse);
  const o2 = last(m.spo2);
  const tp = last(m.temp);
  const a1 = last(m.a1c);
  const ld = [...m.chol].reverse().find((x) => x.ldl != null);
  const md = last(m.mood);
  const w = last(m.weight);
  const b = last(m.bmi);
  const bs = last(m.bs);
  const labFlags = latestLabFlags(user.readings, user.profile.sex, 4);
  const fmtLabValue = useLabFormat();
  const { settings } = useApp();
  const activeMeds = user.medications.filter((x) => !x.stoppedAt);
  const adh = adherence(activeMeds, user.doseLogs, 7, now);
  const sched = adh.reduce((a, d) => a + d.scheduled, 0);
  const taken = adh.reduce((a, d) => a + d.taken, 0);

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
        </div>
      </div>

      <div className="card" style={{ padding: '12px 16px' }}>
        <div className="row" style={{ gap: 8 }}>
          <b style={{ fontSize: '0.88rem' }}>{t('dash.quickAdd')}</b>
          <button className="btn sm" onClick={() => setAdding('bloodPressure')}>
            <IconGauge size={14} /> {t('vital.bloodPressure')}
          </button>
          <button className="btn sm" onClick={() => setAdding('heartRate')}>
            <IconPulse size={14} /> {t('vital.heartRate')}
          </button>
          <button className="btn sm" onClick={() => setAdding('pulse')}>
            <IconHeartPulse size={14} /> {t('vital.pulseRate')}
          </button>
          <button className="btn sm" onClick={() => setAdding('bloodSugar')}>
            <IconDrop size={14} /> {t('vital.bloodSugar')}
          </button>
          <button className="btn sm" onClick={() => setAdding('weight')}>
            <IconScale size={14} /> {t('vital.weight')}
          </button>
          <button className="btn sm" onClick={() => setAdding('spo2')}>
            <IconWind size={14} /> {t('vital.spo2')}
          </button>
          <button className="btn sm" onClick={() => setAdding('temperature')}>
            <IconThermometer size={14} /> {t('vital.temperature')}
          </button>
          <button className="btn sm" onClick={() => setAdding('mood')}>
            <IconSmile size={14} /> {t('vital.mood')}
          </button>
        </div>
      </div>

      <div className="grid grid-3">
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
        {o2 && (
          <VitalCard
            title={t('vital.spo2')}
            icon={<IconWind size={16} />}
            color={p.spo2}
            value={String(o2.percent)}
            unit="%"
            c={m.classifySpo2(o2.percent)}
            when={o2.takenAt}
            spark={tail(m.spo2, (x) => x.percent)}
            onClick={() => go('spo2')}
          />
        )}
        {tp && (
          <VitalCard
            title={t('vital.temperature')}
            icon={<IconThermometer size={16} />}
            color={p.temp}
            value={fmtNum(m.showT(tp.celsius), 1)}
            unit={m.tLabel}
            c={m.classifyTemp(tp.celsius)}
            when={tp.takenAt}
            spark={tail(m.temp, (x) => m.showT(x.celsius))}
            onClick={() => go('temperature')}
          />
        )}
        {(a1 || ld) && (
          <VitalCard
            title={a1 ? t('vital.hba1c') : t('lab.ldl')}
            icon={<IconFlask size={16} />}
            color={a1 ? p.a1c : p.lipid}
            value={a1 ? fmtNum(a1.percent, 1) : fmtNum(m.showL(ld!.ldl!), m.lDp)}
            unit={a1 ? '%' : m.gLabel}
            c={a1 ? m.classifyA1c(a1.percent) : m.classifyLipid('ldl', ld!.ldl!)}
            when={a1 ? a1.takenAt : ld!.takenAt}
            spark={a1 ? tail(m.a1c, (x) => x.percent) : tail(m.chol.filter((x) => x.ldl != null), (x) => m.showL(x.ldl!))}
            onClick={() => go('labs')}
          />
        )}
        {md && (
          <VitalCard
            title={t('vital.mood')}
            icon={<IconSmile size={16} />}
            color={p.mood}
            value={`${MOOD_FACES[md.mood - 1]} ${t(`mood.${md.mood}` as TKey)}`}
            unit={md.symptoms.length ? t('mood.nSymptoms', { n: md.symptoms.length }) : ''}
            when={md.takenAt}
            spark={tail(m.mood, (x) => x.mood)}
            onClick={() => go('mood')}
          />
        )}
        {labFlags.length > 0 && (
          <div className="card vital-card" onClick={() => go('labTests')} role="button" tabIndex={0}>
            <div className="top">
              <div className="title">
                <span className="icon-bubble" style={{ background: `color-mix(in srgb, ${p.lab} 14%, transparent)`, color: p.lab }}>
                  <IconTestTube size={16} />
                </span>
                {t('nav.labTests')}
              </div>
            </div>
            <div className="dash-labs">
              {labFlags.map(({ r, c }) => {
                const test = LAB_BY_ID[r.test];
                const u = settings.labUnits?.[test.id] && labUnits(test).includes(settings.labUnits[test.id]) ? settings.labUnits[test.id] : test.unit;
                return (
                  <div key={r.id} className="dash-lab">
                    <span className="name">{labName(test, lang.code)}</span>
                    <b className="num nowrap">
                      {fmtLabValue(test, r, u)} {!test.qual && !test.titer && <small className="faint">{u}</small>}
                    </b>
                    <LevelBadge c={c} />
                  </div>
                );
              })}
            </div>
          </div>
        )}
        <div className="card vital-card" onClick={() => go('medications')} role="button" tabIndex={0}>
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
      </div>

      <div className="card">
        <div className="card-head">
          <h2>{t('dash.todayMeds')}</h2>
          <button className="btn sm ghost" onClick={() => go('medications')}>
            {t('nav.medications')} <span className="fwd">→</span>
          </button>
        </div>
        <ScheduleList day={now} compact />
      </div>

      {adding && <ReadingModal kind={adding} onClose={() => setAdding(null)} />}
    </>
  );
}
