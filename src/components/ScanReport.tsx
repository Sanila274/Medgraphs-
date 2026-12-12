import { useMemo, useRef, useState } from 'react';
import { useApp } from '../store/AppContext';
import { useI18n, type TKey } from '../i18n';
import { LAB_BY_ID, LAB_CATEGORIES, LAB_TESTS, labName, labUnits, toCanonical, type LabTest } from '../reference/labs';
import { implausible, OCR_LANG, parseReport, type ScanRow } from '../ocr/parse';
import { PdfPasswordError, readFiles, type ReadStage } from '../ocr/read';
import { UploadHowTo } from './UploadHowTo';
import { fromLocalInput, toLocalInput } from '../utils';
import { DateTimeField, Modal, toast } from './UI';
import { entriesToReadings, LabValueInput, type LabEntry } from './LabTests';
import { IconAlert, IconCamera, IconInfo, IconPlus, IconTrash, IconUpload } from './Icons';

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

type Step = 'pick' | 'reading' | 'review';

const isImage = (f: File) => f.type.startsWith('image/');

export function ScanReportModal({ onClose }: { onClose: () => void }) {
  const { t, lang } = useI18n();
  const { addReadings } = useApp();
  const [step, setStep] = useState<Step>('pick');
  const [langs, setLangs] = useState<string[]>(() => [...new Set(['eng', OCR_LANG[lang.code] ?? 'eng'])]);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState<ReadStage>('loading');
  const [exact, setExact] = useState(false);
  const [lowRes, setLowRes] = useState(false);
  const [pasting, setPasting] = useState(false);
  const [pasted, setPasted] = useState('');
  const [text, setText] = useState('');
  const [rows, setRows] = useState<ScanRow[]>([]);
  const [when, setWhen] = useState(toLocalInput(new Date()));
  const [dateFound, setDateFound] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<string[]>([]);
  const camRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const toggleLang = (c: string) => setLangs((l) => (l.includes(c) ? (l.length > 1 ? l.filter((x) => x !== c) : l) : [...l, c]));

  const showResult = (all: string, isExact: boolean) => {
    setText(all);
    setExact(isExact);
    const res = parseReport(all);
    setRows(res.rows);
    setDateFound(false);
    if (res.date) {
      setWhen(toLocalInput(res.date));
      setDateFound(true);
    }
    setStep('review');
  };

  const run = async (files: FileList | null) => {
    if (!files?.length) return;
    const list = [...files];
    setError('');
    setStep('reading');
    setProgress(0);
    setStatus('loading');
    setPreview(list.filter(isImage).map((f) => URL.createObjectURL(f)));
    try {
      const res = await readFiles(list, langs, (st, p) => {
        setStatus(st);
        setProgress(p);
      });
      setLowRes(res.lowRes);
      showResult(res.text, res.exact && !res.ocr);
    } catch (e) {
      console.error(e);
      setError(e instanceof PdfPasswordError ? t('scan.pdfPassword') : t('scan.failed'));
      setStep('pick');
    }
  };

  const readPasted = () => {
    if (!pasted.trim()) return;
    setError('');
    setPreview([]);
    setLowRes(false);
    showResult(pasted, true);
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
      title={`${t('scan.title')} · ${t('scan.beta')}`}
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
          <div className="notice tip" role="note">
            <IconInfo size={18} />
            <div>
              <b>{t('scan.pdfBestTitle')}</b>
              <div>{t('scan.pdfBest')}</div>
            </div>
          </div>
          <p style={{ margin: 0 }}>{t('scan.intro')}</p>
          <UploadHowTo />
          <div className="notice warn" role="note">
            <IconAlert size={18} />
            <div>{t('scan.betaNote')}</div>
          </div>
          <div className="notice" role="note">
            <IconAlert size={18} />
            <div>{t('scan.privacy')}</div>
          </div>
          <div className="row">
            <button className="btn primary" type="button" onClick={() => fileRef.current?.click()}>
              <IconUpload size={16} /> {t('scan.chooseImage')}
            </button>
            <button className="btn" type="button" onClick={() => camRef.current?.click()}>
              <IconCamera size={16} /> {t('scan.takePhoto')}
            </button>
            <button className="btn" type="button" aria-expanded={pasting} onClick={() => setPasting((v) => !v)}>
              <IconPlus size={16} /> {t('scan.paste')}
            </button>
            <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => run(e.target.files)} />
            <input ref={fileRef} type="file" accept="image/*,application/pdf,.pdf,text/plain,.txt" multiple hidden onChange={(e) => run(e.target.files)} />
          </div>
          {pasting && (
            <div className="paste-box">
              <label htmlFor="scan-paste">{t('scan.pasteHint')}</label>
              <textarea id="scan-paste" className="input" value={pasted} placeholder={t('scan.pastePlaceholder')} onChange={(e) => setPasted(e.target.value)} />
              <div>
                <button className="btn primary sm" type="button" disabled={!pasted.trim()} onClick={readPasted}>
                  {t('scan.readText')}
                </button>
              </div>
            </div>
          )}
          {error && <div className="notice warn">{error}</div>}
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
          <ul className="faint" style={{ margin: 0, paddingInlineStart: 18 }}>
            <li>{t('scan.tip1')}</li>
            <li>{t('scan.tip2')}</li>
            <li>{t('scan.tip3')}</li>
          </ul>
        </div>
      )}

      {step === 'reading' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'center', padding: '10px 0' }}>
          {preview[0] && <img src={preview[0]} alt="" style={{ maxHeight: 180, maxWidth: '100%', borderRadius: 8, opacity: 0.8 }} />}
          <b>{status === 'pdf' ? t('scan.readingPdf') : status === 'reading' ? t('scan.reading') : t('scan.loading')}</b>
          <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
            <span style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
          <span className="faint">{t('scan.readingHint')}</span>
        </div>
      )}

      {step === 'review' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {exact && (
            <div className="notice" role="note">
              <IconAlert size={18} />
              <div>{t('scan.fromText')}</div>
            </div>
          )}
          {lowRes && (
            <div className="notice warn" role="note">
              <IconAlert size={18} />
              <div>{t('scan.lowRes')}</div>
            </div>
          )}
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
        {test && numeric && row.corrected && row.suggest != null && row.suggest !== row.value && (
          <span className="scan-warn">
            {t('scan.corrected', { read: String(row.suggest), v: String(row.value) })}{' '}
            <button type="button" className="btn sm" onClick={() => onChange({ value: row.suggest, corrected: false, suggest: undefined })}>
              {t('scan.useValue', { v: String(row.suggest) })}
            </button>
          </span>
        )}
        {test && numeric && !row.corrected && row.suggest != null && row.suggest !== row.value && (
          <span className="scan-warn">
            {t('scan.suggest', { v: String(row.suggest) })}{' '}
            <button type="button" className="btn sm" onClick={() => onChange({ value: row.suggest })}>
              {t('scan.useValue', { v: String(row.suggest) })}
            </button>
          </span>
        )}
        {row.fixed && <span className="scan-warn">{t('scan.fixedRange')}</span>}
        {test && numeric && implausible(row) && <span className="scan-warn">{t('scan.implausible')}</span>}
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
