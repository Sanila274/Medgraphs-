import { useI18n, type TKey } from '../i18n';
import { PageHead } from './VitalPages';
import { Logo } from './UI';
import {
  IconAlert,
  IconCamera,
  IconChart,
  IconDownload,
  IconGauge,
  IconHistory,
  IconLock,
  IconPill,
  IconTestTube,
  IconUser,
  IconBell,
  IconChange,
} from './Icons';

const CAN: TKey[] = [
  'about.can.vitals',
  'about.can.labs',
  'about.can.scan',
  'about.can.meds',
  'about.can.analysis',
  'about.can.family',
  'about.can.reminders',
  'about.can.offline',
  'about.can.private',
  'about.can.languages',
];

/** Tutorial steps: [title, body, page to open]. */
const STEPS: { k: string; icon: React.ReactNode; page?: string }[] = [
  { k: 'start', icon: <IconUser size={18} />, page: 'settings' },
  { k: 'reading', icon: <IconGauge size={18} />, page: 'bloodPressure' },
  { k: 'meds', icon: <IconPill size={18} />, page: 'medications' },
  { k: 'dose', icon: <IconChange size={18} />, page: 'medications' },
  { k: 'past', icon: <IconHistory size={18} />, page: 'past' },
  { k: 'labs', icon: <IconTestTube size={18} />, page: 'labTests' },
  { k: 'scan', icon: <IconCamera size={18} />, page: 'labTests' },
  { k: 'analysis', icon: <IconChart size={18} />, page: 'analysis' },
  { k: 'reminders', icon: <IconBell size={18} />, page: 'settings' },
  { k: 'install', icon: <IconDownload size={18} /> },
  { k: 'lock', icon: <IconLock size={18} />, page: 'settings' },
  { k: 'family', icon: <IconUser size={18} /> },
];

export function AboutPage() {
  const { t } = useI18n();
  return (
    <>
      <PageHead title={t('about.title')} subtitle={t('about.subtitle')} />

      <div className="card about-hero">
        <Logo large />
        <div>
          <h2 style={{ marginTop: 0 }}>{t('about.whyTitle')}</h2>
          <p>{t('about.why1')}</p>
          <p style={{ marginBottom: 0 }}>{t('about.why2')}</p>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h2>{t('about.canTitle')}</h2>
        </div>
        <ul className="about-can">
          {CAN.map((k) => (
            <li key={k}>{t(k)}</li>
          ))}
        </ul>
      </div>

      <div className="card">
        <div className="card-head">
          <h2>{t('about.howTitle')}</h2>
        </div>
        <p className="faint" style={{ marginTop: 0 }}>
          {t('about.howHint')}
        </p>
        <ol className="about-steps">
          {STEPS.map((s, i) => (
            <li key={s.k}>
              <span className="about-num" aria-hidden="true">
                {i + 1}
              </span>
              <div>
                <h3>
                  <span className="about-icon">{s.icon}</span>
                  {t(`about.step.${s.k}.title` as TKey)}
                </h3>
                <p>{t(`about.step.${s.k}.body` as TKey)}</p>
                {s.page && (
                  <a className="btn sm" href={`#/${s.page}`}>
                    {t('about.open')} <span className="fwd">→</span>
                  </a>
                )}
              </div>
            </li>
          ))}
        </ol>
      </div>

      <div className="grid grid-2">
        <div className="card">
          <h2 style={{ marginTop: 0 }}>{t('about.deviceTitle')}</h2>
          <p style={{ marginBottom: 0 }}>{t('about.deviceBody')}</p>
        </div>
        <div className="card">
          <h2 style={{ marginTop: 0 }}>{t('about.privacyTitle')}</h2>
          <p style={{ marginBottom: 0 }}>{t('about.privacyBody')}</p>
        </div>
      </div>

      <div className="notice warn" role="note">
        <IconAlert size={18} />
        <div>
          <b>{t('about.safetyTitle')}</b> {t('about.safetyBody')}
        </div>
      </div>
    </>
  );
}
