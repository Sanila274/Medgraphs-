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
  IconInfo,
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
  IconWind,
  IconThermometer,
  IconSmile,
  IconTestTube,
  IconUpload,
  IconChevron,
  IconMenu,
  IconMore,
  IconX,
  IconCalendar,
  IconDoctor,
} from './components/Icons';
import { LabTestsPage } from './components/LabTests';
import { AboutPage } from './components/About';
import { MoodPage, Spo2Page, TemperaturePage } from './components/MorePages';
import { ScanReportModal } from './components/ScanReport';
import { LAB_CATEGORIES } from './reference/labs';
import { LockGate } from './components/Lock';
import { CardQuickButton, IconMedCard, MedicalCardPage } from './components/MedicalCard';
import { CalendarPage } from './components/Calendar';
import { SummaryPage } from './components/Summary';
import { Tour } from './components/Tour';
import { ReminderRunner } from './components/Reminders';
import { UPDATE_EVENT } from './pwa';
import { IconAppt, IconRun, IconWatch } from './components/IconsMore';
import { LifestylePage } from './components/Lifestyle';
import { CarePage } from './components/Care';
import { ImportHealthPage } from './components/ImportHealth';
import { EventReminderRunner } from './components/EventReminders';
import { ShortcutAdd } from './components/Shortcuts';
import { deviceTimeZone } from './utils';

type Page =
  | 'dashboard'
  | 'bloodPressure'
  | 'heartRate'
  | 'pulse'
  | 'spo2'
  | 'temperature'
  | 'bloodSugar'
  | 'labTests'
  | 'mood'
  | 'weight'
  | 'medications'
  | 'analysis'
  | 'past'
  | 'card'
  | 'reference'
  | 'settings'
  | 'about'
  | 'calendar'
  | 'summary'
  | 'lifestyle'
  | 'care'
  | 'import';

interface NavItem {
  id: Page;
  key: TKey;
  icon: ReactNode;
}

/** Sections in the side panel (computer) and the ☰ menu (phone), in groups. */
export const NAV_GROUPS: { key: TKey; items: NavItem[] }[] = [
  {
    key: 'nav.group.vitals',
    items: [
      { id: 'bloodPressure', key: 'nav.bloodPressure', icon: <IconGauge /> },
      { id: 'heartRate', key: 'nav.heartRate', icon: <IconPulse /> },
      { id: 'pulse', key: 'nav.pulse', icon: <IconHeartPulse /> },
      { id: 'spo2', key: 'nav.spo2', icon: <IconWind /> },
      { id: 'temperature', key: 'nav.temperature', icon: <IconThermometer /> },
      { id: 'bloodSugar', key: 'nav.bloodSugar', icon: <IconDrop /> },
      { id: 'weight', key: 'nav.weightBmi', icon: <IconScale /> },
    ],
  },
  {
    key: 'nav.group.health',
    items: [
      { id: 'labTests', key: 'nav.labTests', icon: <IconTestTube /> },
      { id: 'medications', key: 'nav.medications', icon: <IconPill /> },
      { id: 'mood', key: 'nav.mood', icon: <IconSmile /> },
      { id: 'lifestyle', key: 'nav.lifestyle', icon: <IconRun /> },
      { id: 'care', key: 'nav.care', icon: <IconAppt /> },
    ],
  },
  {
    key: 'nav.group.records',
    items: [
      { id: 'card', key: 'nav.card', icon: <IconMedCard /> },
      { id: 'calendar', key: 'nav.calendar', icon: <IconCalendar /> },
      { id: 'summary', key: 'nav.summary', icon: <IconDoctor /> },
      { id: 'past', key: 'nav.past', icon: <IconHistory /> },
      { id: 'reference', key: 'nav.reference', icon: <IconBook /> },
      { id: 'import', key: 'nav.import', icon: <IconWatch /> },
    ],
  },
];

const PAGES: Page[] = ['dashboard', 'analysis', 'settings', 'about', ...NAV_GROUPS.flatMap((g) => g.items.map((i) => i.id))];
/** Old addresses that moved: BMI lives in Weight & BMI, and "Lab results" is now part of Lab tests. */
const MOVED: Record<string, string> = { bmi: 'weight', labs: 'labTests?cat=lipids', scan: 'labTests?scan=1' };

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

