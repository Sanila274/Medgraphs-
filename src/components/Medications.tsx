import { useEffect, useMemo, useState } from 'react';
import { RefillPanel } from './Refill';
import { useApp, useUser } from '../store/AppContext';
import type { DoseLog, DoseUnit, Frequency, Medication, MedicationRx, Regimen } from '../store/types';
import {
  DEFAULT_TIMES,
  FREQUENCIES,
  MED_COLORS,
  adherence,
  currentRegimen,
  dailyDose,
  minutesLate,
  regimenAt,
  slotsBetween,
  slotsForDay,
  slotsForDayAll,
  sortedRegimens,
  type Slot,
} from '../store/medication';
import { useI18n, type TFn, type TKey } from '../i18n';
import { addDays, fromLocalInput, localDateKey, startOfDay, toLocalInput } from '../utils';
import { AdherenceChart, TimeSeriesChart, type ChartRow, type Marker, type Series } from './Charts';
import { useMetrics } from './metrics';
import { useChartPalette } from './theme';
import { PageHead } from './VitalPages';
import { DateTimeField, EmptyState, Modal, Ring, toast, useNow } from './UI';
import { InteractionsCard, MedNameField, NewMedWarning } from './Interactions';
import { IconChange, IconCheck, IconEdit, IconPause, IconPill, IconPlay, IconPlus, IconTrash, IconX } from './Icons';

export const DOSE_UNITS: DoseUnit[] = ['mg', 'mcg', 'g', 'mL', 'IU', 'units', 'tablet', 'capsule', 'puff', 'drop'];

export function unitLabel(u: DoseUnit, t: TFn) {
  return ['tablet', 'capsule', 'puff', 'drop', 'units'].includes(u) ? t(`unit.${u}` as TKey) : u;
}

export function doseText(r: Pick<Regimen, 'dose' | 'unit' | 'frequency'>, t: TFn, fmtNum: (n: number, dp?: number) => string) {
  return `${fmtNum(r.dose, 2)} ${unitLabel(r.unit, t)} · ${r.frequency} (${t(`freq.${r.frequency}` as TKey)})`;
}

// ---------------------------------------------------------------------------
// Today's schedule
// ---------------------------------------------------------------------------

