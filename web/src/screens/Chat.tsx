'use client';
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { askBup, rpc, sb } from '@/lib/api';
import { clearCache, go, useApp, useErrorText, useLoad, usePrefs, useProfile, useT } from '@/lib/app';
import { REACTIONS, THEMES, type BupAnswer, type BupState, type Chat, type MatchRow, type Msg } from '@/lib/types';
import { bupLines, openers, pronouns, type BupTopic } from '@/lib/social';
import { getDraft, saveDraft } from '@/lib/draft';
import { Bup } from '@/components/Bup';
import { Icon } from '@/components/Icon';
import { Avatar, Chips, Header, Loading, STICKERS, Sheet, useWhere } from '@/components/ui';
import { ReportSheet } from './Report';

const time = (at: string, lang: string) => {
  const d = new Date(at), today = d.toDateString() === new Date().toDateString();
  return new Intl.DateTimeFormat(lang, today ? { hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'numeric' }).format(d);
};

/** Mốc giờ giữa các tin: "hôm nay 14:05", "hôm qua 09:10", "20/12 21:30". */
const stamp = (at: string, lang: string) => {
  const d = new Date(at), day = (x: Date) => Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()) / 864e5, ago = day(d) - day(new Date());
  const date = ago > -2 ? new Intl.RelativeTimeFormat(lang, { numeric: 'auto' }).format(ago, 'day') : new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'numeric' }).format(d);
  return `${date} ${clock(at, lang)}`;
};
const clock = (at: string, lang: string) => new Intl.DateTimeFormat(lang, { hour: '2-digit', minute: '2-digit' }).format(new Date(at));
const gap = (a: Msg, b: Msg) => Date.parse(b.at) - Date.parse(a.at) > 30 * 60_000 || new Date(a.at).toDateString() !== new Date(b.at).toDateString();

/** Realtime chỉ báo "có tin mới"; mất kết nối thì hỏi lại định kỳ nên tin không bị lỡ. */
function useLive(name: string, filter: string | undefined, load: () => void) {
  const fn = useRef(load);
  fn.current = load;
  useEffect(() => {
    let live = false, n = 0;
    const ch = sb().channel(name).on('postgres_changes', { event: '*', schema: 'app', table: 'messages', filter }, () => fn.current())
      .subscribe((s) => { live = s === 'SUBSCRIBED'; });
    const every = setInterval(() => { if (!document.hidden && (!live || ++n % 5 === 0)) fn.current(); }, 4000);
    const wake = () => { if (!document.hidden) fn.current(); };
    document.addEventListener('visibilitychange', wake);
    return () => { clearInterval(every); document.removeEventListener('visibilitychange', wake); void sb().removeChannel(ch); };
  }, [name, filter]);
}

export function Inbox({ open }: { open?: string }) {
  const t = useT(), { lang } = usePrefs();
  const { data, error, load } = useLoad(() => rpc<MatchRow[]>('my_matches'), [], 'matches');
  useLive('inbox', undefined, load);
  if (!data) return <Loading error={error} retry={load} />;
  const text = (r: MatchRow) => r.last.recalled ? t(r.last.mine ? 'recalled_me' : 'recalled') : r.last.kind === 'sticker' ? t('sticker')
    : r.last.kind === 'sys' ? (r.last.body === 'matched' ? t('sys_matched') : r.last.mine ? t('sys_game_me') : t('sys_game', { name: r.other.name })) : r.last.body;
  return <><Header title={t('tab_tin')} /><div className="pad">{!data.length && <div className="empty"><Bup mood="ngai" /><p>{t('no_chat')}</p><button className="btn b-sec" onClick={() => go('')}>{t('today')}</button></div>}
    <div className="mlist">{data.map((x) => (x.id === open ? { ...x, unread: 0 } : x)).map((r) => <button key={r.id} className={'mrow' + (open === r.id ? ' on' : '')} aria-current={open === r.id ? 'true' : undefined} onClick={() => go('chat/' + r.id)}><Avatar c={r.other} s={54} />
      <span className="tx"><b>{r.other.name}</b><small style={{ fontWeight: r.unread ? 700 : 400 }}>{text(r)}</small>{!r.ended && r.last.mine === false && <span className="turn">{t('your_turn')}</span>}</span>
      <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}><small className="muted" style={{ fontSize: 12 }}>{time(r.last.at, lang)}</small>{r.unread > 0 && <span className="dotn" />}</span></button>)}</div></div></>;
}

