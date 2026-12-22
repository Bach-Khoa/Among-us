'use client';
import { useState } from 'react';
import { authMethods, rpc, sb } from '@/lib/api';
import { go, useApp, useErrorText, useT } from '@/lib/app';
import { SCHOOLS, type Gender } from '@/lib/types';
import { Bup } from '@/components/Bup';
import { Chips, LangPick } from '@/components/ui';

/** Đổi khi nội dung chính sách dữ liệu thay đổi, để biết mỗi người đã đồng ý với bản nào. */
const POLICY_VERSION = '2026-12-22d';
/** Thứ tự các đoạn trong chính sách (khoá pol0..pol8); trang /privacy/ dùng cùng thứ tự. */
const POLICY = [0, 7, 1, 8, 2, 3, 4, 5, 6];
const DEMO = process.env.NEXT_PUBLIC_DEMO_URL || '../';

export function Soon() {
  const t = useT();
  return <div className="center"><Bup size={130} /><h1 style={{ fontSize: 26 }}>{t('soon_t')}</h1><p className="muted">{t('soon_d')}</p>
    <a className="btn b-pri" href={DEMO}>{t('see_demo')}</a><LangPick /></div>;
}

export function Welcome() {
  const t = useT(), text = useErrorText();
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const [phone, setPhone] = useState(''), [code, setCode] = useState(''), [sent, setSent] = useState(false);
  const run = async (f: () => Promise<{ error: unknown }>, bad = 'generic') => {
    setBusy(true); setErr('');
    const { error } = await f();
    setBusy(false);
    if (error) setErr(text(new Error(bad)));
    return !error;
  };
  const full = '+84' + phone.replace(/\D/g, '').replace(/^(84|0)/, '');
  return <div className="center">
    <div style={{ background: 'var(--pri-soft)', borderRadius: '50%', padding: 18 }}><Bup size={120} /></div>
    <h1 style={{ fontSize: 28, lineHeight: 1.2 }}>{t('hello')}</h1><p className="muted">{t('hello2')}</p>
    <LangPick />
    <div className="stack" style={{ width: '100%', maxWidth: 360, marginTop: 10 }}>
      {authMethods.includes('google') && <button className="btn b-pri full" disabled={busy}
        onClick={() => run(() => sb().auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } }))}>{t('google')}</button>}
      {authMethods.includes('phone') && <form className="stack" onSubmit={async (e) => {
        e.preventDefault();
        if (!sent) setSent(await run(() => sb().auth.signInWithOtp({ phone: full })));
        else await run(() => sb().auth.verifyOtp({ phone: full, token: code.trim(), type: 'sms' }), 'code');
      }}>
        <p className="muted">{t('or')}</p>
        <div className="field"><b>+84</b><input inputMode="tel" autoComplete="tel-national" aria-label={t('phone')} placeholder={t('phone')} value={phone} onChange={(e) => { setPhone(e.target.value); setSent(false); }} /></div>
        {sent && <input className="input" inputMode="numeric" autoComplete="one-time-code" aria-label={t('code')} placeholder={t('code')} value={code} onChange={(e) => setCode(e.target.value)} />}
        <button className="btn b-soft full" disabled={busy || phone.replace(/\D/g, '').length < 9}>{t(sent ? 'next' : 'get_code')}</button>
      </form>}
      {err && <p className="err" role="alert">{err}</p>}
      <p className="muted" style={{ fontSize: 13 }}>{t('login_note')} {t('adult')}. <a className="linkb" href="privacy/">{t('pol_t')}</a></p>
    </div></div>;
}

export function Policy() {
  const t = useT();
  return <><div className="hdr"><button className="btn b-soft b-sm" onClick={() => history.length > 1 ? history.back() : go('')}>{t('back')}</button></div>
    <div className="pad stack"><h1 style={{ fontSize: 24 }}>{t('pol_t')}</h1>{POLICY.map((i) => <p key={i}>{t('pol' + i)}</p>)}</div></>;
}

export const everyone: Gender[] = ['f', 'm', 'x'];

