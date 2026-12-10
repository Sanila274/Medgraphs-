import { useMemo, useState } from 'react';
import type { CholesterolReading } from '../store/types';
import { useI18n, type TKey } from '../i18n';
import { HBA1C_BANDS, SPO2_BANDS, TEMP_BANDS, lipidBands, type Band, type LipidKey } from '../reference/ranges';
import { a1cToIfcc, round } from '../utils';
import { useMetrics } from './metrics';
import { useChartPalette } from './theme';
import { BandList, SingleVitalPage } from './VitalPages';
import { SourceList } from './Reference';
import { ReferenceBasis } from './Basis';
import { Segmented } from './UI';
import { IconFlask, IconSmile, IconThermometer, IconWind } from './Icons';
import { MOOD_FACES, symptomLabel } from './ReadingModal';

/** Keeps only the part of each band near the data, so the chart is not stretched down to 0. */
const clipBands = (bands: Band[], values: number[]): Band[] => {
  if (!values.length) return bands;
  const lo = Math.min(...values) * 0.75;
  const hi = Math.max(...values) * 1.25;
  return bands.map((b) => ({ ...b, from: Math.max(b.from, lo), to: Math.min(b.to, hi) })).filter((b) => b.from < b.to);
};

const scaleBands = (bands: Band[], f: (v: number) => number): Band[] => bands.map((b) => ({ ...b, from: f(b.from), to: f(b.to) }));

// ---------------------------------------------------------------------------
// Oxygen saturation
// ---------------------------------------------------------------------------

export function Spo2ReferenceCard({ title }: { title?: string }) {
  const { t } = useI18n();
  return (
    <div className="card">
      <div className="card-head">
        <h2>{title ?? t('common.yourReference')}</h2>
        <span className="pill">WHO · BTS</span>
      </div>
      <BandList bands={SPO2_BANDS.map((b, i) => (i === 2 ? { ...b, to: 100 } : b))} unit="%" minus={1} />
      <p className="faint">{t('ref.spo2.note')}</p>
      <p className="faint" style={{ marginBottom: 0 }}>
        {t('common.referenceOnly')}
      </p>
      <ReferenceBasis kind="spo2" />
      <SourceList ids={['who_spo2', 'bts_o2']} />
    </div>
  );
}

export function Spo2Page() {
  const { t } = useI18n();
  const m = useMetrics();
  const p = useChartPalette();
  return (
    <SingleVitalPage
      title={t('vital.spo2')}
      kind="spo2"
      icon={<IconWind size={26} />}
      color={p.spo2}
      unit="%"
      points={m.spo2.map((x) => ({ id: x.id, takenAt: x.takenAt, v: x.percent, c: m.classifySpo2(x.percent), reading: x }))}
      bands={SPO2_BANDS.map((b) => (b.from === 0 ? { ...b, from: 80 } : b))}
      reference={<Spo2ReferenceCard />}
    />
  );
}

// ---------------------------------------------------------------------------
// Temperature
// ---------------------------------------------------------------------------

export function TempReferenceCard({ title }: { title?: string }) {
  const { t } = useI18n();
  const m = useMetrics();
  return (
    <div className="card">
      <div className="card-head">
        <h2>{title ?? t('common.yourReference')}</h2>
        <span className="pill">NHS</span>
      </div>
      <BandList bands={TEMP_BANDS} unit={m.tLabel} dp={1} factor={m.showT} minus={m.tUnit === 'c' ? 0.1 : 0.2} />
      <p className="faint">{t('ref.temp.note')}</p>
      <p className="faint" style={{ marginBottom: 0 }}>
        {t('common.referenceOnly')}
      </p>
      <ReferenceBasis kind="temp" />
      <SourceList ids={['nhs_fever']} />
    </div>
  );
}

