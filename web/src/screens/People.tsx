'use client';
import { useState, type ReactNode } from 'react';
import { rpc } from '@/lib/api';
import { clearCache, go, useApp, useLoad, usePrefs, useProfile, useT } from '@/lib/app';
import type { Card, Chat } from '@/lib/types';
import { openers } from '@/lib/social';
import { Bup } from '@/components/Bup';
import { Icon } from '@/components/Icon';
import { passLater, undoPass, usePassed } from '@/lib/pass';
import { saveDraft } from '@/lib/draft';
import { Avatar, Badges, BigPhoto, Compat, Header, Loading, tintOf, useWhere } from '@/components/ui';
import { ReportSheet } from './Report';

function useSwipe(after: (id: string, liked: boolean) => void, undone?: () => void) {
  const t = useT(), { toast, fail } = useApp(), [busy, setBusy] = useState(false);
  return { busy, swipe: async (id: string, liked: boolean) => {
    if (busy) return;
    if (!liked) {
      passLater(id, () => rpc('swipe', { target: id, liked }));
      toast(t('passToast'), { label: t('undo'), run: () => { undoPass(id); undone?.(); } });
      return after(id, false);
    }
    setBusy(true);
    try {
      undoPass(id);
      const m = await rpc<string | null>('swipe', { target: id, liked });
      if (m) go('matched/' + m);
      else { toast(t('likedToast')); after(id, true); }
    } catch (e) { fail(e); }
    setBusy(false);
  } };
}

const Tags = ({ c }: { c: Card }) => {
  const t = useT(), me = useProfile();
  const both = (x: Card['tags'][number]) => c.id !== me.id && me.tags.includes(x);
  return <div className="kv">{[...c.tags].sort((a, b) => Number(both(b)) - Number(both(a))).map((x) => <span key={x} className={'tag' + (both(x) ? ' on' : '')}>{both(x) && <Icon n="check" s={14} w={3} />}{t('t_' + x)}</span>)}</div>;
};
const Prompt = ({ q, a }: { q: number; a: string }) => {
  const t = useT();
  return a ? <div className="prompt"><small>{t('q' + q)}</small><p>{a}</p></div> : null;
};

export function Suggestions() {
  const t = useT(), me = useProfile(), { lang } = usePrefs(), where = useWhere(), { fail } = useApp();
  const { data, setData, error, load } = useLoad(() => rpc<Card[]>('suggestions'), [], 'suggestions');
  const { swipe, busy } = useSwipe((id, liked) => { if (liked) setData((d) => d && d.filter((c) => c.id !== id)); }), passed = usePassed();
  const [rated, setRated] = useState(false);
  if (!data) return <Loading error={error} retry={load} />;
  const list = data.filter((c) => !passed.has(c.id));
  const rate = (rating: number) => rpc('send_feedback', { rating, category: 'other', body: '', contact: false, screen: 'suggestions', lang }).then(() => setRated(true), fail);
  return <>
    <Header title={t('today')}><button className="ib" onClick={() => go('feedback')} aria-label={t('fb')} title={t('fb')}><Icon n="mail" /></button>
      <button className="ib" onClick={() => go('safety')} aria-label={t('safety')} title={t('safety')}><Icon n="shield" /></button></Header>
    <div className="pad wide">
      {!me.photos.length && !me.tags.length && <div className="card" style={{ padding: '12px 14px', display: 'flex', gap: 10, alignItems: 'center', marginBottom: 14, background: 'var(--pri-soft)', boxShadow: 'none' }}>
        <Bup size={44} /><p style={{ fontSize: 14, flex: 1 }}>{t('complete')}</p><button className="btn b-soft b-sm" onClick={() => go('edit')}>{t('complete_go')}</button></div>}
      {list.length > 0 && <div className="cards">{list.map((c) => <article key={c.id} className="card pcard">
        <button className={'ph' + tintOf(c)} onClick={() => go('person/' + c.id)}><BigPhoto c={c} s={150} />{c.photos.length > 1 && <span className="pcount">1/{c.photos.length}</span>}
          <span className="meta" style={{ display: 'block' }}><b style={{ fontSize: 22, display: 'block' }}>{c.name}, {c.age}</b><span style={{ fontSize: 14 }}>{where(c)}</span></span></button>
        <div className="bd"><Badges c={c} /><Prompt q={c.q1} a={c.a1} />{c.tags.length > 0 && <Tags c={c} />}
          <div className="acts"><button className="btn b-soft" disabled={busy} onClick={() => swipe(c.id, false)}>{t('later')}</button>
            <button className="btn b-pri" disabled={busy} onClick={() => swipe(c.id, true)}><Icon n="heart" s={18} />{t('like')}</button></div></div></article>)}</div>}
      {!list.length && <div className="empty"><Bup mood="ngu" /><h4>{t('empty_t')}</h4><p>{t('empty_d')}</p><button className="btn b-sec" onClick={() => go('choi')}>{t('empty_go')}</button>
        <div className="fbq">{rated ? <span className="muted">{t('fit_ok')}</span> : <><span className="muted" style={{ width: '100%' }}>{t('fit_q')}</span>
          <button onClick={() => rate(4)}>{t('fit_y')}</button><button onClick={() => rate(2)}>{t('fit_n')}</button></>}</div></div>}
    </div></>;
}

