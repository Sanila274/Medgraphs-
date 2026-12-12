import { useState } from 'react';
import { useApp, useUser } from '../store/AppContext';
import type { Appointment, ApptType, VaccineRecord } from '../store/types';
import { useI18n, type TKey } from '../i18n';
import { downloadFile, fromLocalInput, localDateKey, nowIso, toLocalInput, uid } from '../utils';
import { buildIcs, type IcsEvent } from '../utils/ics';
import { VACCINES, VACCINE_BY_ID, suggestNextDose, vaccineName } from '../reference/vaccines';
import { PageHead } from './VitalPages';
import { DateTimeField, EmptyState, Modal, Segmented, toast, useNow } from './UI';
import { IconCalendar, IconSyringe } from './IconsMore';
import { IconCheck, IconDownload, IconEdit, IconPlus, IconTrash } from './Icons';

export const APPT_TYPES: ApptType[] = ['doctor', 'specialist', 'dentist', 'eye', 'labTest', 'scan', 'therapy', 'vaccine', 'other'];
export const APPT_EMOJI: Record<ApptType, string> = { doctor: '🩺', specialist: '👩‍⚕️', dentist: '🦷', eye: '👁️', labTest: '🧪', scan: '🩻', therapy: '🤝', vaccine: '💉', other: '📅' };
const REMIND_CHOICES = [10080, 1440, 120, 60, 0];
const DAY = 86400000;

/** The time a vaccine "next dose" reminder is set for: 9:00 on that day. */
export const dueAt = (iso: string) => {
  const d = new Date(iso);
  d.setHours(9, 0, 0, 0);
  return d;
};

export function apptEvent(a: Appointment, t: (k: TKey, v?: Record<string, string | number>) => string, who?: string): IcsEvent {
  return {
    uid: a.id,
    title: `${APPT_EMOJI[a.type]} ${a.title || t(`care.type.${a.type}` as TKey)}${who ? ` (${who})` : ''}`,
    start: new Date(a.at),
    durationMin: a.durationMin ?? 30,
    location: a.place,
    description: [a.withWhom, a.note].filter(Boolean).join('\n') || undefined,
    alarms: a.remind,
  };
}

export function vaccineEvent(v: VaccineRecord, lang: string, t: (k: TKey, v?: Record<string, string | number>) => string, who?: string): IcsEvent | null {
  if (!v.nextDue) return null;
  return {
    uid: `vax-${v.id}`,
    title: `💉 ${t('care.vaxDueTitle', { name: vaccineName(v.vaccine, lang, v.name) })}${who ? ` (${who})` : ''}`,
    start: dueAt(v.nextDue),
    durationMin: 15,
    alarms: [0, 7 * 1440],
  };
}

function remindLabel(m: number, t: (k: TKey, v?: Record<string, string | number>) => string) {
  if (m === 0) return t('care.remind.atTime');
  if (m % 1440 === 0) return m === 1440 ? t('care.remind.dayBefore') : t('care.remind.daysBefore', { n: m / 1440 });
  return t('care.remind.hoursBefore', { n: m / 60 });
}

