import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useApp } from '../store/AppContext';
import { useI18n } from '../i18n';
import { Logo, Modal, toast } from './UI';
import { newPrfSalt, unb64 } from '../store/vault';
import { IconLock } from './Icons';
import { LockScreenCard } from './MedicalCard';

// A local privacy lock. It hides the app behind a PIN (and optionally the
// device's Face ID / fingerprint through WebAuthn). The person can also have the
// saved data encrypted with the PIN (store/vault.ts): then the data cannot be
// read from the browser's storage without the PIN. Face ID / fingerprint can
// open encrypted data only where the browser supports the WebAuthn PRF extension.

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

/* eslint-disable @typescript-eslint/no-explicit-any */
/** Registers Face ID / fingerprint. Also asks for a PRF secret, which can unlock encrypted data. */
async function registerBiometric(prfSalt?: Uint8Array): Promise<{ id: string; prf: boolean; secret?: ArrayBuffer } | null> {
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
      ...(prfSalt ? { extensions: { prf: { eval: { first: prfSalt } } } as any } : {}),
    },
  })) as PublicKeyCredential | null;
  if (!cred) return null;
  const ext = (cred.getClientExtensionResults?.() ?? {}) as any;
  return { id: b64url(cred.rawId), prf: !!ext.prf?.enabled, secret: ext.prf?.results?.first };
}

/** Asks for Face ID / fingerprint. Returns false when cancelled, or the PRF secret when one was asked for and given. */
async function verifyBiometric(id: string, prfSalt?: Uint8Array): Promise<false | { secret?: ArrayBuffer }> {
  try {
    const res = (await navigator.credentials.get({
      publicKey: {
        challenge: randomBytes(32),
        allowCredentials: [{ type: 'public-key', id: fromB64url(id) }],
        userVerification: 'required',
        timeout: 60000,
        ...(prfSalt ? { extensions: { prf: { eval: { first: prfSalt } } } as any } : {}),
      },
    })) as PublicKeyCredential | null;
    if (!res) return false;
    const ext = (res.getClientExtensionResults?.() ?? {}) as any;
    return { secret: ext.prf?.results?.first };
  } catch {
    return false;
  }
}
/* eslint-enable @typescript-eslint/no-explicit-any */

const LAST_HIDDEN = 'medanalytics:hiddenAt';

/** Shows the lock screen instead of the app while locked. */
export function LockGate({ children }: { children: ReactNode }) {
  const { settings, sealed } = useApp();
  const lock = settings.lock;
  const enabled = !!lock.pinHash || !!sealed;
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

  if (sealed || (enabled && locked)) return <LockScreen onUnlock={() => setLocked(false)} />;
  return <>{children}</>;
}

function LockScreen({ onUnlock }: { onUnlock: () => void }) {
  const { t } = useI18n();
  const { settings, state, sealed, unlockWithPin, unlockWithSecret } = useApp();
  const { pinHash, salt, credentialId } = settings.lock;
  // Encrypted data can be opened by Face ID only when it holds a PRF copy of the key.
  const bioCanOpen = !!credentialId && (!sealed || !!sealed.bioWrap);
  const people = sealed ? sealed.pub.people : Object.keys(state.users).length;
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);
  const tried = useRef(false);

  const tryBio = async () => {
    if (!credentialId) return;
    if (sealed?.bioWrap) {
      const r = await verifyBiometric(credentialId, unb64(sealed.bioWrap.prfSalt));
      if (r && r.secret && (await unlockWithSecret(r.secret))) onUnlock();
      return;
    }
    if (await verifyBiometric(credentialId)) onUnlock();
  };
  useEffect(() => {
    if (bioCanOpen && !tried.current) {
      tried.current = true;
      tryBio();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!sealed && (!pinHash || !salt)) return;
    setBusy(true);
    const ok = sealed ? await unlockWithPin(pin) : (await hashPin(pin, salt!)) === pinHash;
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
          {t('lock.enterPin', { n: people })}
        </p>
        {sealed && (
          <span className="pill">
            <IconLock size={12} /> {t('vault.encryptedPill')}
          </span>
        )}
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
        {busy && sealed && <span className="faint">{t('vault.opening')}</span>}
        {credentialId && sealed && !sealed.bioWrap && <span className="faint">{t('vault.bioNeedsPin')}</span>}
        {bioCanOpen && (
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
          <p>{t(sealed ? 'vault.forgotText' : 'lock.forgotText')}</p>
        </Modal>
      )}
    </div>
  );
}

