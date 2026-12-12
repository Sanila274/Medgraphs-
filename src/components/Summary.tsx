import { useMemo, useRef, useState } from 'react';
import { useApp, useUser } from '../store/AppContext';
import { useI18n, type TKey } from '../i18n';
import { LAB_BY_ID, fromCanonical, labDp, labName, labUnits } from '../reference/labs';
import { adherence, currentRegimen, sortedRegimens } from '../store/medication';
import type { LabReading, MoodReading } from '../store/types';
import { deviceTimeZone, localDateKey } from '../utils';
import { classifyLabReading, readingLimits, useLabFormat } from './LabTests';
import { doseText } from './Medications';
import { symptomLabel } from './ReadingModal';
import { useMetrics } from './metrics';
import { useMeasures, type Point } from './Calendar';
import { PageHead } from './VitalPages';
import { Logo, Segmented, TrafficDot, trafficOf, toast } from './UI';
import { IconImage, IconInfo, IconPrinter, IconShare } from './Icons';

type Period = 30 | 90 | 365;

/** A tiny trend line drawn as plain SVG, so it prints and saves sharply. */
function MiniTrend({ points, color = '#2563eb', color2 = '#64748b' }: { points: Point[]; color?: string; color2?: string }) {
  if (points.length < 2) return <span className="faint">–</span>;
  const W = 120;
  const H = 30;
  const t0 = +points[0].at;
  const t1 = +points.at(-1)!.at || t0 + 1;
  const vals = points.flatMap((p) => (p.v2 != null ? [p.v, p.v2] : [p.v]));
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const x = (p: Point) => ((+p.at - t0) / Math.max(1, t1 - t0)) * (W - 4) + 2;
  const y = (v: number) => H - 3 - ((v - lo) / Math.max(1e-9, hi - lo)) * (H - 6);
  const line = (f: (p: Point) => number | undefined) =>
    points
      .filter((p) => f(p) != null)
      .map((p) => `${x(p).toFixed(1)},${y(f(p)!).toFixed(1)}`)
      .join(' ');
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="mini-trend" aria-hidden="true">
      <polyline points={line((p) => p.v)} fill="none" stroke={color} strokeWidth={1.8} strokeLinejoin="round" />
      {points.some((p) => p.v2 != null) && <polyline points={line((p) => p.v2)} fill="none" stroke={color2} strokeWidth={1.5} strokeLinejoin="round" />}
    </svg>
  );
}

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

