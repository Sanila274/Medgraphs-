import { useI18n, type TKey } from '../i18n';
import { HBA1C_BANDS, SPO2_BANDS, TEMP_BANDS, lipidBands, type Band, type LipidKey } from '../reference/ranges';
import { useMetrics } from './metrics';
import { useChartPalette } from './theme';
import { BandList, SingleVitalPage } from './VitalPages';
import { SourceList } from './Reference';
import { ReferenceBasis, useRefProfile } from './Basis';
import { IconSmile, IconThermometer, IconWind } from './Icons';
import { MOOD_FACES, symptomLabel } from './ReadingModal';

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
// Reference cards for cholesterol and HbA1c (used on the Reference ranges page)
// ---------------------------------------------------------------------------

const LIPIDS: [LipidKey, string][] = [
  ['ldl', 'ldl'],
  ['total', 'chol'],
  ['hdl', 'hdl'],
  ['triglycerides', 'tg'],
];
const LIPID_LABEL: Record<LipidKey, TKey> = { total: 'lab.total', ldl: 'lab.ldl', hdl: 'lab.hdl', triglycerides: 'lab.tg' };

export function LipidReferenceCard({ title }: { title?: string }) {
  const { t } = useI18n();
  const m = useMetrics();
  const profile = useRefProfile();
  return (
    <div className="card">
      <div className="card-head">
        <h2>{title ?? t('common.yourReference')}</h2>
        <span className="pill">NCEP ATP III</span>
      </div>
      {LIPIDS.map(([k, id]) => {
        const lu = m.labUnit(id);
        return (
          <div key={k}>
            <h3 style={{ margin: '10px 0 4px' }}>{t(LIPID_LABEL[k])}</h3>
            <BandList bands={lipidBands(k, profile.sex)} unit={lu.unit} dp={lu.dp} factor={lu.show} minus={Math.pow(10, -lu.dp)} />
          </div>
        );
      })}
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
