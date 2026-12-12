import { useEffect, useState } from 'react';
import { useApp } from '../store/AppContext';
import type { ReadingReminder, VitalKind } from '../store/types';
import { slotsForDay } from '../store/medication';
import { useI18n, type TKey } from '../i18n';
import { startOfDay, uid } from '../utils';
import { isIOS, isStandalone } from '../pwa';
import { toast } from './UI';
import { IconBell, IconPlus, IconTrash } from './Icons';

const NOTIFIED_KEY = 'medanalytics:notified';
/** A reminder fires if the app notices it within this many minutes of its time. */
const WINDOW_MIN = 30;

const REMINDABLE: VitalKind[] = ['bloodPressure', 'heartRate', 'pulse', 'bloodSugar', 'weight', 'spo2', 'temperature', 'mood', 'meal', 'activity', 'sleep'];
const KIND_LABEL: Record<VitalKind, TKey> = {
  bloodPressure: 'vital.bloodPressure',
  heartRate: 'vital.heartRate',
  pulse: 'vital.pulseRate',
  bloodSugar: 'vital.bloodSugar',
  weight: 'vital.weight',
  spo2: 'vital.spo2',
  temperature: 'vital.temperature',
  mood: 'vital.mood',
  lab: 'nav.labTests',
  activity: 'life.activity',
  meal: 'life.meal',
  sleep: 'life.sleep',
};
const KIND_PAGE: Partial<Record<VitalKind, string>> = { mood: 'mood', spo2: 'spo2', temperature: 'temperature', lab: 'labTests', activity: 'lifestyle', meal: 'lifestyle', sleep: 'lifestyle' };

export const notificationsSupported = () => typeof window !== 'undefined' && 'Notification' in window;

function loadNotified(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(NOTIFIED_KEY) || '{}');
  } catch {
    return {};
  }
}

function saveNotified(n: Record<string, number>) {
  const cutoff = Date.now() - 3 * 86400000;
  for (const k of Object.keys(n)) if (n[k] < cutoff) delete n[k];
  localStorage.setItem(NOTIFIED_KEY, JSON.stringify(n));
}

/** Shows a system notification when allowed, and always an in-app toast. */
export async function notify(title: string, body: string, tag: string, url = './') {
  toast(`${title} · ${body}`);
  if (!notificationsSupported() || Notification.permission !== 'granted') return;
  const opts: NotificationOptions = { body, tag, icon: './icon-192.png', badge: './icon-192.png', data: { url } };
  try {
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
    if (reg) await reg.showNotification(title, opts);
    else new Notification(title, opts);
  } catch {
    /* the toast is already shown */
  }
}

const atToday = (hhmm: string, now: Date) => {
  const [h, m] = hhmm.split(':').map(Number);
  const d = startOfDay(now);
  d.setHours(h, m, 0, 0);
  return d;
};

