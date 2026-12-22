'use client';
import { useState } from 'react';
import { rpc } from '@/lib/api';
import { go, useApp, useLoad, useT } from '@/lib/app';
import type { Chat, Daily, Game, MatchRow } from '@/lib/types';
import { Bup } from '@/components/Bup';
import { Icon } from '@/components/Icon';
import { Avatar, Header, Loading } from '@/components/ui';

export function Play() {
  const t = useT(), { fail } = useApp(), [text, setText] = useState('');
  const { data, setData, error, load } = useLoad(async () => {
    const [d, m] = await Promise.all([rpc<Daily>('daily_state'), rpc<MatchRow[]>('my_matches')]);
    return { d, m: m.filter((x) => !x.ended) };
  }, [], 'play');
  if (!data) return <Loading error={error} retry={load} />;
  const { d, m } = data;
  return <><Header title={t('play')} /><div className="pad stack">
    <form className="card stack" style={{ padding: 18, gap: 10 }} onSubmit={async (e) => {
      e.preventDefault();
      try { setData({ m, d: await rpc<Daily>('daily_answer', { body: text }) }); } catch (x) { fail(x); }
    }}><small style={{ color: 'var(--plum)', fontWeight: 700 }}>{t('daily')}</small><h2 style={{ fontSize: 20, lineHeight: 1.3 }}>{t('d' + d.q)}</h2>
      {d.mine ? <><p><b style={{ color: 'var(--pri)' }}>{t('you')}:</b> {d.mine}</p>{d.others.map((o, i) => <p key={i}><b style={{ color: 'var(--plum)' }}>{o.name}:</b> {o.body}</p>)}{!d.others.length && <p className="hint">{t('daily_none')}</p>}</>
        : <><input className="input" maxLength={200} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('answer_ph')} aria-label={t('answer_ph')} /><p className="hint" style={{ margin: 0 }}>{t('daily_wait')}</p><button className="btn b-pri" disabled={!text.trim()}>{t('send')}</button></>}</form>
    <p className="sect-t" style={{ margin: '4px 0 0' }}>{t('game_with')}</p>
    {!m.length && <p className="muted">{t('game_none')}</p>}
    <div className="gl">{m.map((x) => <button key={x.id} className="gitem" onClick={() => go('game/' + x.id)}><Avatar c={x.other} s={52} /><span style={{ flex: 1 }}><b>{x.other.name}</b><small>{t('game')}</small></span><Icon n="next" s={18} /></button>)}</div></div></>;
}

export function GameScreen({ id }: { id: string }) {
  const t = useT(), { fail } = useApp(), [picks, setPicks] = useState('');
  const { data, setData, error, load } = useLoad(async () => {
    const [g, c] = await Promise.all([rpc<Game>('game_state', { m: id }), rpc<Chat>('get_chat', { m: id })]);
    return { g, name: c.other.name };
  }, [id]);
  if (!data) return <Loading error={error} retry={load} />;
  const { g, name } = data, i = picks.length;
  const pick = async (v: string) => {
    const all = picks + v;
    if (all.length > 8) return;
    setPicks(all);
    if (all.length === 8) try { setData({ name, g: await rpc<Game>('game_answer', { m: id, answers: all }) }); } catch (e) { setPicks(picks); fail(e); }
  };
  const same = g.mine && g.theirs ? [...g.mine].filter((x, k) => x === g.theirs![k]).length : 0;
  return <><Header title={`${t('game')} · ${name}`} back="choi" /><div className="pad stack">
    {!g.mine ? <div className="gframe"><div className="gh"><Icon n="game" s={18} />{t('game')}<span>{t('g_n', { i: Math.min(i + 1, 8), n: 8 })}</span></div>
      <div className="gb"><div className="prog"><i style={{ width: (i / 8) * 100 + '%' }} /></div>{i < 8 && <><div className="q">{t('gq' + i)}</div><div className="gopts">{['a', 'b'].map((v) => <button key={i + v} className="gopt" onClick={() => pick(v)}>{t(`gq${i}${v}`)}</button>)}</div></>}</div></div>
      : <><div className="card" style={{ padding: 16, display: 'flex', gap: 12, alignItems: 'center' }}><Bup mood={g.theirs ? 'vui' : 'chao'} size={64} /><b>{g.theirs ? t('g_same', { n: same }) : t('g_done', { name })}</b></div>
        <div className="mlist">{[...g.mine].map((v, k) => <div key={k} className="prompt"><small>{t('gq' + k)}</small><p>{t('you')}: {t(`gq${k}${v}`)}</p>{g.theirs && <p style={{ color: g.theirs[k] === v ? 'var(--pri)' : 'var(--plum)' }}>{name}: {t(`gq${k}${g.theirs[k]}`)}</p>}</div>)}</div>
        <button className="btn b-pri full" onClick={() => go('chat/' + id)}>{t('g_tell', { name })}</button></>}
  </div></>;
}
