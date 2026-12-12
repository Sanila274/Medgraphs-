import { useEffect, useRef, useState } from 'react';
import { useApp } from '../store/AppContext';
import type { Reading } from '../store/types';
import { useI18n, type TKey } from '../i18n';
import { parseSpeech, speechLocale, toReading, VOICE_KINDS, type VoiceKind, type VoiceResult } from '../voice/parse';
import { mgdlTo, kgTo, tempTo } from '../utils';
import { Modal } from './UI';
import { IconAlert, IconInfo } from './Icons';

/* Minimal typing for the browser's speech recogniser (Chrome, Edge, Safari). */
interface SpeechAlt {
  transcript: string;
}
interface SpeechEvent {
  resultIndex: number;
  results: ArrayLike<ArrayLike<SpeechAlt> & { isFinal: boolean }>;
}
interface Recogniser {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((e: SpeechEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}
type RecogniserCtor = new () => Recogniser;

export function speechSupported(): boolean {
  const w = window as unknown as { SpeechRecognition?: RecogniserCtor; webkitSpeechRecognition?: RecogniserCtor };
  return !!(w.SpeechRecognition || w.webkitSpeechRecognition);
}

const KIND_KEY: Record<VoiceKind, TKey> = {
  bloodPressure: 'vital.bloodPressure',
  heartRate: 'vital.heartRate',
  pulse: 'vital.pulseRate',
  bloodSugar: 'vital.bloodSugar',
  weight: 'vital.weight',
  spo2: 'vital.spo2',
  temperature: 'vital.temperature',
};

/** Microphone icon (inline so it matches the other icons). */
export function IconMic({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="2" width="6" height="12" rx="3" />
      <path d="M5 10a7 7 0 0 0 14 0" />
      <path d="M12 17v5" />
    </svg>
  );
}

/**
 * Say a reading ("blood pressure 120 over 80"). What was heard is shown, then
 * the normal entry form opens with the values filled in to check before saving.
 * Nothing is saved without the person tapping Save.
 */
export function VoiceModal({ onClose, onReading }: { onClose: () => void; onReading: (r: Reading) => void }) {
  const { t, lang, fmtNum } = useI18n();
  const { settings } = useApp();
  const supported = speechSupported();
  const rec = useRef<Recogniser | null>(null);
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState('');
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<TKey | null>(null);
  const [result, setResult] = useState<VoiceResult | null>(null);

  useEffect(() => () => rec.current?.abort(), []);
  // Bring what was understood into view (it is below the fold on a phone).
  const resultRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (result) resultRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [result]);

  const understand = (texts: string[]) => {
    // Use the first alternative the app understands, else the first one heard.
    const parsed = texts.map((x) => ({ x, r: parseSpeech(x) }));
    const good = parsed.find((p) => p.r.kind && toReading(p.r.kind, p.r, settings)) ?? parsed.find((p) => p.r.numbers.length) ?? parsed[0];
    if (!good) return;
    setHeard(good.x);
    setResult(good.r);
  };

  const start = () => {
    const w = window as unknown as { SpeechRecognition?: RecogniserCtor; webkitSpeechRecognition?: RecogniserCtor };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) return;
    setError(null);
    setResult(null);
    setHeard('');
    const r = new Ctor();
    r.lang = speechLocale(lang.code);
    r.interimResults = true;
    r.maxAlternatives = 3;
    r.continuous = false;
    r.onresult = (e) => {
      const res = e.results[e.results.length - 1];
      const alts = Array.from({ length: res.length }, (_, i) => res[i].transcript);
      if (res.isFinal) understand(alts);
      else setHeard(alts[0] ?? '');
    };
    r.onerror = (e) => {
      setError(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'voice.errPermission' : e.error === 'no-speech' ? 'voice.errNoSpeech' : e.error === 'network' ? 'voice.errNetwork' : 'voice.errGeneric');
      setListening(false);
    };
    r.onend = () => setListening(false);
    rec.current = r;
    try {
      r.start();
      setListening(true);
    } catch {
      setError('voice.errGeneric');
    }
  };

  const stop = () => rec.current?.stop();

  const reading = result?.kind ? toReading(result.kind, result, settings) : undefined;