/** Nội dung hồ sơ, dùng cho cả người khác lẫn bản xem trước của chính mình. */
function Person({ c, corner, acts }: { c: Card; corner?: ReactNode; acts: ReactNode }) {
  const t = useT(), where = useWhere(), me = useProfile(), [i, setI] = useState(0), n = c.photos.length;
  return <div className="detail"><div className={'hero2' + tintOf(c)}><BigPhoto c={c} i={i} s={210} />
    {n > 1 && <><button className="hnext" onClick={() => setI((i + 1) % n)} aria-label={t('next_photo')} /><div className="hbars" aria-hidden="true">{c.photos.map((p, k) => <i key={p} className={k === i ? 'on' : ''} />)}</div></>}
    <button className="ib" style={{ left: 12 }} onClick={() => history.back()} aria-label={t('back')}><Icon n="back" /></button>{corner}</div>
    <div className="pad"><h1 style={{ fontSize: 28 }}>{c.name}, {c.age}</h1><p className="muted" style={{ marginBottom: 10 }}>{where(c)}</p><Badges c={c} />
      {n > 1 && <><p className="sect-t">{t('photos')}</p><div className="thumbs">{c.photos.map((p, k) => <button key={p} className="thumb" style={{ border: k === i ? '3px solid var(--pri)' : 0, padding: 0 }} onClick={() => setI(k)} aria-label={`${t('photos')} ${k + 1}`}><BigPhoto c={c} i={k} /></button>)}</div></>}
      <div className="stack" style={{ marginTop: 12, gap: 8 }}><Prompt q={c.q1} a={c.a1} /><Prompt q={c.q2} a={c.a2} /></div>
      {c.tags.length > 0 && <><p className="sect-t">{t('interests')}</p><Tags c={c} /></>}
      {c.style && <><p className="sect-t">{t('style')}</p><p>{t('s_' + c.style)}</p></>}
      {c.id !== me.id && <><p className="sect-t">{t('compat')}</p><Compat c={c} /></>}</div>
    <div className="sticky-acts">{acts}</div></div>;
}

export function Detail({ id }: { id: string }) {
  const t = useT();
  const { data: c, error, load } = useLoad(() => rpc<Card & { match_id: string | null }>('get_card', { target: id }), [id]);
  const { swipe, busy } = useSwipe(() => go(''), () => go('person/' + id));
  const [report, setReport] = useState(false);
  if (!c) return <Loading error={error} retry={load} />;
  return <><Person c={c} corner={<button className="ib" style={{ right: 12 }} onClick={() => setReport(true)} aria-label={t('report_t')}><Icon n="flag" /></button>}
    acts={c.match_id ? <button className="btn b-pri full" onClick={() => go('chat/' + c.match_id)}><Icon n="chat" s={18} />{t('chat')}</button> : <div className="acts"><button className="btn b-soft" disabled={busy} onClick={() => swipe(c.id, false)}>{t('later')}</button>
      <button className="btn b-pri" disabled={busy} onClick={() => swipe(c.id, true)}><Icon n="heart" s={18} />{t('like')}</button></div>} />
    {report && <ReportSheet who={c} onClose={() => setReport(false)} onDone={() => { clearCache(); go(c.match_id ? 'tin' : ''); }} />}</>;
}

export function Preview() {
  const t = useT(), me = useProfile();
  return <Person c={me} acts={<button className="btn b-pri full" onClick={() => go('edit')}><Icon n="edit" s={18} />{t('edit')}</button>} />;
}

export function Matched({ id }: { id: string }) {
  const t = useT(), me = useProfile(), { lang } = usePrefs();
  const { data, error, load } = useLoad(() => rpc<Chat>('get_chat', { m: id }), [id]);
  if (!data) return <Loading error={error} retry={load} />;
  const o = data.other;
  return <div className="match"><Bup mood="vui" size={110} /><h1 style={{ fontSize: 28 }}>{t('matched_t')}</h1><p className="muted">{t('matched_d', { name: o.name })}</p>
    <div className="pair"><Avatar c={me} s={84} /><Avatar c={o} s={84} /></div>
    <p className="sect-t">{t('opener_t', { name: o.name })}</p><p className="hint">{t('opener_d')}</p>
    {openers(me, o, lang).map((s) => <button key={s} className="opener" onClick={() => { saveDraft(id, s); go('chat/' + id); }}>{s}</button>)}
    <button className="btn b-pri full" style={{ marginTop: 14 }} onClick={() => go('chat/' + id)}><Icon n="chat" s={18} />{t('chat')}</button>
    <button className="btn b-ghost full" onClick={() => go('')}>{t('more')}</button></div>;
}