function usePage(): [Page, string, (p: string) => void] {
  const read = (): [Page, string] => {
    const raw = window.location.hash.replace('#/', '').replace('#', '');
    const [h, q = ''] = raw.split('?');
    if (MOVED[h]) {
      window.history.replaceState(null, '', `#/${MOVED[h]}`);
      const [p2, q2 = ''] = MOVED[h].split('?');
      return [p2 as Page, q2];
    }
    return PAGES.includes(h as Page) ? [h as Page, q] : ['dashboard', ''];
  };
  const [[page, query], setPage] = useState<[Page, string]>(read);
  useEffect(() => {
    const fn = () => setPage(read());
    window.addEventListener('hashchange', fn);
    return () => window.removeEventListener('hashchange', fn);
  }, []);
  const go = (p: string) => {
    window.location.hash = `/${p}`;
    window.scrollTo({ top: 0 });
  };
  return [page, query, go];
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
  const { t } = useI18n();
  return (
    <a className="brand" href="#/dashboard" aria-label="MedAnalytics">
      <Logo />
      <div>
        <div className="brand-name">
          Med<span>Analytics</span>
        </div>
        <div className="brand-sub">{t('app.brandSub')}</div>
      </div>
    </a>
  );
}

/** Sections shown in simple mode: only the essentials. */
const SIMPLE_PAGES: Page[] = ['bloodPressure', 'heartRate', 'bloodSugar', 'weight', 'medications', 'calendar', 'summary', 'card'];