export function TemperaturePage() {
  const { t } = useI18n();
  const m = useMetrics();
  const p = useChartPalette();
  return (
    <SingleVitalPage
      title={t('vital.temperature')}
      kind="temperature"
      icon={<IconThermometer size={26} />}
      color={p.temp}
      unit={m.tLabel}
      dp={1}
      points={m.temp.map((x) => ({ id: x.id, takenAt: x.takenAt, v: m.showT(x.celsius), c: m.classifyTemp(x.celsius), reading: x }))}
      bands={scaleBands(TEMP_BANDS.slice(1, 5), m.showT)}
      extraHeader={t('temp.site')}
      extraCell={(pt) => {
        const r = pt.reading;
        return r?.kind === 'temperature' && r.site ? t(`temp.site.${r.site}` as TKey) : '–';
      }}
      reference={<TempReferenceCard />}
    />
  );
}

// ---------------------------------------------------------------------------
// Lab results: cholesterol and HbA1c
// ---------------------------------------------------------------------------

const LIPIDS: LipidKey[] = ['ldl', 'total', 'hdl', 'triglycerides'];
const LIPID_LABEL: Record<LipidKey, TKey> = { total: 'lab.total', ldl: 'lab.ldl', hdl: 'lab.hdl', triglycerides: 'lab.tg' };

export function LipidReferenceCard({ title }: { title?: string }) {
  const { t } = useI18n();
  const m = useMetrics();
  return (
    <div className="card">
      <div className="card-head">
        <h2>{title ?? t('common.yourReference')}</h2>
        <span className="pill">NCEP ATP III</span>
      </div>
      {LIPIDS.map((k) => (
        <div key={k}>
          <h3 style={{ margin: '10px 0 4px' }}>{t(LIPID_LABEL[k])}</h3>
          <BandList bands={lipidBands(k, m.profile.sex)} unit={m.gLabel} dp={m.lDp} factor={(v) => m.showL(v, k === 'triglycerides')} minus={m.lDp ? 0.01 : 1} />
        </div>
      ))}
      <p className="faint">{t('ref.lipid.note')}</p>
      <p className="faint" style={{ marginBottom: 0 }}>
        {t('common.referenceOnly')}
      </p>
      <ReferenceBasis kind="lipid" />
      <SourceList ids={['ncep_atp3']} />
    </div>
  );
}

export function A1cReferenceCard({ title }: { title?: string }) {
  const { t } = useI18n();
  return (
    <div className="card">
      <div className="card-head">
        <h2>{title ?? t('common.yourReference')}</h2>
        <span className="pill">ADA</span>
      </div>
      <BandList bands={HBA1C_BANDS} unit="%" dp={1} minus={0.1} />
      <p className="faint">{t('ref.a1c.note')}</p>
      <p className="faint" style={{ marginBottom: 0 }}>
        {t('common.referenceOnly')}
      </p>
      <ReferenceBasis kind="a1c" />
      <SourceList ids={['ada']} />
    </div>
  );
}