/** Đăng ký một bước: chỉ hỏi những gì ghép đôi cần, phần còn lại sửa sau trong Hồ sơ. */
export function Onboarding() {
  const t = useT(), text = useErrorText(), { refresh } = useApp();
  const [f, setF] = useState({ name: '', birth: '', gender: '' as Gender | '', role: 'stu' as 'stu' | 'work', school: '', work: '', home: '', seek: everyone });
  const [agree, setAgree] = useState(false), [agreeSeek, setAgreeSeek] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const set = (p: Partial<typeof f>) => { setErr(''); setF((o) => ({ ...o, ...p })); };
  const picky = f.seek.length < 3;
  const ok = f.name.trim() && f.birth && f.gender && (f.role === 'work' || f.school) && agree && (!picky || agreeSeek);
  return <form className="pad stack" style={{ paddingTop: 20, gap: 18 }} onSubmit={async (e) => {
    e.preventDefault();
    if (!ok || busy) return;
    setBusy(true); setErr('');
    try {
      await rpc('save_profile', { p: { ...f, school: f.role === 'stu' ? f.school : '', work: f.role === 'work' ? f.work : '', consent_version: POLICY_VERSION, consent_sensitive: agreeSeek } });
      go(''); await refresh();
    } catch (x) { setErr(text(x)); }
    setBusy(false);
  }}>
    <div className="obh"><Bup size={60} /><div><h3>{t('about_you')}</h3><p className="muted">{t('about_sub')}</p></div></div>
    <div><label className="lab" htmlFor="nm">{t('name')}</label><input id="nm" className="input" maxLength={40} value={f.name} onChange={(e) => set({ name: e.target.value })} autoComplete="nickname" /></div>
    <div><label className="lab" htmlFor="bd">{t('birth')}</label><input id="bd" className="input" type="date" min="1960-01-01" max={new Date().toISOString().slice(0, 10)} value={f.birth} onChange={(e) => set({ birth: e.target.value })} autoComplete="bday" /><p className="hint">{t('birth_note')}</p></div>
    <div><p className="lab">{t('gender')}</p><Chips label={t('gender')} list={[['f', t('g_f')], ['m', t('g_m')], ['x', t('g_x')]]} on={(v) => v === f.gender} pick={(gender) => set({ gender })} /></div>
    <div><p className="lab">{t('you_are')}</p><Chips label={t('you_are')} list={[['stu', t('stu')], ['work', t('work')]]} on={(v) => v === f.role} pick={(role) => set({ role })} /></div>
    {f.role === 'stu' ? <div><p className="lab">{t('school')}</p><Chips label={t('school')} list={SCHOOLS.map((s) => [s, s === 'other' ? t('other') : s])} on={(v) => v === f.school} pick={(school) => set({ school })} /></div>
      : <div><label className="lab" htmlFor="jb">{t('job')} <small>{t('optional')}</small></label><input id="jb" className="input" maxLength={60} value={f.work} onChange={(e) => set({ work: e.target.value })} /></div>}
    <div><label className="lab" htmlFor="hm">{t('home')} <small>{t('optional')}</small></label><input id="hm" className="input" maxLength={40} placeholder={t('home_ph')} value={f.home} onChange={(e) => set({ home: e.target.value })} /></div>
    <SeekPick seek={f.seek} set={(seek) => set({ seek })} />
    <label className="agree"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /><span>{t('agree1')} <button type="button" className="linkb" onClick={() => window.open('#/policy', '_blank')}>{t('policy')}</button>.</span></label>
    {picky && <label className="agree"><input type="checkbox" checked={agreeSeek} onChange={(e) => setAgreeSeek(e.target.checked)} /><span>{t('agree2')}</span></label>}
    {err && <p className="err" role="alert">{err}</p>}
    <button className="btn b-pri full" disabled={!ok || busy}>{t('create')}</button>
    <button type="button" className="btn b-ghost full" onClick={() => sb().auth.signOut()}>{t('logout')}</button>
  </form>;
}

export function SeekPick({ seek, set }: { seek: Gender[]; set: (s: Gender[]) => void }) {
  const t = useT(), all = seek.length === 3;
  return <div><p className="lab">{t('seek')}</p><Chips label={t('seek')} list={[['all', t('everyone')], ['f', t('g_f')], ['m', t('g_m')], ['x', t('g_x')]]}
    on={(v) => (v === 'all' ? all : !all && seek.includes(v as Gender))}
    pick={(v) => {
      if (v === 'all') return set(everyone);
      const g = v as Gender, next = all ? [g] : seek.includes(g) ? seek.filter((x) => x !== g) : [...seek, g];
      set(next.length ? next : everyone);
    }} /></div>;
}