/** Checks every 30 s, while the app is open, for doses and readings that are due. */
export function ReminderRunner() {
  const { t, fmtNum } = useI18n();
  const { state, settings } = useApp();

  useEffect(() => {
    const { doses, readings } = settings.reminders;
    if (!doses && !readings.length) return;
    const check = () => {
      const now = new Date();
      const notified = loadNotified();
      let changed = false;
      const people = Object.values(state.users);
      for (const u of people) {
        const who = people.length > 1 ? `${u.profile.username}: ` : '';
        if (doses) {
          for (const med of u.medications.filter((m) => !m.stoppedAt)) {
            for (const s of slotsForDay(med, now, u.doseLogs)) {
              const age = (+now - +s.time) / 60000;
              const key = `dose|${u.profile.id}|${med.id}|${+s.time}`;
              if (s.log || age < 0 || age > WINDOW_MIN || notified[key]) continue;
              notified[key] = Date.now();
              changed = true;
              notify(t('rem.doseTitle'), `${who}${med.name} ${fmtNum(s.regimen.dose, 2)} ${s.regimen.unit}`, key, './#/medications');
            }
          }
        }
        for (const r of readings) {
          const due = atToday(r.time, now);
          const age = (+now - +due) / 60000;
          const key = `reading|${u.profile.id}|${r.id}|${+due}`;
          if (age < 0 || age > WINDOW_MIN || notified[key]) continue;
          // Skip if this kind was already recorded in the 2 hours before the reminder or since.
          const done = u.readings.some((x) => x.kind === r.kind && +new Date(x.takenAt) >= +due - 2 * 3600000);
          if (done) continue;
          notified[key] = Date.now();
          changed = true;
          notify(t('rem.readingTitle'), `${who}${t(KIND_LABEL[r.kind])}`, key, `./#/${KIND_PAGE[r.kind] ?? r.kind}`);
        }
      }
      if (changed) saveNotified(notified);
    };
    check();
    const id = window.setInterval(check, 30000);
    const onVis = () => document.visibilityState === 'visible' && check();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [state.users, settings.reminders, t, fmtNum]);

  return null;
}

export function RemindersCard() {
  const { t } = useI18n();
  const { settings, setSettings } = useApp();
  const rem = settings.reminders;
  const [perm, setPerm] = useState<NotificationPermission | 'unsupported'>(notificationsSupported() ? Notification.permission : 'unsupported');
  const setRem = (patch: Partial<typeof rem>) => setSettings({ reminders: { ...rem, ...patch } });
  const updateReading = (id: string, patch: Partial<ReadingReminder>) => setRem({ readings: rem.readings.map((r) => (r.id === id ? { ...r, ...patch } : r)) });

  const ask = async () => {
    if (!notificationsSupported()) return;
    const p = await Notification.requestPermission();
    setPerm(p);
    if (p === 'granted') notify(t('rem.testTitle'), t('rem.testBody'), 'test');
  };

  return (
    <div className="card">
      <div className="card-head">
        <h2>
          <IconBell size={18} /> {t('rem.title')}
        </h2>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <label className="check">
          <input type="checkbox" checked={rem.doses} onChange={(e) => setRem({ doses: e.target.checked })} />
          {t('rem.doses')}
        </label>
        <label className="check">
          <input type="checkbox" checked={rem.events !== false} onChange={(e) => setRem({ events: e.target.checked })} />
          {t('rem.events')}
        </label>
        <label className="check">
          <input type="checkbox" checked={rem.refills !== false} onChange={(e) => setRem({ refills: e.target.checked })} />
          {t('rem.refills')}
        </label>
        <div>
          <div className="field-label" style={{ marginBottom: 6 }}>
            {t('rem.readings')}
          </div>
          {rem.readings.map((r) => (
            <div className="row" key={r.id} style={{ gap: 8, marginBottom: 6 }}>
              <select className="input" style={{ width: 'auto', flex: 1 }} value={r.kind} onChange={(e) => updateReading(r.id, { kind: e.target.value as VitalKind })} aria-label={t('rem.which')}>
                {REMINDABLE.map((k) => (
                  <option key={k} value={k}>
                    {t(KIND_LABEL[k])}
                  </option>
                ))}
              </select>
              <input className="input" type="time" style={{ width: 'auto' }} value={r.time} onChange={(e) => updateReading(r.id, { time: e.target.value })} aria-label={t('rem.time')} />
              <button className="btn ghost icon" onClick={() => setRem({ readings: rem.readings.filter((x) => x.id !== r.id) })} aria-label={t('common.delete')}>
                <IconTrash size={15} />
              </button>
            </div>
          ))}
          <button className="btn sm" onClick={() => setRem({ readings: [...rem.readings, { id: uid(), kind: 'bloodPressure', time: '08:00' }] })}>
            <IconPlus size={14} /> {t('rem.addReading')}
          </button>
        </div>
        <div className="notice" style={{ margin: 0 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {perm === 'unsupported' ? (
              <span>{isIOS() && !isStandalone() ? t('rem.iosInstall') : t('rem.unsupported')}</span>
            ) : perm === 'granted' ? (
              <span>✓ {t('rem.allowed')}</span>
            ) : perm === 'denied' ? (
              <span>{t('rem.denied')}</span>
            ) : (
              <span>
                <button className="btn sm primary" onClick={ask}>
                  {t('rem.allow')}
                </button>
              </span>
            )}
            <span className="faint">{t('rem.limits')}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
