'use client';
import { useState } from 'react';
import { useErrorText, usePrefs, useProfile, useT } from '@/lib/app';
import type { About, Card, Like } from '@/lib/types';
import { openers } from '@/lib/social';
import { Icon } from '@/components/Icon';
import { Photo, Sheet } from '@/components/ui';

export type SendLike = (note: string, about: About, onError: (e: unknown) => void) => Promise<void>;

/** Gửi lời làm quen kèm một câu, nói về một phần cụ thể trong hồ sơ. */
export function LikeSheet({ c, about, busy, send, onClose }: { c: Card; about: About; busy: boolean; send: SendLike; onClose: () => void }) {
  const t = useT(), me = useProfile(), { lang } = usePrefs(), errText = useErrorText(), [text, setText] = useState(''), [err, setErr] = useState('');
  const photo = about.startsWith('p') ? c.photos[Number(about[1])] : undefined;
  const q = about === 'a1' ? [c.q1, c.a1] as const : about === 'a2' ? [c.q2, c.a2] as const : null;
  // Nhắn về ảnh thì câu gợi ý theo lời giới thiệu sẽ lạc đề.
  const ideas = openers(me, q ? { ...c, tags: [], style: '', a1: q[1], a2: '' } : { ...c, a1: '', a2: '' }, lang, q ? 1 : 2);
  return <Sheet label={t('note_t', { name: c.name })} onClose={onClose}><form className="stack" style={{ gap: 10 }} onSubmit={(e) => { e.preventDefault(); setErr(''); void send(text.trim(), about, (x) => setErr(errText(x))); }}>
    {photo && <div className="notepic"><Photo path={photo} fallback={null} /></div>}
    {q && <div className="prompt"><small>{t('q' + q[0])}</small><p>{q[1]}</p></div>}
    <textarea className="rtext" maxLength={200} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('note_ph')} aria-label={t('note_ph')} />
    {!text && !photo && ideas.map((s) => <button key={s} type="button" className="opener" style={{ margin: 0 }} onClick={() => setText(s)}>{s}</button>)}
    {err && <p className="err" role="alert">{err}</p>}
    <p className="hint" style={{ margin: 0 }}>{t('note_d', { name: c.name })}</p>
    <button className="btn b-pri full" disabled={busy || !text.trim()}><Icon n="heart" s={18} />{t('note_send')}</button></form></Sheet>;
}

/** Lời nhắn người khác gửi kèm, hiện trên thẻ của họ. */
export function LikeNote({ like, report }: { like: Like; report?: () => void }) {
  const t = useT();
  if (!like.note) return null;
  return <div className="note"><div className="noteh"><small>{like.photo ? t('note_my_photo') : like.quote ? t('note_my', { q: like.quote }) : t('note_to')}</small>
    {report && <button className="ib" onClick={report} aria-label={t('report_t')} title={t('report_t')}><Icon n="flag" s={16} /></button>}</div>
    <div className="noteb">{like.photo && <span className="notepic s"><Photo path={like.photo} fallback={null} /></span>}<p>{like.note}</p></div></div>;
}
