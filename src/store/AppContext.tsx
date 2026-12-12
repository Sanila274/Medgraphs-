import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { AppState, DashCard, DoseLog, HealthNote, Medication, NewReading, Profile, Reading, Regimen, Settings, UserData } from './types';
import type { MedicalCard } from './card';
import { migrateState, migrateUser } from './migrate';
import { nowIso, uid } from '../utils';
import { VAULT_KEY, addBioWrap, createVault, dropBioWrap, openWithPin, openWithSecret, readVault, seal, type OpenVault, type VaultFile } from './vault';
import { offerUndo } from '../components/UI';

export const STORAGE_KEY = 'medanalytics:v1';

function detectLanguage(): string {
  const nav = (typeof navigator !== 'undefined' && navigator.language) || 'en';
  return nav.split('-')[0];
}

const defaultState = (): AppState => ({
  version: 1,
  settings: {
    theme: 'system',
    language: detectLanguage(),
    weightUnit: 'kg',
    heightUnit: 'cm',
    glucoseUnit: 'mgdl',
    tempUnit: 'c',
    reminders: { doses: false, readings: [] },
    lock: { autoLockMin: 1 },
  },
  activeUserId: null,
  users: {},
});

/** While the data is encrypted and not yet unlocked, only the public settings are known. */
function sealedState(f: VaultFile): AppState {
  const d = defaultState();
  const settings = { ...d.settings, theme: f.pub.theme, language: f.pub.language, textSize: f.pub.textSize, lock: { ...f.pub.lock, encrypted: true } };
  // Only the emergency card (if the person chose to show it on the lock screen) is readable before unlocking.
  const lc = f.pub.lockCard;
  if (!lc) return { ...d, settings };
  const stub: UserData = { profile: lc.profile, card: lc.card, medications: lc.medications, readings: [], doseLogs: [] };
  return { ...d, settings, activeUserId: lc.profile.id, users: { [lc.profile.id]: stub } };
}

function load(): AppState {
  const vault = readVault();
  if (vault) return sealedState(vault);
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw) as AppState;
    return migrateState({ ...defaultState(), ...parsed, settings: { ...defaultState().settings, ...parsed.settings } });
  } catch {
    return defaultState();
  }
}

type Updater = (u: UserData) => UserData;

interface Ctx {
  state: AppState;
  settings: Settings;
  user: UserData | null;
  setSettings: (patch: Partial<Settings>) => void;
  /** The encrypted file, while the data has not been unlocked yet. */
  sealed: VaultFile | null;
  /** Unlocks encrypted data with the PIN. Resolves false when the PIN is wrong. */
  unlockWithPin: (pin: string) => Promise<boolean>;
  /** Unlocks encrypted data with a Face ID / fingerprint secret. */
  unlockWithSecret: (secret: ArrayBuffer) => Promise<boolean>;
  /** Starts encrypting saved data with this PIN. */
  enableEncryption: (pin: string) => Promise<void>;
  /** Saves data unencrypted again. */
  disableEncryption: () => void;
  /** Lets Face ID / fingerprint open the encrypted data (or stops it, with null). */
  setBioSecret: (secret: ArrayBuffer | null, prfSalt?: Uint8Array) => Promise<void>;
  /** Changes the active person's data (used by goals, appointments, vaccines, refills…). */
  editUser: (fn: (u: UserData) => UserData) => void;
  /** Replaces everything (all people and settings), e.g. from a backup file. */
  replaceAll: (s: AppState) => void;
  createProfile: (p: Omit<Profile, 'id' | 'createdAt'>, dashboard?: DashCard[]) => void;
  updateProfile: (patch: Partial<Profile>) => void;
  switchUser: (id: string | null) => void;
  deleteUser: (id: string) => void;
  addReading: (r: NewReading) => void;
  addReadings: (rs: NewReading[]) => void;
  addDoseLogs: (ls: Omit<DoseLog, 'id' | 'recordedAt'>[]) => void;
  updateReading: (r: Reading) => void;
  deleteReading: (id: string) => void;
  /** Adds a medication and returns its new id. */
  addMedication: (m: Omit<Medication, 'id' | 'createdAt'>) => string;
  updateMedication: (id: string, patch: Partial<Medication>) => void;
  changeDose: (medId: string, r: Omit<Regimen, 'id'>) => void;
  updateRegimen: (medId: string, r: Regimen) => void;
  deleteRegimen: (medId: string, regimenId: string) => void;
  deleteMedication: (id: string) => void;
  logDose: (l: Omit<DoseLog, 'id' | 'recordedAt'>) => void;
  deleteLog: (id: string) => void;
  replaceUserData: (d: UserData) => void;
  setDashboard: (cards: DashCard[] | undefined) => void;
  /** Adds a past-records note and returns its id. */
  addNote: (n: Omit<HealthNote, 'id' | 'createdAt'>) => string;
  updateNote: (n: HealthNote) => void;
  deleteNote: (id: string) => void;
  /** Saves the emergency medical card. */
  setCard: (card: MedicalCard) => void;
}

