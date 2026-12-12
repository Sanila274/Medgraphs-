import { useEffect } from 'react';
import { useApp } from '../store/AppContext';
import { useI18n, type TKey } from '../i18n';
import { supply } from '../store/refill';
import { vaccineName } from '../reference/vaccines';
import { notify } from './Reminders';
import { APPT_EMOJI, dueAt } from './Care';

const KEY = 'medanalytics:notified-events';
const WINDOW = 30 * 60000;
const DAY = 86400000;

function load(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}');
  } catch {
    return {};
  }
}
function save(n: Record<string, number>) {
  const cutoff = Date.now() - 30 * DAY;
  for (const k of Object.keys(n)) if (n[k] < cutoff) delete n[k];
  localStorage.setItem(KEY, JSON.stringify(n));
}

/**
 * Reminders for appointments, vaccine doses and medicines running low.
 * Like dose reminders, they fire while the app is open or in the background.
 */
export function EventReminderRunner() {
  const { t, lang, fmtTime } = useI18n();
  const { state, settings, sealed } = useApp();
  const events = settings.reminders.events !== false;
  const refills = settings.reminders.refills !== false;

  useEffect(() => {
    if (sealed || (!events && !refills)) return;
    const check = () => {
      const now = Date.now();
      const done = load();
      let changed = false;
      const people = Object.values(state.users);
      const fire = (key: string, title: string, body: string, url: string) => {
        if (done[key]) return;
        done[key] = now;
        changed = true;
        notify(title, body, key, url);
      };
      for (const u of people) {
        const who = people.length > 1 ? `${u.profile.username}: ` : '';
        if (events) {
          for (const a of u.appointments ?? []) {
            if (a.done) continue;
            const at = +new Date(a.at);
            for (const m of a.remind) {
              const when = at - m * 60000;
              if (now >= when && now - when <= WINDOW && now < at + WINDOW)
                fire(`appt|${a.id}|${m}|${at}`, t('care.apptSoonTitle'), `${who}${APPT_EMOJI[a.type]} ${a.title || t(`care.type.${a.type}` as TKey)} · ${fmtTime(a.at)}${a.place ? ` · ${a.place}` : ''}`, './#/care');
            }
          }
          for (const v of u.vaccines ?? []) {
            if (!v.nextDue) continue;
            const at = +dueAt(v.nextDue);
            for (const before of [7 * DAY, 0]) {
              const when = at - before;
              // Vaccine reminders can be noticed later the same day (they are not to the minute).
              if (now >= when && now - when <= 12 * 3600000) fire(`vax|${v.id}|${before}|${at}`, t('care.vaxDueTitle', { name: vaccineName(v.vaccine, lang.code, v.name) }), `${who}${new Date(at).toLocaleDateString(lang.locale)}`, './#/care?tab=vax');
            }
          }
        }
        if (refills) {
          for (const m of u.medications) {
            if (m.stoppedAt) continue;
            const s = supply(m, u.doseLogs, new Date(now));
            if (!s?.low) continue;
            const day = new Date(now).toDateString();
            fire(`refill|${m.id}|${day}`, t('refill.notifyTitle'), `${who}${t('refill.notifyBody', { name: m.name, n: Math.max(0, s.daysLeft ?? 0) })}`, './#/medications');
          }
        }
      }
      if (changed) save(done);
    };
    check();
    const id = window.setInterval(check, 30000);
    const onVis = () => document.visibilityState === 'visible' && check();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [state.users, events, refills, sealed, t, lang, fmtTime]);

  return null;
}
