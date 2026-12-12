import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useI18n, type TKey } from '../i18n';
import { LEVEL_COLORS, type Classification, type Level } from '../reference/ranges';
import { deviceTimeZone, toLocalInput } from '../utils';
import { IconClock, IconX } from './Icons';

/** Re-renders every `ms` milliseconds; returns the current device time. */
export function useNow(ms = 1000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

export function Modal({
  title,
  onClose,
  children,
  footer,
  wide,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const { t } = useI18n();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} style={wide ? { maxWidth: 760 } : undefined}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="btn ghost icon" onClick={onClose} aria-label={t('common.close')}>
            <IconX />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function LevelBadge({ c }: { c: Classification }) {
  const { t } = useI18n();
  const color = LEVEL_COLORS[c.level];
  return (
    <span className="badge" style={{ color, background: `color-mix(in srgb, ${color} 14%, transparent)` }}>
      <span className="dot" />
      {t(c.labelKey as TKey)}
    </span>
  );
}

export const levelColor = (l: Level) => LEVEL_COLORS[l];

export function Stat({ label, value, unit, meta }: { label: string; value: ReactNode; unit?: string; meta?: ReactNode }) {
  return (
    <div className="card stat">
      <div className="label">{label}</div>
      <div className="value">
        {value}
        {unit && <small>{unit}</small>}
      </div>
      {meta && <div className="meta">{meta}</div>}
    </div>
  );
}

export type RangeKey = '7d' | '30d' | '90d' | '1y' | 'all';
export const RANGE_DAYS: Record<RangeKey, number | null> = { '7d': 7, '30d': 30, '90d': 90, '1y': 365, all: null };

export function RangeSelector({ value, onChange }: { value: RangeKey; onChange: (r: RangeKey) => void }) {
  const { t } = useI18n();
  return (
    <div className="segmented" role="tablist">
      {(Object.keys(RANGE_DAYS) as RangeKey[]).map((k) => (
        <button key={k} className={value === k ? 'active' : ''} onClick={() => onChange(k)} role="tab" aria-selected={value === k}>
          {t(`range.${k}` as TKey)}
        </button>
      ))}
    </div>
  );
}

export function inRange<T extends { takenAt: string }>(items: T[], range: RangeKey, now = new Date()): T[] {
  const days = RANGE_DAYS[range];
  if (!days) return items;
  const from = +now - days * 86400000;
  return items.filter((i) => +new Date(i.takenAt) >= from);
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="segmented">
      {options.map((o) => (
        <button key={o.value} type="button" className={value === o.value ? 'active' : ''} onClick={() => onChange(o.value)} aria-pressed={value === o.value}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Date/time input that defaults to the device clock. Shows the device time zone
 * and a button to reset to "now".
 */
export function DateTimeField({ label, value, onChange }: { label?: string; value: string; onChange: (v: string) => void }) {
  const { t } = useI18n();
  return (
    <div className="field">
      <label>{label ?? t('common.date')}</label>
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <input className="input" type="datetime-local" value={value} onChange={(e) => onChange(e.target.value)} required />
        <button type="button" className="btn sm" onClick={() => onChange(toLocalInput(new Date()))} title={t('common.useNow')}>
          <IconClock size={15} />
          <span className="hide-mobile">{t('common.useNow')}</span>
        </button>
      </div>
      <span className="hint">
        {t('common.deviceTime')} · {deviceTimeZone()}
      </span>
    </div>
  );
}

export function EmptyState({ icon, title, hint, action }: { icon: ReactNode; title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-icon">{icon}</div>
      <h3>{title}</h3>
      {hint && <p style={{ margin: '0 auto 14px', maxWidth: 420 }}>{hint}</p>}
      {action}
    </div>
  );
}

interface ToastMsg {
  text?: string;
  key?: TKey;
  undo?: () => void;
}
let toastTimer: ReturnType<typeof setTimeout> | undefined;
let toastSetter: ((s: ToastMsg | null) => void) | null = null;
/** The last change that can be undone, and when it happened. */
let pendingUndo: { fn: () => void; at: number } | null = null;

function showToast(m: ToastMsg) {
  toastSetter?.(m);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastSetter?.(null), m.undo ? 6000 : 2200);
}

/** Short message at the bottom. Right after a change, it also offers Undo. */
export function toast(msg: string) {
  const fresh = pendingUndo && Date.now() - pendingUndo.at < 1500 ? pendingUndo.fn : undefined;
  showToast({ text: msg, undo: fresh });
}

/** Called by the store after anything is saved or deleted: shows "Undo" for 6 seconds. */
export function offerUndo(fn: () => void, kind: 'saved' | 'deleted') {
  pendingUndo = { fn, at: Date.now() };
  showToast({ key: kind === 'deleted' ? 'undo.deleted' : 'undo.saved', undo: fn });
}

export function ToastHost() {
  const { t } = useI18n();
  const [msg, setMsg] = useState<ToastMsg | null>(null);
  useEffect(() => {
    toastSetter = setMsg;
    return () => {
      toastSetter = null;
    };
  }, []);
  if (!msg) return null;
  return (
    <div className={`toast ${msg.undo ? 'has-undo' : ''}`} role="status">
      <span>{msg.text ?? (msg.key ? t(msg.key) : '')}</span>
      {msg.undo && (
        <button
          className="toast-undo"
          onClick={() => {
            const fn = msg.undo!;
            pendingUndo = null;
            fn();
            showToast({ key: 'undo.done' });
          }}
        >
          {t('undo.button')}
        </button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Colour-coded dots: green / amber / red against the reference range
// ---------------------------------------------------------------------------

export type Traffic = 'green' | 'amber' | 'red' | 'grey';

/** Green = in range, amber = a little outside, red = well outside, grey = no range. */
export function trafficOf(level: Level): Traffic {
  if (level === 'normal') return 'green';
  if (level === 'low' || level === 'elevated') return 'amber';
  if (level === 'info') return 'grey';
  return 'red';
}

export const TRAFFIC_ORDER: Traffic[] = ['grey', 'green', 'amber', 'red'];
export const worstTraffic = (xs: Traffic[]): Traffic => xs.reduce<Traffic>((a, b) => (TRAFFIC_ORDER.indexOf(b) > TRAFFIC_ORDER.indexOf(a) ? b : a), 'grey');

export function TrafficDot({ c, tone }: { c?: Classification; tone?: Traffic }) {
  const { t } = useI18n();
  const tr = tone ?? (c ? trafficOf(c.level) : undefined);
  if (!tr) return null;
  const label = `${t(`dots.${tr}` as TKey)}${c ? ` · ${t(c.labelKey as TKey)}` : ''}`;
  return <span className={`tdot tdot-${tr}`} role="img" aria-label={label} title={label} />;
}

/** Key for the dots, with the reference-only note. */
export function DotLegend() {
  const { t } = useI18n();
  return (
    <div className="dot-legend">
      {(['green', 'amber', 'red'] as Traffic[]).map((x) => (
        <span key={x}>
          <span className={`tdot tdot-${x}`} aria-hidden="true" /> {t(`dots.${x}` as TKey)}
        </span>
      ))}
      <span className="faint">{t('dots.refOnly')}</span>
    </div>
  );
}

export function Ring({ pct }: { pct: number | null }) {
  return (
    <div className="ring" style={{ ['--p' as string]: pct ?? 0 }}>
      <span>{pct == null ? '–' : `${pct}%`}</span>
    </div>
  );
}

/** MedAnalytics logo: an ECG trace over a distribution curve and chart axes, with a pill (public/logo.svg). */
export function Logo({ large }: { large?: boolean }) {
  return <img src={`${import.meta.env.BASE_URL}logo.svg`} alt="MedAnalytics" className={`logo-img${large ? ' lg' : ''}`} />;
}

export function Credit() {
  return (
    <footer className="credit">
      MedAnalytics · by <b>Sanila.N.K.</b>
    </footer>
  );
}
