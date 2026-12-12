import { useI18n, type TKey } from '../i18n';
import { PageHead } from './VitalPages';
import { Logo } from './UI';
import { IconMedCard } from './MedicalCard';
import {
  IconAlert,
  IconBook,
  IconUpload,
  IconChart,
  IconDashboard,
  IconDownload,
  IconGauge,
  IconHistory,
  IconLock,
  IconMenu,
  IconPill,
  IconSettings,
  IconTestTube,
  IconText,
  IconUser,
  IconBell,
  IconChange,
  IconCalendar,
  IconCheck,
  IconDoctor,
  IconCompass,
} from './Icons';
import { IconMic } from './Voice';
import { useApp } from '../store/AppContext';
import { IconAppt, IconBox, IconRun, IconTrend, IconWatch } from './IconsMore';

const CAN: TKey[] = [
  'about.can.vitals',
  'about.can.dashboard',
  'about.can.lifestyle',
  'about.can.labs',
  'about.can.scan',
  'about.can.meds',
  'about.can.refill',
  'about.can.care',
  'about.can.interactions',
  'about.can.notes',
  'about.can.import',
  'about.can.card',
  'about.can.analysis',
  'about.can.trends',
  'about.can.reference',
  'about.can.family',
  'about.can.reminders',
  'about.can.offline',
  'about.can.private',
  'about.can.encrypt',
  'about.can.backup',
  'about.can.shortcuts',
  'about.can.languages',
  'about.can.quick',
  'about.can.voice',
  'about.can.undo',
  'about.can.dots',
  'about.can.calendar',
  'about.can.summary',
  'about.can.simple',
];

/** Tutorial steps: title and body keys, and the place "Open" goes to. */
const STEPS: { k: string; icon: React.ReactNode; page?: string }[] = [
  { k: 'start', icon: <IconUser size={18} />, page: 'settings' },
  { k: 'layout', icon: <IconMenu size={18} />, page: 'dashboard' },
  { k: 'dashboard', icon: <IconDashboard size={18} />, page: 'dashboard' },
  { k: 'trends', icon: <IconTrend size={18} />, page: 'dashboard' },
  { k: 'reading', icon: <IconGauge size={18} />, page: 'bloodPressure' },
  { k: 'lifestyle', icon: <IconRun size={18} />, page: 'lifestyle' },
  { k: 'voice', icon: <IconMic size={18} />, page: 'dashboard' },
  { k: 'undo', icon: <IconChange size={18} /> },
  { k: 'dots', icon: <IconCheck size={18} />, page: 'dashboard' },
  { k: 'meds', icon: <IconPill size={18} />, page: 'medications' },
  { k: 'dose', icon: <IconChange size={18} />, page: 'medications' },
  { k: 'refill', icon: <IconBox size={18} />, page: 'medications' },
  { k: 'interactions', icon: <IconAlert size={18} />, page: 'medications?focus=interactions' },
  { k: 'labs', icon: <IconTestTube size={18} />, page: 'labTests' },
  { k: 'scan', icon: <IconUpload size={18} />, page: 'labTests?scan=1' },
  { k: 'past', icon: <IconHistory size={18} />, page: 'past' },
  { k: 'import', icon: <IconWatch size={18} />, page: 'import' },
  { k: 'care', icon: <IconAppt size={18} />, page: 'care' },
  { k: 'card', icon: <IconMedCard size={18} />, page: 'card?edit=1' },
  { k: 'analysis', icon: <IconChart size={18} />, page: 'analysis' },
  { k: 'calendar', icon: <IconCalendar size={18} />, page: 'calendar' },
  { k: 'summary', icon: <IconDoctor size={18} />, page: 'summary' },
  { k: 'reference', icon: <IconBook size={18} />, page: 'reference' },
  { k: 'simple', icon: <IconText size={18} />, page: 'settings?focus=simple' },
  { k: 'textSize', icon: <IconText size={18} />, page: 'settings?focus=text' },
  { k: 'reminders', icon: <IconBell size={18} />, page: 'settings?focus=reminders' },
  { k: 'install', icon: <IconDownload size={18} /> },
  { k: 'shortcuts', icon: <IconDownload size={18} /> },
  { k: 'lock', icon: <IconLock size={18} />, page: 'settings?focus=lock' },
  { k: 'encrypt', icon: <IconLock size={18} />, page: 'settings?focus=lock' },
  { k: 'backup', icon: <IconDownload size={18} />, page: 'settings?focus=backup' },
  { k: 'family', icon: <IconUser size={18} />, page: 'settings' },
];

/** A small picture of the layout: sections on the side, tools along the bottom. */
function LayoutMap() {
  const { t } = useI18n();
  return (
    <div className="card about-map">
      <div className="card-head">
        <h2>{t('about.mapTitle')}</h2>
      </div>
      <div className="about-map-grid">
        <div className="about-map-item">
          <div className="about-map-pic side" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
          </div>
          <div>
            <h3>{t('about.map.sideTitle')}</h3>
            <p>{t('about.map.side')}</p>
            <p>{t('about.map.side2')}</p>
          </div>
        </div>
        <div className="about-map-item">
          <div className="about-map-pic bottom" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
          </div>
          <div>
            <h3>{t('about.map.bottomTitle')}</h3>
            <p>{t('about.map.bottom')}</p>
            <p>{t('about.map.bottom2')}</p>
            <div className="row" style={{ gap: 6 }}>
              <a className="btn sm" href="#/dashboard">
                <IconDashboard size={14} /> {t('nav.dashboard')}
              </a>
              <a className="btn sm" href="#/analysis">
                <IconChart size={14} /> {t('nav.analysis')}
              </a>
              <a className="btn sm" href="#/labTests?scan=1">
                <IconUpload size={14} /> {t('nav.scan')}
              </a>
              <a className="btn sm" href="#/settings">
                <IconSettings size={14} /> {t('nav.settings')}
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AboutPage() {
  const { t } = useI18n();
  const { setSettings } = useApp();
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

      <LayoutMap />

      <div className="card">
        <div className="card-head">
          <h2>{t('about.howTitle')}</h2>
        </div>
        <p className="faint" style={{ marginTop: 0 }}>
          {t('about.howHint')}
        </p>
        <button
          className="btn sm"
          style={{ marginBottom: 12 }}
          onClick={() => {
            setSettings({ tourDone: false });
            window.location.hash = '/dashboard';
          }}
        >
          <IconCompass size={15} /> {t('tour.again')}
        </button>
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