const AppContext = createContext<Ctx | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(load);
  const [sealed, setSealed] = useState<VaultFile | null>(() => readVault());
  /** The unlocked data key, kept only in memory. */
  const vault = useRef<OpenVault | null>(null);
  const writeSeq = useRef(0);
  const [vaultTick, setVaultTick] = useState(0);

  // Persist on every change: encrypted when a vault is open, never while still sealed.
  useEffect(() => {
    if (sealed) return;
    const seq = ++writeSeq.current;
    const v = vault.current;
    if (v) {
      seal(state, v)
        .then((file) => {
          if (seq !== writeSeq.current) return;
          localStorage.setItem(VAULT_KEY, JSON.stringify(file));
          localStorage.removeItem(STORAGE_KEY);
        })
        .catch(() => {
          /* storage full or unavailable */
        });
      return;
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      localStorage.removeItem(VAULT_KEY);
    } catch {
      /* storage full or unavailable */
    }
  }, [state, sealed, vaultTick]);

  // Real-time sync between tabs / windows on the same device.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue && !vault.current) {
        try {
          setState(migrateState(JSON.parse(e.newValue)));
        } catch {
          /* ignore */
        }
      }
      if (e.key === VAULT_KEY && e.newValue && vault.current) {
        const v = vault.current;
        try {
          const f = JSON.parse(e.newValue) as VaultFile;
          if (f.pinWrap.ct !== v.meta.pinWrap.ct) return;
          import('./vault').then(({ decryptJson }) => decryptJson<AppState>(f.data, v.key)).then((s) => setState(migrateState(s)), () => undefined);
        } catch {
          /* ignore */
        }
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const updateUser = useCallback((fn: Updater) => {
    setState((s) => {
      if (!s.activeUserId || !s.users[s.activeUserId]) return s;
      return { ...s, users: { ...s.users, [s.activeUserId]: fn(s.users[s.activeUserId]) } };
    });
  }, []);

  const value = useMemo<Ctx>(() => {
    const user = state.activeUserId ? state.users[state.activeUserId] ?? null : null;
    /**
     * Changes the active person's data and offers "Undo" for a few seconds.
     * Undo puts back that person's data as it was just before this change
     * (several changes in one tap, such as BP + heart rate, undo together).
     */
    const undoable = (kind: 'saved' | 'deleted') => (fn: Updater) => {
      const id = state.activeUserId;
      const prev = id ? state.users[id] : undefined;
      updateUser(fn);
      if (id && prev) offerUndo(() => setState((s) => (s.users[id] ? { ...s, users: { ...s.users, [id]: prev } } : s)), kind);
    };
    const saved = undoable('saved');
    const removed = undoable('deleted');
    const mapMed = (id: string, fn: (m: Medication) => Medication, how = saved) =>
      how((u) => ({ ...u, medications: u.medications.map((m) => (m.id === id ? fn(m) : m)) }));

    const opened = (st: AppState, v: OpenVault) => {
      vault.current = v;
      const m = migrateState({ ...defaultState(), ...st, settings: { ...defaultState().settings, ...st.settings } });
      setState(m);
      setSealed(null);
    };
    return {
      state,
      settings: state.settings,
      user,
      sealed,
      setSettings: (patch) => setState((s) => ({ ...s, settings: { ...s.settings, ...patch } })),
      unlockWithPin: async (pin) => {
        if (!sealed) return false;
        try {
          const r = await openWithPin(sealed, pin);
          opened(r.state, r.vault);
          return true;
        } catch {
          return false;
        }
      },
      unlockWithSecret: async (secret) => {
        if (!sealed?.bioWrap) return false;
        try {
          const r = await openWithSecret(sealed, secret);
          opened(r.state, r.vault);
          return true;
        } catch {
          return false;
        }
      },
      enableEncryption: async (pin) => {
        vault.current = await createVault(pin);
        setState((s) => ({ ...s, settings: { ...s.settings, lock: { ...s.settings.lock, encrypted: true } } }));
        setVaultTick((n) => n + 1);
      },
      disableEncryption: () => {
        vault.current = null;
        setState((s) => ({ ...s, settings: { ...s.settings, lock: { ...s.settings.lock, encrypted: false } } }));
        setVaultTick((n) => n + 1);
      },
      setBioSecret: async (secret, prfSalt) => {
        if (!vault.current) return;
        vault.current = secret && prfSalt ? await addBioWrap(vault.current, secret, prfSalt) : dropBioWrap(vault.current);
        setVaultTick((n) => n + 1);
      },
      editUser: updateUser,
      replaceAll: (s) => setState(migrateState({ ...defaultState(), ...s, settings: { ...defaultState().settings, ...s.settings, lock: state.settings.lock } })),
      createProfile: (p, dashboard) =>
        setState((s) => {
          const id = uid();
          const profile: Profile = { ...p, id, createdAt: nowIso() };
          return {
            ...s,
            activeUserId: id,
            users: { ...s.users, [id]: { profile, readings: [], medications: [], doseLogs: [], dashboard } },
          };
        }),
      updateProfile: (patch) => updateUser((u) => ({ ...u, profile: { ...u.profile, ...patch } })),
      switchUser: (id) => setState((s) => ({ ...s, activeUserId: id })),
      deleteUser: (id) =>
        setState((s) => {
          const users = { ...s.users };
          delete users[id];
          return { ...s, users, activeUserId: s.activeUserId === id ? null : s.activeUserId };
        }),
      addReading: (r) => saved((u) => ({ ...u, readings: [...u.readings, { ...r, id: uid() } as Reading] })),
      addReadings: (rs) =>
        saved((u) => ({ ...u, readings: [...u.readings, ...rs.map((r) => ({ ...r, id: uid() }) as Reading)] })),
      addDoseLogs: (ls) =>
        saved((u) => {
          const keys = new Set(ls.filter((l) => l.scheduledFor).map((l) => `${l.medicationId}|${+new Date(l.scheduledFor!)}`));
          const kept = u.doseLogs.filter((x) => !(x.scheduledFor && keys.has(`${x.medicationId}|${+new Date(x.scheduledFor)}`)));
          return { ...u, doseLogs: [...kept, ...ls.map((l) => ({ ...l, id: uid(), recordedAt: nowIso() }))] };
        }),
      updateReading: (r) => saved((u) => ({ ...u, readings: u.readings.map((x) => (x.id === r.id ? r : x)) })),
      deleteReading: (id) => removed((u) => ({ ...u, readings: u.readings.filter((x) => x.id !== id) })),
      addMedication: (m) => {
        const id = uid();
        saved((u) => ({ ...u, medications: [...u.medications, { ...m, id, createdAt: nowIso() }] }));
        return id;
      },
      updateMedication: (id, patch) => mapMed(id, (m) => ({ ...m, ...patch })),
      changeDose: (medId, r) => mapMed(medId, (m) => ({ ...m, regimens: [...m.regimens, { ...r, id: uid() }] })),
      updateRegimen: (medId, r) =>
        mapMed(medId, (m) => ({ ...m, regimens: m.regimens.map((x) => (x.id === r.id ? r : x)) })),
      deleteRegimen: (medId, regimenId) =>
        mapMed(
          medId,
          (m) => (m.regimens.length <= 1 ? m : { ...m, regimens: m.regimens.filter((x) => x.id !== regimenId) }),
          removed,
        ),
      deleteMedication: (id) =>
        removed((u) => ({
          ...u,
          medications: u.medications.filter((m) => m.id !== id),
          doseLogs: u.doseLogs.filter((l) => l.medicationId !== id),
        })),
      logDose: (l) =>
        saved((u) => {
          // One log per scheduled slot: replace an existing one.
          const others = l.scheduledFor
            ? u.doseLogs.filter(
                (x) =>
                  !(x.medicationId === l.medicationId && x.scheduledFor && +new Date(x.scheduledFor) === +new Date(l.scheduledFor!)),
              )
            : u.doseLogs;
          return { ...u, doseLogs: [...others, { ...l, id: uid(), recordedAt: nowIso() }] };
        }),
      deleteLog: (id) => removed((u) => ({ ...u, doseLogs: u.doseLogs.filter((l) => l.id !== id) })),
      replaceUserData: (d) => updateUser((u) => migrateUser({ ...d, profile: { ...d.profile, id: u.profile.id } })),
      setDashboard: (cards) => updateUser((u) => ({ ...u, dashboard: cards })),
      addNote: (n) => {
        const id = uid();
        saved((u) => ({ ...u, notes: [...(u.notes ?? []), { ...n, id, createdAt: nowIso() }] }));
        return id;
      },
      updateNote: (n) => saved((u) => ({ ...u, notes: (u.notes ?? []).map((x) => (x.id === n.id ? n : x)) })),
      deleteNote: (id) => removed((u) => ({ ...u, notes: (u.notes ?? []).filter((x) => x.id !== id) })),
      setCard: (card) => saved((u) => ({ ...u, card: { ...card, updatedAt: nowIso() } })),
    };
  }, [state, sealed, updateUser]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}

/** The active user (components using this are only rendered once a profile exists). */
export function useUser(): UserData {
  const { user } = useApp();
  if (!user) throw new Error('No active user');
  return user;
}
