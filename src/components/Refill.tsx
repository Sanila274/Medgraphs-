import { useState } from 'react';
import { useApp, useUser } from '../store/AppContext';
import type { Medication } from '../store/types';
import { COUNTED_UNITS, supply } from '../store/refill';
import { currentRegimen } from '../store/medication';
import { useI18n } from '../i18n';
import { nowIso } from '../utils';
import { Modal, toast, useNow } from './UI';
import { IconBox } from './IconsMore';
import { IconPlus } from './Icons';

/** Supply line on a medicine card: pills left, days left, refill button. */
export function RefillPanel({ med }: { med: Medication }) {
  const { t, fmtNum, fmtDate } = useI18n();
  const user = useUser();
  const now = useNow(60000);
  const [modal, setModal] = useState<'setup' | 'refill' | null>(null);
  const s = supply(med, user.doseLogs, now);
  if (!s)
    return (
      <div className="refill-line">
        <IconBox size={15} />
        <span className="faint">{t('refill.notTracked')}</span>
        <button className="btn sm ghost" onClick={() => setModal('setup')}>
          {t('refill.track')}
        </button>
        {modal && <StockModal med={med} mode="setup" onClose={() => setModal(null)} />}
      </div>
    );
  return (
    <div className={`refill-line ${s.low ? 'low' : ''}`}>
      <IconBox size={15} />
      <span>
        <b>{t('refill.left', { n: fmtNum(s.remaining, 1) })}</b>
        {s.daysLeft != null && <> · {s.daysLeft <= 0 ? t('refill.out') : t('refill.daysLeft', { n: s.daysLeft, date: fmtDate(s.runOut!) })}</>}
      </span>
      {s.low && <span className="pill warn-pill">{t('refill.low')}</span>}
      <span className="spacer" />
      <button className="btn sm" onClick={() => setModal('refill')}>
        <IconPlus size={14} /> {t('refill.refilled')}
      </button>
      <button className="btn sm ghost" onClick={() => setModal('setup')}>
        {t('refill.settings')}
      </button>
      {modal && <StockModal med={med} mode={modal} onClose={() => setModal(null)} />}
    </div>
  );
}

function StockModal({ med, mode, onClose }: { med: Medication; mode: 'setup' | 'refill'; onClose: () => void }) {
  const { t } = useI18n();
  const user = useUser();
  const { updateMedication } = useApp();
  const s = supply(med, user.doseLogs);
  const reg = currentRegimen(med);
  const counted = !!reg && COUNTED_UNITS.includes(reg.unit);
  const [count, setCount] = useState(mode === 'refill' ? '' : s ? String(Math.round(s.remaining * 10) / 10) : '');
  const [perDose, setPerDose] = useState(String(med.stock?.perDose ?? 1));
  const [warn, setWarn] = useState(String(med.stock?.warnDays ?? 7));
  const valid = Number(count) > 0 && Number(perDose) > 0 && Number(warn) >= 0;

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    const at = nowIso();
    if (mode === 'refill' && med.stock && s) {
      updateMedication(med.id, {
        stock: { ...med.stock, count: s.remaining + Number(count), asOf: at, refills: [...(med.stock.refills ?? []), { at, added: Number(count) }].slice(-20) },
      });
      toast(t('refill.added'));
    } else {
      updateMedication(med.id, { stock: { count: Number(count), asOf: at, perDose: Number(perDose), warnDays: Number(warn), refills: med.stock?.refills } });
      toast(t('settings.saved'));
    }
    onClose();
  };
  const stop = () => {
    updateMedication(med.id, { stock: undefined });
    onClose();
  };

  return (
    <Modal
      title={`${t(mode === 'refill' ? 'refill.refilled' : 'refill.title')} · ${med.name}`}
      onClose={onClose}
      footer={
        <>
          {mode === 'setup' && med.stock && (
            <button className="btn ghost danger" type="button" onClick={stop}>
              {t('refill.stop')}
            </button>
          )}
          <button className="btn" type="button" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button className="btn primary" type="submit" form="stock-form" disabled={!valid}>
            {t('common.save')}
          </button>
        </>
      }
    >
      <form id="stock-form" onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="field">
          <label htmlFor="stock-count">{t(mode === 'refill' ? 'refill.howManyAdded' : 'refill.howManyNow')}</label>
          <input id="stock-count" className="input big" type="number" inputMode="decimal" min={0} step="any" value={count} onChange={(e) => setCount(e.target.value)} autoFocus />
          <span className="hint">{t('refill.unitsHint')}</span>
        </div>
        {mode === 'setup' && (
          <div className="form-grid">
            {!counted && (
              <div className="field">
                <label htmlFor="stock-per">{t('refill.perDose')}</label>
                <input id="stock-per" className="input" type="number" inputMode="decimal" min={0} step="any" value={perDose} onChange={(e) => setPerDose(e.target.value)} />
              </div>
            )}
            <div className="field">
              <label htmlFor="stock-warn">{t('refill.warnDays')}</label>
              <input id="stock-warn" className="input" type="number" inputMode="numeric" min={0} value={warn} onChange={(e) => setWarn(e.target.value)} />
            </div>
          </div>
        )}
        <p className="faint" style={{ margin: 0 }}>
          {t('refill.how')}
        </p>
      </form>
    </Modal>
  );
}
