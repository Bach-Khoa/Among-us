'use client';
// Cửa vào trang quản trị, chỉ dành cho người quản trị Leaf nên để tiếng Việt. Máy chủ mới là nơi chặn (app.need_admin); phần này chỉ giúp nhập mã.
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ApiError, rpc, sb } from '@/lib/api';
import { deviceOf } from '@/lib/errors';
import { Header, Loading } from './ui';

type Log = { id: number; action: string; target: string | null; agent: string; direct: boolean; at: string };
type Setup = { id: string; qr: string; secret: string; uri: string };
type State = { at: 'load' } | { at: 'error'; error: unknown } | { at: 'code'; id: string } | { at: 'intro' } | { at: 'setup'; setup: Setup } | { at: 'open'; log: Log[] };

const ACTION: Record<string, string> = { enter: 'Mở trang quản trị', admin_add: 'Thêm quản trị viên', admin_remove: 'Gỡ quản trị viên', ban: 'Khoá tài khoản', unban: 'Mở khoá tài khoản',
  dismiss: 'Bỏ qua báo cáo', feedback: 'Xử lý góp ý', bup_on: 'Bật Búp AI', bup_off: 'Tắt Búp AI' };
const RECHECK_MS = 5 * 60_000;

export function AdminGate({ children }: { children: ReactNode }) {
  const [s, setS] = useState<State>({ at: 'load' });
  const check = useCallback(async () => {
    try { setS({ at: 'open', log: await rpc<Log[]>('admin_log') }); } catch (e) {
      if (!(e instanceof ApiError) || e.message !== 'need_mfa') return setS((old) => (old.at === 'open' ? old : { at: 'error', error: e }));
      const { data, error } = await sb().auth.mfa.listFactors();
      if (error) return setS({ at: 'error', error });
      setS(data.totp[0] ? { at: 'code', id: data.totp[0].id } : { at: 'intro' });
    }
  }, []);
  useEffect(() => { void check(); }, [check]);
  // Mã hết hạn sau 12 giờ, nên trang để mở lâu phải hỏi lại.
  const open = s.at === 'open';
  useEffect(() => {
    if (!open) return;
    const every = setInterval(() => void check(), RECHECK_MS);
    return () => clearInterval(every);
  }, [open, check]);

  const enroll = async () => {
    const mfa = sb().auth.mfa, old = await mfa.listFactors();
    // Lần cài trước bỏ dở để lại một mục chưa xác nhận.
    for (const f of old.data?.all ?? []) if (f.status === 'unverified') await mfa.unenroll({ factorId: f.id });
    const { data, error } = await mfa.enroll({ factorType: 'totp', issuer: 'Leaf', friendlyName: 'Quản trị Leaf' });
    setS(error ? { at: 'error', error } : { at: 'setup', setup: { id: data.id, qr: data.totp.qr_code, secret: data.totp.secret, uri: data.totp.uri } });
  };

  if (s.at === 'open') return <>{children}<div className="pad"><details className="fbi"><summary>Nhật ký quản trị ({s.log.length} việc gần nhất)</summary>
    <p className="hint">Thấy lần mở hay máy nào không phải của cậu thì đổi mật khẩu ở Hồ sơ ngay.</p>
    {s.log.map((l) => <p key={l.id} style={{ fontSize: 14 }}><b>{ACTION[l.action] ?? l.action}</b>{l.target && `: ${l.target}`} <small className="muted">{new Date(l.at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' })} · {l.direct ? 'sửa trong Supabase' : deviceOf(l.agent)}</small></p>)}</details></div></>;
  if (s.at === 'load' || s.at === 'error') return <><Header title="Quản trị" back="hoso" /><Loading error={s.at === 'error' ? s.error : undefined} retry={check} /></>;
  return <><Header title="Quản trị" back="hoso" /><div className="pad stack">
    {s.at === 'intro' && <><p>Trang này xem được báo cáo và khoá được tài khoản, nên cần thêm một lớp khoá: mã 6 số đổi liên tục trên điện thoại của cậu. Ai biết mật khẩu mà không cầm điện thoại thì vẫn không vào được.</p>
      <p>Cài trước một ứng dụng xác thực, ví dụ Google Authenticator.</p><button className="btn b-pri full" onClick={() => void enroll()}>Cài mã xác thực</button></>}
    {s.at === 'setup' && <><p><b>1.</b> Quét mã này bằng ứng dụng xác thực.</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={s.setup.qr} alt="Mã QR để thêm Leaf vào ứng dụng xác thực" width={200} height={200} style={{ background: '#fff', padding: 10, borderRadius: 14, justifySelf: 'center' }} />
      <p className="hint">Đang dùng chính điện thoại đó? <a href={s.setup.uri}>Mở ứng dụng xác thực</a>, hoặc nhập khoá này vào ứng dụng: <span className="pre" style={{ wordBreak: 'break-all', userSelect: 'all' }}>{s.setup.secret}</span></p>
      <p><b>2.</b> Nhập 6 số ứng dụng đang hiện. Các máy khác đang đăng nhập tài khoản này sẽ bị đăng xuất.</p><Code id={s.setup.id} done={check} /></>}
    {s.at === 'code' && <><p>Nhập 6 số của Leaf trong ứng dụng xác thực. Mỗi lần nhập dùng được 12 giờ trên máy này.</p><Code id={s.id} done={check} /></>}
  </div></>;
}

function Code({ id, done }: { id: string; done: () => Promise<void> }) {
  const [code, setCode] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  return <form className="stack" onSubmit={async (e) => {
    e.preventDefault();
    if (busy || code.length !== 6) return;
    setBusy(true); setErr('');
    const { error } = await sb().auth.mfa.challengeAndVerify({ factorId: id, code });
    if (!error) return done();
    setErr(error.code === 'mfa_verification_failed' ? 'Mã chưa đúng hoặc đã đổi. Cậu nhập mã mới nhất nhé.' : error.code === 'over_request_rate_limit' ? 'Thử nhiều lần quá, cậu đợi vài phút nhé.' : 'Chưa kiểm tra được mã, cậu thử lại nhé.');
    setCode(''); setBusy(false);
  }}>
    <input className="input" aria-label="Mã 6 số" inputMode="numeric" autoComplete="one-time-code" placeholder="Mã 6 số" autoFocus value={code} onChange={(e) => { setErr(''); setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); }} />
    {err && <p className="err" role="alert">{err}</p>}
    <button className="btn b-pri full" disabled={busy || code.length !== 6}>Xác nhận</button></form>;
}
