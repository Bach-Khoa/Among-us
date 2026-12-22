'use client';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { NextIntlClientProvider, useTranslations } from 'next-intl';
import vi from '../../messages/vi.json';
import en from '../../messages/en.json';
import zh from '../../messages/zh.json';
import ja from '../../messages/ja.json';
import ko from '../../messages/ko.json';
import type { Lang, Me } from './types';
import { reportJs } from './errors';

const MESSAGES: Record<Lang, Record<string, string>> = { vi, en, zh, ja, ko };
export const LANGS: [Lang, string][] = [['vi', 'Tiếng Việt'], ['en', 'English'], ['zh', '中文'], ['ja', '日本語'], ['ko', '한국어']];

/** t() nhận khoá ghép động (ví dụ "t_" + tag) nên để kiểu string. */
export type T = (key: string, values?: Record<string, string | number>) => string;
export const useT = () => useTranslations() as unknown as T;

type Prefs = { lang: Lang; setLang: (l: Lang) => void; dark: boolean; setDark: (d: boolean) => void };
const PrefsCtx = createContext<Prefs | null>(null);
export const usePrefs = () => useContext(PrefsCtx)!;

export function Prefs({ children }: { children: ReactNode }) {
  const [lang, setL] = useState<Lang>('vi');
  const [dark, setD] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const saved = localStorage.getItem('leaf.lang') ?? navigator.language.slice(0, 2);
    if (saved in MESSAGES) setL(saved as Lang);
    setD((localStorage.getItem('leaf.theme') ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark');
    setReady(true);
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.body.lang = lang;
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  }, [lang, dark]);
  const setLang = (l: Lang) => { localStorage.setItem('leaf.lang', l); setL(l); };
  const setDark = (d: boolean) => { localStorage.setItem('leaf.theme', d ? 'dark' : 'light'); setD(d); };
  if (!ready) return null;
  return <PrefsCtx.Provider value={{ lang, setLang, dark, setDark }}>
    <NextIntlClientProvider locale={lang} messages={MESSAGES[lang]} timeZone="Asia/Ho_Chi_Minh">{children}</NextIntlClientProvider>
  </PrefsCtx.Provider>;
}

/** Điều hướng bằng hash (#/chat/<id>) để chạy được trên trang tĩnh và nút Quay lại của trình duyệt hoạt động. */
export function useRoute(): string[] {
  const read = () => location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  const [r, setR] = useState<string[]>([]);
  useEffect(() => {
    const f = () => setR(read());
    f();
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  return r;
}
/** Màn hình đủ rộng để hiện hai cột. Cùng mốc với globals.css. */
export function useWide(): boolean {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const m = matchMedia('(min-width:900px)'), f = () => setWide(m.matches);
    f();
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, []);
  return wide;
}
export const go = (path: string) => { location.hash = '/' + path; };

export type ToastAction = { label: string; run: () => void };
type App = { me: Me; refresh: () => Promise<void>; toast: (text: string, action?: ToastAction) => void; fail: (e: unknown) => void };
export const AppCtx = createContext<App | null>(null);
export const useApp = () => useContext(AppCtx)!;
export const useProfile = () => useApp().me.profile!;

/** Dịch lỗi sang câu người dùng hiểu được. */
export function useErrorText() {
  const t = useTranslations();
  return useCallback((e: unknown) => {
    const key = 'e_' + (e instanceof Error ? e.message : '');
    return (t.has(key as never) ? t(key as never) : t('e_generic' as never)) as string;
  }, [t]);
}

/** Dữ liệu các tab chính, chỉ nằm trong bộ nhớ của trang: đổi tab thì hiện ngay rồi mới tải lại phía sau. */
const cache = new Map<string, unknown>();
export const clearCache = () => cache.clear();

/** Tải dữ liệu, có tải lại và báo lỗi. Có `key` thì nhớ kết quả gần nhất. */
export function useLoad<R>(fn: () => Promise<R>, deps: unknown[], key?: string) {
  const [data, setD] = useState<R | null>(() => (key ? (cache.get(key) as R | undefined) : undefined) ?? null);
  const setData = useCallback((next: R | null | ((d: R | null) => R | null)) => setD((old) => {
    const v = typeof next === 'function' ? (next as (d: R | null) => R | null)(old) : next;
    if (key) cache.set(key, v);
    return v;
  }), [key]);
  const [error, setError] = useState<unknown>(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const load = useCallback(async () => {
    try { setData(await fn()); setError(null); } catch (e) { reportJs(e); setError(e); }
  }, deps);
  useEffect(() => { void load(); }, [load]);
  return { data, setData, error, load };
}
