import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../store/AppContext';
import { useI18n, type TKey } from '../i18n';
import { Logo } from './UI';

/** Steps of the first-run tour: what to point at (first visible match) and the words. */
const STEPS: { k: string; sel?: string }[] = [
  { k: 'welcome' },
  { k: 'quickAdd', sel: '[data-tour="quick-add"]' },
  { k: 'voice', sel: '[data-tour="voice"]' },
  { k: 'sections', sel: '.menu-btn, .sidebar .section-nav' },
  { k: 'customise', sel: '[data-tour="customise"]' },
  { k: 'bottomBar', sel: '.bottom-nav .dock' },
  { k: 'people', sel: '.person-switch' },
  { k: 'more', sel: '[data-tour="more"]' },
  { k: 'done' },
];

function visible(el: Element): boolean {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && r.right > 0 && r.left < window.innerWidth;
}

function findTarget(sel?: string): Element | null {
  if (!sel) return null;
  return [...document.querySelectorAll(sel)].find(visible) ?? null;
}

/**
 * A short walkthrough that points at each main button the first time the app
 * is opened. It can be skipped, and started again from About or Settings.
 */
export function Tour() {
  const { t } = useI18n();
  const { setSettings } = useApp();
  // Steps whose button is on screen now (the dashboard differs in simple mode, phone vs computer).
  const [steps] = useState(() => STEPS.filter((s) => !s.sel || findTarget(s.sel)));
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const step = steps[i];

  const measure = useCallback(() => {
    const el = findTarget(step?.sel);
    setRect(el ? el.getBoundingClientRect() : null);
  }, [step]);

  useLayoutEffect(() => {
    const el = findTarget(step?.sel);
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.top < 70 || r.bottom > window.innerHeight - 90) el.scrollIntoView({ block: 'center' });
    }
    measure();
    const id = setTimeout(measure, 350);
    return () => clearTimeout(id);
  }, [step, measure]);

  useEffect(() => {
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [measure]);

  const finish = () => setSettings({ tourDone: true });

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish();
      if (e.key === 'ArrowRight') setI((x) => Math.min(steps.length - 1, x + 1));
      if (e.key === 'ArrowLeft') setI((x) => Math.max(0, x - 1));
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [steps.length]);

  if (!step) return null;
  const last = i === steps.length - 1;
  const pad = 6;

  // Place the bubble under the target if there is room, else above it.
  let bubbleStyle: React.CSSProperties = {};
  if (rect) {
    const w = Math.min(340, window.innerWidth - 24);
    const left = Math.max(12, Math.min(window.innerWidth - w - 12, rect.left + rect.width / 2 - w / 2));
    const below = rect.bottom + 220 < window.innerHeight;
    const above = rect.top > 220;
    // A tall target (such as Quick add on a phone) leaves no room: put the bubble at the bottom of the screen.
    bubbleStyle = below
      ? { top: rect.bottom + pad + 10, left, width: w }
      : above
        ? { bottom: window.innerHeight - rect.top + pad + 10, left, width: w }
        : { bottom: 16, left, width: w };
  }

  return createPortal(
    <div className="tour" role="dialog" aria-modal="true" aria-label={t('tour.label')}>
      {rect ? (
        <div className="tour-spot" style={{ top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }} />
      ) : (
        <div className="tour-dim" />
      )}
      <div className={`tour-bubble ${rect ? '' : 'center'}`} style={bubbleStyle}>
        {!rect && <Logo large />}
        <div className="tour-count faint">{t('tour.step', { n: i + 1, total: steps.length })}</div>
        <h3>{t(`tour.${step.k}.title` as TKey)}</h3>
        <p>{t(`tour.${step.k}.body` as TKey)}</p>
        <div className="tour-actions">
          {!last && (
            <button className="btn ghost sm" onClick={finish}>
              {t('tour.skip')}
            </button>
          )}
          <span className="spacer" />
          {i > 0 && (
            <button className="btn sm" onClick={() => setI(i - 1)}>
              {t('tour.back')}
            </button>
          )}
          <button className="btn primary" onClick={() => (last ? finish() : setI(i + 1))} autoFocus>
            {last ? t('tour.finish') : t('tour.next')}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
