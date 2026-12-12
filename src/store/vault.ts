// Encryption of the saved data with the person's PIN.
//
// A random 256-bit AES-GCM "data key" encrypts the whole app state. The data
// key itself is stored only in wrapped (encrypted) form:
//   - wrapped with a key derived from the PIN (PBKDF2-SHA-256, 310 000 rounds),
//   - and, when the device supports the WebAuthn PRF extension, also wrapped
//     with a secret that only Face ID / fingerprint can release.
// Nothing that can open the data is stored in plain text, so someone who copies
// the browser storage cannot read it without the PIN (or the person's finger/face).
// There is no server: if the PIN is forgotten the data cannot be recovered,
// which is why the app encourages a backup file.

import type { AppState, LockSettings, TextSize, Theme, UserData } from './types';

export const VAULT_KEY = 'medanalytics:vault';
export const PIN_ITERATIONS = 310000;

const enc = new TextEncoder();
const dec = new TextDecoder();

export const b64 = (b: ArrayBuffer | Uint8Array) => {
  const u = b instanceof Uint8Array ? b : new Uint8Array(b);
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
};
export const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const rand = (n: number) => crypto.getRandomValues(new Uint8Array(n));

export interface Wrapped {
  iv: string;
  ct: string;
}

/** Settings that must be readable before unlocking (lock screen, theme, language). */
export interface PublicSettings {
  theme: Theme;
  language: string;
  textSize?: TextSize;
  lock: LockSettings;
  people: number;
  /**
   * The emergency medical card of the active person, only when they chose
   * "show on the lock screen". It has to be readable without the PIN, so it
   * is kept outside the encrypted data.
   */
  lockCard?: Pick<UserData, 'profile' | 'card' | 'medications'>;
}

export interface VaultFile {
  v: 1;
  kdf: { salt: string; iter: number };
  pinWrap: Wrapped;
  /** Data key wrapped with the WebAuthn PRF secret (Face ID / fingerprint). */
  bioWrap?: Wrapped & { prfSalt: string };
  data: Wrapped;
  pub: PublicSettings;
}

async function pinKek(pin: string, salt: Uint8Array, iter: number): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: iter }, base, { name: 'AES-GCM', length: 256 }, false, [
    'wrapKey',
    'unwrapKey',
  ]);
}

/** Turns a 32-byte PRF output into a key-wrapping key. */
export async function prfKek(secret: ArrayBuffer | Uint8Array): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', secret as BufferSource, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: enc.encode('MedAnalytics vault'), info: enc.encode('bio-wrap') },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['wrapKey', 'unwrapKey'],
  );
}

async function wrap(dataKey: CryptoKey, kek: CryptoKey): Promise<Wrapped> {
  const iv = rand(12);
  const ct = await crypto.subtle.wrapKey('raw', dataKey, kek, { name: 'AES-GCM', iv });
  return { iv: b64(iv), ct: b64(ct) };
}

async function unwrap(w: Wrapped, kek: CryptoKey): Promise<CryptoKey> {
  return crypto.subtle.unwrapKey('raw', unb64(w.ct), kek, { name: 'AES-GCM', iv: unb64(w.iv) }, { name: 'AES-GCM', length: 256 }, true, [
    'encrypt',
    'decrypt',
    'wrapKey',
  ]);
}

export async function encryptJson(value: unknown, key: CryptoKey): Promise<Wrapped> {
  const iv = rand(12);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(value)));
  return { iv: b64(iv), ct: b64(ct) };
}

export async function decryptJson<T>(w: Wrapped, key: CryptoKey): Promise<T> {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(w.iv) }, key, unb64(w.ct));
  return JSON.parse(dec.decode(pt)) as T;
}

export const publicSettings = (s: AppState): PublicSettings => ({
  theme: s.settings.theme,
  language: s.settings.language,
  textSize: s.settings.textSize,
  lock: s.settings.lock,
  people: Object.keys(s.users).length,
  lockCard: lockCardOf(s),
});

function lockCardOf(s: AppState): PublicSettings['lockCard'] {
  const u = s.activeUserId ? s.users[s.activeUserId] : undefined;
  if (!u?.card?.showOnLock) return undefined;
  const medications = u.card.hideMeds ? [] : u.medications.filter((m) => !m.stoppedAt).map(({ stock: _s, ...m }) => m);
  return { profile: u.profile, card: u.card, medications };
}

/** The open vault kept in memory while the app is unlocked. */
export interface OpenVault {
  key: CryptoKey;
  meta: Omit<VaultFile, 'data' | 'pub'>;
}

/** Makes a new data key protected by the PIN. */
export async function createVault(pin: string, iter = PIN_ITERATIONS): Promise<OpenVault> {
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt', 'wrapKey']);
  const salt = rand(16);
  const pinWrap = await wrap(key, await pinKek(pin, salt, iter));
  return { key, meta: { v: 1, kdf: { salt: b64(salt), iter }, pinWrap } };
}

/** Encrypts the state into a vault file. */
export async function seal(state: AppState, v: OpenVault): Promise<VaultFile> {
  return { ...v.meta, data: await encryptJson(state, v.key), pub: publicSettings(state) };
}

/** Opens a vault with the PIN. Throws when the PIN is wrong. */
export async function openWithPin(file: VaultFile, pin: string): Promise<{ state: AppState; vault: OpenVault }> {
  const key = await unwrap(file.pinWrap, await pinKek(pin, unb64(file.kdf.salt), file.kdf.iter));
  const { data: _d, pub: _p, ...meta } = file;
  void _d;
  void _p;
  return { state: await decryptJson<AppState>(file.data, key), vault: { key, meta } };
}

/** Opens a vault with a PRF secret from Face ID / fingerprint. */
export async function openWithSecret(file: VaultFile, secret: ArrayBuffer | Uint8Array): Promise<{ state: AppState; vault: OpenVault }> {
  if (!file.bioWrap) throw new Error('no-bio');
  const key = await unwrap(file.bioWrap, await prfKek(secret));
  const { data: _d, pub: _p, ...meta } = file;
  void _d;
  void _p;
  return { state: await decryptJson<AppState>(file.data, key), vault: { key, meta } };
}

/** Adds (or replaces) the Face ID / fingerprint copy of the data key. */
export async function addBioWrap(v: OpenVault, secret: ArrayBuffer | Uint8Array, prfSalt: Uint8Array): Promise<OpenVault> {
  const w = await wrap(v.key, await prfKek(secret));
  return { ...v, meta: { ...v.meta, bioWrap: { ...w, prfSalt: b64(prfSalt) } } };
}

export const dropBioWrap = (v: OpenVault): OpenVault => {
  const meta = { ...v.meta };
  delete meta.bioWrap;
  return { ...v, meta };
};

export function readVault(): VaultFile | null {
  try {
    const raw = localStorage.getItem(VAULT_KEY);
    if (!raw) return null;
    const f = JSON.parse(raw) as VaultFile;
    return f && f.v === 1 && f.data && f.pinWrap ? f : null;
  } catch {
    return null;
  }
}

export const newPrfSalt = () => rand(32);
