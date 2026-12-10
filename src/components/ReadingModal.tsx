import { LabEntryModal } from './LabTests';
import { useRef, useState } from 'react';
import { useApp, useUser } from '../store/AppContext';
import { bmiScheme, classifyBMI } from '../reference/ranges';
import type { GlucoseContext, NewReading, PulseRhythm, PulseSite, Reading, TempSite, VitalKind } from '../store/types';
import { useI18n, type TKey } from '../i18n';
import {
  a1cToIfcc,
  bmiFrom,
  cmToFtIn,
  fromLocalInput,
  ftInToCm,
  kgTo,
  lipidTo,
  mgdlTo,
  round,
  tempTo,
  toCelsius,
  toKg,
  toLipidMgdl,
  toLocalInput,
  toMgdl,
} from '../utils';
import { DateTimeField, LevelBadge, Modal, toast } from './UI';

export const GLUCOSE_CONTEXTS: GlucoseContext[] = ['fasting', 'beforeMeal', 'afterMeal', 'random', 'bedtime'];
export const PULSE_SITES: PulseSite[] = ['wrist', 'neck', 'oximeter', 'bpMonitor', 'watch', 'other'];
export const TEMP_SITES: TempSite[] = ['oral', 'ear', 'forehead', 'armpit', 'other'];
export const SYMPTOMS = [
  'headache',
  'dizziness',
  'fatigue',
  'nausea',
  'chestPain',
  'shortBreath',
  'palpitations',
  'cough',
  'fever',
  'pain',
  'swelling',
  'insomnia',
  'anxiety',
  'lowMood',
] as const;
export const MOOD_FACES = ['😞', '🙁', '😐', '🙂', '😄'];

const TITLE: Record<VitalKind, TKey> = {
  weight: 'vital.weight',
  heartRate: 'vital.heartRate',
  pulse: 'vital.pulseRate',
  bloodPressure: 'vital.bloodPressure',
  bloodSugar: 'vital.bloodSugar',
  spo2: 'vital.spo2',
  temperature: 'vital.temperature',
  cholesterol: 'vital.cholesterol',
  hba1c: 'vital.hba1c',
  mood: 'vital.mood',
  lab: 'nav.labTests',
};

export function ReadingModal(props: { kind: VitalKind; existing?: Reading; past?: boolean; onClose: () => void }) {
  if (props.kind === 'lab') return <LabEntryModal existing={props.existing?.kind === 'lab' ? props.existing : undefined} past={props.past} onClose={props.onClose} />;
  return <VitalReadingModal {...props} />;
}

