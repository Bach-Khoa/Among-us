'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { configured, rpc, sb } from '@/lib/api';
import { reportJs, watchErrors } from '@/lib/errors';
import { AppCtx, Prefs, clearCache, go, useErrorText, useRoute, useT, useWide, type ToastAction } from '@/lib/app';
import type { MatchRow, Me } from '@/lib/types';
import { Bup } from '@/components/Bup';
import { AdminGate } from '@/components/AdminGate';
import { Icon, type IconName } from '@/components/Icon';
import { clearDrafts } from '@/lib/draft';
import { Loading } from '@/components/ui';
import { Onboarding, Policy, Soon, Welcome } from '@/screens/Start';
import { UNDO_MS, clearPassed } from '@/lib/pass';
import { Detail, Matched, Preview, Suggestions } from '@/screens/People';
import { ChatScreen, Inbox } from '@/screens/Chat';
import { GameScreen, Play } from '@/screens/Play';
import { EditProfile, ProfileScreen, Safety } from '@/screens/Profile';
import { FeedbackScreen } from '@/screens/Feedback';
import { Admin } from '@/screens/Admin';

// Chạy ngay khi tải mã, trước khi thư viện đăng nhập xoá tham số lỗi khỏi địa chỉ.
if (typeof window !== 'undefined') watchErrors();

export default function Page() {
  return <Prefs><Root /></Prefs>;
}

const TABS: [string, IconName][] = [['goiy', 'spark'], ['choi', 'game'], ['tin', 'chat'], ['hoso', 'user']];
const TAB_OF: Record<string, string> = { '': 'goiy', person: 'goiy', choi: 'choi', game: 'choi', tin: 'tin', chat: 'tin', matched: 'tin' };

function Root() {
  const t = useT(), text = useErrorText(), [route = '', id = ''] = useRoute();
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [msg, setMsg] = useState<{ text: string; action?: ToastAction } | null>(null);
  const wide = useWide();
  const [unread, setUnread] = useState(0), [likes, setLikes] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const toast = useCallback((s: string, action?: ToastAction) => {
    setMsg({ text: s, action });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMsg(null), action ? UNDO_MS : 3500);
  }, []);
  const fail = useCallback((e: unknown) => { reportJs(e); toast(text(e)); }, [toast, text]);
  const refresh = useCallback(async () => {
    try { setMe(await rpc<Me>('me')); setError(null); } catch (e) { reportJs(e); setError(e); }
  }, []);

  useEffect(() => {
    if (!configured) return;
    const { data } = sb().auth.onAuthStateChange((_, s) => {
      setSignedIn(Boolean(s));
      if (!s) { setMe(null); setUnread(0); setLikes(0); clearCache(); clearDrafts(); clearPassed(); }
    });
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => { if (signedIn) void refresh(); }, [signedIn, refresh]);

  const active = Boolean(me?.profile && !me.banned);
  useEffect(() => {
    if (!active) return;
    let on = true;
    const load = () => { if (document.hidden) return; rpc<MatchRow[]>('my_matches').then((r) => on && setUnread(r.filter((m) => m.unread && !(route === 'chat' && m.id === id)).length), () => {}); rpc<number>('likes_count').then((n) => on && setLikes(n), () => {}); };
    load();
    const every = setInterval(load, 30_000);
    return () => { on = false; clearInterval(every); };
  }, [active, route, id]);

  useEffect(() => { document.title = active && unread ? `(${unread}) Leaf` : 'Leaf'; }, [active, unread]);

  const ctx = useMemo(() => (me ? { me, refresh, toast, fail } : null), [me, refresh, toast, fail]);
  const box = (el: React.ReactNode) => <div className="app"><main><div className="scr">{el}</div></main></div>;

  if (route === 'policy') return box(<Policy />);
  if (!configured) return box(<Soon />);
  if (signedIn === false) return box(<Welcome />);
  if (!ctx) return box(<Loading error={error} retry={refresh} />);
  if (me!.banned) return box(<div className="center"><Bup mood="canh" /><p>{t('banned')}</p><button className="btn b-sec" onClick={() => sb().auth.signOut()}>{t('logout')}</button></div>);

  const tab = TAB_OF[route] ?? 'hoso';
  const screen = () => {
    switch (route) {
      case 'person': return <Detail key={id} id={id} />;
      case 'matched': return <Matched key={id} id={id} />;
      case 'choi': return <Play />;
      case 'game': return <GameScreen key={id} id={id} />;
      case 'tin': return <Inbox />;
      case 'hoso': return <ProfileScreen />;
      case 'preview': return <Preview />;
      case 'edit': return <EditProfile />;
      case 'safety': return <Safety />;
      case 'feedback': return <FeedbackScreen />;
      case 'admin': return me!.admin ? <AdminGate><Admin /></AdminGate> : <Suggestions />;
      default: return <Suggestions />;
    }
  };
  const full = route === 'chat' || route === 'matched', duo = wide && (route === 'chat' || route === 'tin');
  const chat = route === 'chat' ? <ChatScreen key={id} id={id} /> : <div className="center"><Bup mood="chao" size={110} /><p className="muted">{t('pick_chat')}</p></div>;
  return <AppCtx.Provider value={ctx}>
    {!me!.profile ? box(<Onboarding />) : <div className={'app nav' + (full ? ' full' : '')}>
      <main>{duo ? <div className="duo"><div className="scr"><Inbox open={id} /></div><div className="duo-chat">{chat}</div></div> : route === 'chat' ? chat : <div className="scr" key={route + id}>{screen()}</div>}</main>
      <nav className="bnav" aria-label="Leaf"><div className="logo"><Bup size={34} />Leaf</div>{TABS.map(([k, i]) =>
        <button key={k} className={tab === k ? 'on' : ''} aria-current={tab === k ? 'page' : undefined} onClick={() => go(k === 'goiy' ? '' : k)}>
          <Icon n={i} />{t('tab_' + k)}{k === 'goiy' && tab !== k && likes > 0 && <span className="count">{likes}</span>}{k === 'tin' && unread > 0 && <span className="count">{unread}</span>}{k === 'hoso' && me!.replies > 0 && <span className="count">{me!.replies}</span>}</button>)}</nav>
    </div>}
    {msg && <div className={'toast' + (full || route === 'edit' ? ' top' : '')} role="status"><span>{msg.text}</span>{msg.action && <button onClick={() => { setMsg(null); msg.action!.run(); }}>{msg.action.label}</button>}</div>}
  </AppCtx.Provider>;
}
