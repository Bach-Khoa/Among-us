'use client';
import { useState } from 'react';
import { authMethods, rpc, sb } from '@/lib/api';
import { go, useApp, useErrorText, usePrefs, useT } from '@/lib/app';
import { SCHOOLS, type Gender } from '@/lib/types';
import { Bup } from '@/components/Bup';
import { Chips, LangPick } from '@/components/ui';
import { NewPass, PassInput } from '@/components/Password';
import { passIssue, setPassword, signInPassword } from '@/lib/password';

/** Đổi khi nội dung chính sách dữ liệu thay đổi, để biết mỗi người đã đồng ý với bản nào. */
const POLICY_VERSION = '2026-12-22f';
/** Thứ tự các đoạn trong chính sách (khoá pol0..pol8); trang /privacy/ dùng cùng thứ tự. */
const POLICY = [0, 7, 1, 8, 2, 3, 4, 5, 6];
const DEMO = process.env.NEXT_PUBLIC_DEMO_URL || '../';

export function Soon() {
  const t = useT();
  return <div className="center"><Bup size={130} /><h1 style={{ fontSize: 26 }}>{t('soon_t')}</h1><p className="muted">{t('soon_d')}</p>
    <a className="btn b-pri" href={DEMO}>{t('see_demo')}</a><LangPick /></div>;
}

const GoogleMark = () => <span className="gmark" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 48 48">
  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
  <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" /></svg></span>;

export function Welcome() {
  const t = useT(), text = useErrorText();
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const [phone, setPhone] = useState(''), [code, setCode] = useState(''), [sent, setSent] = useState(false);
  const [email, setEmail] = useState(''), [pass, setPass] = useState('');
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
    <div className="stack" style={{ width: '100%', maxWidth: 360, marginTop: 10 }}>
      {authMethods.includes('google') && <button className="btn b-pri full" disabled={busy}
        onClick={() => run(() => sb().auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } }))}><GoogleMark />{t('google')}</button>}
      {authMethods.includes('password') && <form className="stack" onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true); setErr('');
        try { await signInPassword(email, pass); } catch (x) { setErr(text(x)); }
        setBusy(false);
      }}>
        <p className="muted">{t('or')}</p>
        <input className="input" type="email" autoComplete="username" aria-label="Email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <PassInput id="lp" value={pass} set={setPass} />
        <button className="btn b-soft full" disabled={busy || !email.trim() || !pass}>{t('login_pass')}</button>
        <p className="hint" style={{ margin: 0 }}>{t('pass_help')}</p>
      </form>}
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
    </div><LangPick /></div>;
}

export function Policy() {
  const t = useT();
  return <><div className="hdr"><button className="btn b-soft b-sm" onClick={() => history.length > 1 ? history.back() : go('')}>{t('back')}</button></div>
    <div className="pad stack"><h1 style={{ fontSize: 24 }}>{t('pol_t')}</h1>{POLICY.map((i) => <p key={i}>{t('pol' + i)}</p>)}</div></>;
}

export const everyone: Gender[] = ['f', 'm', 'x'];

/** Ba ô chọn thay cho lịch: không phải lật từng tháng về năm sinh, không nhầm ngày với tháng. */
function BirthPick({ set }: { set: (iso: string) => void }) {
  const t = useT(), { lang } = usePrefs(), [v, setV] = useState({ d: 0, m: 0, y: 0 });
  const now = new Date().getFullYear(), days = v.m ? new Date(v.y || 2000, v.m, 0).getDate() : 31;
  const range = (a: number, n: number, step = 1) => Array.from({ length: n }, (_, i) => a + i * step);
  const change = (p: Partial<typeof v>) => {
    const n = { ...v, ...p }, max = n.m ? new Date(n.y || 2000, n.m, 0).getDate() : 31;
    if (n.d > max) n.d = 0; // 31/2 không có thật thì chọn lại ngày
    setV(n);
    set(n.d && n.m && n.y ? `${n.y}-${String(n.m).padStart(2, '0')}-${String(n.d).padStart(2, '0')}` : '');
  };
  const box = (k: 'd' | 'm' | 'y', name: string, list: number[]) => <select key={k} className="sel" aria-label={t(name)} autoComplete={'bday-' + name} value={v[k] || ''} onChange={(e) => change({ [k]: Number(e.target.value) })}>
    <option value="" disabled>{t(name)}</option>{list.map((n) => <option key={n} value={n}>{n}</option>)}</select>;
  const all = [box('d', 'day', range(1, days)), box('m', 'month', range(1, 12)), box('y', 'year', range(now, now - 1959, -1))];
  return <div className="bpick" role="group" aria-label={t('birth')}>{['zh', 'ja', 'ko'].includes(lang) ? all.reverse() : all}</div>;
}

/** Đăng ký một bước: chỉ hỏi những gì ghép đôi cần, phần còn lại sửa sau trong Hồ sơ. */
export function Onboarding() {
  const t = useT(), text = useErrorText(), { refresh } = useApp();
  const [f, setF] = useState({ name: '', birth: '', gender: '' as Gender | '', role: 'stu' as 'stu' | 'work', school: '', work: '', home: '', seek: everyone });
  const [pass, setPass] = useState(''), [agree, setAgree] = useState(false), [agreeSeek, setAgreeSeek] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const set = (p: Partial<typeof f>) => { setErr(''); setF((o) => ({ ...o, ...p })); };
  const picky = f.seek.length < 3;
  const lacks = [passIssue(pass) && t('pass'), !f.name.trim() && t('name'), !f.birth && t('birth'), !f.gender && t('gender'), f.role === 'stu' && !f.school && t('school'), (!agree || (picky && !agreeSeek)) && t('agree_box')].filter(Boolean);
  const ok = !lacks.length, begun = pass || f.name || f.birth || f.gender || f.school;
  return <form className="pad stack" style={{ paddingTop: 20, gap: 18 }} onSubmit={async (e) => {
    e.preventDefault();
    if (!ok || busy) return;
    setBusy(true); setErr('');
    try {
      await setPassword(pass);
      await rpc('save_profile', { p: { ...f, school: f.role === 'stu' ? f.school : '', work: f.role === 'work' ? f.work : '', consent_version: POLICY_VERSION, consent_sensitive: agreeSeek } });
      go(''); await refresh();
    } catch (x) { setErr(text(x)); }
    setBusy(false);
  }}>
    <div className="obh"><Bup size={60} /><div><h3>{t('about_you')}</h3><p className="muted">{t('about_sub')}</p></div></div>
    <NewPass id="ps" value={pass} set={(v) => { setErr(''); setPass(v); }} />
    <div><label className="lab" htmlFor="nm">{t('name')}</label><input id="nm" className="input" maxLength={40} value={f.name} onChange={(e) => set({ name: e.target.value })} autoComplete="nickname" /></div>
    <div><p className="lab">{t('birth')}</p><BirthPick set={(birth) => set({ birth })} /><p className="hint">{t('birth_note')}</p></div>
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
    {begun && !ok && <p className="hint" style={{ margin: '-8px 0 0', textAlign: 'center' }}>{t('missing', { list: lacks.join(', ') })}</p>}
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