function VitalReadingModal({ kind, existing, past, onClose }: { kind: VitalKind; existing?: Reading; past?: boolean; onClose: () => void }) {
  const { t } = useI18n();
  const { settings, addReading, updateReading, updateProfile } = useApp();
  const { profile } = useUser();
  const [heightCm, setHeightCm] = useState('');
  const [when, setWhen] = useState(toLocalInput(existing?.takenAt ?? (past ? new Date(Date.now() - 86400000) : new Date())));
  const another = useRef(false);
  const [note, setNote] = useState(existing?.note ?? '');

  const [v1, setV1] = useState(() => {
    if (!existing) return '';
    switch (existing.kind) {
      case 'weight':
        return String(round(kgTo(existing.kg, settings.weightUnit), 1));
      case 'heartRate':
      case 'pulse':
        return String(existing.bpm);
      case 'bloodPressure':
        return String(existing.systolic);
      case 'bloodSugar':
        return String(round(mgdlTo(existing.mgdl, settings.glucoseUnit), settings.glucoseUnit === 'mgdl' ? 0 : 1));
      case 'spo2':
      case 'hba1c':
        return String(existing.percent);
      case 'temperature':
        return String(round(tempTo(existing.celsius, settings.tempUnit), 1));
      case 'cholesterol':
      case 'mood':
      case 'lab':
        return '';
    }
  });
  const lu = settings.glucoseUnit;
  const lipid = (v: number | undefined, tg = false) => (v != null ? String(round(lipidTo(v, lu, tg), lu === 'mgdl' ? 0 : 2)) : '');
  const ex = existing;
  const [chol, setChol] = useState({
    total: ex?.kind === 'cholesterol' ? lipid(ex.total) : '',
    ldl: ex?.kind === 'cholesterol' ? lipid(ex.ldl) : '',
    hdl: ex?.kind === 'cholesterol' ? lipid(ex.hdl) : '',
    tg: ex?.kind === 'cholesterol' ? lipid(ex.triglycerides, true) : '',
  });
  const [fasting, setFasting] = useState(ex?.kind === 'cholesterol' ? !!ex.fasting : true);
  const [tSite, setTSite] = useState<TempSite>(ex?.kind === 'temperature' && ex.site ? ex.site : 'oral');
  const [mood, setMood] = useState(ex?.kind === 'mood' ? ex.mood : 0);
  const [symptoms, setSymptoms] = useState<string[]>(ex?.kind === 'mood' ? ex.symptoms : []);
  const [customSym, setCustomSym] = useState('');
  const [severity, setSeverity] = useState<string>(ex?.kind === 'mood' && ex.severity != null ? String(ex.severity) : '');
  const [dia, setDia] = useState(existing?.kind === 'bloodPressure' ? String(existing.diastolic) : '');
  const [pulse, setPulse] = useState(existing?.kind === 'bloodPressure' && existing.pulse ? String(existing.pulse) : '');
  const [alsoHr, setAlsoHr] = useState(!existing);
  const [alsoPulse, setAlsoPulse] = useState(false);
  const [site, setSite] = useState<PulseSite>(existing?.kind === 'pulse' && existing.site ? existing.site : 'wrist');
  const [rhythm, setRhythm] = useState<PulseRhythm | ''>(existing?.kind === 'pulse' && existing.rhythm ? existing.rhythm : '');
  const [ctx, setCtx] = useState<GlucoseContext>(existing?.kind === 'bloodSugar' ? existing.context : 'fasting');

  const n1 = Number(v1);
  const lipidN = (s: string, tg = false) => (Number(s) > 0 ? round(toLipidMgdl(Number(s), lu, tg), 1) : undefined);
  const valid =
    kind === 'cholesterol'
      ? [chol.total, chol.ldl, chol.hdl, chol.tg].some((x) => Number(x) > 0)
      : kind === 'mood'
        ? mood > 0
        : v1 !== '' &&
          n1 > 0 &&
          (kind !== 'spo2' || n1 <= 100) &&
          (kind !== 'bloodPressure' || (dia !== '' && Number(dia) > 0 && Number(dia) < n1));

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    const takenAt = fromLocalInput(when);
    const base = { takenAt, note: note.trim() || undefined };
    let r: NewReading;
    switch (kind) {
      case 'weight':
        r = { ...base, kind, kg: toKg(n1, settings.weightUnit) };
        break;
      case 'heartRate':
        r = { ...base, kind, bpm: Math.round(n1) };
        break;
      case 'pulse':
        r = { ...base, kind, bpm: Math.round(n1), site, rhythm: rhythm || undefined };
        break;
      case 'bloodPressure':
        r = { ...base, kind, systolic: Math.round(n1), diastolic: Math.round(Number(dia)), pulse: pulse ? Math.round(Number(pulse)) : undefined };
        break;
      case 'bloodSugar':
        r = { ...base, kind, mgdl: toMgdl(n1, settings.glucoseUnit), context: ctx };
        break;
      case 'spo2':
        r = { ...base, kind, percent: Math.round(n1) };
        break;
      case 'temperature':
        r = { ...base, kind, celsius: round(toCelsius(n1, settings.tempUnit), 2), site: tSite };
        break;
      case 'hba1c':
        r = { ...base, kind, percent: round(n1, 1) };
        break;
      case 'cholesterol':
        r = { ...base, kind, total: lipidN(chol.total), ldl: lipidN(chol.ldl), hdl: lipidN(chol.hdl), triglycerides: lipidN(chol.tg, true), fasting };
        break;
      case 'mood':
        r = { ...base, kind, mood, symptoms, severity: severity !== '' ? Number(severity) : undefined };
        break;
      default:
        return;
    }
    if (kind === 'weight' && !profile.heightCm && Number(heightCm) > 0) updateProfile({ heightCm: round(Number(heightCm), 1) });
    if (existing) updateReading({ ...(r as Reading), id: existing.id });
    else {
      addReading(r);
      if (kind === 'bloodPressure' && pulse && alsoHr) addReading({ kind: 'heartRate', bpm: Math.round(Number(pulse)), takenAt, note: base.note });
      if (kind === 'bloodPressure' && pulse && alsoPulse)
        addReading({ kind: 'pulse', bpm: Math.round(Number(pulse)), site: 'bpMonitor', takenAt, note: base.note });
    }
    toast(t('settings.saved'));
    if (another.current) {
      // Keep the modal open for the next past entry; clear the values but keep the date.
      setV1('');
      setDia('');
      setPulse('');
      setRhythm('');
      setChol({ total: '', ldl: '', hdl: '', tg: '' });
      setMood(0);
      setSymptoms([]);
      setSeverity('');
      setNote('');
      another.current = false;
      return;
    }
    onClose();
  };

  const unit =
    kind === 'weight'
      ? settings.weightUnit
      : kind === 'heartRate' || kind === 'pulse'
        ? 'bpm'
        : kind === 'bloodPressure'
          ? 'mmHg'
          : kind === 'spo2' || kind === 'hba1c'
            ? '%'
            : kind === 'temperature'
              ? settings.tempUnit === 'c' ? '°C' : '°F'
              : settings.glucoseUnit === 'mgdl'
                ? 'mg/dL'
                : 'mmol/L';
  const lipidField = (k: keyof typeof chol, label: string) => (
    <div className="field">
      <label htmlFor={`r-${k}`}>{label}</label>
      <div className="input-unit">
        <input
          id={`r-${k}`}
          className="input"
          type="number"
          inputMode="decimal"
          step="any"
          min={0}
          value={chol[k]}
          onChange={(e) => setChol((c) => ({ ...c, [k]: e.target.value }))}
        />
        <span>{unit}</span>
      </div>
    </div>
  );
  const toggleSym = (s: string) => setSymptoms((l) => (l.includes(s) ? l.filter((x) => x !== s) : [...l, s]));

  return (
    <Modal
      title={`${t(existing ? 'vital.editReading' : 'vital.addReading')} · ${t(TITLE[kind])}`}
      onClose={onClose}
      footer={
        <>
          <button className="btn" type="button" onClick={onClose}>
            {t('common.cancel')}
          </button>
          {past && (
            <button className="btn" type="submit" form="reading-form" disabled={!valid} onClick={() => (another.current = true)}>
              {t('past.saveAnother')}
            </button>
          )}
          <button className="btn primary" type="submit" form="reading-form" disabled={!valid}>
            {t('common.save')}
          </button>
        </>
      }
    >
      <form id="reading-form" onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {kind === 'bloodPressure' ? (
          <div className="form-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0,1fr))' }}>
            <div className="field">
              <label htmlFor="r-sys">{t('vital.systolic')}</label>
              <div className="input-unit">
                <input id="r-sys" className="input big" type="number" inputMode="numeric" min={40} max={300} value={v1} onChange={(e) => setV1(e.target.value)} autoFocus required />
              </div>
            </div>
            <div className="field">
              <label htmlFor="r-dia">{t('vital.diastolic')}</label>
              <input id="r-dia" className="input big" type="number" inputMode="numeric" min={20} max={200} value={dia} onChange={(e) => setDia(e.target.value)} required />
            </div>
            <div className="field">
              <label htmlFor="r-pulse">
                {t('vital.pulse')} <span className="faint">({t('common.optional')})</span>
              </label>
              <input id="r-pulse" className="input big" type="number" inputMode="numeric" min={20} max={250} value={pulse} onChange={(e) => setPulse(e.target.value)} />
            </div>
            <span className="hint full faint">mmHg · bpm</span>
            {!existing && pulse && (
              <label className="check full">
                <input type="checkbox" checked={alsoHr} onChange={(e) => setAlsoHr(e.target.checked)} />
                {t('vital.alsoHeartRate')}
              </label>
            )}
            {!existing && pulse && (
              <label className="check full">
                <input type="checkbox" checked={alsoPulse} onChange={(e) => setAlsoPulse(e.target.checked)} />
                {t('pulse.alsoPulse')}
              </label>
            )}
          </div>
        ) : kind === 'cholesterol' ? (
          <div className="form-grid">
            {lipidField('total', t('lab.total'))}
            {lipidField('ldl', t('lab.ldl'))}
            {lipidField('hdl', t('lab.hdl'))}
            {lipidField('tg', t('lab.tg'))}
            <span className="hint full faint">{t('lab.anyField')}</span>
            <label className="check full">
              <input type="checkbox" checked={fasting} onChange={(e) => setFasting(e.target.checked)} />
              {t('lab.fasting')}
            </label>
          </div>
        ) : kind === 'mood' ? (
          <>
            <div className="field">
              <label>{t('mood.how')}</label>
              <div className="mood-picker" role="radiogroup">
                {MOOD_FACES.map((f, i) => (
                  <button
                    type="button"
                    key={i}
                    role="radio"
                    aria-checked={mood === i + 1}
                    aria-label={t(`mood.${i + 1}` as TKey)}
                    className={mood === i + 1 ? 'active' : ''}
                    onClick={() => setMood(mood === i + 1 ? 0 : i + 1)}
                  >
                    <span className="face">{f}</span>
                    <span className="lbl">{t(`mood.${i + 1}` as TKey)}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="field">
              <label>{t('mood.symptoms')}</label>
              <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                {[...SYMPTOMS, ...symptoms.filter((s) => !(SYMPTOMS as readonly string[]).includes(s))].map((s) => (
                  <button type="button" key={s} className={`chip ${symptoms.includes(s) ? 'on' : ''}`} aria-pressed={symptoms.includes(s)} onClick={() => toggleSym(s)}>
                    {symptomLabel(s, t)}
                  </button>
                ))}
              </div>
              <div className="row" style={{ gap: 6, marginTop: 6, flexWrap: 'nowrap' }}>
                <input
                  className="input"
                  style={{ flex: 1, minWidth: 0 }}
                  placeholder={t('mood.addSymptom')}
                  value={customSym}
                  maxLength={40}
                  onChange={(e) => setCustomSym(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && customSym.trim()) {
                      e.preventDefault();
                      toggleSym(customSym.trim());
                      setCustomSym('');
                    }
                  }}
                />
                <button
                  type="button"
                  className="btn"
                  disabled={!customSym.trim()}
                  onClick={() => {
                    toggleSym(customSym.trim());
                    setCustomSym('');
                  }}
                >
                  {t('common.add')}
                </button>
              </div>
            </div>
            {symptoms.length > 0 && (
              <div className="field">
                <label htmlFor="r-sev">
                  {t('mood.severity')} <span className="faint">({severity === '' ? t('common.optional') : `${severity}/10`})</span>
                </label>
                <input id="r-sev" type="range" min={0} max={10} step={1} value={severity === '' ? 0 : severity} onChange={(e) => setSeverity(e.target.value)} />
              </div>
            )}
          </>
        ) : (
          <div className="field">
            <label htmlFor="r-v">{t('common.value')}</label>
            <div className="input-unit">
              <input
                id="r-v"
                className="input big"
                type="number"
                inputMode="decimal"
                step={kind === 'heartRate' || kind === 'pulse' || kind === 'spo2' ? 1 : 0.1}
                min={0}
                max={kind === 'spo2' ? 100 : undefined}
                value={v1}
                onChange={(e) => setV1(e.target.value)}
                autoFocus
                required
              />
              <span>{unit}</span>
            </div>
          </div>
        )}
        {kind === 'weight' && <BmiPreview kg={n1 > 0 ? toKg(n1, settings.weightUnit) : null} heightCm={profile.heightCm ?? (Number(heightCm) > 0 ? Number(heightCm) : undefined)} age={profile.age} ethnicity={profile.ethnicity} />}
        {kind === 'weight' && !profile.heightCm && (
          <HeightInput unit={settings.heightUnit} value={heightCm} onChange={setHeightCm} />
        )}
        {kind === 'hba1c' && n1 > 0 && (
          <div className="bmi-preview">
            <span className="k">IFCC</span>
            <b>{round(a1cToIfcc(n1), 0)}</b>
            <span className="faint">mmol/mol</span>
          </div>
        )}
        {kind === 'temperature' && (
          <div className="field">
            <label htmlFor="r-tsite">{t('temp.site')}</label>
            <select id="r-tsite" className="input" value={tSite} onChange={(e) => setTSite(e.target.value as TempSite)}>
              {TEMP_SITES.map((s) => (
                <option key={s} value={s}>
                  {t(`temp.site.${s}` as TKey)}
                </option>
              ))}
            </select>
          </div>
        )}
        {kind === 'pulse' && (
          <div className="form-grid">
            <div className="field">
              <label htmlFor="r-site">{t('pulse.site')}</label>
              <select id="r-site" className="input" value={site} onChange={(e) => setSite(e.target.value as PulseSite)}>
                {PULSE_SITES.map((s) => (
                  <option key={s} value={s}>
                    {t(`pulse.site.${s}` as TKey)}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>
                {t('pulse.rhythm')} <span className="faint">({t('common.optional')})</span>
              </label>
              <div className="segmented">
                {(['regular', 'irregular'] as PulseRhythm[]).map((x) => (
                  <button type="button" key={x} className={rhythm === x ? 'active' : ''} onClick={() => setRhythm(rhythm === x ? '' : x)}>
                    {t(`pulse.rhythm.${x}` as TKey)}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
        {kind === 'bloodSugar' && (
          <div className="field">
            <label>{t('vital.context')}</label>
            <div className="segmented">
              {GLUCOSE_CONTEXTS.map((c) => (
                <button type="button" key={c} className={ctx === c ? 'active' : ''} onClick={() => setCtx(c)}>
                  {t(`bs.${c}` as TKey)}
                </button>
              ))}
            </div>
          </div>
        )}
        <DateTimeField value={when} onChange={setWhen} />
        <div className="field">
          <label htmlFor="r-note">
            {t('common.note')} <span className="faint">({t('common.optional')})</span>
          </label>
          <input id="r-note" className="input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
        </div>
      </form>
    </Modal>
  );
}

/** Live BMI shown under the weight field, calculated from the weight and the person's height. */
function BmiPreview({ kg, heightCm, age, ethnicity }: { kg: number | null; heightCm?: number; age: number; ethnicity: Parameters<typeof bmiScheme>[1] }) {
  const { t, fmtNum } = useI18n();
  if (!heightCm) return null;
  const bmi = kg ? bmiFrom(kg, heightCm) : null;
  return (
    <div className="bmi-preview" aria-live="polite">
      <span className="k">{t('vital.bmi')}</span>
      <b>{bmi ? fmtNum(bmi, 1) : '–'}</b>
      <span className="faint">kg/m²</span>
      {bmi && <LevelBadge c={classifyBMI(bmi, bmiScheme(age, ethnicity))} />}
      <span className="faint" style={{ marginInlineStart: 'auto' }}>{t('weight.bmiAuto')}</span>
    </div>
  );
}

export function HeightInput({ id = 'r-height', unit, value, onChange }: { id?: string; unit: 'cm' | 'ftin'; value: string; onChange: (cm: string) => void }) {
  const { t } = useI18n();
  const ftin = value ? cmToFtIn(Number(value)) : { ft: '', inch: '' };
  return (
    <div className="field">
      <label htmlFor={id}>
        {t('onboarding.height')} <span className="faint">({t('weight.heightForBmi')})</span>
      </label>
      {unit === 'cm' ? (
        <div className="input-unit">
          <input id={id} className="input" type="number" inputMode="decimal" min={40} max={250} value={value} onChange={(e) => onChange(e.target.value)} />
          <span>cm</span>
        </div>
      ) : (
        <div className="row" style={{ gap: 8 }}>
          <div className="input-unit">
            <input id={id} className="input" type="number" min={1} max={8} value={ftin.ft} onChange={(e) => onChange(String(round(ftInToCm(Number(e.target.value), Number(ftin.inch || 0)), 1)))} aria-label="ft" />
            <span>ft</span>
          </div>
          <div className="input-unit">
            <input className="input" type="number" min={0} max={11} value={ftin.inch} onChange={(e) => onChange(String(round(ftInToCm(Number(ftin.ft || 0), Number(e.target.value)), 1)))} aria-label="in" />
            <span>in</span>
          </div>
        </div>
      )}
    </div>
  );
}

/** Built-in symptoms are translated; custom ones are shown as typed. */
export function symptomLabel(s: string, t: (k: TKey) => string) {
  return (SYMPTOMS as readonly string[]).includes(s) ? t(`sym.${s}` as TKey) : s;
}
