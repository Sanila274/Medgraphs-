import { useUser } from '../store/AppContext';
import { useI18n, type TKey } from '../i18n';
import { bmiScheme, bpUsesAdultThresholds, heartRateRange } from '../reference/ranges';

export type BasisKind = 'bp' | 'hr' | 'pulse' | 'bmi' | 'bs' | 'spo2' | 'temp' | 'lipid' | 'a1c';

/**
 * Explains which published standard a reference range comes from, which age
 * group it is for, and which population it applies to, for the active person.
 */
export function ReferenceBasis({ kind }: { kind: BasisKind }) {
  const { t } = useI18n();
  const { profile } = useUser();
  const age = profile.age;
  const eth = t(`eth.${profile.ethnicity}` as TKey);

  let standard: string;
  let ageGroup: string;
  let population: string;

  switch (kind) {
    case 'bp':
      if (bpUsesAdultThresholds(age)) {
        standard = t('basis.bp.adult');
        ageGroup = t('basis.bp.ageAdult');
      } else {
        standard = t('basis.bp.child');
        ageGroup = t('basis.bp.ageChild');
      }
      population = t('basis.pop.all');
      break;
    case 'hr':
    case 'pulse': {
      const r = heartRateRange(age);
      standard = r.sourceId === 'aha_pals' ? t('basis.hr.child') : t('basis.hr.adult');
      if (kind === 'pulse') standard += ' · ' + t('basis.pulse.same');
      ageGroup = t(r.groupKey as TKey);
      population = t('basis.pop.all');
      break;
    }
    case 'bmi': {
      const s = bmiScheme(age, profile.ethnicity);
      standard = t(`basis.bmi.${s}` as TKey);
      ageGroup = s === 'child' ? t('basis.bmi.ageChild') : t('basis.bmi.ageAdult');
      population =
        s === 'asian'
          ? t('basis.pop.asian', { eth })
          : s === 'niceLower'
            ? t('basis.pop.niceLower', { eth })
            : s === 'child'
              ? t('basis.pop.child')
              : t('basis.pop.general', { eth });
      break;
    }
    case 'spo2':
      standard = t('basis.spo2.std');
      ageGroup = t('basis.spo2.age');
      population = t('basis.spo2.pop');
      break;
    case 'temp':
      standard = t('basis.temp.std');
      ageGroup = t('basis.temp.age');
      population = t('basis.pop.all');
      break;
    case 'lipid':
      standard = t('basis.lipid.std');
      ageGroup = t('basis.lipid.age');
      population = profile.sex === 'female' ? t('basis.lipid.popF') : t('basis.lipid.pop');
      break;
    case 'a1c':
      standard = t('basis.a1c.std');
      ageGroup = t('basis.a1c.age');
      population = t('basis.a1c.pop');
      break;
    case 'bs':
      standard = t('basis.bs.std');
      ageGroup = t('basis.bs.age');
      population = t('basis.pop.glucose');
      break;
  }

  return (
    <div className="basis">
      <div className="title">{t('basis.title')}</div>
      <span className="k">{t('basis.standard')}</span>
      <span>{standard}</span>
      <span className="k">{t('basis.ageGroup')}</span>
      <span>
        {ageGroup} <span className="faint">({t('basis.yourAge', { age })})</span>
      </span>
      <span className="k">{t('basis.population')}</span>
      <span>{population}</span>
    </div>
  );
}
