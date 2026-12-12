import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import en, { type Dict, type TKey } from './locales/en';
import zh from './locales/zh';
import es from './locales/es';
import it from './locales/it';
import fr from './locales/fr';
import de from './locales/de';
import pt from './locales/pt';
import ja from './locales/ja';
import hi from './locales/hi';
import ar from './locales/ar';

export type { TKey };

export interface Language {
  code: string;
  /** BCP-47 locale for number/date formatting. */
  locale: string;
  name: string;
  dir: 'ltr' | 'rtl';
  dict: Partial<Dict>;
}

export const LANGUAGES: Language[] = [
  { code: 'en', locale: 'en', name: 'English', dir: 'ltr', dict: en },
  { code: 'zh', locale: 'zh-CN', name: '中文', dir: 'ltr', dict: zh },
  { code: 'es', locale: 'es', name: 'Español', dir: 'ltr', dict: es },
  { code: 'it', locale: 'it', name: 'Italiano', dir: 'ltr', dict: it },
  { code: 'fr', locale: 'fr', name: 'Français', dir: 'ltr', dict: fr },
  { code: 'de', locale: 'de', name: 'Deutsch', dir: 'ltr', dict: de },
  { code: 'pt', locale: 'pt', name: 'Português', dir: 'ltr', dict: pt },
  { code: 'ja', locale: 'ja', name: '日本語', dir: 'ltr', dict: ja },
  { code: 'hi', locale: 'hi', name: 'हिन्दी', dir: 'ltr', dict: hi },
  { code: 'ar', locale: 'ar', name: 'العربية', dir: 'rtl', dict: ar },
];

export type TFn = (key: TKey, vars?: Record<string, string | number>) => string;

interface I18nCtx {
  lang: Language;
  t: TFn;
  fmtNum: (n: number, dp?: number) => string;
  fmtDate: (d: Date | string, opts?: Intl.DateTimeFormatOptions) => string;
  fmtTime: (d: Date | string) => string;
  fmtDateTime: (d: Date | string) => string;
  fmtRelative: (d: Date | string) => string;
}

const Ctx = createContext<I18nCtx | null>(null);

/** `nested` shows one part of the page in another language without changing the page's own language. */
export function I18nProvider({ code, children, nested }: { code: string; children: ReactNode; nested?: boolean }) {
  const lang = LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[0];

  useEffect(() => {
    if (nested) return;
    document.documentElement.lang = lang.locale;
    document.documentElement.dir = lang.dir;
  }, [lang, nested]);

  const value = useMemo<I18nCtx>(() => {
    const t: TFn = (key, vars) => {
      let s = lang.dict[key] ?? en[key] ?? key;
      if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
      return s;
    };
    const toDate = (d: Date | string) => (typeof d === 'string' ? new Date(d) : d);
    const rtf = new Intl.RelativeTimeFormat(lang.locale, { numeric: 'auto' });
    return {
      lang,
      t,
      fmtNum: (n, dp = 0) =>
        new Intl.NumberFormat(lang.locale, { maximumFractionDigits: dp, minimumFractionDigits: 0 }).format(n),
      fmtDate: (d, opts = { day: 'numeric', month: 'short', year: 'numeric' }) =>
        new Intl.DateTimeFormat(lang.locale, opts).format(toDate(d)),
      fmtTime: (d) => new Intl.DateTimeFormat(lang.locale, { hour: '2-digit', minute: '2-digit' }).format(toDate(d)),
      fmtDateTime: (d) =>
        new Intl.DateTimeFormat(lang.locale, {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }).format(toDate(d)),
      fmtRelative: (d) => {
        const diff = (+toDate(d) - Date.now()) / 1000;
        const abs = Math.abs(diff);
        if (abs < 60) return rtf.format(Math.round(diff), 'second');
        if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute');
        if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour');
        if (abs < 86400 * 30) return rtf.format(Math.round(diff / 86400), 'day');
        if (abs < 86400 * 365) return rtf.format(Math.round(diff / (86400 * 30)), 'month');
        return rtf.format(Math.round(diff / (86400 * 365)), 'year');
      },
    };
  }, [lang]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useI18n outside provider');
  return c;
}
