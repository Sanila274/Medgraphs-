import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useApp } from '../store/AppContext';
import { useI18n } from '../i18n';
import { Logo, Modal, toast } from './UI';
import { IconLock } from './Icons';
import { LockScreenCard } from './MedicalCard';

// A local privacy lock. It hides the app behind a PIN (and optionally the
// device's Face ID / fingerprint through WebAuthn). There is no server, so it
// is a screen lock for this device, not encryption of the stored data.

const enc = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const b64url = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const randomBytes = (n: number) => crypto.getRandomValues(new Uint8Array(n));

export async function hashPin(pin: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 150000 }, key, 256);
  return hex(bits);
}

export async function biometricAvailable(): Promise<boolean> {
  try {
    return !!window.PublicKeyCredential && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
  } catch {
    return false;
  }
}

async function registerBiometric(): Promise<string | null> {
  const cred = (await navigator.credentials.create({
    publicKey: {
      challenge: randomBytes(32),
      rp: { name: 'MedAnalytics' },
      user: { id: randomBytes(16), name: 'MedAnalytics', displayName: 'MedAnalytics' },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
      timeout: 60000,
    },
  })) as PublicKeyCredential | null;
  return cred ? b64url(cred.rawId) : null;
}

async function verifyBiometric(id: string): Promise<boolean> {
  try {
    const res = await navigator.credentials.get({
      publicKey: { challenge: randomBytes(32), allowCredentials: [{ type: 'public-key', id: fromB64url(id) }], userVerification: 'required', timeout: 60000 },
    });
    return !!res;
  } catch {
    return false;
  }
}

const LAST_HIDDEN = 'medanalytics:hiddenAt';

