import { useEffect, useRef, useState } from 'react';
import { useApp } from '../store/AppContext';
import type { Ethnicity, Profile, Sex } from '../store/types';
import { useI18n, LANGUAGES, type TKey } from '../i18n';
import { cmToFtIn, ftInToCm, round } from '../utils';
import { IconCheck, IconMoon, IconPlus, IconSun, IconUser } from './Icons';
import { DEFAULT_TRACK, TRACK_CHOICES, cardsForChoices } from './Dashboard';
import { Credit, Logo } from './UI';

export const ETHNICITIES: Ethnicity[] = [
  'eastAsian',
  'southAsian',
  'southeastAsian',
  'black',
  'hispanic',
  'middleEastern',
  'white',
  'pacificIslander',
  'indigenous',
  'mixed',
  'other',
  'preferNot',
];
export const SEXES: Sex[] = ['female', 'male', 'other', 'unspecified'];

export type ProfileDraft = {
  username: string;
  age: string;
  ethnicity: Ethnicity | '';
  sex: Sex;
  heightCm: string;
};

export const draftFrom = (p?: Profile): ProfileDraft => ({
  username: p?.username ?? '',
  age: p ? String(p.age) : '',
  ethnicity: p?.ethnicity ?? '',
  sex: p?.sex ?? 'unspecified',
  heightCm: p?.heightCm ? String(round(p.heightCm, 1)) : '',
});

export function draftValid(d: ProfileDraft) {
  const age = Number(d.age);
  return d.username.trim().length > 0 && d.age !== '' && age >= 0 && age <= 120 && d.ethnicity !== '';
}

export function draftToProfile(d: ProfileDraft) {
  return {
    username: d.username.trim(),
    age: Math.round(Number(d.age)),
    ethnicity: d.ethnicity as Ethnicity,
    sex: d.sex,
    heightCm: d.heightCm ? Number(d.heightCm) : undefined,
  };
}

export function ProfileFields({ draft, onChange }: { draft: ProfileDraft; onChange: (d: ProfileDraft) => void }) {
  const { t } = useI18n();
  const { settings } = useApp();
  const set = (patch: Partial<ProfileDraft>) => onChange({ ...draft, ...patch });
  const ftin = draft.heightCm ? cmToFtIn(Number(draft.heightCm)) : { ft: '', inch: '' };

  return (
    <div className="form-grid">
      <div className="field full">
        <label htmlFor="pf-username">{t('onboarding.username')}</label>
        <input
          id="pf-username"
          className="input"
          value={draft.username}
          onChange={(e) => set({ username: e.target.value })}
          autoComplete="username"
          maxLength={40}
          required
        />
      </div>
      <div className="field">
        <label htmlFor="pf-age">{t('onboarding.age')}</label>
        <input
          id="pf-age"
          className="input"
          type="number"
          inputMode="numeric"
          min={0}
          max={120}
          value={draft.age}
          onChange={(e) => set({ age: e.target.value })}
          required
        />
      </div>
      <div className="field">
        <label htmlFor="pf-sex">
          {t('onboarding.sex')} <span className="faint">({t('common.optional')})</span>
        </label>
        <select id="pf-sex" className="input" value={draft.sex} onChange={(e) => set({ sex: e.target.value as Sex })}>
          {SEXES.map((s) => (
            <option key={s} value={s}>
              {t(`sex.${s}` as TKey)}
            </option>
          ))}
        </select>
      </div>
      <div className="field full">
        <label htmlFor="pf-eth">{t('onboarding.ethnicity')}</label>
        <select
          id="pf-eth"
          className="input"
          value={draft.ethnicity}
          onChange={(e) => set({ ethnicity: e.target.value as Ethnicity })}
          required
        >
          <option value="" disabled>
            —
          </option>
          {ETHNICITIES.map((e) => (
            <option key={e} value={e}>
              {t(`eth.${e}` as TKey)}
            </option>
          ))}
        </select>
      </div>
      <div className="field full">
        <label>
          {t('onboarding.height')} <span className="faint">({t('common.optional')})</span>
        </label>
        {settings.heightUnit === 'cm' ? (
          <div className="input-unit">
            <input
              className="input"
              type="number"
              inputMode="decimal"
              min={30}
              max={250}
              step="0.1"
              value={draft.heightCm}
              onChange={(e) => set({ heightCm: e.target.value })}
              aria-label={t('onboarding.height')}
            />
            <span>cm</span>
          </div>
        ) : (
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <div className="input-unit" style={{ flex: 1 }}>
              <input
                className="input"
                type="number"
                min={1}
                max={8}
                value={ftin.ft}
                onChange={(e) => set({ heightCm: String(round(ftInToCm(Number(e.target.value), Number(ftin.inch || 0)), 1)) })}
                aria-label="ft"
              />
              <span>ft</span>
            </div>
            <div className="input-unit" style={{ flex: 1 }}>
              <input
                className="input"
                type="number"
                min={0}
                max={11}
                value={ftin.inch}
                onChange={(e) => set({ heightCm: String(round(ftInToCm(Number(ftin.ft || 0), Number(e.target.value)), 1)) })}
                aria-label="in"
              />
              <span>in</span>
            </div>
          </div>
        )}
        <span className="hint">{t('onboarding.heightHint')}</span>
      </div>
    </div>
  );
}

