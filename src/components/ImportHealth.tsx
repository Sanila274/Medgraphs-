import { useRef, useState } from 'react';
import { useApp, useUser } from '../store/AppContext';
import type { NewReading } from '../store/types';
import { importHealthFiles, withoutDuplicates, type HrMode, type ImportResult } from '../import/health';
import { useI18n, type TKey } from '../i18n';
import { PageHead } from './VitalPages';
import { Segmented, toast } from './UI';
import { IconWatch } from './IconsMore';
import { IconUpload } from './Icons';

type App = 'apple' | 'samsung' | 'google';
type Kind = 'weight' | 'bloodPressure' | 'heartRate' | 'bloodSugar' | 'spo2' | 'temperature' | 'steps' | 'exercise' | 'sleep';
const KINDS: Kind[] = ['bloodPressure', 'heartRate', 'weight', 'bloodSugar', 'spo2', 'temperature', 'steps', 'exercise', 'sleep'];
const KIND_LABEL: Record<Kind, TKey> = {
  weight: 'vital.weight',
  bloodPressure: 'vital.bloodPressure',
  heartRate: 'vital.heartRate',
  bloodSugar: 'vital.bloodSugar',
  spo2: 'vital.spo2',
  temperature: 'vital.temperature',
  steps: 'life.m.steps',
  exercise: 'imp.exercise',
  sleep: 'life.sleep',
};
const kindOf = (r: NewReading): Kind | null =>
  r.kind === 'activity' ? (r.activity === 'steps' ? 'steps' : 'exercise') : (KINDS as string[]).includes(r.kind) ? (r.kind as Kind) : null;

