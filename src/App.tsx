import { useEffect, useState, type ReactNode } from 'react';
import { AppProvider, useApp } from './store/AppContext';
import { I18nProvider, useI18n, type TKey } from './i18n';
import { ThemeContext, type ResolvedTheme } from './components/theme';
import { Onboarding, LanguageSelect, ThemeToggle, PersonSwitcher } from './components/Profile';
import { AnalysisPage } from './components/Analysis';
import { PastRecordsPage } from './components/PastRecords';
import { Dashboard } from './components/Dashboard';
import { BloodPressurePage, BloodSugarPage, HeartRatePage, PulsePage, WeightPage } from './components/VitalPages';
import { MedicationsPage } from './components/Medications';
import { ReferencePage } from './components/Reference';
import { SettingsPage } from './components/Settings';
import { Credit, Logo, ToastHost, useNow } from './components/UI';
import {
  IconBook,
  IconDashboard,
  IconDrop,
  IconGauge,
  IconPill,
  IconPulse,
  IconScale,
  IconSettings,
  IconChart,
  IconHistory,
  IconHeartPulse,
} from './components/Icons';
import { deviceTimeZone } from './utils';

type Page =
  | 'dashboard'
  | 'bloodPressure'
  | 'heartRate'
  | 'pulse'
  | 'bloodSugar'
  | 'weight'
  | 'bmi'
  | 'medications'
  | 'analysis'
  | 'past'
  | 'reference'
  | 'settings';

const NAV: { id: Page; key: TKey; icon: ReactNode; mobile?: boolean }[] = [
  { id: 'dashboard', key: 'nav.dashboard', icon: <IconDashboard />, mobile: true },
  { id: 'bloodPressure', key: 'nav.bloodPressure', icon: <IconGauge />, mobile: true },
  { id: 'heartRate', key: 'nav.heartRate', icon: <IconPulse />, mobile: true },
  { id: 'pulse', key: 'nav.pulse', icon: <IconHeartPulse />, mobile: true },
  { id: 'bloodSugar', key: 'nav.bloodSugar', icon: <IconDrop />, mobile: true },
  { id: 'weight', key: 'nav.weightBmi', icon: <IconScale />, mobile: true },
  { id: 'medications', key: 'nav.medications', icon: <IconPill />, mobile: true },
  { id: 'analysis', key: 'nav.analysis', icon: <IconChart />, mobile: true },
  { id: 'past', key: 'nav.past', icon: <IconHistory />, mobile: true },
  { id: 'reference', key: 'nav.reference', icon: <IconBook />, mobile: true },
  { id: 'settings', key: 'nav.settings', icon: <IconSettings />, mobile: true },
];

function useResolvedTheme(): ResolvedTheme {
  const { settings } = useApp();
  const [sysDark, setSysDark] = useState(() => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const fn = (e: MediaQueryListEvent) => setSysDark(e.matches);
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  }, []);
  const resolved: ResolvedTheme = settings.theme === 'system' ? (sysDark ? 'dark' : 'light') : settings.theme;
  useEffect(() => {
    document.documentElement.dataset.theme = resolved;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolved === 'dark' ? '#0a0f1c' : '#f4f6fb');
  }, [resolved]);
  return resolved;
}

function usePage(): [Page, (p: string) => void] {
  const read = () => {
    const h = window.location.hash.replace('#/', '').replace('#', '') as Page;
    return NAV.some((n) => n.id === h) ? h : 'dashboard';
  };
  const [page, setPage] = useState<Page>(read);
  useEffect(() => {
    const fn = () => setPage(read());
    window.addEventListener('hashchange', fn);
    return () => window.removeEventListener('hashchange', fn);
  }, []);
  const go = (p: string) => {
    window.location.hash = `/${p}`;
    window.scrollTo({ top: 0 });
  };
  return [page, go];
}