export function LanguageSelect({ compact }: { compact?: boolean }) {
  const { settings, setSettings } = useApp();
  const { t } = useI18n();
  return (
    <select
      className="input"
      style={compact ? { width: 'auto', padding: '7px 10px' } : undefined}
      value={LANGUAGES.some((l) => l.code === settings.language) ? settings.language : 'en'}
      onChange={(e) => setSettings({ language: e.target.value })}
      aria-label={t('settings.language')}
    >
      {LANGUAGES.map((l) => (
        <option key={l.code} value={l.code}>
          {l.name}
        </option>
      ))}
    </select>
  );
}

export function ThemeToggle({ resolved }: { resolved: 'light' | 'dark' }) {
  const { setSettings } = useApp();
  const { t } = useI18n();
  const next = resolved === 'dark' ? 'light' : 'dark';
  return (
    <button
      className="btn icon"
      onClick={() => setSettings({ theme: next })}
      aria-label={t(next === 'dark' ? 'settings.dark' : 'settings.light')}
      title={t(next === 'dark' ? 'settings.dark' : 'settings.light')}
    >
      {resolved === 'dark' ? <IconSun /> : <IconMoon />}
    </button>
  );
}

export function Onboarding({ resolved, onCancel }: { resolved: 'light' | 'dark'; onCancel?: () => void }) {
  const { t } = useI18n();
  const { state, createProfile, switchUser } = useApp();
  const [draft, setDraft] = useState<ProfileDraft>(draftFrom());
  const [error, setError] = useState(false);
  const [track, setTrack] = useState<string[]>(DEFAULT_TRACK);
  const existing = onCancel ? [] : Object.values(state.users);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftValid(draft)) {
      setError(true);
      return;
    }
    createProfile(draftToProfile(draft), cardsForChoices(track));
  };

  return (
    <div className="onboard">
      <form className="card onboard-card" onSubmit={submit}>
        <div className="onboard-top">
          <LanguageSelect compact />
          <ThemeToggle resolved={resolved} />
        </div>
        <Logo large />
        <h1>{t(onCancel ? 'people.addTitle' : 'onboarding.welcome')}</h1>
        <p className="muted" style={{ margin: '6px 0 22px' }}>
          {t('onboarding.intro')}
        </p>

        {existing.length > 0 && (
          <div style={{ marginBottom: 20 }}>
            <div className="field-label" style={{ marginBottom: 8 }}>
              {t('onboarding.existing')}
            </div>
            <div className="row">
              {existing.map((u) => (
                <button type="button" key={u.profile.id} className="btn" onClick={() => switchUser(u.profile.id)}>
                  <IconUser size={15} /> {u.profile.username}
                </button>
              ))}
            </div>
            <div className="nav-sep" style={{ margin: '20px 0 0' }} />
          </div>
        )}

        <ProfileFields draft={draft} onChange={(d) => (setDraft(d), setError(false))} />
        <div className="field" style={{ marginTop: 18 }}>
          <div className="field-label">{t('onboarding.track')}</div>
          <span className="hint">{t('onboarding.trackHint')}</span>
          <div className="chips" style={{ marginTop: 8 }}>
            {TRACK_CHOICES.map((c) => {
              const on = track.includes(c.id);
              return (
                <button
                  type="button"
                  key={c.id}
                  className={`chip ${on ? 'on' : ''}`}
                  aria-pressed={on}
                  onClick={() => setTrack((l) => (on ? l.filter((x) => x !== c.id) : [...l, c.id]))}
                >
                  {on && <IconCheck size={14} />} {t(c.key)}
                </button>
              );
            })}
          </div>
        </div>
        {error && (
          <p style={{ color: 'var(--danger)', fontSize: '0.86rem', margin: '12px 0 0' }} role="alert">
            {t('onboarding.required')}
          </p>
        )}
        <button className="btn primary" type="submit" style={{ width: '100%', marginTop: 22, padding: 12 }}>
          {t(onCancel ? 'people.add' : 'onboarding.start')}
        </button>
        {onCancel && (
          <button className="btn ghost" type="button" style={{ width: '100%', marginTop: 8 }} onClick={onCancel}>
            {t('common.cancel')}
          </button>
        )}
        <p className="faint" style={{ textAlign: 'center', margin: '14px 0 0' }}>
          {t('onboarding.privacy')}
        </p>
      </form>
      <Credit />
    </div>
  );
}

