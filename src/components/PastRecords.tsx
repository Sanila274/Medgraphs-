import { LAB_BY_ID, LAB_TESTS, QUAL_OPTIONS, norm } from '../reference/labs';
import { migrateReading } from '../store/migrate';
import { LabEntryModal } from './LabTests';
import { useMemo, useRef, useState } from 'react';
import { useApp, useUser } from '../store/AppContext';
import type { DoseLog, GlucoseContext, HealthNote, NewReading, NoteType, PulseRhythm, PulseSite, Reading, TempSite, VitalKind } from '../store/types';
import { slotsForDay } from '../store/medication';
import { useI18n, type TKey } from '../i18n';
import { addDays, downloadFile, startOfDay } from '../utils';
import { PageHead } from './VitalPages';
import { ReadingModal, GLUCOSE_CONTEXTS, PULSE_SITES, TEMP_SITES } from './ReadingModal';
import { MedicationModal } from './Medications';
import { Modal, toast } from './UI';
import { IconDownload, IconEdit, IconHeartPulse, IconInfo, IconNote, IconPill, IconPlus, IconTestTube, IconTrash, IconUpload } from './Icons';

type Tab = 'notes' | 'doses' | 'csv';

const CSV_TEMPLATE = `kind,taken_at_iso,local_time,value1,value2,value3,context,note
bloodPressure,2025-01-15T08:30,,128,82,72,,example: value1=systolic value2=diastolic value3=pulse
heartRate,2025-01-15T08:30,,72,,,,value1=bpm
pulse,2025-01-15T20:00,,70,regular,,wrist,value1=bpm; value2=regular|irregular; context=wrist|neck|oximeter|bpMonitor|watch|other
bloodSugar,2025-01-15T07:00,,96,,,fasting,value1=mg/dL; context=fasting|beforeMeal|afterMeal|random|bedtime
weight,2025-01-15T07:10,,74.5,,,,value1=kg
spo2,2025-01-15T07:15,,97,,,,value1=%
temperature,2025-01-15T07:20,,36.8,,,oral,value1=°C; context=oral|ear|forehead|armpit|other
mood,2025-01-15T21:00,,4,3,,headache;fatigue,value1=mood 1-5; value2=severity 0-10; context=symptoms separated by ;
lab,2025-01-10T08:00,,5.6,,,hba1c,value1=HbA1c %
lab,2025-01-10T08:00,,115,,,ldl,value1=LDL cholesterol mg/dL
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
    // Files from older versions: cholesterol and HbA1c rows become lab results.
    else if (kind === 'hba1c') readings.push(...stripIds(migrateReading({ ...base, id: '', kind, percent: n1 })));
    else if (kind === 'cholesterol') {
      const num = (x: string) => (Number(x) > 0 ? Number(x) : undefined);
      readings.push(...stripIds(migrateReading({ ...base, id: '', kind, total: n1, ldl: num(b), hdl: num(c), triglycerides: num(ctx) })));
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

const stripIds = (rs: Reading[]): NewReading[] => rs.map(({ id: _id, ...r }) => r as NewReading);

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

// ---------------------------------------------------------------------------
// Notes: past tests, medicines and illnesses written down as free text
// ---------------------------------------------------------------------------

const NOTE_TYPES: NoteType[] = ['test', 'medicine', 'medical', 'other'];

/** Sections a note of each type can also be saved to. */
type Target = VitalKind | 'medications';
const TARGETS: Record<NoteType, Target[]> = {
  test: ['lab', 'bloodPressure', 'bloodSugar', 'heartRate', 'pulse', 'weight', 'spo2', 'temperature'],
  medicine: ['medications'],
  medical: ['mood'],
  other: [],
};
const TARGET_LABEL: Record<Target, TKey> = {
  lab: 'nav.labTests',
  bloodPressure: 'nav.bloodPressure',
  bloodSugar: 'nav.bloodSugar',
  heartRate: 'nav.heartRate',
  pulse: 'nav.pulse',
  weight: 'nav.weightBmi',
  spo2: 'nav.spo2',
  temperature: 'nav.temperature',
  mood: 'nav.mood',
  medications: 'nav.medications',
  activity: 'nav.lifestyle',
  meal: 'nav.lifestyle',
  sleep: 'nav.lifestyle',
};
const TARGET_PAGE: Record<Target, string> = {
  lab: 'labTests',
  bloodPressure: 'bloodPressure',
  bloodSugar: 'bloodSugar',
  heartRate: 'heartRate',
  pulse: 'pulse',
  weight: 'weight',
  spo2: 'spo2',
  temperature: 'temperature',
  mood: 'mood',
  medications: 'medications',
  activity: 'lifestyle',
  meal: 'lifestyle',
  sleep: 'lifestyle',
};
const NOTE_ICON: Record<NoteType, React.ReactNode> = {
  test: <IconTestTube size={16} />,
  medicine: <IconPill size={16} />,
  medical: <IconHeartPulse size={16} />,
  other: <IconNote size={16} />,
};

/** A lab test whose name or abbreviation is exactly the note's title. */
function testFromTitle(title: string): string | undefined {
  const s = norm(title);
  if (!s) return undefined;
  return LAB_TESTS.find((x) => [...Object.values(x.names), ...x.aliases].some((n) => norm(n) === s))?.id;
}

/** The first number in a note ("6.4% at City Lab" → "6.4"), to start the result with. */
const firstNumber = (text?: string) => text?.match(/\d+(?:[.,]\d+)?/)?.[0].replace(',', '.');

/** Noon on the note's date, so it falls on the same day in any time zone. */
const noteWhen = (date: string) => new Date(date.slice(0, 10) + 'T12:00').toISOString();

function NoteForm({ existing, onSaved, onCancel }: { existing?: HealthNote; onSaved: (n: HealthNote, isNew: boolean) => void; onCancel?: () => void }) {
  const { t } = useI18n();
  const { addNote, updateNote } = useApp();
  const [type, setType] = useState<NoteType>(existing?.type ?? 'test');
  const [date, setDate] = useState(existing ? existing.date.slice(0, 10) : ymd(new Date()));
  const [title, setTitle] = useState(existing?.title ?? '');
  const [text, setText] = useState(existing?.text ?? '');
  const valid = title.trim() !== '' && date !== '';

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    const fields = { type, date: date + 'T12:00:00', title: title.trim(), text: text.trim() || undefined };
    if (existing) {
      const n = { ...existing, ...fields };
      updateNote(n);
      onSaved(n, false);
    } else {
      const id = addNote(fields);
      onSaved({ ...fields, id, createdAt: new Date().toISOString() }, true);
      setTitle('');
      setText('');
    }
  };

  return (
    <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="field">
        <label>{t('notes.type')}</label>
        <div className="segmented wrap">
          {NOTE_TYPES.map((x) => (
            <button type="button" key={x} className={type === x ? 'active' : ''} onClick={() => setType(x)} aria-pressed={type === x}>
              {NOTE_ICON[x]} {t(`notes.type.${x}` as TKey)}
            </button>
          ))}
        </div>
      </div>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="n-date">{t('notes.date')}</label>
          <input id="n-date" className="input" type="date" value={date} max={ymd(new Date())} onChange={(e) => setDate(e.target.value)} required />
        </div>
        <div className="field">
          <label htmlFor="n-title">{t('notes.title')}</label>
          <input id="n-title" className="input" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder={t(`notes.ph.${type}` as TKey)} required />
        </div>
        <div className="field full">
          <label htmlFor="n-text">
            {t('notes.details')} <span className="faint">({t('common.optional')})</span>
          </label>
          <textarea id="n-text" className="input" rows={3} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} placeholder={t(`notes.phText.${type}` as TKey)} />
        </div>
      </div>
      <div className="row">
        <button className="btn primary" type="submit" disabled={!valid}>
          {existing ? t('common.save') : t('notes.save')}
        </button>
        {onCancel && (
          <button className="btn" type="button" onClick={onCancel}>
            {t('common.cancel')}
          </button>
        )}
      </div>
    </form>
  );
}

/** "Also save this in its own section?" */
function AskSection({ note, onClose, onPick }: { note: HealthNote; onClose: () => void; onPick: (t: Target) => void }) {
  const { t } = useI18n();
  const targets = TARGETS[note.type];
  const [target, setTarget] = useState<Target>(targets[0]);
  return (
    <Modal
      title={t('notes.askTitle')}
      onClose={onClose}
      footer={
        <>
          <button className="btn" type="button" onClick={onClose}>
            {t('notes.askNo')}
          </button>
          <button className="btn primary" type="button" onClick={() => onPick(target)}>
            {t('notes.askYes', { section: t(TARGET_LABEL[target]) })}
          </button>
        </>
      }
    >
      <p style={{ marginTop: 0 }}>{t('notes.askBody', { title: note.title })}</p>
      {targets.length > 1 && (
        <div className="field">
          <label htmlFor="n-target">{t('notes.whichSection')}</label>
          <select id="n-target" className="input" value={target} onChange={(e) => setTarget(e.target.value as Target)}>
            {targets.map((x) => (
              <option key={x} value={x}>
                {t(TARGET_LABEL[x])}
              </option>
            ))}
          </select>
        </div>
      )}
      <p className="faint" style={{ marginBottom: 0 }}>
        {t('notes.askHint')}
      </p>
    </Modal>
  );
}

function NotesTab() {
  const { t, fmtDate } = useI18n();
  const user = useUser();
  const { deleteNote, updateNote } = useApp();
  const [asking, setAsking] = useState<HealthNote | null>(null);
  const [saving, setSaving] = useState<{ note: HealthNote; target: Target } | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [filter, setFilter] = useState<NoteType | 'all'>('all');
  const notes = [...(user.notes ?? [])].sort((a, b) => +new Date(b.date) - +new Date(a.date)).filter((n) => filter === 'all' || n.type === filter);

  const markSaved = (note: HealthNote, target: Target) => {
    const latest = (user.notes ?? []).find((x) => x.id === note.id) ?? note;
    const page = TARGET_PAGE[target];
    if (!latest.savedTo?.includes(page)) updateNote({ ...latest, savedTo: [...(latest.savedTo ?? []), page] });
  };

  const close = () => setSaving(null);
  const s = saving;
  const detail = s ? [s.note.title, s.note.text].filter(Boolean).join(' · ').slice(0, 200) : '';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <p className="muted" style={{ margin: 0 }}>
        {t('notes.hint')}
      </p>
      <NoteForm onSaved={(n, isNew) => isNew && TARGETS[n.type].length > 0 && setAsking(n)} />

      <div>
        <div className="card-head" style={{ marginBottom: 8 }}>
          <h3>{t('notes.yours')}</h3>
          <select className="input" style={{ width: 'auto', padding: '6px 10px' }} aria-label={t('notes.type')} value={filter} onChange={(e) => setFilter(e.target.value as NoteType | 'all')}>
            <option value="all">{t('notes.all')}</option>
            {NOTE_TYPES.map((x) => (
              <option key={x} value={x}>
                {t(`notes.type.${x}` as TKey)}
              </option>
            ))}
          </select>
        </div>
        {notes.length === 0 ? (
          <p className="faint">{t('notes.none')}</p>
        ) : (
          <ul className="note-list">
            {notes.map((n) =>
              editing === n.id ? (
                <li key={n.id} className="note-item">
                  <NoteForm existing={n} onSaved={() => setEditing(null)} onCancel={() => setEditing(null)} />
                </li>
              ) : (
                <li key={n.id} className="note-item">
                  <span className="note-icon">{NOTE_ICON[n.type]}</span>
                  <div className="note-body">
                    <div className="note-head">
                      <b>{n.title}</b>
                      <span className="faint nowrap">{fmtDate(n.date, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                      <span className="pill">{t(`notes.type.${n.type}` as TKey)}</span>
                    </div>
                    {n.text && <p className="note-text">{n.text}</p>}
                    <div className="row" style={{ gap: 6 }}>
                      {(n.savedTo ?? []).map((pg) => (
                        <a key={pg} className="pill ok" href={`#/${pg}`}>
                          ✓ {t('notes.savedIn', { section: t(TARGET_LABEL[(Object.keys(TARGET_PAGE) as Target[]).find((k) => TARGET_PAGE[k] === pg) ?? 'lab']) })}
                        </a>
                      ))}
                      {TARGETS[n.type].length > 0 && (
                        <button className="btn sm ghost" onClick={() => setAsking(n)}>
                          <IconPlus size={14} /> {t('notes.addToSection')}
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="actions">
                    <button className="btn ghost icon" onClick={() => setEditing(n.id)} aria-label={t('common.edit')}>
                      <IconEdit size={16} />
                    </button>
                    <button className="btn ghost icon danger" onClick={() => confirm(t('common.confirmDelete')) && deleteNote(n.id)} aria-label={t('common.delete')}>
                      <IconTrash size={16} />
                    </button>
                  </div>
                </li>
              ),
            )}
          </ul>
        )}
      </div>

      {asking && (
        <AskSection
          note={asking}
          onClose={() => setAsking(null)}
          onPick={(target) => {
            setSaving({ note: asking, target });
            setAsking(null);
          }}
        />
      )}
      {s && s.target === 'medications' && (
        <MedicationModal past defaultName={s.note.title} defaultStart={noteWhen(s.note.date)} defaultNotes={s.note.text} onClose={close} onSaved={() => markSaved(s.note, s.target)} />
      )}
      {s && s.target === 'lab' && (
        <LabEntryModal
          testId={testFromTitle(s.note.title)}
          defaultValue={testFromTitle(s.note.title) && !LAB_BY_ID[testFromTitle(s.note.title)!].qual ? firstNumber(s.note.text) : undefined}
          past
          defaultWhen={noteWhen(s.note.date)}
          defaultNote={detail}
          onClose={close}
          onSaved={() => markSaved(s.note, s.target)}
        />
      )}
      {s && s.target !== 'medications' && s.target !== 'lab' && (
        <ReadingModal kind={s.target} past defaultWhen={noteWhen(s.note.date)} defaultNote={detail} onClose={close} onSaved={() => markSaved(s.note, s.target)} />
      )}
    </div>
  );
}

export function PastRecordsPage() {
  const { t } = useI18n();
  const [tab, setTab] = useState<Tab>('notes');

  return (
    <>
      <PageHead title={t('past.title')} subtitle={t('past.subtitle')} />
      <div className="notice">
        <IconInfo size={18} />
        <div>{t('past.everySection')}</div>
      </div>
      <div className="card">
        <div className="tabs" role="tablist">
          {(['notes', 'doses', 'csv'] as Tab[]).map((k) => (
            <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)}>
              {t(`past.tab.${k}` as TKey)}
            </button>
          ))}
        </div>
        {tab === 'notes' && <NotesTab />}
        {tab === 'doses' && <BulkDoses />}
        {tab === 'csv' && <CsvImport />}
      </div>
    </>
  );
}
