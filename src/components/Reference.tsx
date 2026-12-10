import { useI18n, type TKey } from '../i18n';
import { SOURCES, bmiBands, bmiSchemeSources, glucoseBands, heartRateBands, heartRateRange } from '../reference/ranges';
import { useMetrics } from './metrics';
import { useApp } from '../store/AppContext';
import { refGlucose } from '../utils';
import { LevelBadge } from './UI';
import { BpReferenceCard, PageHead, PulseReferenceCard } from './VitalPages';
import { A1cReferenceCard, LipidReferenceCard, Spo2ReferenceCard, TempReferenceCard } from './MorePages';
import { IconInfo } from './Icons';
import { ReferenceBasis } from './Basis';

export function SourceList({ ids }: { ids: string[] }) {
  const { t } = useI18n();
  return (
    <div className="sources">
      <b>{t('common.sources')}</b>
      {ids.map((id) => {
        const s = SOURCES[id];
        return s ? (
          <a key={id} href={s.url} target="_blank" rel="noreferrer noopener">
            {s.title}
          </a>
        ) : null;
      })}
    </div>
  );
}

export function ReferencePage() {
  const { t, fmtNum } = useI18n();
  const { settings } = useApp();
  const m = useMetrics();
  const age = m.profile.age;
  const hr = heartRateRange(age);
  const bmi = bmiBands(m.scheme);
  const g = settings.glucoseUnit;
  const gdp = g === 'mgdl' ? 0 : 1;
  const fmtG = (v: number) => fmtNum(refGlucose(v, g), gdp);
  const noteKey: TKey | null =
    m.scheme === 'asian' ? 'ref.bmi.asianNote' : m.scheme === 'niceLower' ? 'ref.bmi.niceNote' : m.scheme === 'child' ? 'ref.bmi.childNote' : null;

  return (
    <>
      <PageHead title={t('ref.title')} subtitle={t('ref.subtitle', { age })} />
      <div className="notice">
        <IconInfo size={18} />
        {t('common.referenceOnly')}
      </div>
      <div className="grid grid-2">
        <BpReferenceCard age={age} />

        <div className="card">
          <div className="card-head">
            <h2>{t('vital.heartRate')}</h2>
            <span className="pill">{t(hr.groupKey as TKey)}</span>
          </div>
          {heartRateBands(age).map((b, i) => (
            <div className="ref-row" key={b.labelKey}>
              <LevelBadge c={b} />
              <span className="r">
                {i === 0 ? `< ${b.to}` : i === 2 ? `> ${b.from}` : `${b.from} – ${b.to}`} <span className="faint">bpm</span>
              </span>
            </div>
          ))}
          {age >= 16 && <p className="faint">{t('ref.hr.athletes')}</p>}
          <ReferenceBasis kind="hr" />
          <SourceList ids={[hr.sourceId]} />
        </div>

        <PulseReferenceCard age={age} title={t('vital.pulseRate')} />
        <Spo2ReferenceCard title={t('vital.spo2')} />
        <TempReferenceCard title={t('vital.temperature')} />
        <LipidReferenceCard title={t('vital.cholesterol')} />
        <A1cReferenceCard title={t('vital.hba1c')} />

        <div className="card">
          <div className="card-head">
            <h2>{t('vital.bmi')}</h2>
            <span className="pill">{t(`eth.${m.profile.ethnicity}` as TKey)}</span>
          </div>
          {bmi.map((b, i) => (
            <div className="ref-row" key={b.labelKey}>
              <LevelBadge c={b} />
              <span className="r">
                {i === 0 ? `< ${b.to}` : i === bmi.length - 1 ? `≥ ${b.from}` : `${b.from} – ${(b.to - 0.1).toFixed(1)}`}{' '}
                <span className="faint">kg/m²</span>
              </span>
            </div>
          ))}
          {noteKey && <p className="muted">{t(noteKey)}</p>}
          <ReferenceBasis kind="bmi" />
          <SourceList ids={bmiSchemeSources(m.scheme)} />
        </div>

        <div className="card">
          <div className="card-head">
            <h2>{t('vital.bloodSugar')}</h2>
            <span className="pill">{g === 'mgdl' ? 'mg/dL' : 'mmol/L'}</span>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>{t('ref.category')}</th>
                  <th>{t('ref.fastingOrPre')}</th>
                  <th>{t('ref.afterOrRandom')}</th>
                </tr>
              </thead>
              <tbody>
                {glucoseBands('fasting').map((b, i) => {
                  const a = glucoseBands('afterMeal')[i];
                  const fmt = (x: typeof b, idx: number, n: number) =>
                    idx === 0 ? `< ${fmtG(x.to)}` : idx === n - 1 ? `≥ ${fmtG(x.from)}` : `${fmtG(x.from)} – ${fmtNum(refGlucose(x.to, g) - (gdp ? 0.1 : 1), gdp)}`;
                  return (
                    <tr key={b.labelKey}>
                      <td>
                        <LevelBadge c={b} />
                      </td>
                      <td className="num">{fmt(b, i, 5)}</td>
                      <td className="num">{fmt(a, i, 5)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="faint">{t('ref.bs.note')}</p>
          <ReferenceBasis kind="bs" />
          <SourceList ids={['ada', 'who_dm']} />
        </div>
      </div>
    </>
  );
}