const AVATAR_COLORS = ['#0d9488', '#6366f1', '#db2777', '#ea580c', '#0891b2', '#7c3aed', '#16a34a', '#ca8a04'];
export function avatarColor(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

export function Avatar({ name, id }: { name: string; id: string }) {
  return (
    <span className="avatar" style={{ background: avatarColor(id) }} aria-hidden="true">
      {name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  );
}

/** Switch between people (e.g. family members) on this device, or add a new one. */
export function PersonSwitcher({ onAdd, onManage }: { onAdd: () => void; onManage: () => void }) {
  const { t } = useI18n();
  const { state, user, switchUser } = useApp();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  if (!user) return null;
  const people = Object.values(state.users);
  return (
    <div className="person-switch" ref={ref}>
      <button className="person-btn" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} title={t('people.switch')}>
        <Avatar name={user.profile.username} id={user.profile.id} />
        <span className="hide-mobile">{user.profile.username}</span>
        <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="menu" role="menu">
          <div className="menu-label">{t('people.title')}</div>
          {people.map((u) => (
            <button
              key={u.profile.id}
              role="menuitemradio"
              aria-checked={u.profile.id === user.profile.id}
              className={`menu-item ${u.profile.id === user.profile.id ? 'active' : ''}`}
              onClick={() => {
                switchUser(u.profile.id);
                setOpen(false);
              }}
            >
              <Avatar name={u.profile.username} id={u.profile.id} />
              <span style={{ flex: 1 }}>
                <b>{u.profile.username}</b>
                <br />
                <span className="faint">
                  {t('dash.years', { n: u.profile.age })} · {u.readings.length} {t('common.readings').toLowerCase()}
                </span>
              </span>
            </button>
          ))}
          <div className="nav-sep" style={{ margin: '6px 4px' }} />
          <button
            className="menu-item"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onAdd();
            }}
          >
            <IconPlus size={16} /> {t('people.add')}
          </button>
          <button
            className="menu-item"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onManage();
            }}
          >
            <IconUser size={16} /> {t('people.manage')}
          </button>
        </div>
      )}
    </div>
  );
}
