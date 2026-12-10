import { LAB_BY_ID, QUAL_OPTIONS } from '../reference/labs';
import { useMemo, useRef, useState } from 'react';
import { useApp, useUser } from '../store/AppContext';
import type { DoseLog, GlucoseContext, NewReading, PulseRhythm, PulseSite, TempSite, VitalKind } from '../store/types';
import { slotsForDay } from '../store/medication';
import { useI18n, type TKey } from '../i18n';
import { addDays, downloadFile, startOfDay } from '../utils';
import { PageHead } from './VitalPages';
import { ReadingModal, GLUCOSE_CONTEXTS, PULSE_SITES, TEMP_SITES } from './ReadingModal';
import { MedicationModal } from './Medications';
import { toast } from './UI';
import { IconDownload, IconDrop, IconFlask, IconGauge, IconHeartPulse, IconInfo, IconSmile, IconTestTube, IconThermometer, IconWind, IconPill, IconPulse, IconScale, IconUpload } from './Icons';

type Tab = 'readings' | 'meds' | 'doses' | 'csv';

const CSV_TEMPLATE = `kind,taken_at_iso,local_time,value1,value2,value3,context,note
bloodPressure,2025-01-15T08:30,,128,82,72,,example: value1=systolic value2=diastolic value3=pulse
heartRate,2025-01-15T08:30,,72,,,,value1=bpm
pulse,2025-01-15T20:00,,70,regular,,wrist,value1=bpm; value2=regular|irregular; context=wrist|neck|oximeter|bpMonitor|watch|other
bloodSugar,2025-01-15T07:00,,96,,,fasting,value1=mg/dL; context=fasting|beforeMeal|afterMeal|random|bedtime
weight,2025-01-15T07:10,,74.5,,,,value1=kg
spo2,2025-01-15T07:15,,97,,,,value1=%
temperature,2025-01-15T07:20,,36.8,,,oral,value1=°C; context=oral|ear|forehead|armpit|other
cholesterol,2025-01-10T08:00,,190,115,52,140,value1=total value2=LDL value3=HDL context=triglycerides (all mg/dL)
hba1c,2025-01-10T08:00,,5.6,,,,value1=%
mood,2025-01-15T21:00,,4,3,,headache;fatigue,value1=mood 1-5; value2=severity 0-10; context=symptoms separated by ;
lab,2025-01-10T08:00,,2.1,0.4,4,tsh,value1=result in the test's default unit (or a word such as negative); value2/value3=range on the report; context=test id (see Lab tests)
`;

/** Parse a CSV line with quoted fields. */
function parseLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ',') {
      out.push(cur);
      cur = '';
    } else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