/** Every section, grouped; Lab tests can open to show its groups of tests. */
function SectionNav({ page, query, go }: { page: Page; query: string; go: (p: string) => void }) {
  const { t } = useI18n();
  const { settings } = useApp();
  const [labsOpen, setLabsOpen] = useState(page === 'labTests');
  const cat = new URLSearchParams(query).get('cat');
  const item = (n: NavItem) => (
    <button key={n.id} className={`nav-item ${page === n.id && !(n.id === 'labTests' && cat) ? 'active' : ''}`} onClick={() => go(n.id)} aria-current={page === n.id ? 'page' : undefined}>
      {n.icon}
      <span className="nav-label">{t(n.key)}</span>
    </button>
  );
  return (
    <nav className="section-nav" aria-label={t('nav.sections')}>
      {item({ id: 'dashboard', key: 'nav.dashboard', icon: <IconDashboard /> })}
      {settings.simpleMode && (
        <div className="nav-group">
          {NAV_GROUPS.flatMap((g) => g.items)
            .filter((n) => SIMPLE_PAGES.includes(n.id))
            .map((n) => item(n))}
          <a className="nav-simple-note" href="#/settings?focus=simple">
            {t('simple.navNote')}
          </a>
        </div>
      )}
      {!settings.simpleMode && NAV_GROUPS.map((g) => (
        <div key={g.key} className="nav-group">
          <div className="nav-group-title">{t(g.key)}</div>
          {g.items.map((n) =>
            n.id === 'labTests' ? (
              <div key={n.id}>
                <div className="nav-row">
                  {item(n)}
                  <button
                    className={`nav-expand ${labsOpen ? 'open' : ''}`}
                    onClick={() => setLabsOpen((o) => !o)}
                    aria-expanded={labsOpen}
                    aria-label={t('nav.showTestGroups')}
                    title={t('nav.showTestGroups')}
                  >
                    <IconChevron size={16} />
                  </button>
                </div>
                {labsOpen && (
                  <div className="nav-sub">
                    {LAB_CATEGORIES.map((c) => (
                      <button key={c} className={`nav-subitem ${page === 'labTests' && cat === c ? 'active' : ''}`} onClick={() => go(`labTests?cat=${c}`)}>
                        {t(`labs.cat.${c}` as TKey)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              item(n)
            ),
          )}
        </div>
      ))}
    </nav>
  );
}

/** Bottom bar: Dashboard, Analysis, Scan a report and More (About, Settings). */
function BottomBar({ page, go, onScan }: { page: Page; go: (p: string) => void; onScan: () => void }) {
  const { t } = useI18n();
  const { settings } = useApp();
  const simple = !!settings.simpleMode;
  const [more, setMore] = useState(false);
  useEffect(() => {
    if (!more) return;
    const close = (e: KeyboardEvent) => e.key === 'Escape' && setMore(false);
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [more]);
  const open = (p: string) => {
    setMore(false);
    go(p);
  };
  return (
    <>
      {more && <div className="more-backdrop" onClick={() => setMore(false)} />}
      <nav className="bottom-nav" aria-label={t('nav.tools')}>
        <div className="dock">
        <button className={page === 'dashboard' ? 'active' : ''} onClick={() => open('dashboard')} aria-current={page === 'dashboard' ? 'page' : undefined}>
          <IconDashboard />
          {t('nav.dashboard')}
        </button>
        {simple ? (
          <button className={page === 'medications' ? 'active' : ''} onClick={() => open('medications')} aria-current={page === 'medications' ? 'page' : undefined}>
            <IconPill />
            {t('nav.medications')}
          </button>
        ) : (
          <button className={page === 'analysis' ? 'active' : ''} onClick={() => open('analysis')} aria-current={page === 'analysis' ? 'page' : undefined}>
            <IconChart />
            {t('nav.analysis')}
          </button>
        )}
        {!simple && <button onClick={onScan}>
          <span className="bn-icon">
            <IconUpload />
            <span className="pill beta">{t('scan.beta')}</span>
          </span>
          <span className="bn-label">{t('nav.scan')}</span>
        </button>}
        <button className={more || page === 'about' || page === 'settings' || page === 'summary' ? 'active' : ''} onClick={() => setMore((m) => !m)} aria-expanded={more} aria-haspopup="menu" data-tour="more">
          <IconMore />
          {t('nav.more')}
        </button>
        {more && (
          <div className="more-menu" role="menu">
            <button role="menuitem" className={page === 'summary' ? 'active' : ''} onClick={() => open('summary')}>
              <IconDoctor /> {t('nav.summary')}
            </button>
            <button role="menuitem" className={page === 'about' ? 'active' : ''} onClick={() => open('about')}>
              <IconInfo /> {t('nav.about')}
            </button>
            <button role="menuitem" className={page === 'settings' ? 'active' : ''} onClick={() => open('settings')}>
              <IconSettings /> {t('nav.settings')}
            </button>
          </div>
        )}
        </div>
      </nav>
    </>
  );
}

function Shell({ resolved }: { resolved: ResolvedTheme }) {
  const { t } = useI18n();
  const { user, state, settings } = useApp();
  const [page, query, go] = usePage();
  // The first-run tour starts once the dashboard has drawn.
  const [tourReady, setTourReady] = useState(false);
  useEffect(() => {
    setTourReady(false);
    if (settings.tourDone || page !== 'dashboard') return;
    const id = setTimeout(() => setTourReady(true), 700);
    return () => clearTimeout(id);
  }, [settings.tourDone, page]);
  const [adding, setAdding] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [scanning, setScanning] = useState(false);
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

  // Close the phone menu when the page changes or Escape is pressed.
  useEffect(() => setDrawer(false), [page, query]);
  useEffect(() => {
    if (!drawer) return;
    const close = (e: KeyboardEvent) => e.key === 'Escape' && setDrawer(false);
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [drawer]);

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
    case 'spo2':
      content = <Spo2Page />;
      break;
    case 'temperature':
      content = <TemperaturePage />;
      break;
    case 'labTests':
      content = <LabTestsPage />;
      break;
    case 'about':
      content = <AboutPage />;
      break;
    case 'mood':
      content = <MoodPage />;
      break;
    case 'bloodSugar':
      content = <BloodSugarPage />;
      break;
    case 'weight':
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
    case 'card':
      content = <MedicalCardPage />;
      break;
    case 'reference':
      content = <ReferencePage />;
      break;
    case 'calendar':
      content = <CalendarPage key={user.profile.id} />;
      break;
    case 'summary':
      content = <SummaryPage key={user.profile.id} />;
      break;
    case 'settings':
      content = <SettingsPage key={user.profile.id} />;
      break;
    case 'lifestyle':
      content = <LifestylePage />;
      break;
    case 'care':
      content = <CarePage />;
      break;
    case 'import':
      content = <ImportHealthPage />;
      break;
    default:
      content = <Dashboard go={go} />;
  }

  return (
    <div className="shell">
      <aside className={`sidebar ${drawer ? 'open' : ''}`} aria-label={t('nav.sections')}>
        <div className="sidebar-top">
          <Brand />
          <button className="btn icon ghost drawer-close" onClick={() => setDrawer(false)} aria-label={t('common.close')}>
            <IconX />
          </button>
        </div>
        <SectionNav page={page} query={query} go={go} />
        <div className="sidebar-foot">{t('app.tagline')}</div>
      </aside>
      {drawer && <div className="drawer-backdrop" onClick={() => setDrawer(false)} />}
      <div className="main">
        <header className="topbar">
          <button className="btn icon menu-btn" onClick={() => setDrawer(true)} aria-label={t('nav.menu')} aria-expanded={drawer}>
            <IconMenu />
          </button>
          <a className="mobile-brand" href="#/dashboard" aria-label="MedAnalytics">
            <Logo />
            <div className="mb-text">
              <div className="brand-name">
                Med<span>Analytics</span>
              </div>
              <Clock />
            </div>
          </a>
          <div className="hide-mobile">
            <Clock />
          </div>
          <span className="spacer" />
          <div className="hide-mobile">
            <LanguageSelect compact />
          </div>
          <CardQuickButton />
          <ThemeToggle resolved={resolved} />
          <PersonSwitcher
            onAdd={() => {
              setCountWhenAdding(peopleCount);
              setAdding(true);
            }}
            onManage={() => go('settings')}
          />
        </header>
        <main className="content" key={page + query + user.profile.id}>
          {content}
        </main>
        <Credit />
      </div>
      <BottomBar page={page} go={go} onScan={() => setScanning(true)} />
      {scanning && <ScanReportModal onClose={() => setScanning(false)} />}
      {tourReady && !settings.tourDone && page === 'dashboard' && <Tour />}
      <ShortcutAdd query={query} />
      <ToastHost />
    </div>
  );
}

function UpdateBanner() {
  const { t } = useI18n();
  const [show, setShow] = useState(false);
  useEffect(() => {
    const on = () => setShow(true);
    window.addEventListener(UPDATE_EVENT, on);
    return () => window.removeEventListener(UPDATE_EVENT, on);
  }, []);
  if (!show) return null;
  return (
    <div className="update-banner" role="status">
      <span>{t('pwa.updated')}</span>
      <button className="btn sm primary" onClick={() => window.location.reload()}>
        {t('pwa.reload')}
      </button>
      <button className="btn sm ghost" onClick={() => setShow(false)} aria-label={t('common.close')}>
        ✕
      </button>
    </div>
  );
}

const TEXT_SCALE = { normal: '100%', large: '115%', xl: '130%' } as const;

function Themed() {
  const resolved = useResolvedTheme();
  const { settings } = useApp();
  // Larger text: every size in the app is in rem, so scaling the root scales everything.
  // Simple mode makes text at least "large" and buttons bigger (see [data-simple] in styles.css).
  useEffect(() => {
    const size = settings.simpleMode && (settings.textSize ?? 'normal') === 'normal' ? 'large' : (settings.textSize ?? 'normal');
    document.documentElement.style.fontSize = TEXT_SCALE[size];
    document.documentElement.dataset.text = size;
    if (settings.simpleMode) document.documentElement.dataset.simple = '1';
    else delete document.documentElement.dataset.simple;
  }, [settings.textSize, settings.simpleMode]);
  return (
    <I18nProvider code={settings.language}>
      <ThemeContext.Provider value={resolved}>
        <LockGate>
          <Shell resolved={resolved} />
        </LockGate>
        <ReminderRunner />
        <EventReminderRunner />
        <UpdateBanner />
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