export function ChatScreen({ id }: { id: string }) {
  const t = useT(), me = useProfile(), { lang } = usePrefs(), { toast, fail } = useApp(), text = useErrorText(), where = useWhere();
  const [chat, setChat] = useState<Chat | null>(null), [old, setOld] = useState<Msg[]>([]), [more, setMore] = useState(true), [error, setError] = useState<unknown>(null);
  const [draft, setText] = useState(''), [reply, setReply] = useState<Msg | null>(null), [warn, setWarn] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const [sel, setSel] = useState<number | null>(null), [panel, setPanel] = useState<'' | 'bup' | 'stk' | 'theme' | 'bye' | 'report'>(''), [bye, setBye] = useState(0);
  const [away, setAway] = useState(false), setDraft = (s: string) => { setText(s); saveDraft(id, s); };
  const box = useRef<HTMLDivElement>(null), input = useRef<HTMLTextAreaElement>(null), stick = useRef(true), read = useRef(0), seq = useRef(0);

  const load = useCallback(async () => {
    const n = ++seq.current;
    try {
      const c = await rpc<Chat>('get_chat', { m: id });
      if (n !== seq.current) return; // đã có lần tải mới hơn
      // Tin bị đẩy khỏi 50 tin mới nhất được giữ lại để lịch sử không bị hở.
      setChat((p) => {
        const first = c.messages[0]?.id ?? 0, gone = p ? p.messages.filter((x) => x.id < first) : [];
        if (gone.length) setOld((o) => [...o, ...gone.filter((g) => !o.some((x) => x.id === g.id))]);
        return c;
      });
      setError(null);
      const last = c.messages.at(-1)?.id ?? 0;
      if (last > read.current && !document.hidden) { read.current = last; await rpc('mark_read', { m: id, upto: last }); }
    } catch (e) { if (n === seq.current) setError(e); }
  }, [id]);
  useEffect(() => {
    void load();
    setText(getDraft(id));
  }, [id, load]);
  useLive('chat-' + id, 'match_id=eq.' + id, load);
  const lastId = chat?.messages.at(-1)?.id;
  useLayoutEffect(() => { if (stick.current && box.current) box.current.scrollTop = box.current.scrollHeight; }, [lastId, panel]);

  if (!chat) return <div className="scr"><Loading error={error} retry={load} /></div>;
  const o = chat.other, all = [...old, ...chat.messages], real = all.filter((m) => m.kind !== 'sys');
  const lastMine = [...real].reverse().find((m) => m.mine);

  const send = async (p: { body?: string; sticker?: number; confirmed?: boolean }) => {
    if (busy) return;
    setBusy(true); stick.current = true;
    try {
      const r = await rpc<{ warn?: string }>('send_message', { m: id, reply_to: reply?.id ?? null, ...p });
      if (r.warn) setWarn(r.warn);
      else { setWarn(null); setReply(null); setPanel(''); if (p.body) setDraft(''); await load(); }
    } catch (e) { fail(e); if (e instanceof Error && e.message === 'ended') await load(); }
    setBusy(false);
  };
  const act = async (f: () => Promise<unknown>, ok?: string) => {
    setSel(null);
    try { await f(); if (ok) toast(t(ok)); await load(); } catch (e) { fail(e); }
  };
  const submit = () => { if (draft.trim()) void send({ body: draft.trim() }); };

  return <div className={'chat ct-' + chat.theme}>
    <div className="chead"><button className="ib cback" onClick={() => go('tin')} aria-label={t('back')}><Icon n="back" /></button><Avatar c={o} s={42} />
      <button className="nm" style={{ border: 0, background: 'none', textAlign: 'left', color: 'inherit', padding: 0, minHeight: 44 }} onClick={() => go('person/' + o.id)}><b>{o.name}, {o.age}</b><small>{where(o)}</small></button>
      {!chat.ended && <button className="ib" onClick={() => go('game/' + id)} aria-label={t('game')} title={t('game')}><Icon n="dice" /></button>}
      <button className="ib" onClick={() => setPanel('theme')} aria-label={t('chat_opts')} title={t('chat_opts')}><Icon n="more" w={3} /></button>
      <button className="ib" onClick={() => setPanel('report')} aria-label={t('report_t')} title={t('report_t')} style={{ color: 'var(--dan)' }}><Icon n="flag" /></button></div>
    <div className="msgs" ref={box} role="log" onScroll={(e) => { const b = e.currentTarget; stick.current = b.scrollHeight - b.scrollTop - b.clientHeight < 80; setAway(!stick.current); }}>
      {more && all.length >= 50 && <button className="linkb" style={{ alignSelf: 'center', minHeight: 44 }} onClick={async () => {
        try { const c = await rpc<Chat>('get_chat', { m: id, before_id: all[0].id }); stick.current = false; setOld([...c.messages, ...old]); if (c.messages.length < 50) setMore(false); } catch (e) { fail(e); }
      }}>{t('older')}</button>}
      {all.map((m, k) => <Fragment key={m.id}>{(!k || gap(all[k - 1], m)) && <small className="tm">{stamp(m.at, lang)}</small>}<Bubble m={m} cont={k > 0 && follows(all[k - 1], m)} name={o.name} open={sel === m.id} toggle={() => setSel(sel === m.id ? null : m.id)} report={() => setPanel('report')}
        react={(emoji) => act(() => rpc('react', { msg: m.id, emoji }))} reply={() => { setReply(m); setSel(null); input.current?.focus(); }} recall={() => act(() => rpc('recall_message', { msg: m.id }), 'recall_ok')} /></Fragment>)}
      {lastMine && chat.seen >= lastMine.id && real.at(-1) === lastMine && <small className="seen">{t('seen')}</small>}
    </div>
    {away && <div className="tonew"><button className="ib" onClick={() => { stick.current = true; box.current?.scrollTo({ top: box.current.scrollHeight, behavior: 'smooth' }); }} aria-label={t('to_new')} title={t('to_new')}><Icon n="down" s={20} /></button></div>}
    {error != null && <p className="err" role="alert" style={{ padding: '6px 14px' }}>{text(error)}</p>}
    {chat.ended ? <div className="endbar">{t('ended')}</div> : <>
      {!real.length && !draft && <div className="sug"><span className="lbl"><Icon n="spark" s={14} />{t('sug')}</span>{openers(me, o, lang).map((s) => <button key={s} onClick={() => { setDraft(s); input.current?.focus(); }}>{s}</button>)}</div>}
      {reply && <div className="rbar"><Icon n="reply" s={15} /><span>{reply.body ?? t('sticker')}</span><button className="ib" onClick={() => setReply(null)} aria-label={t('unreply')}><Icon n="x" s={16} /></button></div>}
      <div className="comp"><button className="ib" aria-expanded={panel === 'stk'} onClick={() => setPanel(panel === 'stk' ? '' : 'stk')} aria-label={t('sticker')}><Icon n="smile" /></button>
        <button className="ib" onClick={() => setPanel('bup')} aria-label={t('bup')} title={t('bup')}><Bup size={34} /></button>
        <textarea ref={input} rows={1} maxLength={1000} value={draft} placeholder={t('msg_ph')} aria-label={t('msg_ph')} onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia('(pointer: fine)').matches) { e.preventDefault(); submit(); } }} />
        <button className="ib send" disabled={busy || !draft.trim()} onClick={submit} aria-label={t('send')}><Icon n="send" /></button></div>
      {panel === 'stk' && <div className="stkp"><div className="sgrid">{STICKERS.map(([m, cup], i) => <button key={i} disabled={busy} onClick={() => send({ sticker: i })}><Bup mood={m} size={52} cup={cup} /><small>{t('stk' + i)}</small></button>)}</div></div>}</>}
    {warn && <Sheet label={t(`w_${warn}_t`)} onClose={() => setWarn(null)}><div className="row" style={{ display: 'flex', gap: 12, alignItems: 'center' }}><Bup mood="canh" size={64} /><p>{t(`w_${warn}_d`)}</p></div>
      <div className="stack" style={{ marginTop: 14, gap: 8 }}><button className="btn b-pri full" onClick={() => { setWarn(null); input.current?.focus(); }}>{t('w_no')}</button>
        <button className="btn b-ghost full" disabled={busy} onClick={() => send({ body: draft.trim(), confirmed: true })}>{t('w_yes')}</button></div></Sheet>}
    {panel === 'bup' && <BupSheet chat={chat} onClose={() => setPanel('')} pick={(s) => { setDraft(s); setPanel(''); }} />}
    {panel === 'theme' && <Sheet label={t('chat_opts')} onClose={() => setPanel('')}><p className="sect-t" style={{ margin: 0 }}>{t('theme')}</p><p className="muted" style={{ fontSize: 14 }}>{t('theme_d')}</p><div className="thg">{THEMES.map((x) =>
      <button key={x} className={`thc chat-pv ct-${x}` + (chat.theme === x ? ' on' : '')} aria-pressed={chat.theme === x} onClick={() => { setPanel(''); void act(() => rpc('set_theme', { m: id, theme: x })); }}><span className="pv"><i /><i /></span><b style={{ paddingBottom: 8 }}>{t('th_' + x)}</b></button>)}</div>
      {!chat.ended && <button className="btn b-soft full" style={{ marginTop: 14 }} onClick={() => setPanel('bye')}><Icon n="heart" s={18} />{t('bye')}</button>}</Sheet>}
    {panel === 'bye' && <Sheet label={t('bye')} onClose={() => setPanel('')}><p className="muted" style={{ fontSize: 14 }}>{t('bye_d')}</p>
      {[0, 1, 2].map((i) => <button key={i} className={'opt' + (bye === i ? ' on' : '')} aria-pressed={bye === i} onClick={() => setBye(i)}><span className="dot" />{t('bye' + i)}</button>)}
      <button className="btn b-pri full" style={{ marginTop: 14 }} onClick={() => { setPanel(''); void act(() => rpc('end_chat', { m: id, body: t('bye' + bye) }), 'bye_ok'); }}>{t('send')}</button></Sheet>}
    {panel === 'report' && <ReportSheet who={o} onClose={() => setPanel('')} onDone={() => { clearCache(); go('tin'); }} />}
  </div>;
}

