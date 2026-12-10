import { useMemo, useRef, useState } from 'react';
import { useApp } from '../store/AppContext';
import { useI18n, type TKey } from '../i18n';
import { LAB_BY_ID, LAB_CATEGORIES, LAB_TESTS, labName, labUnits, toCanonical, type LabTest } from '../reference/labs';
import { OCR_LANG, parseReport, type ScanRow } from '../ocr/parse';
import { fromLocalInput, toLocalInput } from '../utils';
import { DateTimeField, Modal, toast } from './UI';
import { entriesToReadings, LabValueInput, type LabEntry } from './LabTests';
import { IconAlert, IconCamera, IconPlus, IconTrash, IconUpload } from './Icons';

const OCR_LANGS: { code: string; label: string }[] = [
  { code: 'eng', label: 'English' },
  { code: 'spa', label: 'Español' },
  { code: 'fra', label: 'Français' },
  { code: 'deu', label: 'Deutsch' },
  { code: 'ita', label: 'Italiano' },
  { code: 'por', label: 'Português' },
  { code: 'chi_sim', label: '中文' },
  { code: 'jpn', label: '日本語' },
  { code: 'hin', label: 'हिन्दी' },
  { code: 'ara', label: 'العربية' },
];

/** Shrinks big phone photos and makes them grey, which reads faster and often better. */
async function prepareImage(file: File): Promise<HTMLCanvasElement | File> {
  try {
    const bmp = await createImageBitmap(file);
    const max = 2400;
    const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * s);
    c.height = Math.round(bmp.height * s);
    const g = c.getContext('2d');
    if (!g) return file;
    g.filter = 'grayscale(1) contrast(1.15)';
    g.drawImage(bmp, 0, 0, c.width, c.height);
    return c;
  } catch {
    return file;
  }
}

type Step = 'pick' | 'reading' | 'review';