/** Parses the MedAnalytics readings CSV (same columns as the export). Returns readings and the number of rows skipped. */
export function parseReadingsCsv(text: string): { readings: NewReading[]; skipped: number } {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const readings: NewReading[] = [];
  let skipped = 0;
  for (const line of lines.slice(1)) {
    const [kind, iso, , a, b, c, ctx, note] = parseLine(line);
    const d = new Date(iso);
    const n1 = Number(a);
    if (kind === 'lab' && !isNaN(+d) && LAB_BY_ID[ctx]) {
      const test = LAB_BY_ID[ctx];
      const num = (x: string) => (x !== '' && Number.isFinite(Number(x)) ? Number(x) : undefined);
      if (test.qual ? QUAL_OPTIONS[test.qual].includes(a) : num(a) != null) {
        readings.push({
          kind: 'lab',
          test: test.id,
          value: test.qual ? undefined : num(a),
          qual: test.qual ? a : undefined,
          refLo: num(b),
          refHi: num(c),
          takenAt: d.toISOString(),
          note: note || undefined,
        });
        continue;
      }
    }
    if (isNaN(+d) || !(n1 > 0)) {
      skipped++;
      continue;
    }
    const takenAt = d.toISOString();
    const base = { takenAt, note: note || undefined };
    if (kind === 'weight') readings.push({ ...base, kind, kg: n1 });
    else if (kind === 'heartRate') readings.push({ ...base, kind, bpm: Math.round(n1) });
    else if (kind === 'pulse')
      readings.push({
        ...base,
        kind,
        bpm: Math.round(n1),
        site: (PULSE_SITES as string[]).includes(ctx) ? (ctx as PulseSite) : undefined,
        rhythm: b === 'regular' || b === 'irregular' ? (b as PulseRhythm) : undefined,
      });
    else if (kind === 'bloodPressure' && Number(b) > 0)
      readings.push({ ...base, kind, systolic: Math.round(n1), diastolic: Math.round(Number(b)), pulse: Number(c) > 0 ? Math.round(Number(c)) : undefined });
    else if (kind === 'spo2' && n1 <= 100) readings.push({ ...base, kind, percent: Math.round(n1) });
    else if (kind === 'temperature')
      readings.push({ ...base, kind, celsius: n1, site: (TEMP_SITES as string[]).includes(ctx) ? (ctx as TempSite) : undefined });
    else if (kind === 'hba1c') readings.push({ ...base, kind, percent: n1 });
    else if (kind === 'cholesterol') {
      const num = (x: string) => (Number(x) > 0 ? Number(x) : undefined);
      readings.push({ ...base, kind, total: n1, ldl: num(b), hdl: num(c), triglycerides: num(ctx) });
    } else if (kind === 'mood' && n1 >= 1 && n1 <= 5)
      readings.push({
        ...base,
        kind,
        mood: Math.round(n1),
        severity: b !== '' && !isNaN(Number(b)) ? Number(b) : undefined,
        symptoms: ctx ? ctx.split(';').map((x) => x.trim()).filter(Boolean) : [],
      });
    else if (kind === 'bloodSugar')
      readings.push({ ...base, kind, mgdl: n1, context: (GLUCOSE_CONTEXTS as string[]).includes(ctx) ? (ctx as GlucoseContext) : 'random' });
    else skipped++;
  }
  return { readings, skipped };
}

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function BulkDoses() {
  const { t } = useI18n();
  const user = useUser();
  const { addDoseLogs } = useApp();
  const meds = user.medications.filter((m) => m.regimens.some((r) => r.frequency !== 'PRN'));
  const [medId, setMedId] = useState(meds[0]?.id ?? '');
  const [from, setFrom] = useState(ymd(addDays(new Date(), -7)));
  const [to, setTo] = useState(ymd(addDays(new Date(), -1)));
  const [status, setStatus] = useState<'taken' | 'missed'>('taken');
  const [overwrite, setOverwrite] = useState(false);
  const med = meds.find((m) => m.id === medId);

  const slots = useMemo(() => {
    if (!med || !from || !to) return [];
    const out = [];
    const end = startOfDay(new Date(to + 'T00:00'));
    const now = new Date();
    for (let d = startOfDay(new Date(from + 'T00:00')); d <= end; d = addDays(d, 1)) {
      for (const s of slotsForDay(med, d, user.doseLogs)) if (s.time <= now && (overwrite || !s.log)) out.push(s);
    }
    return out;
  }, [med, from, to, overwrite, user.doseLogs]);

  if (!meds.length) return <p className="muted">{t('past.noScheduledMeds')}</p>;

  const apply = () => {
    const logs: Omit<DoseLog, 'id' | 'recordedAt'>[] = slots.map((s) => ({
      medicationId: s.medication.id,
      scheduledFor: s.time.toISOString(),
      status,
      takenAt: status === 'taken' ? s.time.toISOString() : undefined,
      dose: s.regimen.dose,
      unit: s.regimen.unit,
      note: t('past.bulkNote'),
    }));
    addDoseLogs(logs);
    toast(t('past.bulkDone', { n: logs.length }));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <p className="muted" style={{ margin: 0 }}>
        {t('past.dosesHint')}
      </p>
      <div className="form-grid">
        <div className="field full">
          <label htmlFor="b-med">{t('med.name')}</label>
          <select id="b-med" className="input" value={medId} onChange={(e) => setMedId(e.target.value)}>
            {meds.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="b-from">{t('past.from')}</label>
          <input id="b-from" className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="b-to">{t('past.to')}</label>
          <input id="b-to" className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <div className="field full">
          <label>{t('med.didYouTake')}</label>
          <div className="segmented">
            <button type="button" className={status === 'taken' ? 'active' : ''} onClick={() => setStatus('taken')}>
              {t('past.allTaken')}
            </button>
            <button type="button" className={status === 'missed' ? 'active' : ''} onClick={() => setStatus('missed')}>
              {t('past.allMissed')}
            </button>
          </div>
        </div>
        <label className="check full">
          <input type="checkbox" checked={overwrite} onChange={(e) => setOverwrite(e.target.checked)} />
          {t('past.overwrite')}
        </label>
      </div>
      <div className="row">
        <button className="btn primary" disabled={!slots.length} onClick={apply}>
          {t('past.recordN', { n: slots.length })}
        </button>
      </div>
    </div>
  );
}

function CsvImport() {
  const { t } = useI18n();
  const { addReadings } = useApp();
  const fileRef = useRef<HTMLInputElement>(null);
  const [result, setResult] = useState<string | null>(null);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <p className="muted" style={{ margin: 0 }}>
        {t('past.csvHint')}
      </p>
      <div className="row" style={{ gap: 8 }}>
        <button className="btn" onClick={() => downloadFile('medanalytics-readings-template.csv', CSV_TEMPLATE, 'text/csv')}>
          <IconDownload size={15} /> {t('past.template')}
        </button>
        <button className="btn primary" onClick={() => fileRef.current?.click()}>
          <IconUpload size={15} /> {t('past.importCsv')}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".csv,text/csv"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            const { readings, skipped } = parseReadingsCsv(await f.text());
            addReadings(readings);
            setResult(t('past.csvDone', { n: readings.length, s: skipped }));
          }}
        />
      </div>
      {result && <div className="notice">{result}</div>}
    </div>
  );
}

