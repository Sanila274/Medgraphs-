import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { AppState, DashCard, DoseLog, HealthNote, Medication, NewReading, Profile, Reading, Regimen, Settings, UserData } from './types';
import type { MedicalCard } from './card';
import { migrateState, migrateUser } from './migrate';
import { nowIso, uid } from '../utils';
import { offerUndo } from '../components/UI';

const STORAGE_KEY = 'medanalytics:v1';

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

function load(): AppState {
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

  // Persist on every change.
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* storage full or unavailable */
    }
  }, [state]);

  // Real-time sync between tabs / windows on the same device.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        try {
          setState(migrateState(JSON.parse(e.newValue)));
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

    return {
      state,
      settings: state.settings,
      user,
      setSettings: (patch) => setState((s) => ({ ...s, settings: { ...s.settings, ...patch } })),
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
  }, [state, updateUser]);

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