export function ScanReportModal({ onClose }: { onClose: () => void }) {
  const { t, lang } = useI18n();
  const { addReadings } = useApp();
  const [step, setStep] = useState<Step>('pick');
  const [langs, setLangs] = useState<string[]>(() => [...new Set(['eng', OCR_LANG[lang.code] ?? 'eng'])]);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState('');
  const [text, setText] = useState('');
  const [rows, setRows] = useState<ScanRow[]>([]);
  const [when, setWhen] = useState(toLocalInput(new Date()));
  const [dateFound, setDateFound] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<string[]>([]);
  const camRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const toggleLang = (c: string) => setLangs((l) => (l.includes(c) ? (l.length > 1 ? l.filter((x) => x !== c) : l) : [...l, c]));

  const run = async (files: FileList | null) => {
    if (!files?.length) return;
    setError('');
    setStep('reading');
    setProgress(0);
    setPreview([...files].map((f) => URL.createObjectURL(f)));
    try {
      const { createWorker } = await import('tesseract.js');
      const base = new URL(`${import.meta.env.BASE_URL}ocr/`, window.location.href).href;
      let page = 0;
      const worker = await createWorker(langs, 1, {
        workerPath: `${base}worker.min.js`,
        corePath: base,
        langPath: `${base}lang`,
        logger: (m) => {
          setStatus(m.status);
          if (m.status === 'recognizing text') setProgress((page + m.progress) / files.length);
        },
      });
      await worker.setParameters({ tessedit_pageseg_mode: '6' as never, preserve_interword_spaces: '1' });
      let all = '';
      for (const f of [...files]) {
        const img = await prepareImage(f);
        const { data } = await worker.recognize(img);
        all += data.text + '\n';
        page++;
      }
      await worker.terminate();
      setText(all);
      const res = parseReport(all);
      setRows(res.rows);
      if (res.date) {
        setWhen(toLocalInput(res.date));
        setDateFound(true);
      }
      setStep('review');
    } catch (e) {
      console.error(e);
      setError(t('scan.failed'));
      setStep('pick');
    }
  };

  const update = (key: string, patch: Partial<ScanRow>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const chosen = rows.filter((r) => r.include && LAB_BY_ID[r.testId] && (r.value != null || r.qual));

  const save = () => {
    const entries: LabEntry[] = chosen.map((r) => {
      const test = LAB_BY_ID[r.testId];
      const numeric = !test.qual && !test.titer;
      const c = (v?: number) => (v != null && numeric ? toCanonical(test, v, r.unit) : undefined);
      return {
        testId: test.id,
        value: test.qual ? undefined : test.titer ? r.value : c(r.value),
        qual: test.qual ? r.qual : undefined,
        unit: numeric ? r.unit : undefined,
        refLo: c(r.lo),
        refHi: c(r.hi),
      };
    });
    addReadings(entriesToReadings(entries, fromLocalInput(when), 'scan'));
    toast(t('scan.saved', { n: entries.length }));
    onClose();
  };

  const addRow = () =>
    setRows((rs) => [...rs, { key: `m${Date.now()}`, testId: '', unit: '', raw: '', unitGuessed: false, include: true }]);

  return (
    <Modal
      title={t('scan.title')}
      onClose={onClose}
      wide
      footer={
        step === 'review' ? (
          <>
            <button className="btn" type="button" onClick={() => setStep('pick')}>
              {t('scan.again')}
            </button>
            <button className="btn primary" type="button" disabled={!chosen.length} onClick={save}>
              {t('scan.saveN', { n: chosen.length })}
            </button>
          </>
        ) : (
          <button className="btn" type="button" onClick={onClose}>
            {t('common.cancel')}
          </button>
        )
      }
    >
      {step === 'pick' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ margin: 0 }}>{t('scan.intro')}</p>
          <div className="notice" role="note">
            <IconAlert size={18} />
            <div>{t('scan.privacy')}</div>
          </div>
          <div className="field">
            <label>{t('scan.languages')}</label>
            <div className="chips">
              {OCR_LANGS.map((l) => (
                <button key={l.code} type="button" className={`chip${langs.includes(l.code) ? ' on' : ''}`} aria-pressed={langs.includes(l.code)} onClick={() => toggleLang(l.code)}>
                  {l.label}
                </button>
              ))}
            </div>
            <span className="hint">{t('scan.languagesHint')}</span>
          </div>
          <div className="row">
            <button className="btn primary" type="button" onClick={() => camRef.current?.click()}>
              <IconCamera size={16} /> {t('scan.takePhoto')}
            </button>
            <button className="btn" type="button" onClick={() => fileRef.current?.click()}>
              <IconUpload size={16} /> {t('scan.chooseImage')}
            </button>
            <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => run(e.target.files)} />
            <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => run(e.target.files)} />
          </div>
          <ul className="faint" style={{ margin: 0, paddingInlineStart: 18 }}>
            <li>{t('scan.tip1')}</li>
            <li>{t('scan.tip2')}</li>
            <li>{t('scan.tip3')}</li>
          </ul>
          {error && <div className="notice warn">{error}</div>}
        </div>
      )}

      {step === 'reading' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'center', padding: '10px 0' }}>
          {preview[0] && <img src={preview[0]} alt="" style={{ maxHeight: 180, maxWidth: '100%', borderRadius: 8, opacity: 0.8 }} />}
          <b>{status === 'recognizing text' ? t('scan.reading') : t('scan.loading')}</b>
          <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
            <span style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
          <span className="faint">{t('scan.readingHint')}</span>
        </div>
      )}

      {step === 'review' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="notice warn" role="note">
            <IconAlert size={18} />
            <div>{t('scan.check')}</div>
          </div>
          <DateTimeField label={dateFound ? t('scan.dateFound') : t('scan.date')} value={when} onChange={setWhen} />
          {rows.length === 0 && <p className="faint">{t('scan.nothing')}</p>}
          <div className="scan-rows">
            {rows.map((r) => (
              <ScanRowEditor key={r.key} row={r} onChange={(p) => update(r.key, p)} onRemove={() => setRows((rs) => rs.filter((x) => x.key !== r.key))} />
            ))}
          </div>
          <div>
            <button className="btn sm" type="button" onClick={addRow}>
              <IconPlus size={15} /> {t('scan.addRow')}
            </button>
          </div>
          <details>
            <summary className="faint">{t('scan.showText')}</summary>
            <pre className="scan-text">{text}</pre>
          </details>
        </div>
      )}
    </Modal>
  );
}

