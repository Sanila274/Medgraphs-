import { useI18n, type TKey } from '../i18n';
import { useState } from 'react';
import { SOURCES, bmiBands, bmiScheme, bmiSchemeSources, glucoseBands, heartRateBands, heartRateRange } from '../reference/ranges';
import { LAB_CATEGORIES, gradedBands, hasSexRange, labLimits, labName, searchLabs, type LabCategory, type LabTest } from '../reference/labs';
import type { Ethnicity, Sex } from '../store/types';
import { useApp, useUser } from '../store/AppContext';
import { ETHNICITIES } from './Profile';
import { refGlucose } from '../utils';
import { LevelBadge } from './UI';
import { BpReferenceCard, PageHead, PulseReferenceCard } from './VitalPages';
import { A1cReferenceCard, LipidReferenceCard, Spo2ReferenceCard, TempReferenceCard } from './MorePages';
import { IconInfo, IconSearch } from './Icons';
import { RefProfileContext, ReferenceBasis, useRefProfile, type RefProfile } from './Basis';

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

/** Every lab test with its built-in range, for the age, sex shown. */
function LabRangesCard() {
  const { t, fmtNum, lang } = useI18n();
  const profile = useRefProfile();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<LabCategory | 'all'>('all');
  const list = searchLabs(q, lang.code).filter((x) => (cat === 'all' || x.cat === cat) && (x.ref || gradedBands(x.id, profile.sex)));
  const range = (test: LabTest) => {
    const graded = gradedBands(test.id, profile.sex);
    if (graded) {
      const ok = graded.filter((b) => b.level === 'normal');
      const lo = Math.min(...ok.map((b) => b.from));
      const hi = Math.max(...ok.map((b) => b.to));
      return hi === Infinity || hi >= 150 ? `≥ ${fmtNum(lo, test.dp)}` : lo <= 3 ? `< ${fmtNum(hi, test.dp)}` : `${fmtNum(lo, test.dp)} – ${fmtNum(hi, test.dp)}`;
    }
    if (test.qual) return t(`labs.q.${test.qual === 'colour' ? 'yellow' : test.qual === 'clarity' ? 'clear' : test.qual === 'ubg' ? 'normal' : test.qual === 'amount' ? 'nil' : 'negative'}` as TKey);
    const { lo, hi } = labLimits(test, profile.sex);
    if (lo != null && hi != null) return `${fmtNum(lo, test.dp)} – ${fmtNum(hi, test.dp)}`;
    if (hi != null) return `≤ ${fmtNum(hi, test.dp)}`;
    if (lo != null) return `≥ ${fmtNum(lo, test.dp)}`;
    return '–';
  };
  return (
    <div className="card ref-labs">
      <div className="card-head">
        <h2>{t('nav.labTests')}</h2>
        <span className="pill">{t('labs.ageAdult')}</span>
      </div>
      <div className="lab-find" style={{ gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr)' }}>
        <div className="search-box">
          <IconSearch size={16} />
          <input className="input" type="search" placeholder={t('labs.searchPh')} aria-label={t('labs.search')} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="input" aria-label={t('labs.category')} value={cat} onChange={(e) => setCat(e.target.value as LabCategory | 'all')}>
          <option value="all">{t('labs.allCategories')}</option>
          {LAB_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {t(`labs.cat.${c}` as TKey)}
            </option>
          ))}
        </select>
      </div>
      <div className="table-wrap ref-lab-table">
        <table className="table">
          <thead>
            <tr>
              <th>{t('labs.test')}</th>
              <th>{t('ref.expected')}</th>
              <th>{t('labs.unit')}</th>
            </tr>
          </thead>
          <tbody>
            {list.map((x) => (
              <tr key={x.id}>
                <td>
                  <a href={`#/labTests?test=${x.id}`}>{labName(x, lang.code)}</a>
                  {hasSexRange(x) && <span className="faint"> · {profile.sex === 'female' || profile.sex === 'male' ? t(`sex.${profile.sex}` as TKey) : t('ref.bothSexes')}</span>}
                </td>
                <td className="num nowrap">{range(x)}</td>
                <td className="faint nowrap">{x.qual ? '' : x.unit}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!list.length && <p className="faint">{t('labs.noMatch')}</p>}
      </div>
      <p className="faint">{t('labs.reportFirst')}</p>
      {profile.age < 18 && <p className="faint" style={{ marginBottom: 0 }}><b>{t('labs.childWarn')}</b></p>}
    </div>
  );
}

const SEXES: Sex[] = ['female', 'male', 'unspecified'];

/** Choose whose ranges to see: your own (default), or another age, sex and ethnicity to compare. */
function CompareBar({ value, onChange }: { value: RefProfile | null; onChange: (v: RefProfile | null) => void }) {
  const { t } = useI18n();
  const { profile } = useUser();
  const shown = value ?? profile;
  const set = (patch: Partial<RefProfile>) => onChange({ age: shown.age, sex: shown.sex === 'other' ? 'unspecified' : shown.sex, ethnicity: shown.ethnicity, ...patch });
  return (
    <div className={`card ref-compare ${value ? 'comparing' : ''}`}>
      <div className="card-head" style={{ marginBottom: value ? 14 : 0 }}>
        <div>
          <h2>{value ? t('ref.comparing') : t('ref.yours')}</h2>
          <span className="faint">
            {t('dash.years', { n: shown.age })} · {t(`sex.${shown.sex}` as TKey)} · {t(`eth.${shown.ethnicity}` as TKey)}
          </span>
        </div>
        {value ? (
          <button className="btn" onClick={() => onChange(null)}>
            {t('ref.backToMine')}
          </button>
        ) : (
          <button className="btn primary" onClick={() => set({})}>
            {t('ref.compare')}
          </button>
        )}
      </div>
      {value && (
        <div className="ref-compare-fields">
          <div className="field">
            <label htmlFor="cmp-age">
              {t('onboarding.age')}: <b>{value.age}</b>
            </label>
            <input id="cmp-age" type="range" min={1} max={100} value={value.age} onChange={(e) => set({ age: Number(e.target.value) })} />
          </div>
          <div className="field">
            <label>{t('onboarding.sex')}</label>
            <div className="segmented">
              {SEXES.map((x) => (
                <button type="button" key={x} className={value.sex === x ? 'active' : ''} onClick={() => set({ sex: x })} aria-pressed={value.sex === x}>
                  {t(`sex.${x}` as TKey)}
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <label htmlFor="cmp-eth">{t('onboarding.ethnicity')}</label>
            <select id="cmp-eth" className="input" value={value.ethnicity} onChange={(e) => set({ ethnicity: e.target.value as Ethnicity })}>
              {ETHNICITIES.map((x) => (
                <option key={x} value={x}>
                  {t(`eth.${x}` as TKey)}
                </option>
              ))}
            </select>
          </div>
          <p className="faint full" style={{ margin: 0 }}>
            {t('ref.compareHint')}
          </p>
        </div>
      )}
    </div>
  );
}

export function ReferencePage() {
  const { t } = useI18n();
  const { profile } = useUser();
  const [cmp, setCmp] = useState<RefProfile | null>(null);
  return (
    <>
      <PageHead title={t('ref.title')} subtitle={t('ref.subtitle2')} />
      <CompareBar value={cmp} onChange={setCmp} />
      <RefProfileContext.Provider value={cmp}>
        <ReferenceCards key={cmp ? `${cmp.age}-${cmp.sex}-${cmp.ethnicity}` : profile.id} />
      </RefProfileContext.Provider>
    </>
  );
}

function ReferenceCards() {
  const { t, fmtNum } = useI18n();
  const { settings } = useApp();
  const who = useRefProfile();
  const age = who.age;
  const scheme = bmiScheme(age, who.ethnicity);
  const hr = heartRateRange(age);
  const bmi = bmiBands(scheme);
  const g = settings.glucoseUnit;
  const gdp = g === 'mgdl' ? 0 : 1;
  const fmtG = (v: number) => fmtNum(refGlucose(v, g), gdp);
  const noteKey: TKey | null =
    scheme === 'asian' ? 'ref.bmi.asianNote' : scheme === 'niceLower' ? 'ref.bmi.niceNote' : scheme === 'child' ? 'ref.bmi.childNote' : null;

  return (
    <>
      <div className="notice">
        <IconInfo size={18} />
        {t('common.referenceOnly')}
      </div>
      <div className="grid grid-2">
        <BpReferenceCard age={age} title={t('vital.bloodPressure')} />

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

        <div className="card">
          <div className="card-head">
            <h2>{t('vital.bmi')}</h2>
            <span className="pill">{t(`eth.${who.ethnicity}` as TKey)}</span>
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
          <SourceList ids={bmiSchemeSources(scheme)} />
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
        <A1cReferenceCard title={t('vital.hba1c')} />
        <LipidReferenceCard title={t('vital.cholesterol')} />
      </div>
      <LabRangesCard />
    </>
  );
}