/** Tin liền trước cùng người gửi, không có gì chen giữa: xếp sát lại cho dễ đọc. */
const follows = (a: Msg, b: Msg) => a.kind !== 'sys' && b.kind !== 'sys' && a.mine === b.mine && !a.reaction && !a.flag && !a.recalled && !gap(a, b);

function Bubble({ m, cont, name, open, toggle, react, reply, recall, report }: { m: Msg; cont: boolean; name: string; open: boolean; toggle: () => void; react: (e: string) => void; reply: () => void; recall: () => void; report: () => void }) {
  const t = useT(), { lang } = usePrefs(), me = (m.mine ? ' me' : ' them') + (cont ? ' cont' : '');
  if (m.kind === 'sys') return <div className="sys">{m.body === 'matched' ? t('sys_matched') : m.mine ? t('sys_game_me') : t('sys_game', { name })}</div>;
  if (m.recalled) return <div className={'recall' + (m.mine ? ' me' : '')}><Icon n="undo" s={14} />{t(m.mine ? 'recalled_me' : 'recalled')}</div>;
  const s = m.sticker != null ? STICKERS[m.sticker] : null;
  return <>
    <button className={'bub' + me + (s ? ' stk' : '')} aria-expanded={open} title={t('options')} onClick={toggle}>
      {m.reply && <span className="qrep">{m.reply}</span>}{s ? <span className="stkmsg"><Bup mood={s[0]} size={86} cup={s[1]} /><span>{t('stk' + m.sticker)}</span></span> : m.body}</button>
    {m.reaction && <span className={'rx' + (m.mine ? ' me' : '')}>{m.reaction}</span>}
    {open && <small className={'btm' + (m.mine ? ' me' : '')}>{clock(m.at, lang)}</small>}
    {open && <div className={'mact' + (m.mine ? ' me' : '')}>{!m.mine && REACTIONS.map((e) => <button key={e} onClick={() => react(e)} aria-label={e}>{e}</button>)}
      <button onClick={reply} aria-label={t('reply')}><Icon n="reply" s={18} /></button>
      {m.mine && Date.now() - Date.parse(m.at) < 120_000 && <button className="rcl" onClick={recall} aria-label={t('recall')}><Icon n="trash" s={18} /></button>}</div>}
    {m.flag && <div className="flagin"><Icon n="alert" s={15} /><span>{t('f_' + m.flag)}</span><button onClick={report}>{t('report')}</button></div>}</>;
}

