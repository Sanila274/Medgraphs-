import { useEffect, useRef, useState } from 'react';
import { useApp, useUser } from '../store/AppContext';
import type { GlucoseUnit, HeightUnit, TempUnit, TextSize, Theme, UserData, WeightUnit } from '../store/types';
import { RemindersCard } from './Reminders';
import { LockCard } from './Lock';
import { BackupCard } from './Backup';
import { sampleData } from '../store/sample';
import { useI18n } from '../i18n';
import { deviceTimeZone, downloadFile, localDateKey, round } from '../utils';
import { LanguageSelect, ProfileFields, draftFrom, draftToProfile, draftValid, type ProfileDraft } from './Profile';
import { PageHead } from './VitalPages';
import { Segmented, toast } from './UI';
import { IconCompass, IconDownload, IconPlus, IconTrash, IconUpload, IconUser } from './Icons';

export function SettingsPage() {
  const { t } = useI18n();
  const user = useUser();
  const { state, settings, setSettings, updateProfile, switchUser, deleteUser, replaceUserData } = useApp();
  const [draft, setDraft] = useState<ProfileDraft>(draftFrom(user.profile));
  const fileRef = useRef<HTMLInputElement>(null);

  // "More → Text size" opens Settings at the text size choice.
  useEffect(() => {
    const focus = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('focus');
    const el = focus ? document.getElementById(focus === 'text' ? 'text-size' : focus) : null;
    if (el) {
      el.scrollIntoView({ block: 'center' });
      el.classList.add('flash');
      el.querySelector('button')?.focus({ preventScroll: true });
    }
  }, []);

  const saveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftValid(draft)) return;
    updateProfile(draftToProfile(draft));
    toast(t('settings.saved'));
  };

  const exportJson = () =>
    downloadFile(`medanalytics-${user.profile.username}-${localDateKey(new Date())}.json`, JSON.stringify({ app: 'MedAnalytics', version: 1, data: user }, null, 2));

  const exportCsv = () => {
    const rows = [['kind', 'taken_at_iso', 'local_time', 'value1', 'value2', 'value3', 'context', 'note']];
    for (const r of [...user.readings].sort((a, b) => +new Date(a.takenAt) - +new Date(b.takenAt))) {
      const local = new Date(r.takenAt).toLocaleString();
      if (r.kind === 'weight') rows.push([r.kind, r.takenAt, local, String(round(r.kg, 2)), '', '', '', r.note ?? '']);
      if (r.kind === 'heartRate') rows.push([r.kind, r.takenAt, local, String(r.bpm), '', '', '', r.note ?? '']);
      if (r.kind === 'spo2') rows.push([r.kind, r.takenAt, local, String(r.percent), '', '', '', r.note ?? '']);
      if (r.kind === 'temperature') rows.push([r.kind, r.takenAt, local, String(round(r.celsius, 2)), '', '', r.site ?? '', r.note ?? '']);
      if (r.kind === 'mood') rows.push([r.kind, r.takenAt, local, String(r.mood), String(r.severity ?? ''), '', r.symptoms.join(';'), r.note ?? '']);
      if (r.kind === 'pulse') rows.push([r.kind, r.takenAt, local, String(r.bpm), r.rhythm ?? '', '', r.site ?? '', r.note ?? '']);
      if (r.kind === 'bloodPressure') rows.push([r.kind, r.takenAt, local, String(r.systolic), String(r.diastolic), String(r.pulse ?? ''), '', r.note ?? '']);
      if (r.kind === 'lab')
        rows.push([r.kind, r.takenAt, local, r.qual ?? String(r.value ?? ''), String(r.refLo ?? ''), String(r.refHi ?? ''), r.test, r.note ?? '']);
      if (r.kind === 'bloodSugar') rows.push([r.kind, r.takenAt, local, String(round(r.mgdl, 1)), '', '', r.context, r.note ?? '']);
    }
    const csv = rows.map((r) => r.map((c) => `"${c.replaceAll('"', '""')}"`).join(',')).join('\n');
    downloadFile(`medanalytics-readings-${localDateKey(new Date())}.csv`, csv, 'text/csv');
  };

  const importJson = async (f: File) => {
    try {
      const parsed = JSON.parse(await f.text());
      const data: UserData = parsed.data ?? parsed;
      if (!data.profile || !Array.isArray(data.readings) || !Array.isArray(data.medications) || !Array.isArray(data.doseLogs)) throw new Error('bad');
      replaceUserData(data);
      setDraft(draftFrom(data.profile));
      toast(t('settings.importDone'));
    } catch {
      toast(t('settings.importError'));
    }
  };

  return (
    <>
      <PageHead title={t('settings.title')} />
      <div className="card simple-card focus-wrap" id="simple">
        <div className="simple-card-text">
          <h2>{t('simple.title')}</h2>
          <p className="faint">{t('simple.body')}</p>
        </div>
        <Segmented<'off' | 'on'>
          value={settings.simpleMode ? 'on' : 'off'}
          onChange={(v) => {
            setSettings({ simpleMode: v === 'on' });
            toast(t(v === 'on' ? 'simple.turnedOn' : 'simple.turnedOff'));
          }}
          options={[
            { value: 'off', label: t('simple.off') },
            { value: 'on', label: t('simple.on') },
          ]}
        />
        <button
          className="btn sm ghost"
          onClick={() => {
            setSettings({ tourDone: false });
            window.location.hash = '/dashboard';
          }}
        >
          <IconCompass size={15} /> {t('tour.again')}
        </button>
      </div>
      <div className="grid grid-2">
        <form className="card" onSubmit={saveProfile}>
          <div className="card-head">
            <h2>{t('settings.profile')}</h2>
          </div>
          <ProfileFields draft={draft} onChange={setDraft} />
          <div className="row" style={{ marginTop: 16, justifyContent: 'flex-end' }}>
            <button className="btn primary" type="submit" disabled={!draftValid(draft)}>
              {t('common.save')}
            </button>
          </div>
        </form>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card">
            <div className="card-head">
              <h2>{t('settings.appearance')}</h2>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="field" id="text-size">
                <span className="field-label">{t('settings.textSize')}</span>
                <Segmented<TextSize>
                  value={settings.textSize ?? 'normal'}
                  onChange={(v) => setSettings({ textSize: v })}
                  options={[
                    { value: 'normal', label: <><b className="text-a" style={{ fontSize: '0.85em' }}>A</b> {t('settings.text.normal')}</> },
                    { value: 'large', label: <><b className="text-a" style={{ fontSize: '1.05em' }}>A</b> {t('settings.text.large')}</> },
                    { value: 'xl', label: <><b className="text-a" style={{ fontSize: '1.3em' }}>A</b> {t('settings.text.xl')}</> },
                  ]}
                />
                <span className="hint">{t('settings.textSizeHint')}</span>
              </div>
              <div className="field">
                <span className="field-label">{t('settings.theme')}</span>
                <Segmented<Theme>
                  value={settings.theme}
                  onChange={(v) => setSettings({ theme: v })}
                  options={[
                    { value: 'light', label: t('settings.light') },
                    { value: 'dark', label: t('settings.dark') },
                    { value: 'system', label: t('settings.system') },
                  ]}
                />
              </div>
              <div className="field">
                <span className="field-label">{t('settings.language')}</span>
                <LanguageSelect />
              </div>
              <div className="field">
                <span className="field-label">{t('settings.timezone')}</span>
                <span className="muted">{deviceTimeZone()}</span>
              </div>
            </div>
          </div>
          <div className="card">
            <div className="card-head">
              <h2>{t('settings.units')}</h2>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <span>{t('settings.weightUnit')}</span>
                <Segmented<WeightUnit>
                  value={settings.weightUnit}
                  onChange={(v) => setSettings({ weightUnit: v })}
                  options={[
                    { value: 'kg', label: 'kg' },
                    { value: 'lb', label: 'lb' },
                  ]}
                />
              </div>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <span>{t('settings.heightUnit')}</span>
                <Segmented<HeightUnit>
                  value={settings.heightUnit}
                  onChange={(v) => setSettings({ heightUnit: v })}
                  options={[
                    { value: 'cm', label: 'cm' },
                    { value: 'ftin', label: 'ft / in' },
                  ]}
                />
              </div>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <span>{t('settings.glucoseUnit')}</span>
                <Segmented<GlucoseUnit>
                  value={settings.glucoseUnit}
                  onChange={(v) => setSettings({ glucoseUnit: v })}
                  options={[
                    { value: 'mgdl', label: 'mg/dL' },
                    { value: 'mmol', label: 'mmol/L' },
                  ]}
                />
              </div>
              <span className="faint" style={{ marginTop: -8, fontSize: '0.8rem' }}>
                {t('settings.labUnitHint')}
              </span>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <span>{t('settings.tempUnit')}</span>
                <Segmented<TempUnit>
                  value={settings.tempUnit}
                  onChange={(v) => setSettings({ tempUnit: v })}
                  options={[
                    { value: 'c', label: '°C' },
                    { value: 'f', label: '°F' },
                  ]}
                />
              </div>
            </div>
          </div>
        </div>

        <div id="reminders" className="focus-wrap">
          <RemindersCard />
        </div>
        <div id="lock" className="focus-wrap">
          <LockCard />
        </div>
        <div id="backup" className="focus-wrap">
          <BackupCard />
        </div>

        <div className="card">
          <div className="card-head">
            <h2>{t('settings.data')}</h2>
          </div>
          <p className="faint" style={{ marginTop: 0 }}>
            {t('settings.storageNote')}
          </p>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn" onClick={exportJson}>
              <IconDownload size={15} /> {t('settings.export')}
            </button>
            <button className="btn" onClick={exportCsv}>
              <IconDownload size={15} /> {t('settings.exportCsv')}
            </button>
            <button className="btn" onClick={() => fileRef.current?.click()}>
              <IconUpload size={15} /> {t('settings.import')}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) importJson(f);
                e.target.value = '';
              }}
            />
            <button
              className="btn"
              onClick={() => {
                if (user.readings.length || user.medications.length) {
                  if (!confirm(t('settings.sampleConfirm'))) return;
                }
                const d = sampleData(user);
                replaceUserData(d);
                setDraft(draftFrom(d.profile));
                toast(t('settings.importDone'));
              }}
            >
              {t('settings.sample')}
            </button>
          </div>
        </div>

        <div className="card">
          <div className="card-head">
            <h2>{t('settings.profiles')}</h2>
          </div>
          <div className="row" style={{ gap: 8 }}>
            {Object.values(state.users).map((u) => (
              <button
                key={u.profile.id}
                className={`btn ${u.profile.id === user.profile.id ? 'primary' : ''}`}
                onClick={() => {
                  switchUser(u.profile.id);
                  setDraft(draftFrom(u.profile));
                }}
              >
                <IconUser size={15} /> {u.profile.username}
              </button>
            ))}
            <button className="btn ghost" onClick={() => switchUser(null)}>
              <IconPlus size={15} /> {t('settings.newProfile')}
            </button>
          </div>
          <div className="nav-sep" style={{ margin: '16px 0' }} />
          <button className="btn danger" onClick={() => confirm(t('settings.deleteProfileConfirm')) && deleteUser(user.profile.id)}>
            <IconTrash size={15} /> {t('settings.deleteProfile')}
          </button>
        </div>
      </div>
    </>
  );
}