/** Settings card to turn the lock (and encryption) on or off. */
export function LockCard() {
  const { t } = useI18n();
  const { settings, setSettings, enableEncryption, disableEncryption, setBioSecret, user } = useApp();
  const lock = settings.lock;
  const [mode, setMode] = useState<'idle' | 'set' | 'off' | 'encrypt' | 'decrypt'>('idle');
  const [pin1, setPin1] = useState('');
  const [pin2, setPin2] = useState('');
  const [alsoEncrypt, setAlsoEncrypt] = useState(true);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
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
    setBusy(false);
  };
  const pinOk = async (pin: string) => !!lock.salt && (await hashPin(pin, lock.salt)) === lock.pinHash;

  /** Gives Face ID / fingerprint a copy of the data key, when the device supports it. */
  const linkBio = async (credentialId: string) => {
    const prfSalt = newPrfSalt();
    const r = await verifyBiometric(credentialId, prfSalt);
    if (r && r.secret) {
      await setBioSecret(r.secret, prfSalt);
      return true;
    }
    return false;
  };

  const savePin = async () => {
    if (!/^\d{4,8}$/.test(pin1)) return setErr(t('lock.pinRule'));
    if (pin1 !== pin2) return setErr(t('lock.mismatch'));
    setBusy(true);
    const salt = b64url(randomBytes(16).buffer);
    setSettings({ lock: { ...lock, salt, pinHash: await hashPin(pin1, salt) } });
    if (alsoEncrypt) await enableEncryption(pin1);
    toast(t(alsoEncrypt ? 'vault.onDone' : 'lock.on'));
    reset();
  };

  const turnOff = async () => {
    if (!(await pinOk(pin1))) return setErr(t('lock.wrong'));
    if (lock.encrypted) disableEncryption();
    setSettings({ lock: { autoLockMin: lock.autoLockMin } });
    toast(t('lock.offDone'));
    reset();
  };

  const encryptNow = async () => {
    if (!(await pinOk(pin1))) return setErr(t('lock.wrong'));
    setBusy(true);
    await enableEncryption(pin1);
    if (lock.credentialId) await linkBio(lock.credentialId).catch(() => false);
    toast(t('vault.onDone'));
    reset();
  };

  const decryptNow = async () => {
    if (!(await pinOk(pin1))) return setErr(t('lock.wrong'));
    disableEncryption();
    toast(t('vault.offDone'));
    reset();
  };

  const toggleBio = async () => {
    if (lock.credentialId) {
      if (lock.encrypted) await setBioSecret(null);
      return setSettings({ lock: { ...lock, credentialId: undefined } });
    }
    try {
      const prfSalt = newPrfSalt();
      const reg = await registerBiometric(lock.encrypted ? prfSalt : undefined);
      if (!reg) return;
      setSettings({ lock: { ...lock, credentialId: reg.id } });
      if (lock.encrypted) {
        // Some devices hand out the secret at registration, others only when it is used.
        let linked = false;
        if (reg.secret) {
          await setBioSecret(reg.secret, prfSalt);
          linked = true;
        } else if (reg.prf) linked = await linkBio(reg.id).catch(() => false);
        toast(t(linked ? 'lock.bioOn' : 'vault.bioScreenOnly'));
      } else toast(t('lock.bioOn'));
    } catch {
      toast(t('lock.bioFailed'));
    }
  };

  const pinInputs = (confirm: boolean) => (
    <div className="row" style={{ gap: 8 }}>
      <input className="input" type="password" inputMode="numeric" maxLength={8} placeholder={t('lock.pin')} value={pin1} onChange={(e) => setPin1(e.target.value.replace(/\D/g, ''))} aria-label={t('lock.pin')} autoFocus />
      {confirm && (
        <input className="input" type="password" inputMode="numeric" maxLength={8} placeholder={t('lock.repeat')} value={pin2} onChange={(e) => setPin2(e.target.value.replace(/\D/g, ''))} aria-label={t('lock.repeat')} />
      )}
    </div>
  );

  const confirmRow = (label: string, action: () => void, danger = false) => (
    <>
      {pinInputs(false)}
      {err && <span style={{ color: 'var(--danger)' }}>{err}</span>}
      <div className="row" style={{ gap: 8 }}>
        <button className="btn" onClick={reset}>
          {t('common.cancel')}
        </button>
        <button className={`btn ${danger ? 'danger' : 'primary'}`} onClick={action} disabled={busy || pin1.length < 4}>
          {busy ? t('vault.working') : label}
        </button>
      </div>
    </>
  );

  return (
    <div className="card">
      <div className="card-head">
        <h2>
          <IconLock size={18} /> {t('lock.title')}
        </h2>
        <div className="row" style={{ gap: 6 }}>
          {lock.pinHash && <span className="pill">{t('lock.onShort')}</span>}
          {lock.encrypted && <span className="pill ok-pill">{t('vault.encryptedPill')}</span>}
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {!secure ? (
          <p className="muted">{t('lock.needsHttps')}</p>
        ) : !lock.pinHash ? (
          mode === 'set' ? (
            <>
              {pinInputs(true)}
              <label className="check">
                <input type="checkbox" checked={alsoEncrypt} onChange={(e) => setAlsoEncrypt(e.target.checked)} />
                {t('vault.alsoEncrypt')}
              </label>
              {alsoEncrypt && <div className="notice warn" style={{ margin: 0 }}>{t('vault.warnForget')}</div>}
              {err && <span style={{ color: 'var(--danger)' }}>{err}</span>}
              <div className="row" style={{ gap: 8 }}>
                <button className="btn" onClick={reset}>
                  {t('common.cancel')}
                </button>
                <button className="btn primary" onClick={savePin} disabled={busy}>
                  {busy ? t('vault.working') : t('lock.setPin')}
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
            <div className="vault-box">
              <div>
                <b>{t('vault.title')}</b>
                <div className="faint">{t(lock.encrypted ? 'vault.isOn' : 'vault.isOff')}</div>
                {lock.encrypted && user?.card?.showOnLock && <div className="faint">{t('vault.cardNote')}</div>}
              </div>
              {mode === 'encrypt' ? (
                <>
                  <div className="notice warn" style={{ margin: 0 }}>{t('vault.warnForget')}</div>
                  {confirmRow(t('vault.turnOn'), encryptNow)}
                </>
              ) : mode === 'decrypt' ? (
                confirmRow(t('vault.turnOff'), decryptNow, true)
              ) : (
                <div>
                  <button className={`btn ${lock.encrypted ? '' : 'primary'}`} onClick={() => setMode(lock.encrypted ? 'decrypt' : 'encrypt')}>
                    {t(lock.encrypted ? 'vault.turnOff' : 'vault.turnOn')}
                  </button>
                </div>
              )}
            </div>
            {mode === 'off' ? (
              confirmRow(t('lock.turnOff'), turnOff, true)
            ) : (
              mode === 'idle' && (
                <div>
                  <button className="btn" onClick={() => setMode('off')}>
                    {t('lock.turnOff')}
                  </button>
                </div>
              )
            )}
          </>
        )}
        <p className="faint" style={{ margin: 0 }}>
          {t(lock.encrypted ? 'vault.note' : 'lock.note')}
        </p>
      </div>
    </div>
  );
}
