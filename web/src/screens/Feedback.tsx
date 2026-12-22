'use client';
import { useEffect, useState } from 'react';
import { rpc } from '@/lib/api';
import { useApp, useLoad, usePrefs, useT } from '@/lib/app';
import { CATEGORIES, type Feedback } from '@/lib/types';
import { Bup, type Mood } from '@/components/Bup';
import { Chips, Header, Row, Switch } from '@/components/ui';

export const FACES: Mood[] = ['canh', 'ngai', 'ngu', 'chao', 'vui'];

export function FeedbackScreen() {
  const t = useT(), { lang } = usePrefs(), { fail, refresh, me } = useApp();
  const [rating, setRating] = useState<number | null>(null), [cat, setCat] = useState<(typeof CATEGORIES)[number]>('idea'), [body, setBody] = useState('');
  const [contact, setContact] = useState(true), [sent, setSent] = useState(false), [busy, setBusy] = useState(false);
  const { data: mine, load } = useLoad(() => rpc<Feedback[]>('my_feedback'), []);
  const unseen = me.replies > 0;
  useEffect(() => { if (mine && unseen) void refresh(); }, [mine, unseen, refresh]);
  return <><Header title={t('fb')} back="hoso" /><div className="pad stack">
    {sent ? <div className="empty"><Bup mood="vui" size={120} /><h4>{t('fb_ok')}</h4><p>{t('fb_ok_d')}</p><button className="btn b-pri" onClick={() => { setSent(false); setBody(''); setRating(null); }}>{t('fb_again')}</button></div>
      : <form className="stack" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true);
        try { await rpc('send_feedback', { rating, category: cat, body, contact, screen: 'feedback', lang }); setSent(true); await load(); } catch (x) { fail(x); }
        setBusy(false);
      }}>
        <div className="card" style={{ padding: 14, display: 'flex', gap: 10, alignItems: 'center', background: 'var(--pri-soft)', boxShadow: 'none' }}><Bup size={52} /><p style={{ fontSize: 14 }}>{t('fb_hi')}</p></div>
        <div><p className="lab">{t('fb_rate')}</p><div className="rate" role="group" aria-label={t('fb_rate')}>{FACES.map((m, i) => <button type="button" key={m} className={rating === i + 1 ? 'on' : ''} aria-pressed={rating === i + 1} onClick={() => setRating(rating === i + 1 ? null : i + 1)}><Bup mood={m} size={40} />{t('r' + (i + 1))}</button>)}</div></div>
        <div><p className="lab">{t('fb_about')}</p><Chips label={t('fb_about')} list={CATEGORIES.map((c) => [c, t('c_' + c)])} on={(v) => v === cat} pick={setCat} /></div>
        <textarea className="rtext" style={{ minHeight: 120 }} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} placeholder={t(cat === 'bug' ? 'fb_ph_bug' : 'fb_ph')} aria-label={t('fb_body')} />
        <div className="grp" style={{ margin: 0 }}><Row icon="chat" title={t('fb_contact')} sub={t('fb_contact_d')} right={<Switch on={contact} set={setContact} label={t('fb_contact')} />} /></div>
        <button className="btn b-pri full" disabled={busy || (rating == null && !body.trim())}>{t('fb_send')}</button></form>}
    {!!mine?.length && <><p className="sect-t" style={{ marginBottom: 0 }}>{t('fb_mine')}</p>{mine.map((f) => <article key={f.id} className="fbi"><div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><b style={{ flex: 1 }}>{t('c_' + f.category)}</b><span className="badge bd-pri" style={{ paddingLeft: 10 }}>{t('fb_' + f.status)}</span></div>
      {f.body && <p className="pre">{f.body}</p>}{f.reply && <div className="rep"><b>{t('fb_reply')}</b><p className="pre">{f.reply}</p></div>}</article>)}</>}
  </div></>;
}