export function ImportHealthPage() {
  const { t, fmtNum, fmtDate } = useI18n();
  const user = useUser();
  const { addReadings, updateProfile } = useApp();
  const [app, setApp] = useState<App>(() => (/iPhone|iPad|Mac/.test(navigator.userAgent) ? 'apple' : 'samsung'));
  const [period, setPeriod] = useState<'90' | '365' | 'all'>('365');
  const [hrMode, setHrMode] = useState<HrMode>('daily');
  const [progress, setProgress] = useState<number | null>(null);
  const [result, setResult] = useState<(ImportResult & { fresh: NewReading[] }) | null>(null);
  const [kinds, setKinds] = useState<Kind[]>(KINDS);
  const [setHeight, setSetHeight] = useState(true);
  const [err, setErr] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const read = async (files: File[]) => {
    setErr('');
    setResult(null);
    if (typeof DecompressionStream === 'undefined') return setErr(t('imp.oldBrowser'));
    setProgress(0);
    try {
      const since = period === 'all' ? 0 : Date.now() - Number(period) * 86400000;
      const r = await importHealthFiles(files, { since, hrMode, onProgress: setProgress });
      const fresh = withoutDuplicates(r.readings, user.readings);
      setResult({ ...r, fresh });
      if (!r.readings.length) setErr(t('imp.nothing'));
    } catch {
      setErr(t('imp.failed'));
    }
    setProgress(null);
  };

  const counts = new Map<Kind, { n: number; from: number; to: number }>();
  for (const r of result?.fresh ?? []) {
    const k = kindOf(r);
    if (!k) continue;
    const tm = +new Date(r.takenAt);
    const c = counts.get(k) ?? { n: 0, from: tm, to: tm };
    counts.set(k, { n: c.n + 1, from: Math.min(c.from, tm), to: Math.max(c.to, tm) });
  }
  const chosen = (result?.fresh ?? []).filter((r) => {
    const k = kindOf(r);
    return k && kinds.includes(k);
  });
  const dupes = result ? result.readings.length - result.fresh.length : 0;

  const save = () => {
    addReadings(chosen);
    if (result?.heightCm && setHeight && !user.profile.heightCm) updateProfile({ heightCm: result.heightCm });
    toast(t('imp.done', { n: chosen.length }));
    setResult(null);
  };

  const steps: Record<App, TKey[]> = {
    apple: ['imp.apple.1', 'imp.apple.2', 'imp.apple.3', 'imp.apple.4'],
    samsung: ['imp.samsung.1', 'imp.samsung.2', 'imp.samsung.3', 'imp.samsung.4'],
    google: ['imp.google.1', 'imp.google.2', 'imp.google.3', 'imp.google.4'],
  };

  return (
    <>
      <PageHead title={t('nav.import')} subtitle={t('imp.subtitle')} />
      <div className="grid grid-2">
        <div className="card">
          <div className="card-head">
            <h2>{t('imp.howTitle')}</h2>
          </div>
          <Segmented<App>
            value={app}
            onChange={setApp}
            options={[
              { value: 'apple', label: 'Apple Health' },
              { value: 'samsung', label: 'Samsung Health' },
              { value: 'google', label: 'Google Fit' },
            ]}
          />
          <ol className="steps-list">
            {steps[app].map((k) => (
              <li key={k}>{t(k)}</li>
            ))}
          </ol>
          <p className="faint" style={{ marginBottom: 0 }}>
            {t(`imp.${app}.reads` as TKey)}
          </p>
          {app === 'google' && <p className="faint">{t('imp.healthConnect')}</p>}
        </div>

        <div className="card">
          <div className="card-head">
            <h2>
              <IconWatch size={18} /> {t('imp.choose')}
            </h2>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="field">
              <span className="field-label">{t('imp.period')}</span>
              <Segmented<typeof period>
                value={period}
                onChange={setPeriod}
                options={[
                  { value: '90', label: t('range.90d') },
                  { value: '365', label: t('range.1y') },
                  { value: 'all', label: t('range.all') },
                ]}
              />
            </div>
            <div className="field">
              <span className="field-label">{t('vital.heartRate')}</span>
              <Segmented<HrMode>
                value={hrMode}
                onChange={setHrMode}
                options={[
                  { value: 'daily', label: t('imp.hr.daily') },
                  { value: 'all', label: t('imp.hr.all') },
                ]}
              />
              <span className="hint">{t('imp.hrHint')}</span>
            </div>
            <div>
              <button className="btn primary" onClick={() => fileRef.current?.click()} disabled={progress != null}>
                <IconUpload size={16} /> {t('imp.pick')}
              </button>
              <input
                ref={fileRef}
                type="file"
                multiple
                accept=".zip,.xml,.csv,application/zip,text/xml,text/csv"
                hidden
                onChange={(e) => {
                  const fs = [...(e.target.files ?? [])];
                  if (fs.length) read(fs);
                  e.target.value = '';
                }}
              />
            </div>
            <span className="hint" style={{ marginTop: -8 }}>
              {t('imp.privacy')}
            </span>
            {progress != null && (
              <div>
                <span className="life-bar">
                  <span style={{ width: `${Math.round(progress * 100)}%`, background: 'var(--primary)' }} />
                </span>
                <span className="faint">{t('imp.reading', { n: Math.round(progress * 100) })}</span>
              </div>
            )}
            {err && <div className="notice warn" style={{ margin: 0 }}>{err}</div>}
          </div>
        </div>
      </div>

      {result && result.fresh.length > 0 && (
        <div className="card">
          <div className="card-head">
            <h2>{t('imp.review', { app: result.source ?? '' })}</h2>
          </div>
          <p className="faint" style={{ marginTop: 0 }}>
            {t('imp.reviewHint')}
            {dupes > 0 && ` ${t('imp.dupes', { n: dupes })}`}
          </p>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th />
                  <th>{t('imp.what')}</th>
                  <th>{t('common.readings')}</th>
                  <th>{t('imp.dates')}</th>
                </tr>
              </thead>
              <tbody>
                {KINDS.filter((k) => counts.has(k)).map((k) => {
                  const c = counts.get(k)!;
                  return (
                    <tr key={k}>
                      <td>
                        <input type="checkbox" checked={kinds.includes(k)} onChange={() => setKinds((l) => (l.includes(k) ? l.filter((x) => x !== k) : [...l, k]))} aria-label={t(KIND_LABEL[k])} />
                      </td>
                      <td>{t(KIND_LABEL[k])}</td>
                      <td className="num">{fmtNum(c.n)}</td>
                      <td className="nowrap faint">
                        {fmtDate(new Date(c.from))} – {fmtDate(new Date(c.to))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {result.heightCm && !user.profile.heightCm && (
            <label className="check" style={{ marginTop: 10 }}>
              <input type="checkbox" checked={setHeight} onChange={(e) => setSetHeight(e.target.checked)} />
              {t('imp.height', { n: fmtNum(result.heightCm, 1) })}
            </label>
          )}
          {result.skipped.length > 0 && <p className="faint">{t('imp.skipped', { n: result.skipped.length })}</p>}
          <div className="row" style={{ gap: 8, marginTop: 12 }}>
            <button className="btn" onClick={() => setResult(null)}>
              {t('common.cancel')}
            </button>
            <button className="btn primary" onClick={save} disabled={!chosen.length}>
              {t('imp.importN', { n: fmtNum(chosen.length) })}
            </button>
          </div>
        </div>
      )}
      {result && result.readings.length > 0 && result.fresh.length === 0 && <div className="notice">{t('imp.allDupes')}</div>}
    </>
  );
}