function BupSheet({ chat, onClose, pick }: { chat: Chat; onClose: () => void; pick: (s: string) => void }) {
  const t = useT(), me = useProfile(), { lang } = usePrefs(), o = chat.other;
  const [topic, setTopic] = useState<BupTopic>(chat.messages.some((m) => m.kind !== 'sys') ? 'stuck' : 'open');
  return <Sheet label={t('bup')} onClose={onClose}><p className="muted" style={{ fontSize: 14, marginBottom: 10 }}>{t('bup_d')}</p>
    <Chips label={t('bup')} list={[['open', t('bup_open')], ['stuck', t('bup_stuck')], ['meet', t('bup_meet')]]} on={(v) => v === topic} pick={setTopic} />
    {bupLines(topic, me, o, lang).map((s) => <button key={s} className="opener" onClick={() => pick(s)}>{s}</button>)}
    <BupAI chat={chat} topic={topic} pick={pick} />
    <p className="hint">{t('opener_d')} {t('bup_addr', { name: o.name, ...pronouns(me, o) })}</p>
    {topic === 'meet' && <p className="hint">{t('tip0')}. {t('tip0d')}</p>}</Sheet>;
}

/** Phần dùng AI: chỉ hiện khi chủ web đã bật, chỉ gửi đi khi người dùng đồng ý và bấm hỏi. */
function BupAI({ chat, topic, pick }: { chat: Chat; topic: BupTopic; pick: (s: string) => void }) {
  const t = useT(), me = useProfile(), { lang } = usePrefs(), text = useErrorText();
  const [st, setSt] = useState<BupState | null>(null), [q, setQ] = useState(''), [busy, setBusy] = useState(false), [ans, setAns] = useState<BupAnswer | null>(null), [err, setErr] = useState('');
  const load = useCallback(() => rpc<BupState>('bup_state').then(setSt, () => {}), []);
  useEffect(() => { void load(); }, [load]);
  if (!st?.on) return null;
  const run = async (f: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true); setErr('');
    try { await f(); } catch (e) { setErr(text(e)); }
    await load(); setBusy(false);
  };
  return <section className="bupai" aria-label={t('ai_t')}><b><Icon n="spark" s={16} />{t('ai_t')}</b>
    {!st.consent ? <><p className="hint">{t('ai_c')} <button className="linkb" onClick={() => window.open('#/policy', '_blank')}>{t('policy')}</button></p>
      <button className="btn b-soft full" disabled={busy} onClick={() => run(() => rpc('bup_consent', { agree: true }))}>{t('ai_yes')}</button></>
      : <><textarea className="rtext" maxLength={300} value={q} placeholder={t('ai_ph')} aria-label={t('ai_ph')} onChange={(e) => setQ(e.target.value)} />
        <button className="btn b-pri full" disabled={busy || !st.left} onClick={() => run(async () => { setAns(null); setAns(await askBup({ match: chat.id, topic, question: q.trim(), lang, ...pronouns(me, chat.other) })); })}>{t(busy ? 'ai_busy' : 'ai_go')}</button>
        <div role="status">{ans && ('safety' in ans ? <p>{t(`w_${ans.safety}_d`)}</p> : <><p>{ans.advice}</p>{ans.lines.map((s) => <button key={s} className="opener" onClick={() => pick(s)}>{s}</button>)}</>)}</div>
        <p className="hint">{t('ai_left', { n: st.left })} {t('ai_hint')} <button className="linkb" disabled={busy} onClick={() => run(async () => { await rpc('bup_consent', { agree: false }); setAns(null); })}>{t('ai_no')}</button></p></>}
    {err && <p className="err" role="alert">{err}</p>}</section>;
}
