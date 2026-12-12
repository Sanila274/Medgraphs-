import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useApp, useUser } from '../store/AppContext';
import { I18nProvider, useI18n, type TKey } from '../i18n';
import type { UserData } from '../store/types';
import {
  ALLERGY_SEVERITIES,
  BLOOD_TYPES,
  cardIsEmpty,
  cleanCard,
  emptyCard,
  telHref,
  type AllergySeverity,
  type BloodType,
  type MedicalCard,
} from '../store/card';
import { currentRegimen } from '../store/medication';
import { uid } from '../utils';
import { PageHead } from './VitalPages';
import { doseText } from './Medications';
import { EmptyState, toast } from './UI';
import { IconEdit, IconPlus, IconTrash, IconX } from './Icons';
import './MedicalCard.css';

/** A card with a cross: the emergency medical card. */
export const IconMedCard = ({ size = 18 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="2.5" y="4.5" width="19" height="15" rx="2.5" />
    <path d="M12 8.5v7M8.5 12h7" />
  </svg>
);

const SEV_CLASS: Record<AllergySeverity, string> = { mild: 'mild', moderate: 'moderate', severe: 'severe', anaphylaxis: 'severe' };

// ---------------------------------------------------------------------------
// The card itself (what a paramedic sees)
// ---------------------------------------------------------------------------

function Section({ title, children, danger }: { title: string; children: ReactNode; danger?: boolean }) {
  return (
    <section className={`mc-sec ${danger ? 'danger' : ''}`}>
      <h3>{title}</h3>
      {children}
    </section>
  );
}

/** The filled-in card, in the language of the nearest I18nProvider. */
export function CardSheet({ user }: { user: UserData }) {
  const { t, fmtNum, fmtDate } = useI18n();
  const card = user.card ?? emptyCard();
  const p = user.profile;
  const meds = card.hideMeds ? [] : user.medications.filter((m) => !m.stoppedAt);
  const sex = p.sex && p.sex !== 'unspecified' ? t(`sex.${p.sex}` as TKey) : null;

  return (
    <article className="mc-sheet">
      <header className="mc-top">
        <div className="mc-cross" aria-hidden="true">
          <IconMedCard size={30} />
        </div>
        <div className="mc-who">
          <div className="mc-kicker">{t('card.heading')}</div>
          <div className="mc-name">{p.username}</div>
          <div className="mc-meta">{[t('card.age', { n: p.age }), sex].filter(Boolean).join(' · ')}</div>
        </div>
        <div className="mc-blood">
          <span>{t('card.bloodType')}</span>
          <b>{card.bloodType ?? '?'}</b>
        </div>
      </header>

      <div className="mc-body">
        <Section title={t('card.allergies')} danger={card.allergies.length > 0}>
          {card.allergies.length ? (
            <ul className="mc-list">
              {card.allergies.map((a) => (
                <li key={a.id}>
                  <b>{a.name}</b>
                  {a.reaction && <span className="mc-dim"> · {a.reaction}</span>}
                  {a.severity && <span className={`mc-sev ${SEV_CLASS[a.severity]}`}>{t(`card.sev.${a.severity}` as TKey)}</span>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mc-none">{card.noAllergies ? t('card.noAllergies') : t('card.notSet')}</p>
          )}
        </Section>

        {card.conditions.length > 0 && (
          <Section title={t('card.conditions')}>
            <ul className="mc-list">
              {card.conditions.map((c) => (
                <li key={c.id}>
                  <b>{c.name}</b>
                  <span className="mc-dim">
                    {' '}
                    · {c.current === false ? t('card.past') : t('card.current')}
                    {c.since ? ` · ${c.current === false ? c.since : `${t('card.since')} ${c.since}`}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {!card.hideMeds && (
          <Section title={t('card.meds')}>
            {meds.length ? (
              <ul className="mc-list">
                {meds.map((m) => {
                  const r = currentRegimen(m);
                  return (
                    <li key={m.id}>
                      <b>{m.name}</b>
                      {r && <span className="mc-dim"> · {doseText(r, t, fmtNum)}</span>}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mc-none">{t('card.noMeds')}</p>
            )}
          </Section>
        )}

        {card.devices && (
          <Section title={t('card.devices')}>
            <p className="mc-text">{card.devices}</p>
          </Section>
        )}

        {card.otherInfo && (
          <Section title={t('card.other')}>
            <p className="mc-text">{card.otherInfo}</p>
          </Section>
        )}

        {card.contacts.length > 0 && (
          <Section title={t('card.contacts')}>
            <ul className="mc-contacts">
              {card.contacts.map((c) => (
                <li key={c.id}>
                  <div>
                    <b>{c.name}</b>
                    {c.relation && <span className="mc-dim"> · {c.relation}</span>}
                    <div className="mc-phone" dir="ltr">
                      {c.phone}
                    </div>
                  </div>
                  {c.phone && (
                    <a className="btn mc-call" href={telHref(c.phone)}>
                      {t('card.call')}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </Section>
        )}

        {(card.doctorName || card.doctorPhone) && (
          <Section title={t('card.doctor')}>
            <ul className="mc-contacts">
              <li>
                <div>
                  <b>{card.doctorName}</b>
                  {card.doctorPhone && (
                    <div className="mc-phone" dir="ltr">
                      {card.doctorPhone}
                    </div>
                  )}
                </div>
                {card.doctorPhone && (
                  <a className="btn mc-call" href={telHref(card.doctorPhone)}>
                    {t('card.call')}
                  </a>
                )}
              </li>
            </ul>
          </Section>
        )}

        {(card.healthId || card.organDonor) && (
          <div className="mc-facts">
            {card.healthId && (
              <div>
                <span>{t('card.healthId')}</span>
                <b dir="ltr">{card.healthId}</b>
              </div>
            )}
            {card.organDonor && (
              <div>
                <span>{t('card.organDonor')}</span>
                <b>{t(card.organDonor === 'yes' ? 'common.yes' : 'common.no')}</b>
              </div>
            )}
          </div>
        )}
      </div>

      <footer className="mc-foot">
        {t('card.disclaimer')}
        {card.updatedAt && <> {t('card.updated', { date: fmtDate(card.updatedAt) })}</>}
      </footer>
    </article>
  );
}

// ---------------------------------------------------------------------------
// Full-screen view: one tap from anywhere, big and clear
// ---------------------------------------------------------------------------

export function CardFullScreen({ user, onClose, onEdit }: { user: UserData; onClose: () => void; onEdit?: () => void }) {
  const { t, lang } = useI18n();
  const [english, setEnglish] = useState(false);

  // Keep the screen on and hide the app behind the card while it is shown.
  useEffect(() => {
    document.body.classList.add('mc-open');
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (k: 'screen') => Promise<{ release: () => Promise<void> }> } };
    nav.wakeLock
      ?.request('screen')
      .then((l) => (lock = l))
      .catch(() => {});
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.classList.remove('mc-open');
      window.removeEventListener('keydown', onKey);
      lock?.release().catch(() => {});
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    };
  }, [onClose]);

  const goFull = () => {
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    else document.documentElement.requestFullscreen?.().catch(() => {});
  };

  return createPortal(
    <div className="mc-full" role="dialog" aria-modal="true" aria-label={t('card.title')}>
      <div className="mc-bar no-print">
        {lang.code !== 'en' && (
          <button className="btn sm" onClick={() => setEnglish((e) => !e)}>
            {english ? t('card.inMyLanguage') : t('card.inEnglish')}
          </button>
        )}
        {typeof document.documentElement.requestFullscreen === 'function' && (
          <button className="btn sm hide-mobile" onClick={goFull}>
            {t('card.fullScreen')}
          </button>
        )}
        <button className="btn sm hide-mobile" onClick={() => window.print()}>
          {t('card.print')}
        </button>
        {onEdit && (
          <button className="btn sm" onClick={onEdit}>
            <IconEdit size={14} /> {t('card.edit')}
          </button>
        )}
        <span className="spacer" />
        <button className="btn icon" onClick={onClose} aria-label={t('common.close')}>
          <IconX />
        </button>
      </div>
      <div className="mc-scroll">
        {english ? (
          <I18nProvider code="en" nested>
            <div dir="ltr" lang="en">
              <CardSheet user={user} />
            </div>
          </I18nProvider>
        ) : (
          <CardSheet user={user} />
        )}
      </div>
    </div>,
    document.body,
  );
}

// ---------------------------------------------------------------------------
// Editing
// ---------------------------------------------------------------------------

function CardEditor({ onDone }: { onDone: () => void }) {
  const { t, fmtDate } = useI18n();
  const user = useUser();
  const { setCard } = useApp();
  const [c, setC] = useState<MedicalCard>(() => structuredClone(user.card ?? emptyCard()));
  const set = (patch: Partial<MedicalCard>) => setC((x) => ({ ...x, ...patch }));

  const medicalNotes = (user.notes ?? []).filter((n) => n.type === 'medical').sort((a, b) => b.date.localeCompare(a.date));
  const onCard = new Set(c.conditions.map((x) => x.noteId).filter(Boolean));

  const save = () => {
    setCard(cleanCard(c));
    toast(t('card.saved'));
    onDone();
  };

  const del = (label: string, fn: () => void) => (
    <button type="button" className="btn ghost icon sm" onClick={fn} aria-label={`${t('card.remove')} ${label}`} title={t('card.remove')}>
      <IconTrash size={15} />
    </button>
  );

  return (
    <form
      className="mc-edit"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <div className="card">
        <div className="card-head">
          <h2>{t('card.basics')}</h2>
        </div>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="mc-blood">{t('card.bloodType')}</label>
            <select id="mc-blood" className="input" value={c.bloodType ?? ''} onChange={(e) => set({ bloodType: (e.target.value || undefined) as BloodType | undefined })}>
              <option value="">{t('card.bloodUnknown')}</option>
              {BLOOD_TYPES.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="mc-donor">{t('card.organDonor')}</label>
            <select id="mc-donor" className="input" value={c.organDonor ?? ''} onChange={(e) => set({ organDonor: (e.target.value || undefined) as MedicalCard['organDonor'] })}>
              <option value="">{t('card.notSet')}</option>
              <option value="yes">{t('common.yes')}</option>
              <option value="no">{t('common.no')}</option>
            </select>
          </div>
          <div className="field full">
            <label htmlFor="mc-id">{t('card.healthId')}</label>
            <input id="mc-id" className="input" maxLength={60} value={c.healthId ?? ''} onChange={(e) => set({ healthId: e.target.value })} />
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h2>{t('card.allergies')}</h2>
        </div>
        <div className="mc-rows">
          {c.allergies.map((a, i) => (
            <div className="mc-row" key={a.id}>
              <input
                className="input"
                aria-label={t('card.allergyName')}
                placeholder={t('card.allergyPh')}
                maxLength={80}
                value={a.name}
                onChange={(e) => set({ allergies: c.allergies.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })}
              />
              <input
                className="input"
                aria-label={t('card.reaction')}
                placeholder={t('card.reactionPh')}
                maxLength={120}
                value={a.reaction ?? ''}
                onChange={(e) => set({ allergies: c.allergies.map((x, j) => (j === i ? { ...x, reaction: e.target.value } : x)) })}
              />
              <select
                className="input"
                aria-label={t('card.severity')}
                value={a.severity ?? ''}
                onChange={(e) => set({ allergies: c.allergies.map((x, j) => (j === i ? { ...x, severity: (e.target.value || undefined) as AllergySeverity | undefined } : x)) })}
              >
                <option value="">{t('card.severity')}</option>
                {ALLERGY_SEVERITIES.map((s) => (
                  <option key={s} value={s}>
                    {t(`card.sev.${s}` as TKey)}
                  </option>
                ))}
              </select>
              {del(a.name, () => set({ allergies: c.allergies.filter((_, j) => j !== i) }))}
            </div>
          ))}
        </div>
        <div className="row" style={{ marginTop: 10 }}>
          <button type="button" className="btn sm" onClick={() => set({ allergies: [...c.allergies, { id: uid(), name: '' }], noAllergies: false })}>
            <IconPlus size={14} /> {t('card.addAllergy')}
          </button>
          {!c.allergies.length && (
            <label className="check">
              <input type="checkbox" checked={!!c.noAllergies} onChange={(e) => set({ noAllergies: e.target.checked })} />
              {t('card.noAllergies')}
            </label>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h2>{t('card.conditions')}</h2>
        </div>
        <div className="mc-rows">
          {c.conditions.map((x, i) => (
            <div className="mc-row" key={x.id}>
              <input
                className="input"
                aria-label={t('card.conditions')}
                placeholder={t('card.conditionPh')}
                maxLength={120}
                value={x.name}
                onChange={(e) => set({ conditions: c.conditions.map((y, j) => (j === i ? { ...y, name: e.target.value } : y)) })}
              />
              <input
                className="input"
                aria-label={t('card.since')}
                placeholder={t('card.sincePh')}
                maxLength={40}
                value={x.since ?? ''}
                onChange={(e) => set({ conditions: c.conditions.map((y, j) => (j === i ? { ...y, since: e.target.value } : y)) })}
              />
              <select
                className="input"
                aria-label={t('card.current')}
                value={x.current === false ? 'past' : 'current'}
                onChange={(e) => set({ conditions: c.conditions.map((y, j) => (j === i ? { ...y, current: e.target.value === 'current' } : y)) })}
              >
                <option value="current">{t('card.current')}</option>
                <option value="past">{t('card.past')}</option>
              </select>
              {del(x.name, () => set({ conditions: c.conditions.filter((_, j) => j !== i) }))}
            </div>
          ))}
        </div>
        <div className="row" style={{ marginTop: 10 }}>
          <button type="button" className="btn sm" onClick={() => set({ conditions: [...c.conditions, { id: uid(), name: '', current: true }] })}>
            <IconPlus size={14} /> {t('card.addCondition')}
          </button>
        </div>
        {medicalNotes.length > 0 && (
          <div className="mc-from-past">
            <h3>{t('card.fromPast')}</h3>
            <p className="faint">{t('card.fromPastHint')}</p>
            <ul>
              {medicalNotes.map((n) => (
                <li key={n.id}>
                  <div>
                    <b>{n.title}</b> <span className="faint">· {fmtDate(n.date)}</span>
                  </div>
                  {onCard.has(n.id) ? (
                    <span className="pill ok">{t('card.onCard')}</span>
                  ) : (
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() =>
                        set({ conditions: [...c.conditions, { id: uid(), name: n.title, since: n.date.slice(0, 4), current: false, noteId: n.id }] })
                      }
                    >
                      <IconPlus size={14} /> {t('common.add')}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-head">
          <h2>{t('card.meds')}</h2>
        </div>
        <p className="faint" style={{ marginTop: 0 }}>
          {t('card.medsAuto')}
        </p>
        <label className="check">
          <input type="checkbox" checked={!c.hideMeds} onChange={(e) => set({ hideMeds: !e.target.checked })} />
          {t('card.showMeds')}
        </label>
      </div>

      <div className="card">
        <div className="card-head">
          <h2>{t('card.contacts')}</h2>
        </div>
        <div className="mc-rows">
          {c.contacts.map((x, i) => (
            <div className="mc-row" key={x.id}>
              <input
                className="input"
                aria-label={t('card.contactName')}
                placeholder={t('card.contactName')}
                maxLength={80}
                value={x.name}
                onChange={(e) => set({ contacts: c.contacts.map((y, j) => (j === i ? { ...y, name: e.target.value } : y)) })}
              />
              <input
                className="input"
                aria-label={t('card.relation')}
                placeholder={t('card.relationPh')}
                maxLength={40}
                value={x.relation ?? ''}
                onChange={(e) => set({ contacts: c.contacts.map((y, j) => (j === i ? { ...y, relation: e.target.value } : y)) })}
              />
              <input
                className="input"
                type="tel"
                dir="ltr"
                aria-label={t('card.phone')}
                placeholder={t('card.phone')}
                maxLength={30}
                value={x.phone}
                onChange={(e) => set({ contacts: c.contacts.map((y, j) => (j === i ? { ...y, phone: e.target.value } : y)) })}
              />
              {del(x.name, () => set({ contacts: c.contacts.filter((_, j) => j !== i) }))}
            </div>
          ))}
        </div>
        <div className="row" style={{ marginTop: 10 }}>
          <button type="button" className="btn sm" onClick={() => set({ contacts: [...c.contacts, { id: uid(), name: '', phone: '' }] })}>
            <IconPlus size={14} /> {t('card.addContact')}
          </button>
        </div>
        <div className="form-grid" style={{ marginTop: 16 }}>
          <div className="field">
            <label htmlFor="mc-doc">{t('card.doctorName')}</label>
            <input id="mc-doc" className="input" maxLength={80} value={c.doctorName ?? ''} onChange={(e) => set({ doctorName: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="mc-docph">{t('card.doctorPhone')}</label>
            <input id="mc-docph" className="input" type="tel" dir="ltr" maxLength={30} value={c.doctorPhone ?? ''} onChange={(e) => set({ doctorPhone: e.target.value })} />
          </div>
        </div>
      </div>

      <div className="card">
        <div className="form-grid">
          <div className="field full">
            <label htmlFor="mc-dev">{t('card.devices')}</label>
            <input id="mc-dev" className="input" maxLength={200} placeholder={t('card.devicesPh')} value={c.devices ?? ''} onChange={(e) => set({ devices: e.target.value })} />
          </div>
          <div className="field full">
            <label htmlFor="mc-other">{t('card.other')}</label>
            <textarea id="mc-other" className="input" rows={3} maxLength={600} placeholder={t('card.otherPh')} value={c.otherInfo ?? ''} onChange={(e) => set({ otherInfo: e.target.value })} />
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h2>{t('card.lockTitle')}</h2>
        </div>
        <label className="check">
          <input type="checkbox" checked={!!c.showOnLock} onChange={(e) => set({ showOnLock: e.target.checked })} />
          {t('card.showOnLock')}
        </label>
        <p className="faint" style={{ marginBottom: 0 }}>
          {t('card.showOnLockHint')}
        </p>
      </div>

      <div className="mc-save">
        <button type="button" className="btn" onClick={onDone}>
          {t('common.cancel')}
        </button>
        <button type="submit" className="btn primary">
          {t('common.save')}
        </button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// The page (#/card, #/card?show=1 opens straight to the full-screen card)
// ---------------------------------------------------------------------------

export function MedicalCardPage() {
  const { t } = useI18n();
  const user = useUser();
  const params = new URLSearchParams(window.location.hash.split('?')[1] ?? '');
  const empty = cardIsEmpty(user.card);
  const [editing, setEditing] = useState(params.get('edit') === '1');
  const [showing, setShowing] = useState(params.get('show') === '1' && !empty);

  // An empty card has nothing to show yet: go straight to filling it in.
  useEffect(() => {
    if (params.get('show') === '1' && empty) setEditing(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const close = () => {
    setShowing(false);
    if (params.get('show')) window.history.replaceState(null, '', '#/card');
  };

  return (
    <>
      <PageHead
        title={t('card.title')}
        subtitle={t('card.subtitle')}
        action={
          !editing && !empty ? (
            <div className="row" style={{ gap: 8 }}>
              <button className="btn" onClick={() => setEditing(true)}>
                <IconEdit size={15} /> {t('card.edit')}
              </button>
              <button className="btn primary mc-show-btn" onClick={() => setShowing(true)}>
                <IconMedCard size={16} /> {t('card.show')}
              </button>
            </div>
          ) : undefined
        }
      />
      {editing ? (
        <CardEditor onDone={() => setEditing(false)} />
      ) : empty ? (
        <div className="card">
          <EmptyState
            icon={<IconMedCard size={26} />}
            title={t('card.emptyTitle')}
            hint={t('card.emptyHint')}
            action={
              <button className="btn primary" onClick={() => setEditing(true)}>
                <IconEdit size={15} /> {t('card.start')}
              </button>
            }
          />
        </div>
      ) : (
        <div className="mc-inline">
          <CardSheet user={user} />
        </div>
      )}
      {showing && (
        <CardFullScreen
          user={user}
          onClose={close}
          onEdit={() => {
            close();
            setEditing(true);
          }}
        />
      )}
    </>
  );
}

/** Red ✚ in the top bar: opens the card full screen from any page. */
export function CardQuickButton() {
  const { t } = useI18n();
  return (
    <a className="btn icon mc-quick" href="#/card?show=1" aria-label={t('card.title')} title={t('card.title')}>
      <IconMedCard size={19} />
    </a>
  );
}

/** Lock screen button, shown only when the person allowed it. */
export function LockScreenCard() {
  const { t } = useI18n();
  const { state } = useApp();
  const [open, setOpen] = useState(false);
  const user = state.activeUserId ? state.users[state.activeUserId] : undefined;
  if (!user?.card?.showOnLock || cardIsEmpty(user.card)) return null;
  return (
    <>
      <button className="btn mc-lock-btn" type="button" onClick={() => setOpen(true)}>
        <IconMedCard size={16} /> {t('card.title')}
      </button>
      {open && <CardFullScreen user={user} onClose={() => setOpen(false)} />}
    </>
  );
}