export function SummaryPage() {
  const { t, fmtDate, fmtDateTime, fmtNum, lang } = useI18n();
  const user = useUser();
  const { settings } = useApp();
  const m = useMetrics();
  const measures = useMeasures();
  const fmtLab = useLabFormat();
  const sheet = useRef<HTMLDivElement>(null);
  const [period, setPeriod] = useState<Period>(90);
  const [questions, setQuestions] = useState('');
  const [busy, setBusy] = useState(false);
  const now = new Date();
  const from = new Date(+now - period * 86400000);
  const { profile } = user;

  const vitals = useMemo(
    () =>
      measures
        .filter((x) => x.id !== 'mood')
        .map((x) => ({ ...x, pts: x.points.filter((p) => p.at >= from) }))
        .filter((x) => x.pts.length),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [measures, period],
  );

  const meds = user.medications.filter((md) => !md.stoppedAt || new Date(md.stoppedAt) >= from);
  const adh = (id: string) => {
    const days = adherence(user.medications.filter((x) => x.id === id), user.doseLogs, period, now);
    const due = days.reduce((a, d) => a + d.scheduled, 0);
    const taken = days.reduce((a, d) => a + d.taken, 0);
    return due ? Math.round((taken / due) * 100) : null;
  };

  // Latest result of each lab test in the period.
  const labs = useMemo(() => {
    const latest = new Map<string, LabReading>();
    for (const r of m.labs) if (new Date(r.takenAt) >= from && LAB_BY_ID[r.test]) latest.set(r.test, r);
    return [...latest.values()].sort((a, b) => +new Date(b.takenAt) - +new Date(a.takenAt));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m.labs, period]);

  const moods = (m.mood as MoodReading[]).filter((r) => new Date(r.takenAt) >= from);
  const symptomCounts = useMemo(() => {
    const c = new Map<string, number>();
    for (const r of moods) for (const s of r.symptoms) c.set(s, (c.get(s) ?? 0) + 1);
    return [...c.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
  }, [moods]);

  const unitOf: Record<string, string> = { bloodPressure: 'mmHg', heartRate: 'bpm', pulse: 'bpm', bloodSugar: m.gLabel, weight: m.wLabel, spo2: '', temperature: m.tLabel };
  const fileBase = `medanalytics-summary-${profile.username}-${localDateKey(now)}`;

  const makePng = async () => {
    const { toBlob } = await import('html-to-image');
    const blob = await toBlob(sheet.current!, { backgroundColor: '#ffffff', pixelRatio: 2, cacheBust: true });
    if (!blob) throw new Error('no image');
    return blob;
  };
  const saveImage = async () => {
    setBusy(true);
    try {
      const blob = await makePng();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${fileBase}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch {
      toast(t('summary.imageError'));
    } finally {
      setBusy(false);
    }
  };
  const canShare = typeof navigator !== 'undefined' && !!navigator.canShare && navigator.canShare({ files: [new File([''], 'x.png', { type: 'image/png' })] });
  const shareImage = async () => {
    setBusy(true);
    try {
      const blob = await makePng();
      await navigator.share({ files: [new File([blob], `${fileBase}.png`, { type: 'image/png' })], title: t('summary.title') });
    } catch {
      /* cancelled */
    } finally {
      setBusy(false);
    }
  };
  const printPdf = () => {
    const old = document.title;
    document.title = fileBase; // becomes the PDF's file name in most browsers
    window.print();
    setTimeout(() => (document.title = old), 1000);
  };

  return (
    <>
      <div className="no-print">
        <PageHead title={t('summary.title')} subtitle={t('summary.subtitle')} />
        <div className="card summary-controls">
          <div className="field">
            <span className="field-label">{t('summary.period')}</span>
            <Segmented<`${Period}`>
              value={`${period}`}
              onChange={(v) => setPeriod(Number(v) as Period)}
              options={[
                { value: '30', label: t('range.30d') },
                { value: '90', label: t('range.90d') },
                { value: '365', label: t('range.1y') },
              ]}
            />
          </div>
          <div className="field">
            <label htmlFor="sum-q">{t('summary.questions')}</label>
            <textarea id="sum-q" className="input" rows={3} value={questions} maxLength={800} placeholder={t('summary.questionsPh')} onChange={(e) => setQuestions(e.target.value)} />
          </div>
          <div className="row summary-actions">
            <button className="btn primary lg" onClick={printPdf}>
              <IconPrinter size={18} /> {t('summary.pdf')} <span className="pill rec">{t('summary.recommended')}</span>
            </button>
            <button className="btn" onClick={saveImage} disabled={busy}>
              <IconImage size={16} /> {t('summary.image')}
            </button>
            {canShare && (
              <button className="btn" onClick={shareImage} disabled={busy}>
                <IconShare size={16} /> {t('summary.share')}
              </button>
            )}
          </div>
          <div className="notice tip">
            <IconInfo size={18} />
            <div>{t('summary.pdfTip')}</div>
          </div>
        </div>
      </div>

      <div className="paper-wrap">
        <div id="summary-sheet" className="paper" ref={sheet} dir={lang.dir}>
          <header className="paper-head">
            <Logo />
            <div>
              <h1>{t('summary.title')}</h1>
              <div className="paper-sub">
                {t('summary.periodText', { from: fmtDate(from), to: fmtDate(now) })} · {t('summary.made', { when: fmtDateTime(now) })} ({deviceTimeZone()})
              </div>
            </div>
          </header>

          <section className="paper-person">
            <div>
              <span>{t('onboarding.username')}</span>
              <b>{profile.username}</b>
            </div>
            <div>
              <span>{t('onboarding.age')}</span>
              <b>{profile.age}</b>
            </div>
            <div>
              <span>{t('onboarding.sex')}</span>
              <b>{t(`sex.${profile.sex}` as TKey)}</b>
            </div>
            <div>
              <span>{t('onboarding.ethnicity')}</span>
              <b>{t(`eth.${profile.ethnicity}` as TKey)}</b>
            </div>
            {profile.heightCm && (
              <div>
                <span>{t('onboarding.height')}</span>
                <b>{fmtNum(profile.heightCm, 1)} cm</b>
              </div>
            )}
          </section>

          <section>
            <h2>{t('summary.vitals')}</h2>
            {vitals.length ? (
              <table className="paper-table">
                <thead>
                  <tr>
                    <th>{t('summary.measure')}</th>
                    <th>{t('common.latest')}</th>
                    <th>{t('common.average')}</th>
                    <th>{t('summary.lowHigh')}</th>
                    <th>{t('summary.inRange')}</th>
                    <th>{t('summary.trend')}</th>
                  </tr>
                </thead>
                <tbody>
                  {vitals.map((x) => {
                    const last = x.pts.at(-1)!;
                    const v = x.pts.map((p) => p.v);
                    const v2 = x.pts.map((p) => p.v2).filter((n): n is number => n != null);
                    const rated = x.pts.filter((p) => p.c && trafficOf(p.c.level) !== 'grey');
                    const ok = rated.filter((p) => trafficOf(p.c!.level) === 'green').length;
                    const u = unitOf[x.id] ?? '';
                    return (
                      <tr key={x.id}>
                        <td>
                          <b>{t(x.key)}</b>
                          <div className="faint">{t('summary.nReadings', { n: x.pts.length })}</div>
                        </td>
                        <td className="nowrap">
                          <TrafficDot c={last.c} /> <b>{x.fmt(last.v, last.v2)}</b> <small>{u}</small>
                          <div className="faint">{fmtDate(last.at)}</div>
                        </td>
                        <td className="nowrap">
                          {x.fmt(avg(v), v2.length ? avg(v2) : undefined)} <small>{u}</small>
                        </td>
                        <td className="nowrap">
                          {x.fmt(Math.min(...v))}–{x.fmt(Math.max(...v))}
                          {v2.length > 0 && ` / ${x.fmt(Math.min(...v2))}–${x.fmt(Math.max(...v2))}`}
                        </td>
                        <td className="nowrap">{rated.length ? `${Math.round((ok / rated.length) * 100)}%` : '–'}</td>
                        <td>
                          <MiniTrend points={x.pts} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <p className="faint">{t('summary.none')}</p>
            )}
          </section>

          <section>
            <h2>{t('nav.medications')}</h2>
            {meds.length ? (
              <table className="paper-table">
                <thead>
                  <tr>
                    <th>{t('summary.medicine')}</th>
                    <th>{t('summary.currentDose')}</th>
                    <th>{t('summary.started')}</th>
                    <th>{t('summary.changes')}</th>
                    <th>{t('summary.taken')}</th>
                  </tr>
                </thead>
                <tbody>
                  {meds.map((md) => {
                    const reg = currentRegimen(md);
                    const regs = sortedRegimens(md);
                    const changes = regs.filter((r, i) => i > 0 && new Date(r.effectiveFrom) >= from);
                    const pct = adh(md.id);
                    return (
                      <tr key={md.id}>
                        <td>
                          <b>{md.name}</b>
                          {md.stoppedAt && <div className="faint">{t('summary.stoppedOn', { date: fmtDate(md.stoppedAt) })}</div>}
                        </td>
                        <td>{reg ? doseText(reg, t, fmtNum) : '–'}</td>
                        <td className="nowrap">{regs[0] ? fmtDate(regs[0].effectiveFrom) : '–'}</td>
                        <td>
                          {changes.length
                            ? changes.map((r) => (
                                <div key={r.id} className="nowrap">
                                  {fmtDate(r.effectiveFrom)}: {fmtNum(r.dose, 2)} {r.unit}
                                </div>
                              ))
                            : '–'}
                        </td>
                        <td className="nowrap">{pct == null ? '–' : `${pct}%`}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <p className="faint">{t('summary.none')}</p>
            )}
          </section>

          <section>
            <h2>{t('nav.labTests')}</h2>
            {labs.length ? (
              <table className="paper-table">
                <thead>
                  <tr>
                    <th>{t('summary.test')}</th>
                    <th>{t('summary.result')}</th>
                    <th>{t('summary.range')}</th>
                    <th>{t('common.date')}</th>
                  </tr>
                </thead>
                <tbody>
                  {labs.map((r) => {
                    const test = LAB_BY_ID[r.test];
                    const pref = settings.labUnits?.[test.id];
                    const u = pref && labUnits(test).includes(pref) ? pref : test.unit;
                    const c = classifyLabReading(r, profile.sex);
                    const lim = readingLimits(r, test, profile.sex);
                    const f = (v: number) => fmtNum(fromCanonical(test, v, u), labDp(test, u));
                    const range = test.qual || test.titer ? '' : lim.lo != null && lim.hi != null ? `${f(lim.lo)}–${f(lim.hi)}` : lim.lo != null ? `≥ ${f(lim.lo)}` : lim.hi != null ? `≤ ${f(lim.hi)}` : '';
                    return (
                      <tr key={r.id}>
                        <td>{labName(test, lang.code)}</td>
                        <td className="nowrap">
                          <TrafficDot c={c} /> <b>{fmtLab(test, r, u)}</b> {!test.qual && !test.titer && <small>{u}</small>}
                        </td>
                        <td className="nowrap">{range || '–'}</td>
                        <td className="nowrap">{fmtDate(r.takenAt)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <p className="faint">{t('summary.none')}</p>
            )}
          </section>

          {(moods.length > 0 || symptomCounts.length > 0) && (
            <section>
              <h2>{t('nav.mood')}</h2>
              {moods.length > 0 && <p>{t('summary.moodAvg', { avg: fmtNum(avg(moods.map((x) => x.mood)), 1), n: moods.length })}</p>}
              {symptomCounts.length > 0 && (
                <p>
                  {t('summary.symptoms')}: {symptomCounts.map(([s, n]) => `${symptomLabel(s, t)} (${n})`).join(', ')}
                </p>
              )}
            </section>
          )}

          {questions.trim() && (
            <section>
              <h2>{t('summary.questions')}</h2>
              <p className="paper-questions">{questions}</p>
            </section>
          )}

          <footer className="paper-foot">
            <div className="paper-legend">
              <span>
                <span className="tdot tdot-green" /> {t('dots.green')}
              </span>
              <span>
                <span className="tdot tdot-amber" /> {t('dots.amber')}
              </span>
              <span>
                <span className="tdot tdot-red" /> {t('dots.red')}
              </span>
            </div>
            <p>{t('summary.disclaimer')}</p>
            <p className="paper-credit">MedAnalytics · by Sanila.N.K.</p>
          </footer>
        </div>
      </div>
    </>
  );
}