function ApptModal({ existing, onClose }: { existing?: Appointment; onClose: () => void }) {
  const { t } = useI18n();
  const { editUser } = useApp();
  const [type, setType] = useState<ApptType>(existing?.type ?? 'doctor');
  const [title, setTitle] = useState(existing?.title ?? '');
  const [when, setWhen] = useState(toLocalInput(existing?.at ?? new Date(Date.now() + 7 * DAY)));
  const [dur, setDur] = useState(String(existing?.durationMin ?? 30));
  const [place, setPlace] = useState(existing?.place ?? '');
  const [withWhom, setWithWhom] = useState(existing?.withWhom ?? '');
  const [remind, setRemind] = useState<number[]>(existing?.remind ?? [1440, 120]);
  const [note, setNote] = useState(existing?.note ?? '');

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const a: Appointment = {
      id: existing?.id ?? uid(),
      type,
      title: title.trim(),
      at: fromLocalInput(when),
      durationMin: Number(dur) || 30,
      place: place.trim() || undefined,
      withWhom: withWhom.trim() || undefined,
      remind,
      note: note.trim() || undefined,
      done: existing?.done,
      createdAt: existing?.createdAt ?? nowIso(),
    };
    editUser((u) => ({ ...u, appointments: existing ? (u.appointments ?? []).map((x) => (x.id === a.id ? a : x)) : [...(u.appointments ?? []), a] }));
    toast(t('settings.saved'));
    onClose();
  };

  return (
    <Modal
      title={t(existing ? 'care.editAppt' : 'care.addAppt')}
      onClose={onClose}
      footer={
        <>
          <button className="btn" type="button" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button className="btn primary" type="submit" form="appt-form">
            {t('common.save')}
          </button>
        </>
      }
    >
      <form id="appt-form" onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="chips">
          {APPT_TYPES.map((x) => (
            <button type="button" key={x} className={`chip ${type === x ? 'on' : ''}`} aria-pressed={type === x} onClick={() => setType(x)}>
              {APPT_EMOJI[x]} {t(`care.type.${x}` as TKey)}
            </button>
          ))}
        </div>
        <div className="field">
          <label htmlFor="appt-title">
            {t('care.apptTitle')} <span className="faint">({t('common.optional')})</span>
          </label>
          <input id="appt-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('care.apptTitlePh')} />
        </div>
        <DateTimeField value={when} onChange={setWhen} />
        <div className="form-grid">
          <div className="field">
            <label htmlFor="appt-with">{t('care.withWhom')}</label>
            <input id="appt-with" className="input" value={withWhom} onChange={(e) => setWithWhom(e.target.value)} placeholder={t('care.withWhomPh')} />
          </div>
          <div className="field">
            <label htmlFor="appt-place">{t('care.place')}</label>
            <input id="appt-place" className="input" value={place} onChange={(e) => setPlace(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="appt-dur">{t('care.duration')}</label>
            <input id="appt-dur" className="input" type="number" inputMode="numeric" min={5} step={5} value={dur} onChange={(e) => setDur(e.target.value)} />
          </div>
        </div>
        <div className="field">
          <span className="field-label">{t('care.remindMe')}</span>
          <div className="chips">
            {REMIND_CHOICES.map((m) => (
              <button type="button" key={m} className={`chip ${remind.includes(m) ? 'on' : ''}`} aria-pressed={remind.includes(m)} onClick={() => setRemind((l) => (l.includes(m) ? l.filter((x) => x !== m) : [...l, m].sort((a, b) => b - a)))}>
                {remindLabel(m, t)}
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <label htmlFor="appt-note">
            {t('common.note')} <span className="faint">({t('common.optional')})</span>
          </label>
          <textarea id="appt-note" className="input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('care.notePh')} />
        </div>
      </form>
    </Modal>
  );
}

function VaxModal({ existing, onClose }: { existing?: VaccineRecord; onClose: () => void }) {
  const { t, lang, fmtDate } = useI18n();
  const { editUser } = useApp();
  const [vaccine, setVaccine] = useState(existing?.vaccine ?? 'flu');
  const [name, setName] = useState(existing?.name ?? '');
  const [date, setDate] = useState(existing ? localDateKey(new Date(existing.date)) : localDateKey(new Date()));
  const [doseNo, setDoseNo] = useState(existing?.doseNo ? String(existing.doseNo) : '');
  const [lot, setLot] = useState(existing?.lot ?? '');
  const [place, setPlace] = useState(existing?.place ?? '');
  const [nextDue, setNextDue] = useState(existing?.nextDue ? localDateKey(new Date(existing.nextDue)) : '');
  const [note, setNote] = useState(existing?.note ?? '');
  const sugg = date ? suggestNextDose(vaccine, new Date(`${date}T12:00`), Number(doseNo) || 1) : undefined;
  const valid = !!date && (vaccine !== 'other' || name.trim().length > 0);

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    const v: VaccineRecord = {
      id: existing?.id ?? uid(),
      vaccine,
      name: name.trim() || undefined,
      date: fromLocalInput(`${date}T12:00`),
      doseNo: Number(doseNo) || undefined,
      lot: lot.trim() || undefined,
      place: place.trim() || undefined,
      nextDue: nextDue ? fromLocalInput(`${nextDue}T12:00`) : undefined,
      note: note.trim() || undefined,
      createdAt: existing?.createdAt ?? nowIso(),
    };
    editUser((u) => ({ ...u, vaccines: existing ? (u.vaccines ?? []).map((x) => (x.id === v.id ? v : x)) : [...(u.vaccines ?? []), v] }));
    toast(t('settings.saved'));
    onClose();
  };

  return (
    <Modal
      title={t(existing ? 'care.editVax' : 'care.addVax')}
      onClose={onClose}
      footer={
        <>
          <button className="btn" type="button" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button className="btn primary" type="submit" form="vax-form" disabled={!valid}>
            {t('common.save')}
          </button>
        </>
      }
    >
      <form id="vax-form" onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="field">
          <label htmlFor="vax-which">{t('care.vaccine')}</label>
          <select id="vax-which" className="input" value={vaccine} onChange={(e) => setVaccine(e.target.value)}>
            {[...VACCINES]
              .sort((a, b) => (a.names[lang.code] ?? a.names.en).localeCompare(b.names[lang.code] ?? b.names.en, lang.locale))
              .map((x) => (
                <option key={x.id} value={x.id}>
                  {x.names[lang.code] ?? x.names.en}
                </option>
              ))}
            <option value="other">{t('care.vaxOther')}</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="vax-name">
            {t(vaccine === 'other' ? 'care.vaxName' : 'care.vaxBrand')} {vaccine !== 'other' && <span className="faint">({t('common.optional')})</span>}
          </label>
          <input id="vax-name" className="input" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="vax-date">{t('care.vaxDate')}</label>
            <input id="vax-date" className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </div>
          <div className="field">
            <label htmlFor="vax-dose">
              {t('care.doseNo')} <span className="faint">({t('common.optional')})</span>
            </label>
            <input id="vax-dose" className="input" type="number" inputMode="numeric" min={1} max={10} value={doseNo} onChange={(e) => setDoseNo(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="vax-lot">
              {t('care.lot')} <span className="faint">({t('common.optional')})</span>
            </label>
            <input id="vax-lot" className="input" value={lot} onChange={(e) => setLot(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="vax-place">
              {t('care.vaxPlace')} <span className="faint">({t('common.optional')})</span>
            </label>
            <input id="vax-place" className="input" value={place} onChange={(e) => setPlace(e.target.value)} />
          </div>
        </div>
        <div className="field">
          <label htmlFor="vax-next">
            {t('care.nextDue')} <span className="faint">({t('common.optional')})</span>
          </label>
          <div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
            <input id="vax-next" className="input" type="date" value={nextDue} onChange={(e) => setNextDue(e.target.value)} />
            {sugg && (
              <button type="button" className="btn sm" onClick={() => setNextDue(localDateKey(sugg))}>
                {t('care.useSuggested', { date: fmtDate(sugg) })}
              </button>
            )}
          </div>
          {sugg && VACCINE_BY_ID[vaccine]?.src && (
            <span className="hint">
              {VACCINE_BY_ID[vaccine].src}. {t('care.vaxRefOnly')}
            </span>
          )}
          <span className="hint">{t('care.nextDueHint')}</span>
        </div>
        <div className="field">
          <label htmlFor="vax-note">
            {t('common.note')} <span className="faint">({t('common.optional')})</span>
          </label>
          <input id="vax-note" className="input" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      </form>
    </Modal>
  );
}

export function CarePage() {
  const { t, lang, fmtDate, fmtDateTime, fmtRelative } = useI18n();
  const user = useUser();
  const { editUser } = useApp();
  const now = useNow(60000);
  const [tab, setTab] = useState<'appts' | 'vax'>(() => (new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('tab') === 'vax' ? 'vax' : 'appts'));
  const [appt, setAppt] = useState<{ existing?: Appointment } | null>(null);
  const [vax, setVax] = useState<{ existing?: VaccineRecord } | null>(null);
  const [showPast, setShowPast] = useState(false);
  const appts = [...(user.appointments ?? [])].sort((a, b) => +new Date(a.at) - +new Date(b.at));
  const upcoming = appts.filter((a) => !a.done && +new Date(a.at) >= +now - 3600000);
  const past = appts.filter((a) => a.done || +new Date(a.at) < +now - 3600000).reverse();
  const vaxes = [...(user.vaccines ?? [])].sort((a, b) => +new Date(b.date) - +new Date(a.date));
  const due = vaxes.filter((v) => v.nextDue && !vaxes.some((w) => w.vaccine === v.vaccine && w.id !== v.id && +new Date(w.date) > +new Date(v.date))).sort((a, b) => +new Date(a.nextDue!) - +new Date(b.nextDue!));

  const ics = (events: IcsEvent[], name: string) => {
    downloadFile(name, buildIcs(events), 'text/calendar');
    toast(t('care.icsDone'));
  };
  const delAppt = (a: Appointment) => confirm(t('common.confirmDelete')) && editUser((u) => ({ ...u, appointments: (u.appointments ?? []).filter((x) => x.id !== a.id) }));
  const doneAppt = (a: Appointment) => editUser((u) => ({ ...u, appointments: (u.appointments ?? []).map((x) => (x.id === a.id ? { ...x, done: !x.done } : x)) }));
  const delVax = (v: VaccineRecord) => confirm(t('common.confirmDelete')) && editUser((u) => ({ ...u, vaccines: (u.vaccines ?? []).filter((x) => x.id !== v.id) }));

  const apptRow = (a: Appointment) => {
    const soon = +new Date(a.at) - +now < 2 * DAY && +new Date(a.at) > +now;
    return (
      <div key={a.id} className={`care-item ${a.done ? 'done' : ''} ${soon ? 'soon' : ''}`}>
        <span className="care-emoji">{APPT_EMOJI[a.type]}</span>
        <div className="care-main">
          <b>{a.title || t(`care.type.${a.type}` as TKey)}</b>
          <span>
            {fmtDateTime(a.at)} <span className="faint">· {fmtRelative(a.at)}</span>
          </span>
          {(a.withWhom || a.place) && <span className="faint">{[a.withWhom, a.place].filter(Boolean).join(' · ')}</span>}
          {a.note && <span className="faint">{a.note}</span>}
          {!a.done && a.remind.length > 0 && <span className="faint">🔔 {a.remind.map((m) => remindLabel(m, t)).join(', ')}</span>}
        </div>
        <div className="care-actions">
          <button className="btn sm ghost" onClick={() => doneAppt(a)} title={t(a.done ? 'care.undone' : 'care.markDone')} aria-label={t(a.done ? 'care.undone' : 'care.markDone')}>
            <IconCheck size={14} />
          </button>
          {!a.done && (
            <button className="btn sm ghost" onClick={() => ics([apptEvent(a, t)], `appointment-${localDateKey(new Date(a.at))}.ics`)} title={t('care.addToCalendar')} aria-label={t('care.addToCalendar')}>
              <IconCalendar size={14} />
            </button>
          )}
          <button className="btn sm ghost" onClick={() => setAppt({ existing: a })} aria-label={t('common.edit')}>
            <IconEdit size={14} />
          </button>
          <button className="btn sm ghost" onClick={() => delAppt(a)} aria-label={t('common.delete')}>
            <IconTrash size={14} />
          </button>
        </div>
      </div>
    );
  };

  return (
    <>
      <PageHead
        title={t('nav.care')}
        subtitle={t('care.subtitle')}
        action={
          <div className="row" style={{ gap: 8 }}>
            <button className="btn primary" onClick={() => setAppt({})}>
              <IconCalendar size={16} /> {t('care.addAppt')}
            </button>
            <button className="btn primary" onClick={() => setVax({})}>
              <IconSyringe size={16} /> {t('care.addVax')}
            </button>
          </div>
        }
      />
      <Segmented<'appts' | 'vax'>
        value={tab}
        onChange={setTab}
        options={[
          { value: 'appts', label: `${t('care.appts')} (${upcoming.length})` },
          { value: 'vax', label: `${t('care.vaccines')} (${vaxes.length})` },
        ]}
      />

      {tab === 'appts' ? (
        <div className="card">
          <div className="card-head">
            <h2>{t('care.upcoming')}</h2>
            {upcoming.length > 1 && (
              <button className="btn sm" onClick={() => ics(upcoming.map((a) => apptEvent(a, t)), 'appointments.ics')}>
                <IconDownload size={14} /> {t('care.allToCalendar')}
              </button>
            )}
          </div>
          {upcoming.length ? <div className="care-list">{upcoming.map(apptRow)}</div> : <EmptyState icon={<IconCalendar size={26} />} title={t('care.noAppts')} hint={t('care.noApptsHint')} />}
          <p className="faint">{t('care.remindNote')}</p>
          {past.length > 0 && (
            <>
              <button className="btn sm ghost" onClick={() => setShowPast((s) => !s)}>
                {t(showPast ? 'care.hidePast' : 'care.showPast', { n: past.length })}
              </button>
              {showPast && <div className="care-list">{past.map(apptRow)}</div>}
            </>
          )}
        </div>
      ) : (
        <>
          {due.length > 0 && (
            <div className="card">
              <div className="card-head">
                <h2>{t('care.dueSoon')}</h2>
                <button className="btn sm" onClick={() => ics(due.map((v) => vaccineEvent(v, lang.code, t)!).filter(Boolean), 'vaccines-due.ics')}>
                  <IconDownload size={14} /> {t('care.allToCalendar')}
                </button>
              </div>
              <div className="care-list">
                {due.map((v) => {
                  const days = Math.ceil((+dueAt(v.nextDue!) - +now) / DAY);
                  return (
                    <div key={v.id} className={`care-item ${days <= 0 ? 'overdue' : days <= 30 ? 'soon' : ''}`}>
                      <span className="care-emoji">💉</span>
                      <div className="care-main">
                        <b>{vaccineName(v.vaccine, lang.code, v.name)}</b>
                        <span>
                          {fmtDate(v.nextDue!)} · {days < 0 ? t('care.overdueBy', { n: -days }) : days === 0 ? t('care.dueToday') : t('care.inDays', { n: days })}
                        </span>
                      </div>
                      <div className="care-actions">
                        <button className="btn sm ghost" onClick={() => ics([vaccineEvent(v, lang.code, t)!], `vaccine-${v.vaccine}.ics`)} aria-label={t('care.addToCalendar')} title={t('care.addToCalendar')}>
                          <IconCalendar size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          <div className="card">
            <div className="card-head">
              <h2>{t('care.vaxRecord')}</h2>
            </div>
            {vaxes.length ? (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>{t('care.vaxDate')}</th>
                      <th>{t('care.vaccine')}</th>
                      <th>{t('care.doseNo')}</th>
                      <th>{t('care.lot')}</th>
                      <th>{t('care.nextDue')}</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {vaxes.map((v) => (
                      <tr key={v.id}>
                        <td className="nowrap">{fmtDate(v.date)}</td>
                        <td>
                          {vaccineName(v.vaccine, lang.code, v.name)}
                          {(v.place || v.note) && <div className="faint">{[v.place, v.note].filter(Boolean).join(' · ')}</div>}
                        </td>
                        <td>{v.doseNo ?? '–'}</td>
                        <td>{v.lot ?? '–'}</td>
                        <td className="nowrap">{v.nextDue ? fmtDate(v.nextDue) : '–'}</td>
                        <td className="actions">
                          <button className="btn ghost icon sm" onClick={() => setVax({ existing: v })} aria-label={t('common.edit')}>
                            <IconEdit size={14} />
                          </button>
                          <button className="btn ghost icon sm" onClick={() => delVax(v)} aria-label={t('common.delete')}>
                            <IconTrash size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState icon={<IconSyringe size={26} />} title={t('care.noVax')} hint={t('care.noVaxHint')} action={<button className="btn primary" onClick={() => setVax({})}><IconPlus size={16} /> {t('care.addVax')}</button>} />
            )}
            <p className="faint" style={{ marginBottom: 0 }}>
              {t('care.vaxRefOnly')}
            </p>
          </div>
        </>
      )}
      {appt && <ApptModal existing={appt.existing} onClose={() => setAppt(null)} />}
      {vax && <VaxModal existing={vax.existing} onClose={() => setVax(null)} />}
    </>
  );
}