export function PastRecordsPage() {
  const { t } = useI18n();
  const [tab, setTab] = useState<Tab>('readings');
  const [reading, setReading] = useState<VitalKind | null>(null);
  const [addMed, setAddMed] = useState(false);
  const kinds: { k: VitalKind; icon: React.ReactNode; label: TKey }[] = [
    { k: 'bloodPressure', icon: <IconGauge size={16} />, label: 'vital.bloodPressure' },
    { k: 'heartRate', icon: <IconPulse size={16} />, label: 'vital.heartRate' },
    { k: 'pulse', icon: <IconHeartPulse size={16} />, label: 'vital.pulseRate' },
    { k: 'bloodSugar', icon: <IconDrop size={16} />, label: 'vital.bloodSugar' },
    { k: 'weight', icon: <IconScale size={16} />, label: 'vital.weight' },
    { k: 'spo2', icon: <IconWind size={16} />, label: 'vital.spo2' },
    { k: 'temperature', icon: <IconThermometer size={16} />, label: 'vital.temperature' },
    { k: 'cholesterol', icon: <IconFlask size={16} />, label: 'vital.cholesterol' },
    { k: 'hba1c', icon: <IconFlask size={16} />, label: 'vital.hba1c' },
    { k: 'mood', icon: <IconSmile size={16} />, label: 'vital.mood' },
    { k: 'lab', icon: <IconTestTube size={16} />, label: 'nav.labTests' },
  ];

  return (
    <>
      <PageHead title={t('past.title')} subtitle={t('past.subtitle')} />
      <div className="card">
        <div className="tabs" role="tablist">
          {(['readings', 'meds', 'doses', 'csv'] as Tab[]).map((k) => (
            <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)}>
              {t(`past.tab.${k}` as TKey)}
            </button>
          ))}
        </div>
        {tab === 'readings' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <p className="muted" style={{ margin: 0 }}>
              {t('past.readingsHint')}
            </p>
            <div className="row" style={{ gap: 8 }}>
              {kinds.map((x) => (
                <button key={x.k} className="btn" onClick={() => setReading(x.k)}>
                  {x.icon} {t(x.label)}
                </button>
              ))}
            </div>
          </div>
        )}
        {tab === 'meds' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <p className="muted" style={{ margin: 0 }}>
              {t('past.medsHint')}
            </p>
            <div className="row">
              <button className="btn primary" onClick={() => setAddMed(true)}>
                <IconPill size={16} /> {t('past.addMed')}
              </button>
            </div>
            <div className="notice">
              <IconInfo size={18} />
              {t('past.doseChangeHint')}
            </div>
          </div>
        )}
        {tab === 'doses' && <BulkDoses />}
        {tab === 'csv' && <CsvImport />}
      </div>
      {reading && <ReadingModal kind={reading} past onClose={() => setReading(null)} />}
      {addMed && <MedicationModal past onClose={() => setAddMed(false)} />}
    </>
  );
}