function ScanRowEditor({ row, onChange, onRemove }: { row: ScanRow; onChange: (p: Partial<ScanRow>) => void; onRemove: () => void }) {
  const { t, lang } = useI18n();
  const test = LAB_BY_ID[row.testId] as LabTest | undefined;
  const numeric = !!test && !test.qual && !test.titer;
  const grouped = useMemo(() => LAB_CATEGORIES.map((c) => [c, LAB_TESTS.filter((x) => x.cat === c)] as const), []);
  const val = test?.qual ? (row.qual ?? '') : row.value != null ? String(row.value) : '';
  const setVal = (v: string) => (test?.qual ? onChange({ qual: v || undefined }) : onChange({ value: v === '' ? undefined : Number(v) }));
  return (
    <div className={`scan-row${row.include ? '' : ' off'}`}>
      <input type="checkbox" checked={row.include} onChange={(e) => onChange({ include: e.target.checked })} aria-label={t('scan.include')} />
      <div className="scan-row-main">
        <select
          className="input"
          aria-label={t('labs.test')}
          value={row.testId}
          onChange={(e) => {
            const nt = LAB_BY_ID[e.target.value];
            onChange({ testId: e.target.value, unit: nt ? labUnits(nt)[0] : '', qual: undefined, unitGuessed: false });
          }}
        >
          {!row.testId && <option value="">{t('labs.choose')}</option>}
          {grouped.map(([c, list]) => (
            <optgroup key={c} label={t(`labs.cat.${c}` as TKey)}>
              {list.map((x) => (
                <option key={x.id} value={x.id}>
                  {labName(x, lang.code)}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        {test && (
          <div className="scan-row-vals">
            <LabValueInput test={test} value={val} onChange={setVal} />
            {numeric && (
              <select className="input" aria-label={t('labs.unit')} value={row.unit} onChange={(e) => onChange({ unit: e.target.value, unitGuessed: false })}>
                {labUnits(test).map((u) => (
                  <option key={u} value={u}>
                    {u || '–'}
                  </option>
                ))}
              </select>
            )}
            {numeric && !test.route && (
              <span className="scan-range">
                <input className="input" type="number" step="any" placeholder={t('labs.rangeLow')} aria-label={t('labs.rangeLow')} value={row.lo ?? ''} onChange={(e) => onChange({ lo: e.target.value === '' ? undefined : Number(e.target.value) })} />
                –
                <input className="input" type="number" step="any" placeholder={t('labs.rangeHigh')} aria-label={t('labs.rangeHigh')} value={row.hi ?? ''} onChange={(e) => onChange({ hi: e.target.value === '' ? undefined : Number(e.target.value) })} />
              </span>
            )}
          </div>
        )}
        {test && numeric && row.suggest != null && row.suggest !== row.value && (
          <span className="scan-warn">
            {t('scan.suggest', { v: String(row.suggest) })}{' '}
            <button type="button" className="btn sm" onClick={() => onChange({ value: row.suggest })}>
              {t('scan.useValue', { v: String(row.suggest) })}
            </button>
          </span>
        )}
        {row.fixed && <span className="scan-warn">{t('scan.fixedRange')}</span>}
        {row.raw && (
          <span className="faint scan-raw">
            “{row.raw}”{row.unitGuessed && numeric ? ` · ${t('scan.unitGuessed')}` : ''}
          </span>
        )}
      </div>
      <button className="btn ghost icon danger" type="button" onClick={onRemove} aria-label={t('common.delete')}>
        <IconTrash size={16} />
      </button>
    </div>
  );
}
