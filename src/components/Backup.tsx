import { useRef, useState } from 'react';
import { useApp } from '../store/AppContext';
import { makeBackup, mergeStates, readBackup } from '../store/backup';
import type { AppState } from '../store/types';
import { useI18n } from '../i18n';
import { downloadFile, localDateKey, uid } from '../utils';
import { Modal, toast } from './UI';
import { IconDownload, IconUpload } from './Icons';

const DAY = 86400000;

/** Days since the last full backup, or null when there never was one. */
export const daysSinceBackup = (at?: string, now = Date.now()) => (at ? Math.floor((now - +new Date(at)) / DAY) : null);

/** Settings card: back up everything to one file, and restore it on any device. */
export function BackupCard() {
  const { t, fmtDate } = useI18n();
  const { state, settings, setSettings, replaceAll, replaceUserData } = useApp();
  const [protect, setProtect] = useState(!!settings.lock.encrypted);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [restore, setRestore] = useState<{ text: string; needPw: boolean; state?: AppState; when?: string } | null>(null);
  const [rpw, setRpw] = useState('');
  const [rerr, setRerr] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const days = daysSinceBackup(settings.lastBackupAt);
  const hasData = Object.values(state.users).some((u) => u.readings.length || u.medications.length);

  const backup = async () => {
    if (protect && pw.length < 6) return toast(t('backup.pwRule'));
    if (protect && pw !== pw2) return toast(t('lock.mismatch'));
    setBusy(true);
    const text = await makeBackup(state, protect ? pw : undefined);
    downloadFile(`medanalytics-backup-${localDateKey(new Date())}.json`, text);
    setSettings({ lastBackupAt: new Date().toISOString() });
    setBusy(false);
    setPw('');
    setPw2('');
    toast(t('backup.done'));
  };

  const open = async (f: File) => {
    const text = await f.text();
    const r = await readBackup(text);
    setRerr('');
    setRpw('');
    if (r.ok && 'person' in r) {
      // An older one-person export: add it as a person.
      if (!confirm(t('backup.personConfirm', { name: r.person.profile.username }))) return;
      replaceAll(mergeStates(state, { ...state, users: { [r.person.profile.id || uid()]: r.person } }));
      void replaceUserData;
      return toast(t('settings.importDone'));
    }
    if (r.ok) return setRestore({ text, needPw: false, state: r.state, when: r.createdAt });
    if (r.reason === 'needPassword') return setRestore({ text, needPw: true });
    toast(t('backup.notBackup'));
  };

  const unlock = async () => {
    if (!restore) return;
    const r = await readBackup(restore.text, rpw);
    if (r.ok && 'state' in r) setRestore({ ...restore, needPw: false, state: r.state, when: r.createdAt });
    else setRerr(t('backup.wrongPw'));
  };

  const apply = (mode: 'replace' | 'merge') => {
    if (!restore?.state) return;
    replaceAll(mode === 'replace' ? restore.state : mergeStates(state, restore.state));
    setRestore(null);
    toast(t('backup.restored'));
  };

  return (
    <div className="card" id="backup">
      <div className="card-head">
        <h2>
          <IconDownload size={18} /> {t('backup.title')}
        </h2>
        {days != null && <span className={`pill ${days > 30 ? 'warn-pill' : ''}`}>{t('backup.last', { date: fmtDate(settings.lastBackupAt!) })}</span>}
      </div>
      <p className="faint" style={{ marginTop: 0 }}>
        {t('backup.intro')}
      </p>
      {hasData && (days == null || days > 30) && <div className="notice warn">{t(days == null ? 'backup.never' : 'backup.old', { n: days ?? 0 })}</div>}
      <label className="check">
        <input type="checkbox" checked={protect} onChange={(e) => setProtect(e.target.checked)} />
        {t('backup.protect')}
      </label>
      {protect && (
        <div className="row" style={{ gap: 8, marginTop: 8 }}>
          <input className="input" type="password" autoComplete="new-password" placeholder={t('backup.pw')} aria-label={t('backup.pw')} value={pw} onChange={(e) => setPw(e.target.value)} />
          <input className="input" type="password" autoComplete="new-password" placeholder={t('lock.repeat')} aria-label={t('lock.repeat')} value={pw2} onChange={(e) => setPw2(e.target.value)} />
        </div>
      )}
      {protect && <p className="faint">{t('backup.pwHint')}</p>}
      <div className="row" style={{ gap: 8, marginTop: 12 }}>
        <button className="btn primary" onClick={backup} disabled={busy}>
          <IconDownload size={15} /> {t('backup.make')}
        </button>
        <button className="btn" onClick={() => fileRef.current?.click()}>
          <IconUpload size={15} /> {t('backup.restore')}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) open(f);
            e.target.value = '';
          }}
        />
      </div>
      {restore && (
        <Modal title={t('backup.restore')} onClose={() => setRestore(null)}>
          {restore.needPw ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                unlock();
              }}
              style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
            >
              <p style={{ margin: 0 }}>{t('backup.askPw')}</p>
              <input className="input" type="password" autoFocus value={rpw} onChange={(e) => setRpw(e.target.value)} aria-label={t('backup.pw')} />
              {rerr && <span style={{ color: 'var(--danger)' }}>{rerr}</span>}
              <div>
                <button className="btn primary" type="submit">
                  {t('backup.open')}
                </button>
              </div>
            </form>
          ) : (
            restore.state && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <p style={{ margin: 0 }}>
                  {t('backup.found', {
                    n: Object.keys(restore.state.users).length,
                    names: Object.values(restore.state.users)
                      .map((u) => u.profile.username)
                      .join(', '),
                    date: restore.when ? fmtDate(restore.when) : '–',
                  })}
                </p>
                <button className="btn primary" onClick={() => apply('merge')}>
                  {t('backup.merge')}
                </button>
                <span className="faint">{t('backup.mergeHint')}</span>
                <button className="btn danger" onClick={() => confirm(t('backup.replaceConfirm')) && apply('replace')}>
                  {t('backup.replace')}
                </button>
              </div>
            )
          )}
        </Modal>
      )}
    </div>
  );
}