/** Shows the lock screen instead of the app while locked. */
export function LockGate({ children }: { children: ReactNode }) {
  const { settings } = useApp();
  const lock = settings.lock;
  const enabled = !!lock.pinHash;
  const [locked, setLocked] = useState(enabled);

  useEffect(() => {
    if (!enabled) {
      setLocked(false);
      return;
    }
    const onVis = () => {
      if (document.visibilityState === 'hidden') sessionStorage.setItem(LAST_HIDDEN, String(Date.now()));
      else {
        const at = Number(sessionStorage.getItem(LAST_HIDDEN) || 0);
        if (at && Date.now() - at >= lock.autoLockMin * 60000) setLocked(true);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [enabled, lock.autoLockMin]);

  if (enabled && locked) return <LockScreen onUnlock={() => setLocked(false)} />;
  return <>{children}</>;
}

function LockScreen({ onUnlock }: { onUnlock: () => void }) {
  const { t } = useI18n();
  const { settings, state } = useApp();
  const { pinHash, salt, credentialId } = settings.lock;
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);
  const tried = useRef(false);

  const tryBio = async () => {
    if (!credentialId) return;
    if (await verifyBiometric(credentialId)) onUnlock();
  };
  useEffect(() => {
    if (credentialId && !tried.current) {
      tried.current = true;
      tryBio();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinHash || !salt || busy) return;
    setBusy(true);
    const ok = (await hashPin(pin, salt)) === pinHash;
    setBusy(false);
    if (ok) onUnlock();
    else {
      setError(true);
      setPin('');
    }
  };

  const eraseAll = () => {
    localStorage.clear();
    sessionStorage.clear();
    window.location.reload();
  };

  return (
    <div className="lock-screen">
      <form className="lock-box card" onSubmit={submit}>
        <Logo large />
        <h1>{t('lock.locked')}</h1>
        <p className="muted" style={{ marginTop: 0 }}>
          {t('lock.enterPin', { n: Object.keys(state.users).length })}
        </p>
        <input
          className="input big pin-input"
          type="password"
          inputMode="numeric"
          autoComplete="off"
          pattern="[0-9]*"
          maxLength={8}
          value={pin}
          onChange={(e) => {
            setPin(e.target.value.replace(/\D/g, ''));
            setError(false);
          }}
          aria-label={t('lock.pin')}
          autoFocus
        />
        {error && <span style={{ color: 'var(--danger)' }}>{t('lock.wrong')}</span>}
        <button className="btn primary" type="submit" disabled={pin.length < 4 || busy}>
          <IconLock size={15} /> {t('lock.unlock')}
        </button>
        {credentialId && (
          <button className="btn" type="button" onClick={tryBio}>
            {t('lock.useBiometric')}
          </button>
        )}
        <button className="btn ghost sm" type="button" onClick={() => setForgot(true)}>
          {t('lock.forgot')}
        </button>
        <LockScreenCard />
      </form>
      {forgot && (
        <Modal
          title={t('lock.forgot')}
          onClose={() => setForgot(false)}
          footer={
            <>
              <button className="btn" onClick={() => setForgot(false)}>
                {t('common.cancel')}
              </button>
              <button className="btn danger" onClick={eraseAll}>
                {t('lock.eraseAll')}
              </button>
            </>
          }
        >
          <p>{t('lock.forgotText')}</p>
        </Modal>
      )}
    </div>
  );
}

/** Settings card to turn the lock on or off. */
export function LockCard() {
  const { t } = useI18n();
  const { settings, setSettings } = useApp();
  const lock = settings.lock;
  const [mode, setMode] = useState<'idle' | 'set' | 'off'>('idle');
  const [pin1, setPin1] = useState('');
  const [pin2, setPin2] = useState('');
  const [err, setErr] = useState('');
  const [bioOk, setBioOk] = useState(false);
  useEffect(() => {
    biometricAvailable().then(setBioOk);
  }, []);
  const secure = typeof crypto !== 'undefined' && !!crypto.subtle;

  const reset = () => {
    setMode('idle');
    setPin1('');
    setPin2('');
    setErr('');
  };

  const savePin = async () => {
    if (!/^\d{4,8}$/.test(pin1)) return setErr(t('lock.pinRule'));
    if (pin1 !== pin2) return setErr(t('lock.mismatch'));
    const salt = b64url(randomBytes(16).buffer);
    setSettings({ lock: { ...lock, salt, pinHash: await hashPin(pin1, salt) } });
    toast(t('lock.on'));
    reset();
  };

  const turnOff = async () => {
    if (!lock.salt || (await hashPin(pin1, lock.salt)) !== lock.pinHash) return setErr(t('lock.wrong'));
    setSettings({ lock: { autoLockMin: lock.autoLockMin } });
    toast(t('lock.offDone'));
    reset();
  };

  const toggleBio = async () => {
    if (lock.credentialId) return setSettings({ lock: { ...lock, credentialId: undefined } });
    try {
      const id = await registerBiometric();
      if (id) {
        setSettings({ lock: { ...lock, credentialId: id } });
        toast(t('lock.bioOn'));
      }
    } catch {
      toast(t('lock.bioFailed'));
    }
  };

  const pinInputs = (confirm: boolean) => (
    <div className="row" style={{ gap: 8 }}>
      <input className="input" type="password" inputMode="numeric" maxLength={8} placeholder={t('lock.pin')} value={pin1} onChange={(e) => setPin1(e.target.value.replace(/\D/g, ''))} aria-label={t('lock.pin')} />
      {confirm && (
        <input className="input" type="password" inputMode="numeric" maxLength={8} placeholder={t('lock.repeat')} value={pin2} onChange={(e) => setPin2(e.target.value.replace(/\D/g, ''))} aria-label={t('lock.repeat')} />
      )}
    </div>
  );

  return (
    <div className="card">
      <div className="card-head">
        <h2>
          <IconLock size={18} /> {t('lock.title')}
        </h2>
        {lock.pinHash && <span className="pill">{t('lock.onShort')}</span>}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {!secure ? (
          <p className="muted">{t('lock.needsHttps')}</p>
        ) : !lock.pinHash ? (
          mode === 'set' ? (
            <>
              {pinInputs(true)}
              {err && <span style={{ color: 'var(--danger)' }}>{err}</span>}
              <div className="row" style={{ gap: 8 }}>
                <button className="btn" onClick={reset}>
                  {t('common.cancel')}
                </button>
                <button className="btn primary" onClick={savePin}>
                  {t('lock.setPin')}
                </button>
              </div>
            </>
          ) : (
            <div>
              <button className="btn primary" onClick={() => setMode('set')}>
                {t('lock.setPin')}
              </button>
            </div>
          )
        ) : (
          <>
            {bioOk && (
              <label className="check">
                <input type="checkbox" checked={!!lock.credentialId} onChange={toggleBio} />
                {t('lock.biometric')}
              </label>
            )}
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span>{t('lock.after')}</span>
              <select className="input" style={{ width: 'auto' }} value={lock.autoLockMin} onChange={(e) => setSettings({ lock: { ...lock, autoLockMin: Number(e.target.value) } })}>
                {[0, 1, 5, 15, 60].map((n) => (
                  <option key={n} value={n}>
                    {n === 0 ? t('lock.immediately') : t('lock.minutes', { n })}
                  </option>
                ))}
              </select>
            </div>
            {mode === 'off' ? (
              <>
                {pinInputs(false)}
                {err && <span style={{ color: 'var(--danger)' }}>{err}</span>}
                <div className="row" style={{ gap: 8 }}>
                  <button className="btn" onClick={reset}>
                    {t('common.cancel')}
                  </button>
                  <button className="btn danger" onClick={turnOff}>
                    {t('lock.turnOff')}
                  </button>
                </div>
              </>
            ) : (
              <div>
                <button className="btn" onClick={() => setMode('off')}>
                  {t('lock.turnOff')}
                </button>
              </div>
            )}
          </>
        )}
        <p className="faint" style={{ margin: 0 }}>
          {t('lock.note')}
        </p>
      </div>
    </div>
  );
}
