'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { photoUrl } from '@/lib/api';
import { go, useErrorText, usePrefs, useProfile, useT, LANGS } from '@/lib/app';
import type { Card } from '@/lib/types';
import { zodiacFun } from '@/lib/social';
import { Bup, type Mood } from './Bup';
import { Icon, type IconName } from './Icon';

export const STICKERS: [Mood, boolean?][] = [['chao'], ['vui'], ['ngai'], ['anui'], ['ngu'], ['vui', true], ['canh'], ['chao']];

export function Header({ title, back, children }: { title: string; back?: string; children?: ReactNode }) {
  const t = useT();
  return <div className="hdr">
    {back !== undefined && <button className="ib" onClick={() => go(back)} aria-label={t('back')}><Icon n="back" /></button>}
    <h1 style={{ fontSize: back !== undefined ? 19 : undefined }}>{title}</h1>{children}
  </div>;
}

export function Photo({ path, fallback }: { path?: string; fallback: ReactNode }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let on = true;
    setUrl(null);
    if (path) photoUrl(path).then((u) => on && setUrl(u), () => {});
    return () => { on = false; };
  }, [path]);
  // eslint-disable-next-line @next/next/no-img-element
  return path && url ? <img className="photo" src={url} alt="" /> : <>{fallback}</>;
}

/** Người chưa có ảnh dùng Búp, mỗi người một vẻ. */
const moodOf = (id: string): Mood => (['chao', 'vui', 'ngai', 'ngu'] as const)[parseInt(id.slice(0, 2), 16) % 4];
export function Avatar({ c, s = 48 }: { c: Pick<Card, 'id' | 'photos'>; s?: number }) {
  return <div className="av" style={{ width: s, height: s }}><Photo path={c.photos[0]} fallback={<div className="fill"><Bup mood={moodOf(c.id)} size={s * 0.86} /></div>} /></div>;
}
/** Màu nền cho hồ sơ chưa có ảnh, để danh sách không toàn một màu. */
export const tintOf = (c: Card) => (c.photos.length ? '' : ` mascot-ph tint${parseInt(c.id.slice(2, 4), 16) % 4}`);
export const BigPhoto = ({ c, i = 0, s = 170 }: { c: Card; i?: number; s?: number }) =>
  <Photo path={c.photos[i]} fallback={<div className="fill"><Bup mood={moodOf(c.id)} size={s} /></div>} />;

export function useWhere() {
  const t = useT();
  return (c: Card) => [c.role === 'work' ? c.work || t('work') : c.school === 'other' || !c.school ? t('stu') : c.school, c.home && t('from', { home: c.home })].filter(Boolean).join(' · ');
}

export function Badges({ c }: { c: Card }) {
  const t = useT(), me = useProfile(), self = c.id === me.id, shared = self ? 0 : c.tags.filter((x) => me.tags.includes(x)).length;
  return <div className="kv">
    {shared > 0 && <span className="badge bd-safe"><Icon n="star" s={14} />{t('shared', { n: shared })}</span>}
    {!self && me.home && c.home.toLowerCase() === me.home.toLowerCase() && <span className="badge bd-plum"><Icon n="pin" s={14} />{t('sameHome')}</span>}
    <span className={'badge ' + (c.purpose === me.purpose ? 'bd-pri' : 'bd-plum')} title={c.purpose === me.purpose ? t('samePurpose') : undefined}><Icon n="heart" s={14} />{t('p_' + c.purpose)}</span>
  </div>;
}

export function Compat({ c }: { c: Card }) {
  const t = useT(), me = useProfile(), n = zodiacFun(me.zodiac, c.zodiac);
  return <div className="compat"><div className="top2"><div><b style={{ fontSize: 15 }}>{t('and', { a: t('z' + me.zodiac), b: t('z' + c.zodiac) })}</b>
    <div className="muted" style={{ fontSize: 13 }}>{t('compat_by')}</div></div><div className="pct">{n}%</div></div>
    <div className="bar"><i style={{ width: n + '%' }} /></div><div className="fun"><Icon n="star" s={14} />{t('compat_fun')}</div></div>;
}

export function Sheet({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const t = useT(), ref = useRef<HTMLDivElement>(null), close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current();
      if (e.key !== 'Tab' || !ref.current) return;
      const f = [...ref.current.querySelectorAll<HTMLElement>('button:not([disabled]),input,textarea,select,a[href]')];
      const first = f[0], last = f.at(-1);
      if (e.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
    };
    addEventListener('keydown', k);
    return () => { removeEventListener('keydown', k); prev?.focus(); };
  }, []);
  return <div className="scrim" onClick={(e) => e.target === e.currentTarget && onClose()}>
    <div className="sheet" role="dialog" aria-modal="true" aria-label={label} ref={ref} tabIndex={-1}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}><h4 style={{ flex: 1 }}>{label}</h4>
        <button className="ib" onClick={onClose} aria-label={t('close')}><Icon n="x" s={20} /></button></div>{children}
    </div></div>;
}

export const Switch = ({ on, set, label }: { on: boolean; set: (v: boolean) => void; label: string }) =>
  <button type="button" className="sw" role="switch" aria-checked={on} aria-label={label} onClick={() => set(!on)} />;

export function Row({ icon, title, sub, onClick, right, color }: { icon: IconName; title: string; sub?: string; onClick?: () => void; right?: ReactNode; color?: string }) {
  const body = <><span className="ico" style={{ color }}><Icon n={icon} s={20} /></span><span className="tx"><b style={{ color }}>{title}</b>{sub && <small>{sub}</small>}</span>{right ?? (onClick && <Icon n="next" s={18} />)}</>;
  return onClick ? <button className="set setb" onClick={onClick}>{body}</button> : <div className="set">{body}</div>;
}

export function Chips<V extends string | number>({ list, on, pick, label }: { list: [V, string][]; on: (v: V) => boolean; pick: (v: V) => void; label: string }) {
  return <div className="chips" role="group" aria-label={label}>{list.map(([v, s]) =>
    <button type="button" key={v} className={'chip' + (on(v) ? ' on' : '')} aria-pressed={on(v)} onClick={() => pick(v)}>{s}</button>)}</div>;
}

export function LangPick() {
  const { lang, setLang } = usePrefs(), t = useT();
  return <Chips label={t('language')} list={LANGS} on={(l) => l === lang} pick={setLang} />;
}

export function Loading({ error, retry }: { error?: unknown; retry?: () => void }) {
  const t = useT(), text = useErrorText();
  return <div className="center" role="status">{error ? <><Bup mood="anui" size={100} /><p>{text(error)}</p>{retry && <button className="btn b-sec" onClick={retry}>{t('retry')}</button>}</>
    : <><Bup mood="ngu" size={90} /><p className="muted">{t('loading')}</p></>}</div>;
}