export function ScheduleList({ day, compact }: { day: Date; compact?: boolean }) {
  const { t, fmtTime, fmtNum } = useI18n();
  const user = useUser();
  const { logDose, deleteLog } = useApp();
  const now = useNow(30000);
  const [logging, setLogging] = useState<Slot | null>(null);
  const slots = slotsForDayAll(user.medications, day, user.doseLogs);

  if (!slots.length) return <p className="muted" style={{ margin: 0 }}>{t('dash.noMedsToday')}</p>;

  const quickTake = (s: Slot) => {
    // Use the device clock as the time taken.
    logDose({
      medicationId: s.medication.id,
      scheduledFor: s.time.toISOString(),
      status: 'taken',
      takenAt: new Date().toISOString(),
      dose: s.regimen.dose,
      unit: s.regimen.unit,
    });
    toast(`${s.medication.name} · ${t('med.taken')}`);
  };
  const quickMiss = (s: Slot) =>
    logDose({ medicationId: s.medication.id, scheduledFor: s.time.toISOString(), status: 'missed', dose: s.regimen.dose, unit: s.regimen.unit });

  return (
    <div>
      {slots.map((s) => {
        const late = s.log ? minutesLate(s.log) : null;
        const status = s.log?.status;
        const overdue = !status && +now - +s.time > 60 * 60000;
        const due = !status && !overdue && +now >= +s.time - 30 * 60000;
        return (
          <div key={s.medication.id + +s.time} className={`slot ${status ?? ''}`}>
            <span className="time">{fmtTime(s.time)}</span>
            <span className="med-dot" style={{ background: s.medication.color }} />
            <div className="info">
              <div className="n">{s.medication.name}</div>
              <div className="d">
                {fmtNum(s.regimen.dose, 2)} {unitLabel(s.regimen.unit, t)} · {s.regimen.frequency}
                {status === 'taken' && s.log?.takenAt && (
                  <>
                    {' · '}
                    {t('med.takenAt', { time: fmtTime(s.log.takenAt) })}
                    {late != null && Math.abs(late) >= 15 && (
                      <> ({late > 0 ? t('med.late', { n: late }) : t('med.early', { n: -late })})</>
                    )}
                  </>
                )}
              </div>
            </div>
            {status ? (
              <div className="row" style={{ gap: 6 }}>
                <span className={`badge`} style={{ color: status === 'taken' ? 'var(--success)' : 'var(--danger)' }}>
                  {status === 'taken' ? <IconCheck size={14} /> : <IconX size={14} />}
                  {!compact && t(status === 'taken' ? 'med.taken' : 'med.missed')}
                </span>
                <button className="btn ghost icon" onClick={() => setLogging(s)} aria-label={t('common.edit')}>
                  <IconEdit size={15} />
                </button>
                {!compact && (
                  <button className="btn ghost icon" onClick={() => s.log && deleteLog(s.log.id)} aria-label={t('common.delete')}>
                    <IconTrash size={15} />
                  </button>
                )}
              </div>
            ) : (
              <div className="row" style={{ gap: 6 }}>
                {(overdue || due) && !compact && (
                  <span className="pill" style={overdue ? { color: 'var(--danger)' } : { color: 'var(--warning)' }}>
                    {t(overdue ? 'med.overdue' : 'med.pending')}
                  </span>
                )}
                <button className="btn sm success" onClick={() => quickTake(s)}>
                  <IconCheck size={14} /> {t('med.take')}
                </button>
                <button className="btn sm" onClick={() => quickMiss(s)}>
                  <IconX size={14} /> <span className={compact ? 'hide-mobile' : ''}>{t('med.notTaken')}</span>
                </button>
                <button className="btn ghost icon" onClick={() => setLogging(s)} aria-label={t('med.logDose')}>
                  <IconEdit size={15} />
                </button>
              </div>
            )}
          </div>
        );
      })}
      {logging && <LogDoseModal medication={logging.medication} slot={logging} onClose={() => setLogging(null)} />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Modals
// ---------------------------------------------------------------------------

function TimesEditor({ times, onChange }: { times: string[]; onChange: (t: string[]) => void }) {
  return (
    <div className="row" style={{ gap: 8 }}>
      {times.map((tm, i) => (
        <input
          key={i}
          className="input"
          type="time"
          style={{ width: 120 }}
          value={tm}
          onChange={(e) => onChange(times.map((x, j) => (j === i ? e.target.value : x)))}
          required
        />
      ))}
    </div>
  );
}

function RegimenFields({
  dose,
  setDose,
  unit,
  setUnit,
  freq,
  setFreq,
  times,
  setTimes,
}: {
  dose: string;
  setDose: (v: string) => void;
  unit: DoseUnit;
  setUnit: (u: DoseUnit) => void;
  freq: Frequency;
  setFreq: (f: Frequency) => void;
  times: string[];
  setTimes: (t: string[]) => void;
}) {
  const { t } = useI18n();
  return (
    <>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="m-dose">{t('med.dose')}</label>
          <input id="m-dose" className="input" type="number" inputMode="decimal" min={0} step="any" value={dose} onChange={(e) => setDose(e.target.value)} required />
        </div>
        <div className="field">
          <label htmlFor="m-unit">{t('med.unit')}</label>
          <select id="m-unit" className="input" value={unit} onChange={(e) => setUnit(e.target.value as DoseUnit)}>
            {DOSE_UNITS.map((u) => (
              <option key={u} value={u}>
                {unitLabel(u, t)}
              </option>
            ))}
          </select>
        </div>
        <div className="field full">
          <label htmlFor="m-freq">{t('med.frequency')}</label>
          <select
            id="m-freq"
            className="input"
            value={freq}
            onChange={(e) => {
              const f = e.target.value as Frequency;
              setFreq(f);
              setTimes(DEFAULT_TIMES[f]);
            }}
          >
            {FREQUENCIES.map((f) => (
              <option key={f} value={f}>
                {f} — {t(`freq.${f}` as TKey)}
              </option>
            ))}
          </select>
        </div>
      </div>
      {freq !== 'PRN' && (
        <div className="field">
          <label>{t('med.times')}</label>
          <TimesEditor times={times} onChange={setTimes} />
        </div>
      )}
    </>
  );
}

export function MedicationModal({
  existing,
  past,
  defaultName,
  defaultStart,
  defaultNotes,
  onClose,
  onSaved,
}: {
  existing?: Medication;
  past?: boolean;
  /** Starting values, e.g. from a Past records note. */
  defaultName?: string;
  defaultStart?: string;
  defaultNotes?: string;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const { t } = useI18n();
  const user = useUser();
  const { addMedication, updateMedication, addDoseLogs } = useApp();
  const [backfill, setBackfill] = useState(true);
  const [name, setName] = useState(existing?.name ?? defaultName ?? '');
  const [rx, setRx] = useState<MedicationRx | undefined>(existing?.rx);
  const [color, setColor] = useState(existing?.color ?? MED_COLORS[user.medications.length % MED_COLORS.length]);
  const [notes, setNotes] = useState(existing?.notes ?? defaultNotes ?? '');
  const [dose, setDose] = useState('');
  const [unit, setUnit] = useState<DoseUnit>('mg');
  const [freq, setFreq] = useState<Frequency>('OD');
  const [times, setTimes] = useState<string[]>(DEFAULT_TIMES.OD);
  const [start, setStart] = useState(toLocalInput(defaultStart ?? (past ? new Date(Date.now() - 30 * 86400000) : new Date())));
  const [isPast, setIsPast] = useState(!!past);
  const [stopOn, setStopOn] = useState(toLocalInput(new Date()));

  const valid =
    name.trim() &&
    (existing || (dose !== '' && Number(dose) > 0)) &&
    (!isPast || existing || +new Date(fromLocalInput(stopOn)) > +new Date(fromLocalInput(start)));

  // Doses already due between the start date and now (or the stop date) can be recorded as taken in one step.
  const draft: Medication | null =
    !existing && Number(dose) > 0
      ? {
          id: 'draft',
          name,
          color,
          createdAt: '',
          regimens: [{ id: 'draft-r', effectiveFrom: fromLocalInput(start), dose: Number(dose), unit, frequency: freq, times: [...times].sort() }],
        }
      : null;
  const backfillEnd = isPast ? new Date(Math.min(+new Date(fromLocalInput(stopOn)), Date.now())) : new Date();
  const pastSlots = draft ? slotsBetween(draft, new Date(fromLocalInput(start)), backfillEnd, []) : [];

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    if (existing) {
      updateMedication(existing.id, { name: name.trim(), color, notes: notes.trim() || undefined, rx });
    } else {
      const id = addMedication({
        name: name.trim(),
        color,
        notes: notes.trim() || undefined,
        rx,
        stoppedAt: isPast ? fromLocalInput(stopOn) : undefined,
        regimens: [
          {
            id: crypto.randomUUID?.() ?? String(Date.now()),
            effectiveFrom: fromLocalInput(start),
            dose: Number(dose),
            unit,
            frequency: freq,
            times: [...times].sort(),
          },
        ],
      });
      onSaved?.();
      if (backfill && pastSlots.length) {
        addDoseLogs(
          pastSlots.map((s) => ({
            medicationId: id,
            scheduledFor: s.time.toISOString(),
            status: 'taken' as const,
            takenAt: s.time.toISOString(),
            dose: s.regimen.dose,
            unit: s.regimen.unit,
            note: t('med.backfillNote'),
          })),
        );
        toast(t('past.bulkDone', { n: pastSlots.length }));
        onClose();
        return;
      }
    }
    toast(t('settings.saved'));
    onClose();
  };

  return (
    <Modal
      title={t(existing ? 'med.edit' : past ? 'past.addMed' : 'med.add')}
      onClose={onClose}
      footer={
        <>
          <button className="btn" type="button" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button className="btn primary" type="submit" form="med-form" disabled={!valid}>
            {t('common.save')}
          </button>
        </>
      }
    >
      <form id="med-form" onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <MedNameField id="m-name" value={name} onChange={setName} rx={rx} onRx={setRx} autoFocus placeholder="Amlodipine" />
        {name.trim().length >= 3 && (
          <NewMedWarning name={name} rx={rx} others={user.medications.filter((m) => !m.stoppedAt && m.id !== existing?.id)} />
        )}
        {!existing && (
          <>
            <RegimenFields dose={dose} setDose={setDose} unit={unit} setUnit={setUnit} freq={freq} setFreq={setFreq} times={times} setTimes={setTimes} />
            <DateTimeField label={t('med.startFrom')} value={start} onChange={setStart} />
            <label className="check">
              <input type="checkbox" checked={isPast} onChange={(e) => setIsPast(e.target.checked)} />
              {t('past.isPastMed')}
            </label>
            {isPast && <DateTimeField label={t('past.stoppedOn')} value={stopOn} onChange={setStopOn} />}
            {pastSlots.length > 0 && (
              <div className="notice" style={{ margin: 0 }}>
                <label className="check" style={{ alignItems: 'flex-start' }}>
                  <input type="checkbox" checked={backfill} onChange={(e) => setBackfill(e.target.checked)} />
                  <span>
                    <b>{t(isPast ? 'med.backfillPast' : 'med.backfill', { n: pastSlots.length })}</b>
                    <br />
                    <span className="faint">{t('med.backfillHint')}</span>
                  </span>
                </label>
              </div>
            )}
          </>
        )}
        <div className="field">
          <label>{t('med.color')}</label>
          <div className="row" style={{ gap: 8 }}>
            {MED_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                aria-label={c}
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 8,
                  background: c,
                  border: color === c ? '3px solid var(--text)' : '3px solid transparent',
                  cursor: 'pointer',
                }}
              />
            ))}
          </div>
        </div>
        <div className="field">
          <label htmlFor="m-notes">
            {t('med.notes')} <span className="faint">({t('common.optional')})</span>
          </label>
          <textarea id="m-notes" className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
      </form>
    </Modal>
  );
}