  const describe = (r: Reading): string => {
    switch (r.kind) {
      case 'bloodPressure':
        return `${r.systolic}/${r.diastolic} mmHg${r.pulse ? ` · ${r.pulse} bpm` : ''}`;
      case 'heartRate':
      case 'pulse':
        return `${r.bpm} bpm`;
      case 'spo2':
        return `${r.percent}%`;
      case 'temperature':
        return `${fmtNum(tempTo(r.celsius, settings.tempUnit), 1)} ${settings.tempUnit === 'c' ? '°C' : '°F'}`;
      case 'weight':
        return `${fmtNum(kgTo(r.kg, settings.weightUnit), 1)} ${settings.weightUnit}`;
      case 'bloodSugar':
        return `${fmtNum(mgdlTo(r.mgdl, settings.glucoseUnit), settings.glucoseUnit === 'mgdl' ? 0 : 1)} ${settings.glucoseUnit === 'mgdl' ? 'mg/dL' : 'mmol/L'} · ${t(`bs.${r.context}` as TKey)}`;
      default:
        return '';
    }
  };

  // When the measurement was not named, offer the ones its numbers fit.
  const fits = result && !reading && result.numbers.length ? VOICE_KINDS.filter((k) => toReading(k, result, settings)) : [];

  return (
    <Modal
      title={`${t('voice.title')} (${t('scan.beta')})`}
      onClose={onClose}
      footer={
        <button className="btn" type="button" onClick={onClose}>
          {t('common.cancel')}
        </button>
      }
    >
      <div className="voice">
        <div className="notice tip voice-quiet">
          <IconInfo size={18} />
          <div>
            <b>{t('voice.quietTitle')}</b> {t('voice.quiet')}
          </div>
        </div>

        {supported ? (
          <div className="voice-mic-wrap">
            <button className={`voice-mic ${listening ? 'on' : ''}`} onClick={listening ? stop : start} aria-pressed={listening} aria-label={listening ? t('voice.stop') : t('voice.start')}>
              <IconMic size={40} />
            </button>
            <div className="voice-state" aria-live="polite">
              {listening ? t('voice.listening') : t('voice.tapToSpeak')}
            </div>
            <div className="faint voice-example">{t('voice.examples')}</div>
          </div>
        ) : (
          <div className="notice warn">
            <IconAlert size={18} />
            <div>{t('voice.unsupported')}</div>
          </div>
        )}

        <div className="field">
          <label htmlFor="voice-typed">{t('voice.typeLabel')}</label>
          <div className="row" style={{ flexWrap: 'nowrap', gap: 6 }}>
            <input
              id="voice-typed"
              className="input"
              style={{ flex: 1, minWidth: 0 }}
              value={typed}
              placeholder={t('voice.typePh')}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && typed.trim()) {
                  e.preventDefault();
                  understand([typed]);
                }
              }}
            />
            <button className="btn" disabled={!typed.trim()} onClick={() => understand([typed])}>
              {t('voice.read')}
            </button>
          </div>
          <span className="hint">{t('voice.keyboardTip')}</span>
        </div>

        {error && (
          <div className="notice warn" role="alert">
            <IconAlert size={18} />
            <div>{t(error)}</div>
          </div>
        )}

        {heard && (
          <div className="voice-heard">
            <span className="faint">{t('voice.heard')}</span> “{heard}”
          </div>
        )}

        {result && reading && (
          <div className="card voice-result">
            <div className="faint">{t('voice.understood')}</div>
            <div className="voice-value">
              <b>{t(KIND_KEY[reading.kind as VoiceKind])}</b> {describe(reading)}
            </div>
            <button className="btn primary lg" onClick={() => onReading(reading)}>
              {t('voice.check')}
            </button>
          </div>
        )}

        {result && !reading && (
          <div className="card voice-result">
            {fits.length ? (
              <>
                <div>{t('voice.whichOne')}</div>
                <div className="chips">
                  {fits.map((k) => (
                    <button key={k} className="chip" onClick={() => onReading(toReading(k, result, settings)!)}>
                      {t(KIND_KEY[k])}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <div>{t('voice.notUnderstood')}</div>
            )}
          </div>
        )}

        <div ref={resultRef} />
        <p className="faint voice-privacy">{t('voice.privacy')}</p>
      </div>
    </Modal>
  );
}
