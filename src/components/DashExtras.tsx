import { useApp, useUser } from '../store/AppContext';
import { trendNotes, type TrendNote } from '../insights/trends';
import { recentDailyAverage, weeklyActiveMinutes, WHO_ACTIVE_MIN_WEEK } from '../store/lifestyle';
import { supply } from '../store/refill';
import { useI18n, type TKey } from '../i18n';
import { vaccineName } from '../reference/vaccines';
import { nowIso } from '../utils';
import { useNow } from './UI';
import { useFeatureColors } from './featureColors';
import { APPT_EMOJI, dueAt } from './Care';
import { daysSinceBackup } from './Backup';
import { IconCalendar, IconRun, IconTrend } from './IconsMore';
import { IconX } from './Icons';

const DAY = 86400000;

/** Extra dashboard cards: food & activity, appointments. */
export function ExtraCard({ id, go }: { id: string; go: (p: string) => void }) {
  const { t, fmtNum, fmtDateTime, fmtRelative } = useI18n();
  const user = useUser();
  const fc = useFeatureColors();
  const now = useNow(60000);
  const open = (p: string) => ({ onClick: () => go(p), role: 'button', tabIndex: 0, onKeyDown: (e: React.KeyboardEvent) => e.key === 'Enter' && go(p) });
  const head = (icon: React.ReactNode, title: string, color: string) => (
    <div className="top">
      <div className="title">
        <span className="icon-bubble" style={{ background: `color-mix(in srgb, ${color} 15%, transparent)`, color }}>
          {icon}
        </span>
        {title}
      </div>
    </div>
  );

  if (id === 'lifestyle') {
    const steps = recentDailyAverage(user.readings, 'steps', 7, now);
    const active = weeklyActiveMinutes(user.readings, now);
    const sleep = recentDailyAverage(user.readings, 'sleep', 7, now);
    return (
      <div className="card vital-card" {...open('lifestyle')}>
        {head(<IconRun size={16} />, t('nav.lifestyle'), fc.active)}
        <div className="dash-life">
          <div>
            <span className="faint">{t('life.stat.steps')}</span>
            <b>{Number.isFinite(steps) ? fmtNum(steps) : '–'}</b>
          </div>
          <div>
            <span className="faint">{t('life.stat.active')}</span>
            <b>
              {fmtNum(active)} <small className="faint">/ {WHO_ACTIVE_MIN_WEEK}</small>
            </b>
          </div>
          <div>
            <span className="faint">{t('life.stat.sleep')}</span>
            <b>{Number.isFinite(sleep) ? t('life.nHours', { n: fmtNum(sleep, 1) }) : '–'}</b>
          </div>
        </div>
      </div>
    );
  }
  if (id === 'care') {
    const next = [...(user.appointments ?? [])].filter((a) => !a.done && +new Date(a.at) >= +now).sort((a, b) => +new Date(a.at) - +new Date(b.at))[0];
    return (
      <div className="card vital-card" {...open('care')}>
        {head(<IconCalendar size={16} />, t('nav.care'), fc.event)}
        {next ? (
          <>
            <div className="big-value" style={{ fontSize: '1.15rem' }}>
              {APPT_EMOJI[next.type]} {next.title || t(`care.type.${next.type}` as TKey)}
            </div>
            <div className="faint">
              {fmtDateTime(next.at)} · {fmtRelative(next.at)}
            </div>
          </>
        ) : (
          <div className="faint">{t('care.noAppts')}</div>
        )}
      </div>
    );
  }
  return null;
}

interface Note {
  key: string;
  tone: TrendNote['tone'];
  text: string;
  page: string;
  dismiss?: boolean;
}

/** "Worth a look": trend notes, upcoming appointments, vaccine doses, low medicine and backup reminders. */
export function DashNotes({ go }: { go: (p: string) => void }) {
  const { t, lang, fmtTime, fmtRelative } = useI18n();
  const user = useUser();
  const { settings, editUser } = useApp();
  const now = useNow(60000);
  const notes: Note[] = [];
  const dismissed = user.dismissedAlerts ?? {};

  for (const a of user.appointments ?? []) {
    const at = +new Date(a.at);
    if (!a.done && at >= +now && at - +now <= 2 * DAY)
      notes.push({ key: `appt|${a.id}`, tone: 'info', text: `${APPT_EMOJI[a.type]} ${a.title || t(`care.type.${a.type}` as TKey)} · ${fmtRelative(a.at)}, ${fmtTime(a.at)}`, page: 'care' });
  }
  for (const v of user.vaccines ?? []) {
    if (!v.nextDue) continue;
    if ((user.vaccines ?? []).some((w) => w.vaccine === v.vaccine && +new Date(w.date) > +new Date(v.date))) continue;
    const days = Math.ceil((+dueAt(v.nextDue) - +now) / DAY);
    if (days <= 7) notes.push({ key: `vax|${v.id}|${v.nextDue}`, tone: days < 0 ? 'warn' : 'info', text: `💉 ${t('care.vaxDueTitle', { name: vaccineName(v.vaccine, lang.code, v.name) })} · ${days < 0 ? t('care.overdueBy', { n: -days }) : days === 0 ? t('care.dueToday') : t('care.inDays', { n: days })}`, page: 'care?tab=vax', dismiss: true });
  }
  for (const m of user.medications) {
    if (m.stoppedAt) continue;
    const s = supply(m, user.doseLogs, now);
    if (s?.low) notes.push({ key: `refill|${m.id}|${m.stock?.asOf}`, tone: 'warn', text: `💊 ${t('refill.notifyBody', { name: m.name, n: Math.max(0, s.daysLeft ?? 0) })}`, page: 'medications', dismiss: true });
  }
  for (const n of trendNotes(user, now)) notes.push({ key: n.key, tone: n.tone, text: t(n.text as TKey, n.vars), page: n.page, dismiss: n.tone !== 'urgent' });
  const days = daysSinceBackup(settings.lastBackupAt, +now);
  const hasData = user.readings.length + user.medications.length > 10;
  if (hasData && (days == null || days > 30)) notes.push({ key: `backup|${days == null ? 'never' : Math.floor(days / 30)}`, tone: 'info', text: `💾 ${t(days == null ? 'backup.never' : 'backup.old', { n: days ?? 0 })}`, page: 'settings?focus=backup', dismiss: true });

  const shown = notes.filter((n) => !dismissed[n.key]);
  if (!shown.length) return null;
  const dismiss = (key: string) =>
    editUser((u) => {
      // Keep the list short: forget dismissals older than 60 days.
      const keep = Object.fromEntries(Object.entries(u.dismissedAlerts ?? {}).filter(([, at]) => Date.now() - +new Date(at) < 60 * DAY));
      return { ...u, dismissedAlerts: { ...keep, [key]: nowIso() } };
    });

  return (
    <div className="card dash-notes">
      <div className="card-head">
        <h2>
          <IconTrend size={18} /> {t('trend.title')}
        </h2>
      </div>
      <ul>
        {shown.map((n) => (
          <li key={n.key} className={`tone-${n.tone}`}>
            <button className="note-text" onClick={() => go(n.page)}>
              {n.text} <span className="fwd">→</span>
            </button>
            {n.dismiss && (
              <button className="btn ghost icon sm" onClick={() => dismiss(n.key)} aria-label={t('trend.dismiss')} title={t('trend.dismiss')}>
                <IconX size={14} />
              </button>
            )}
          </li>
        ))}
      </ul>
      <p className="faint" style={{ margin: 0 }}>
        {t('trend.note')}
      </p>
    </div>
  );
}