export function LabsPage() {
  const { t } = useI18n();
  const m = useMetrics();
  const p = useChartPalette();
  const [test, setTest] = useState<'lipids' | 'a1c'>(() => (m.a1c.length && !m.chol.length ? 'a1c' : 'lipids'));
  const [lipid, setLipid] = useState<LipidKey>('ldl');
  const switcher = (
    <div className="row">
      <Segmented
        value={test}
        onChange={setTest}
        options={[
          { value: 'lipids', label: t('vital.cholesterol') },
          { value: 'a1c', label: t('vital.hba1c') },
        ]}
      />
    </div>
  );
  const tg = lipid === 'triglycerides';
  const lipidPoints = useMemo(
    () =>
      m.chol
        .filter((r: CholesterolReading) => r[lipid] != null)
        .map((r) => ({ id: r.id, takenAt: r.takenAt, v: m.showL(r[lipid]!, tg), c: m.classifyLipid(lipid, r[lipid]!), reading: r })),
    [m, lipid, tg],
  );

  if (test === 'a1c')
    return (
      <SingleVitalPage
        title={t('nav.labs')}
        kind="hba1c"
        icon={<IconFlask size={26} />}
        color={p.a1c}
        unit="%"
        dp={1}
        before={switcher}
        points={m.a1c.map((x) => ({ id: x.id, takenAt: x.takenAt, v: x.percent, c: m.classifyA1c(x.percent), reading: x }))}
        defaultRange="all"
        bands={clipBands(HBA1C_BANDS, m.a1c.map((x) => x.percent))}
        extraHeader="mmol/mol"
        extraCell={(pt) => String(round(a1cToIfcc(pt.v), 0))}
        reference={<A1cReferenceCard />}
      />
    );

  return (
    <SingleVitalPage
      title={t('nav.labs')}
      kind="cholesterol"
      icon={<IconFlask size={26} />}
      color={p.lipid}
      unit={m.gLabel}
      dp={m.lDp}
      before={switcher}
      points={lipidPoints}
      defaultRange="all"
      bands={clipBands(scaleBands(lipidBands(lipid, m.profile.sex), (v) => m.showL(v, tg)), lipidPoints.map((x) => x.v))}
      filters={
        <select className="input" style={{ width: 'auto', padding: '6px 10px' }} aria-label={t('lab.which')} value={lipid} onChange={(e) => setLipid(e.target.value as LipidKey)}>
          {LIPIDS.map((k) => (
            <option key={k} value={k}>
              {t(LIPID_LABEL[k])}
            </option>
          ))}
        </select>
      }
      extraHeader={t('lab.panel')}
      extraCell={(pt) => {
        const r = pt.reading;
        if (r?.kind !== 'cholesterol') return '–';
        const f = (v: number | undefined, isTg = false) => (v != null ? String(round(m.showL(v, isTg), m.lDp)) : '–');
        return `${f(r.total)} / ${f(r.ldl)} / ${f(r.hdl)} / ${f(r.triglycerides, true)}`;
      }}
      reference={<LipidReferenceCard />}
    />
  );
}

// ---------------------------------------------------------------------------
// Symptoms and mood
// ---------------------------------------------------------------------------

export function MoodPage() {
  const { t, fmtNum } = useI18n();
  const m = useMetrics();
  const p = useChartPalette();
  const since = Date.now() - 30 * 86400000;
  const counts = new Map<string, number>();
  for (const r of m.mood) if (+new Date(r.takenAt) >= since) for (const s of r.symptoms) counts.set(s, (counts.get(s) ?? 0) + 1);
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
  const max = top[0]?.[1] ?? 1;

  return (
    <SingleVitalPage
      title={t('nav.mood')}
      kind="mood"
      icon={<IconSmile size={26} />}
      color={p.mood}
      unit={t('mood.scale')}
      points={m.mood.map((x) => ({ id: x.id, takenAt: x.takenAt, v: x.mood, reading: x }))}
      extraHeader={t('mood.symptoms')}
      extraCell={(pt) => {
        const r = pt.reading;
        if (r?.kind !== 'mood') return '–';
        const s = r.symptoms.map((x) => symptomLabel(x, t)).join(', ');
        return (
          <span>
            {MOOD_FACES[r.mood - 1]} {s || '–'}
            {r.severity != null && <span className="faint"> · {r.severity}/10</span>}
          </span>
        );
      }}
      reference={
        <div className="card">
          <div className="card-head">
            <h2>{t('mood.topSymptoms')}</h2>
            <span className="pill">{t('range.30d')}</span>
          </div>
          {top.length ? (
            <div className="sym-bars">
              {top.map(([s, n]) => (
                <div className="sym-bar" key={s}>
                  <span className="lbl">{symptomLabel(s, t)}</span>
                  <span className="track">
                    <span className="fill" style={{ width: `${(n / max) * 100}%`, background: p.mood }} />
                  </span>
                  <span className="n">{fmtNum(n, 0)}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="muted">{t('mood.noSymptoms')}</p>
          )}
          <p className="faint" style={{ marginBottom: 0 }}>
            {t('mood.note')}
          </p>
        </div>
      }
    />
  );
}