function Clock() {
  const now = useNow(1000);
  const { fmtDate, lang } = useI18n();
  const time = new Intl.DateTimeFormat(lang.locale, { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(now);
  return (
    <div className="clock" title={deviceTimeZone()}>
      <span className="live-dot" />
      <b>{time}</b>
      <span className="hide-mobile">{fmtDate(now, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
      <span className="tz faint">{deviceTimeZone()}</span>
    </div>
  );
}

function Brand() {
  return (
    <div className="brand">
      <Logo />
      <div className="brand-name">
        Med<span>Analytics</span>
      </div>
    </div>
  );
}

function Shell({ resolved }: { resolved: ResolvedTheme }) {
  const { t } = useI18n();
  const { user, state } = useApp();
  const [page, go] = usePage();
  const [adding, setAdding] = useState(false);
  const peopleCount = Object.keys(state.users).length;
  const [countWhenAdding, setCountWhenAdding] = useState(peopleCount);

  // Leave "add person" once the new profile exists.
  useEffect(() => {
    if (adding && peopleCount > countWhenAdding) {
      setAdding(false);
      go('dashboard');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adding, peopleCount, countWhenAdding]);

  if (!user) return <Onboarding resolved={resolved} />;
  if (adding)
    return (
      <>
        <Onboarding resolved={resolved} onCancel={() => setAdding(false)} />
        <ToastHost />
      </>
    );

  let content: ReactNode;
  switch (page) {
    case 'bloodPressure':
      content = <BloodPressurePage />;
      break;
    case 'heartRate':
      content = <HeartRatePage />;
      break;
    case 'pulse':
      content = <PulsePage />;
      break;
    case 'bloodSugar':
      content = <BloodSugarPage />;
      break;
    case 'weight':
      content = <WeightPage />;
      break;
    case 'bmi': // BMI now lives in the weight section
      content = <WeightPage />;
      break;
    case 'medications':
      content = <MedicationsPage />;
      break;
    case 'analysis':
      content = <AnalysisPage key={user.profile.id} />;
      break;
    case 'past':
      content = <PastRecordsPage />;
      break;
    case 'reference':
      content = <ReferencePage />;
      break;
    case 'settings':
      content = <SettingsPage key={user.profile.id} />;
      break;
    default:
      content = <Dashboard go={go} />;
  }

  return (
    <div className="shell">
      <aside className="sidebar">
        <Brand />
        {NAV.map((n, i) => (
          <div key={n.id}>
            {i === 6 || i === 9 ? <div className="nav-sep" /> : null}
            <button className={`nav-item ${page === n.id ? 'active' : ''}`} onClick={() => go(n.id)} aria-current={page === n.id ? 'page' : undefined}>
              {n.icon}
              {t(n.key)}
            </button>
          </div>
        ))}
        <div className="sidebar-foot">{t('app.tagline')}</div>
      </aside>
      <div className="main">
        <header className="topbar">
          <div className="mobile-brand">
            <Logo />
          </div>
          <Clock />
          <span className="spacer" />
          <div className="hide-mobile">
            <LanguageSelect compact />
          </div>
          <ThemeToggle resolved={resolved} />
          <PersonSwitcher
            onAdd={() => {
              setCountWhenAdding(peopleCount);
              setAdding(true);
            }}
            onManage={() => go('settings')}
          />
        </header>
        <main className="content" key={page + user.profile.id}>
          {content}
        </main>
        <Credit />
      </div>
      <nav className="bottom-nav">
        {NAV.filter((n) => n.mobile).map((n) => (
          <button key={n.id} className={page === n.id ? 'active' : ''} onClick={() => go(n.id)}>
            {n.icon}
            {t(n.key)}
          </button>
        ))}
      </nav>
      <ToastHost />
    </div>
  );
}

function Themed() {
  const resolved = useResolvedTheme();
  const { settings } = useApp();
  return (
    <I18nProvider code={settings.language}>
      <ThemeContext.Provider value={resolved}>
        <Shell resolved={resolved} />
      </ThemeContext.Provider>
    </I18nProvider>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Themed />
    </AppProvider>
  );
}
