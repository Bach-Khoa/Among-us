'use client';
import { useEffect, useState } from 'react';
import { sb } from '@/lib/api';
import { useApp, useErrorText, useT } from '@/lib/app';
import { passIssue, setPassword } from '@/lib/password';
import { Icon } from './Icon';
import { Sheet } from './ui';

export function PassInput({ id, value, set, fresh }: { id: string; value: string; set: (v: string) => void; fresh?: boolean }) {
  const t = useT(), [show, setShow] = useState(false);
  return <div className="passw"><input id={id} className="input" type={show ? 'text' : 'password'} autoComplete={fresh ? 'new-password' : 'current-password'} autoCapitalize="none" spellCheck={false}
    aria-label={t('pass')} placeholder={fresh ? undefined : t('pass')} value={value} onChange={(e) => set(e.target.value)} />
    <button type="button" className="ib" aria-pressed={show} aria-label={t('pass_show')} onClick={() => setShow(!show)}><Icon n="eye" s={20} /></button></div>;
}

/** Ô đặt mật khẩu mới, kèm email để người dùng và trình quản lý mật khẩu biết mật khẩu này của tài khoản nào. */
export function NewPass({ id, value, set }: { id: string; value: string; set: (v: string) => void }) {
  const t = useT(), text = useErrorText(), [email, setEmail] = useState('');
  useEffect(() => { void sb().auth.getSession().then(({ data }) => setEmail(data.session?.user.email ?? '')); }, []);
  const issue = passIssue(value);
  return <div><label className="lab" htmlFor={id}>{t('pass')}</label>
    <input type="text" autoComplete="username" value={email} readOnly hidden />
    <PassInput id={id} value={value} set={set} fresh />
    <p className="hint">{issue === 'pass_long' ? text(new Error(issue)) : t('pass_min')} {email && t('pass_next', { email })}</p></div>;
}

export function PassSheet({ onClose }: { onClose: () => void }) {
  const t = useT(), text = useErrorText(), { toast } = useApp();
  const [pass, setPass] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  return <Sheet label={t('pass')} onClose={onClose}><form className="stack" onSubmit={async (e) => {
    e.preventDefault();
    if (busy || passIssue(pass)) return;
    setBusy(true); setErr('');
    try {
      await setPassword(pass);
      await sb().auth.signOut({ scope: 'others' }); // đổi mật khẩu thì máy khác phải đăng nhập lại
      toast(t('pass_saved')); onClose();
    } catch (x) { setErr(text(x)); setBusy(false); }
  }}>
    <NewPass id="np" value={pass} set={(v) => { setErr(''); setPass(v); }} />
    {err && <p className="err" role="alert">{err}</p>}
    <button className="btn b-pri full" disabled={busy || !!passIssue(pass)}>{t('save')}</button></form></Sheet>;
}