export function ChangeDoseModal({ medication, onClose }: { medication: Medication; onClose: () => void }) {
  const { t } = useI18n();
  const { changeDose } = useApp();
  const cur = currentRegimen(medication)!;
  const [dose, setDose] = useState(String(cur.dose));
  const [unit, setUnit] = useState<DoseUnit>(cur.unit);
  const [freq, setFreq] = useState<Frequency>(cur.frequency);
  const [times, setTimes] = useState<string[]>(cur.times);
  const [from, setFrom] = useState(toLocalInput(new Date()));
  const [reason, setReason] = useState('');
  const valid = dose !== '' && Number(dose) > 0;

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    changeDose(medication.id, {
      effectiveFrom: fromLocalInput(from),
      dose: Number(dose),
      unit,
      frequency: freq,
      times: [...times].sort(),
      reason: reason.trim() || undefined,
    });
    toast(t('settings.saved'));
    onClose();
  };

  return (
    <Modal
      title={`${t('med.changeDose')} · ${medication.name}`}
      onClose={onClose}
      footer={
        <>
          <button className="btn" type="button" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button className="btn primary" type="submit" form="dose-form" disabled={!valid}>
            {t('common.save')}
          </button>
        </>
      }
    >
      <form id="dose-form" onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <p className="muted" style={{ margin: 0 }}>
          {t('med.changeDoseHint')}
        </p>
        <RegimenFields dose={dose} setDose={setDose} unit={unit} setUnit={setUnit} freq={freq} setFreq={setFreq} times={times} setTimes={setTimes} />
        <DateTimeField label={t('med.effectiveFrom')} value={from} onChange={setFrom} />
        <div className="field">
          <label htmlFor="d-reason">
            {t('med.reason')} <span className="faint">({t('common.optional')})</span>
          </label>
          <input id="d-reason" className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('med.reasonPlaceholder')} />
        </div>
      </form>
    </Modal>
  );
}

