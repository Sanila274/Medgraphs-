// One-file backup of everything on this device (all people and settings),
// optionally protected with a password. Restoring works on any device, with no account.

import type { AppState, UserData } from './types';
import { b64, decryptJson, encryptJson, unb64, type Wrapped } from './vault';

const enc = new TextEncoder();
const ITER = 310000;

export interface BackupFile {
  app: 'MedAnalytics';
  kind: 'backup';
  version: 1;
  createdAt: string;
  people: number;
  /** Present when not password-protected. */
  state?: AppState;
  /** Present when password-protected. */
  locked?: { salt: string; iter: number; data: Wrapped };
}

async function passKey(password: string, salt: Uint8Array, iter: number) {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: iter }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/** The state without lock secrets (a backup never carries the PIN). */
export function backupState(s: AppState): AppState {
  return { ...s, settings: { ...s.settings, lock: { autoLockMin: s.settings.lock.autoLockMin } } };
}

export async function makeBackup(s: AppState, password?: string, now = new Date()): Promise<string> {
  const state = backupState(s);
  const file: BackupFile = { app: 'MedAnalytics', kind: 'backup', version: 1, createdAt: now.toISOString(), people: Object.keys(s.users).length };
  if (password) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    file.locked = { salt: b64(salt), iter: ITER, data: await encryptJson(state, await passKey(password, salt, ITER)) };
  } else file.state = state;
  return JSON.stringify(file);
}

export type ReadResult =
  | { ok: true; state: AppState; createdAt?: string }
  | { ok: false; reason: 'needPassword' | 'wrongPassword' | 'notBackup' }
  /** An older one-person export (Settings → Export JSON). */
  | { ok: true; person: UserData };

export async function readBackup(text: string, password?: string): Promise<ReadResult> {
  let f: Partial<BackupFile> & { data?: UserData };
  try {
    f = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'notBackup' };
  }
  if (f?.app !== 'MedAnalytics') {
    const d = (f as { data?: UserData }).data ?? (f as unknown as UserData);
    if (d?.profile && Array.isArray(d.readings)) return { ok: true, person: d };
    return { ok: false, reason: 'notBackup' };
  }
  if (f.kind !== 'backup') {
    if (f.data?.profile) return { ok: true, person: f.data };
    return { ok: false, reason: 'notBackup' };
  }
  if (f.state) return { ok: true, state: f.state, createdAt: f.createdAt };
  if (f.locked) {
    if (!password) return { ok: false, reason: 'needPassword' };
    try {
      const key = await passKey(password, unb64(f.locked.salt), f.locked.iter);
      return { ok: true, state: await decryptJson<AppState>(f.locked.data, key), createdAt: f.createdAt };
    } catch {
      return { ok: false, reason: 'wrongPassword' };
    }
  }
  return { ok: false, reason: 'notBackup' };
}

/** Adds the backup's people to the current ones. People in both are replaced by the backup's copy. */
export function mergeStates(current: AppState, backup: AppState): AppState {
  return { ...current, users: { ...current.users, ...backup.users }, activeUserId: current.activeUserId ?? backup.activeUserId };
}