export function LogDoseModal({ medication, slot, onClose }: { medication: Medication; slot?: Slot; onClose: () => void }) {
  const { t, fmtDateTime } = useI18n();
  const { logDose } = useApp();
  const reg = slot?.regimen ?? currentRegimen(medication)!;
  const [status, setStatus] = useState<'taken' | 'missed'>(slot?.log?.status ?? 'taken');
  const [when, setWhen] = useState(toLocalInput(slot?.log?.takenAt ?? new Date()));
  const [dose, setDose] = useState(String(slot?.log?.dose ?? reg.dose));
  const [note, setNote] = useState(slot?.log?.note ?? '');

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    logDose({
      medicationId: medication.id,
      scheduledFor: slot?.time.toISOString(),
      status,
      takenAt: status === 'taken' ? fromLocalInput(when) : undefined,
      dose: Number(dose) || reg.dose,
      unit: reg.unit,
      note: note.trim() || undefined,
    });
    toast(t('settings.saved'));
    onClose();
  };

  return (
    <Modal
      title={`${t('med.logDose')} · ${medication.name}`}
      onClose={onClose}
      footer={
        <>
          <button className="btn" type="button" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button className="btn primary" type="submit" form="log-form">
            {t('common.save')}
          </button>
        </>
      }
    >
      <form id="log-form" onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {slot && <div className="pill">{t('med.scheduledAt', { time: fmtDateTime(slot.time) })}</div>}
        {slot && (
          <div className="field">
            <label>{t('med.didYouTake')}</label>
            <div className="segmented">
              <button type="button" className={status === 'taken' ? 'active' : ''} onClick={() => setStatus('taken')}>
                {t('med.taken')}
              </button>
              <button type="button" className={status === 'missed' ? 'active' : ''} onClick={() => setStatus('missed')}>
                {t('med.notTaken')}
              </button>
            </div>
          </div>
        )}
        {status === 'taken' && (
          <>
            <DateTimeField label={t('med.whenTaken')} value={when} onChange={setWhen} />
            <div className="field">
              <label htmlFor="l-dose">{t('med.doseTaken')}</label>
              <div className="input-unit">
                <input id="l-dose" className="input" type="number" min={0} step="any" value={dose} onChange={(e) => setDose(e.target.value)} />
                <span>{unitLabel(reg.unit, t)}</span>
              </div>
            </div>
          </>
        )}
        <div className="field">
          <label htmlFor="l-note">
            {t('common.note')} <span className="faint">({t('common.optional')})</span>
          </label>
          <input id="l-note" className="input" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Medication detail: dose timeline, relation to vitals, adherence, logs
// ---------------------------------------------------------------------------

type CompareKey = 'none' | 'bp' | 'hr' | 'pulse' | 'spo2' | 'temp' | 'ldl' | 'a1c' | 'mood' | 'weight' | 'bmi' | 'bs';

function MedicationDetail({ med }: { med: Medication }) {
  const { t, fmtDateTime, fmtNum, fmtDate } = useI18n();
  const user = useUser();
  const { deleteLog, deleteRegimen } = useApp();
  const p = useChartPalette();
  const m = useMetrics();
  const now = useNow(60000);
  const [compare, setCompare] = useState<CompareKey>(m.bp.length ? 'bp' : 'none');
  const regs = sortedRegimens(med);
  const start = +new Date(regs[0].effectiveFrom);
  const end = med.stoppedAt ? Math.max(+new Date(med.stoppedAt), +now) : +now;
  const xd: [number, number] = [start - (end - start) * 0.03, end];

  const doseData: ChartRow[] = useMemo(() => {
    const rows: ChartRow[] = regs.map((r) => ({ t: +new Date(r.effectiveFrom), dose: r.dose, daily: dailyDose(r) }));
    if (med.stoppedAt) rows.push({ t: +new Date(med.stoppedAt), dose: 0, daily: 0 });
    const last = rows.at(-1)!;
    rows.push({ t: end, dose: last.dose, daily: last.daily });
    return rows;
  }, [regs, med.stoppedAt, end]);

  const markers: Marker[] = regs.slice(1).map((r) => ({ t: +new Date(r.effectiveFrom), label: `${fmtNum(r.dose, 2)} ${r.unit} ${r.frequency}`, color: med.color }));
  if (med.stoppedAt) markers.push({ t: +new Date(med.stoppedAt), label: t('med.stopped'), color: p.muted });

  const unit = regs.at(-1)!.unit;
  const doseSeries: Series[] = [
    { key: 'dose', name: t('med.dose'), color: med.color, unit: unitLabel(unit, t), dp: 2, step: true },
    { key: 'daily', name: t('med.dailyDose'), color: p.muted, unit: unitLabel(unit, t), dp: 2, step: true, dashed: true },
  ];

  const inWin = <T extends { takenAt: string }>(xs: T[]) => xs.filter((x) => +new Date(x.takenAt) >= xd[0]);
  let cmpData: ChartRow[] = [];
  let cmpSeries: Series[] = [];
  if (compare === 'bp') {
    cmpData = inWin(m.bp).map((r) => ({ t: +new Date(r.takenAt), sys: r.systolic, dia: r.diastolic }));
    cmpSeries = [
      { key: 'sys', name: t('vital.systolic'), color: p.sys, unit: 'mmHg' },
      { key: 'dia', name: t('vital.diastolic'), color: p.dia, unit: 'mmHg' },
    ];
  } else if (compare === 'hr') {
    cmpData = inWin(m.hr).map((r) => ({ t: +new Date(r.takenAt), v: r.bpm }));
    cmpSeries = [{ key: 'v', name: t('vital.heartRate'), color: p.hr, unit: 'bpm' }];
  } else if (compare === 'pulse') {
    cmpData = inWin(m.pulse).map((r) => ({ t: +new Date(r.takenAt), v: r.bpm }));
    cmpSeries = [{ key: 'v', name: t('vital.pulseRate'), color: p.pulse, unit: 'bpm' }];
  } else if (compare === 'weight') {
    cmpData = inWin(m.weight).map((r) => ({ t: +new Date(r.takenAt), v: m.showW(r.kg) }));
    cmpSeries = [{ key: 'v', name: t('vital.weight'), color: p.weight, unit: m.wLabel, dp: 1 }];
  } else if (compare === 'bmi') {
    cmpData = inWin(m.bmi).map((r) => ({ t: +new Date(r.takenAt), v: r.bmi }));
    cmpSeries = [{ key: 'v', name: t('vital.bmi'), color: p.bmi, unit: 'kg/m²', dp: 1 }];
  } else if (compare === 'bs') {
    cmpData = inWin(m.bs).map((r) => ({ t: +new Date(r.takenAt), v: m.showG(r.mgdl) }));
    cmpSeries = [{ key: 'v', name: t('vital.bloodSugar'), color: p.bs, unit: m.gLabel, dp: m.gDp }];
  } else if (compare === 'spo2') {
    cmpData = inWin(m.spo2).map((r) => ({ t: +new Date(r.takenAt), v: r.percent }));
    cmpSeries = [{ key: 'v', name: t('vital.spo2'), color: p.spo2, unit: '%' }];
  } else if (compare === 'temp') {
    cmpData = inWin(m.temp).map((r) => ({ t: +new Date(r.takenAt), v: m.showT(r.celsius) }));
    cmpSeries = [{ key: 'v', name: t('vital.temperature'), color: p.temp, unit: m.tLabel, dp: 1 }];
  } else if (compare === 'ldl' || compare === 'a1c') {
    const id = compare === 'ldl' ? 'ldl' : 'hba1c';
    const lu = m.labUnit(id);
    cmpData = inWin(m.lab(id)).map((r) => ({ t: +new Date(r.takenAt), v: lu.show(r.value!) }));
    cmpSeries = [{ key: 'v', name: compare === 'ldl' ? t('lab.ldl') : t('vital.hba1c'), color: compare === 'ldl' ? p.lipid : p.a1c, unit: lu.unit, dp: lu.dp }];
  } else if (compare === 'mood') {
    cmpData = inWin(m.mood).map((r) => ({ t: +new Date(r.takenAt), v: r.mood }));
    cmpSeries = [{ key: 'v', name: t('vital.mood'), color: p.mood, unit: '1–5' }];
  }

  const adh = adherence([med], user.doseLogs, 30, now);
  const logs = user.doseLogs
    .filter((l) => l.medicationId === med.id)
    .sort((a, b) => +new Date(b.takenAt ?? b.scheduledFor ?? b.recordedAt) - +new Date(a.takenAt ?? a.scheduledFor ?? a.recordedAt));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, marginTop: 16 }}>
      <div>
        <div className="card-head" style={{ marginBottom: 6 }}>
          <h3>{t('med.doseTimeline')}</h3>
        </div>
        <TimeSeriesChart
          size="sm"
          data={doseData}
          series={doseSeries}
          markers={markers}
          xDomain={xd}
          yDomain={[0, Math.max(...doseData.map((d) => Math.max(Number(d.dose), Number(d.daily)))) * 1.15 || 1]}
          syncId={`med-${med.id}`}
        />
      </div>

      <div>
        <div className="card-head" style={{ marginBottom: 6 }}>
          <h3>{t('med.compareWith')}</h3>
          <select className="input" style={{ width: 'auto', padding: '6px 10px' }} value={compare} onChange={(e) => setCompare(e.target.value as CompareKey)}>
            <option value="none">{t('med.none')}</option>
            <option value="bp">{t('vital.bloodPressure')}</option>
            <option value="hr">{t('vital.heartRate')}</option>
            <option value="pulse">{t('vital.pulseRate')}</option>
            <option value="weight">{t('vital.weight')}</option>
            <option value="bmi">{t('vital.bmi')}</option>
            <option value="bs">{t('vital.bloodSugar')}</option>
            <option value="spo2">{t('vital.spo2')}</option>
            <option value="temp">{t('vital.temperature')}</option>
            <option value="ldl">{t('lab.ldl')}</option>
            <option value="a1c">{t('vital.hba1c')}</option>
            <option value="mood">{t('vital.mood')}</option>
          </select>
        </div>
        {compare !== 'none' && (
          <>
            {cmpData.length ? (
              <TimeSeriesChart size="sm" data={cmpData} series={cmpSeries} markers={markers} xDomain={xd} syncId={`med-${med.id}`} />
            ) : (
              <p className="faint">{t('common.noData')}</p>
            )}
            <p className="faint" style={{ margin: '6px 0 0' }}>
              {t('med.relationHint')}
            </p>
          </>
        )}
      </div>

      {regs.some((r) => r.frequency !== 'PRN') && (
        <div>
          <h3 style={{ marginBottom: 6 }}>{t('med.adherence30')}</h3>
          <AdherenceChart data={adh.map((d) => ({ label: fmtDate(d.date, { day: 'numeric', month: 'short' }), taken: d.taken, missed: d.missed, unrecorded: d.unrecorded }))} />
        </div>
      )}

      <div className="grid grid-2">
        <div>
          <h3 style={{ marginBottom: 10 }}>{t('med.doseHistory')}</h3>
          <div className="timeline" style={{ ['--med' as string]: med.color }}>
            {[...regs].reverse().map((r, i) => (
              <div key={r.id} className={`tl-item ${i === 0 && !med.stoppedAt ? 'current' : ''}`}>
                <div style={{ fontWeight: 650 }}>
                  {doseText(r, t, fmtNum)}
                  {i === 0 && !med.stoppedAt && (
                    <span className="pill" style={{ marginInlineStart: 8 }}>
                      {t('med.current')}
                    </span>
                  )}
                </div>
                <div className="faint">
                  {fmtDateTime(r.effectiveFrom)}
                  {r.times.length > 0 && ` · ${r.times.join(', ')}`}
                </div>
                {r.reason && <div className="muted" style={{ fontSize: '0.85rem' }}>{r.reason}</div>}
                {regs.length > 1 && (
                  <button
                    className="btn ghost sm danger"
                    style={{ marginTop: 2, padding: '2px 6px' }}
                    onClick={() => confirm(t('common.confirmDelete')) && deleteRegimen(med.id, r.id)}
                  >
                    <IconTrash size={13} /> {t('common.delete')}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
        <DoseCalendar med={med} />
        <div>
          <h3 style={{ marginBottom: 10 }}>{t('med.doseLog')}</h3>
          {logs.length ? (
            <div className="table-wrap" style={{ maxHeight: 360, overflowY: 'auto' }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>{t('med.scheduled')}</th>
                    <th>{t('common.status')}</th>
                    <th>{t('med.dose')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {logs.slice(0, 100).map((l: DoseLog) => {
                    const late = minutesLate(l);
                    return (
                      <tr key={l.id}>
                        <td>{l.scheduledFor ? fmtDateTime(l.scheduledFor) : <span className="faint">{t('med.asNeeded')}</span>}</td>
                        <td>
                          {l.status === 'taken' ? (
                            <span style={{ color: 'var(--success)', fontWeight: 600 }}>
                              {l.takenAt ? t('med.takenAt', { time: fmtDateTime(l.takenAt) }) : t('med.taken')}
                              {late != null && Math.abs(late) >= 15 && (
                                <span className="faint"> · {late > 0 ? t('med.late', { n: late }) : t('med.early', { n: -late })}</span>
                              )}
                            </span>
                          ) : (
                            <span style={{ color: 'var(--danger)', fontWeight: 600 }}>{t('med.missed')}</span>
                          )}
                        </td>
                        <td className="num">{l.dose != null ? `${fmtNum(l.dose, 2)} ${l.unit ? unitLabel(l.unit, t) : ''}` : '–'}</td>
                        <td className="actions">
                          <button className="btn ghost icon" onClick={() => deleteLog(l.id)} aria-label={t('common.delete')}>
                            <IconTrash size={14} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="faint">{t('common.noData')}</p>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Day-by-day grid of a medication's scheduled doses. Tapping a dose cycles it
 * taken → not taken → not recorded, so single missed doses can be fixed after
 * marking a whole period as taken.
 */
function DoseCalendar({ med }: { med: Medication }) {
  const { t, fmtDate, fmtTime } = useI18n();
  const user = useUser();
  const { logDose, deleteLog } = useApp();
  const now = useNow(60000);
  const DAYS = 14;
  const [page, setPage] = useState(0);
  const first = startOfDay(new Date(sortedRegimens(med)[0].effectiveFrom));
  const lastDay = startOfDay(med.stoppedAt && +new Date(med.stoppedAt) < +now ? new Date(med.stoppedAt) : now);
  const end = addDays(lastDay, -page * DAYS);
  const days: Date[] = [];
  for (let d = end; +d >= +first && days.length < DAYS; d = addDays(d, -1)) days.push(d);
  const hasEarlier = days.length === DAYS && +addDays(days.at(-1)!, -1) >= +first;
  const rows = days.map((d) => ({ d, slots: slotsForDay(med, d, user.doseLogs).filter((s) => +s.time <= +now && (!med.stoppedAt || +s.time <= +new Date(med.stoppedAt))) })).filter((r) => r.slots.length);

  const cycle = (s: Slot) => {
    const base = { medicationId: med.id, scheduledFor: s.time.toISOString(), dose: s.regimen.dose, unit: s.regimen.unit };
    if (!s.log) logDose({ ...base, status: 'taken', takenAt: s.time.toISOString() });
    else if (s.log.status === 'taken') logDose({ ...base, status: 'missed' });
    else deleteLog(s.log.id);
  };

  if (!rows.length && page === 0) return null;
  return (
    <div>
      <div className="card-head" style={{ marginBottom: 6 }}>
        <h3>{t('med.calendar')}</h3>
        <div className="row" style={{ gap: 6 }}>
          <button className="btn sm" disabled={!hasEarlier} onClick={() => setPage((p) => p + 1)} aria-label={t('med.earlier')}>
            ‹ {t('med.earlier')}
          </button>
          <button className="btn sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)} aria-label={t('med.later')}>
            {t('med.later')} ›
          </button>
        </div>
      </div>
      <p className="faint" style={{ marginTop: 0 }}>
        {t('med.calendarHint')}
      </p>
      <div className="dose-cal">
        {rows.map(({ d, slots }) => (
          <div className="dose-cal-row" key={+d}>
            <span className="dose-cal-day">{fmtDate(d, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
            <div className="dose-cal-slots">
              {slots.map((s) => {
                const st = s.log?.status ?? 'none';
                const label = `${fmtTime(s.time)} · ${t(st === 'taken' ? 'med.taken' : st === 'missed' ? 'med.missed' : 'med.unrecorded')}`;
                return (
                  <button key={+s.time} type="button" className={`dose-chip ${st}`} onClick={() => cycle(s)} title={label} aria-label={label}>
                    {st === 'taken' ? <IconCheck size={13} /> : st === 'missed' ? <IconX size={13} /> : <span className="dot" />}
                    {fmtTime(s.time)}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function MedicationCard({ med }: { med: Medication }) {
  const { t, fmtNum, fmtDate } = useI18n();
  const user = useUser();
  const { updateMedication, deleteMedication } = useApp();
  const now = useNow(60000);
  const [open, setOpen] = useState(false);
  const [modal, setModal] = useState<'edit' | 'dose' | 'log' | null>(null);
  const reg = regimenAt(med, now) ?? currentRegimen(med)!;
  const adh7 = adherence([med], user.doseLogs, 7, now);
  const sched = adh7.reduce((a, d) => a + d.scheduled, 0);
  const taken = adh7.reduce((a, d) => a + d.taken, 0);
  const pct = sched ? Math.round((taken / sched) * 100) : null;
  const changes = med.regimens.length - 1;

  return (
    <div className="card med-card" style={{ ['--med' as string]: med.color }}>
      <div className="med-head">
        <div style={{ minWidth: 0 }}>
          <div className="row" style={{ gap: 8 }}>
            <span className="med-name">{med.name}</span>
            <span className="pill" style={med.stoppedAt ? undefined : { color: 'var(--success)' }}>
              {t(med.stoppedAt ? 'med.stopped' : 'med.active')}
            </span>
            {changes > 0 && <span className="pill">{t('med.doseChanges', { n: changes })}</span>}
          </div>
          <div className="dose-line">
            <b>
              {fmtNum(reg.dose, 2)} {unitLabel(reg.unit, t)}
            </b>{' '}
            · {reg.frequency} ({t(`freq.${reg.frequency}` as TKey)}){reg.times.length > 0 && ` · ${reg.times.join(', ')}`}
          </div>
          <div className="faint">
            {t('med.since', { date: fmtDate(sortedRegimens(med)[0].effectiveFrom) })}
            {med.notes && ` · ${med.notes}`}
          </div>
        </div>
        <div className="row" style={{ gap: 12 }}>
          {pct != null && (
            <div style={{ textAlign: 'center' }}>
              <Ring pct={pct} />
              <div className="faint" style={{ fontSize: '0.72rem' }}>
                {t('dash.adherence7')}
              </div>
            </div>
          )}
        </div>
      </div>
      {!med.stoppedAt && <RefillPanel med={med} />}
      <div className="row" style={{ marginTop: 14, gap: 8 }}>
        {!med.stoppedAt && (
          <>
            <button className="btn sm primary" onClick={() => setModal('dose')}>
              <IconChange size={14} /> {t('med.changeDose')}
            </button>
            <button className="btn sm" onClick={() => setModal('log')}>
              <IconPlus size={14} /> {t('med.logExtra')}
            </button>
          </>
        )}
        <button className="btn sm" onClick={() => setOpen((o) => !o)}>
          {open ? t('med.hide') : t('med.details')}
        </button>
        <span className="spacer" />
        <button className="btn sm ghost" onClick={() => setModal('edit')}>
          <IconEdit size={14} /> {t('common.edit')}
        </button>
        <button
          className="btn sm ghost"
          onClick={() => updateMedication(med.id, { stoppedAt: med.stoppedAt ? undefined : new Date().toISOString() })}
        >
          {med.stoppedAt ? <IconPlay size={14} /> : <IconPause size={14} />} {t(med.stoppedAt ? 'med.resume' : 'med.stop')}
        </button>
        <button className="btn sm ghost danger" onClick={() => confirm(t('med.deleteConfirm')) && deleteMedication(med.id)}>
          <IconTrash size={14} />
        </button>
      </div>
      {open && <MedicationDetail med={med} />}
      {modal === 'edit' && <MedicationModal existing={med} onClose={() => setModal(null)} />}
      {modal === 'dose' && <ChangeDoseModal medication={med} onClose={() => setModal(null)} />}
      {modal === 'log' && <LogDoseModal medication={med} onClose={() => setModal(null)} />}
    </div>
  );
}

export function MedicationsPage() {
  const { t, fmtDate } = useI18n();
  const user = useUser();
  const [adding, setAdding] = useState(false);
  const [day, setDay] = useState(() => startOfDay(new Date()));
  const isToday = localDateKey(day) === localDateKey(new Date());
  const meds = [...user.medications].sort((a, b) => Number(!!a.stoppedAt) - Number(!!b.stoppedAt) || a.name.localeCompare(b.name));

  // About → "Check medicine interactions" opens this page at the interactions card.
  useEffect(() => {
    if (new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('focus') !== 'interactions') return;
    const el = document.getElementById('interactions');
    if (el) {
      el.scrollIntoView({ block: 'start' });
      el.classList.add('flash');
    }
  }, []);

  return (
    <>
      <PageHead
        title={t('med.title')}
        action={
          <button className="btn primary" onClick={() => setAdding(true)}>
            <IconPlus size={16} /> {t('med.add')}
          </button>
        }
      />
      {!meds.length ? (
        <div className="card">
          <EmptyState
            icon={<IconPill size={26} />}
            title={t('med.empty')}
            hint={t('med.emptyHint')}
            action={
              <button className="btn primary" onClick={() => setAdding(true)}>
                <IconPlus size={16} /> {t('med.add')}
              </button>
            }
          />
        </div>
      ) : null}
      {!meds.length && <InteractionsCard meds={meds} />}
      {!meds.length ? null : (
        <>
          <div className="card">
            <div className="card-head">
              <h2>{isToday ? t('dash.todayMeds') : fmtDate(day, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
              <div className="row" style={{ gap: 6 }}>
                <button className="btn sm" onClick={() => setDay((d) => addDays(d, -1))} aria-label="previous day">
                  ‹
                </button>
                <button className="btn sm" onClick={() => setDay(startOfDay(new Date()))} disabled={isToday}>
                  {t('med.today')}
                </button>
                <button className="btn sm" onClick={() => setDay((d) => addDays(d, 1))} aria-label="next day">
                  ›
                </button>
              </div>
            </div>
            <ScheduleList day={day} />
          </div>
          <InteractionsCard meds={meds} />
          {meds.map((m) => (
            <MedicationCard key={m.id} med={m} />
          ))}
        </>
      )}
      {adding && <MedicationModal onClose={() => setAdding(false)} />}
    </>
  );
}
