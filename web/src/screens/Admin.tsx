'use client';
// Trang chỉ dành cho người quản trị Leaf nên để tiếng Việt, không đưa vào messages/.
import { useState } from 'react';
import { askBup, rpc } from '@/lib/api';
import { useApp, useLoad, useT } from '@/lib/app';
import type { AdminFeedback, AdminPhoto, AdminReport, FeedbackStatus } from '@/lib/types';
import { BigPhoto, Chips, Header, Loading, Photo } from '@/components/ui';

type Overview = { users: number; matches: number; messages: number; reports: number; feedback: number; rating: number | null };
const STATUS: [FeedbackStatus, string][] = [['new', 'Mới'], ['doing', 'Đang làm'], ['done', 'Đã xong'], ['closed', 'Đã đọc']];
const when = (s: string) => new Date(s).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' });

export function Admin() {
  const [tab, setTab] = useState<'fb' | 'rp' | 'ph'>('fb');
  const { data, error, load } = useLoad(async () => {
    const [o, f, r, p] = await Promise.all([rpc<Overview>('admin_overview'), rpc<AdminFeedback[]>('admin_feedback'), rpc<AdminReport[]>('admin_reports'), rpc<AdminPhoto[]>('admin_photos')]);
    return { o, f, r, p };
  }, []);
  const [filter, setFilter] = useState<FeedbackStatus | 'all'>('all');
  if (!data) return <Loading error={error} retry={load} />;
  const { o, f, r, p } = data;
  return <><Header title="Quản trị" back="hoso" /><div className="pad stack">
    <div className="stats"><div><b>{o.users}</b>người dùng</div><div><b>{o.matches}</b>cặp ghép đôi</div><div><b>{o.messages}</b>tin nhắn</div><div><b>{o.feedback}</b>góp ý mới</div><div><b>{o.reports}</b>báo cáo chờ</div><div><b>{o.rating ?? '–'}</b>điểm / 5</div></div>
    <BupSwitch />
    <Chips label="Mục" list={[['fb', `Góp ý (${f.length})`], ['rp', `Báo cáo (${r.length})`], ['ph', `Ảnh chờ (${p.length})`]]} on={(v) => v === tab} pick={setTab} />
    {tab === 'fb' ? <><Chips label="Lọc" list={[['all', 'Tất cả'], ...STATUS]} on={(v) => v === filter} pick={setFilter} />
      {f.filter((x) => filter === 'all' || x.status === filter).map((x) => <FeedbackItem key={x.id} f={x} done={load} />)}{!f.length && <p className="muted">Chưa có góp ý nào.</p>}</>
      : tab === 'ph' ? <><p className="hint">Ảnh ở đây chưa ai khác thấy. Nếu nghi có người dưới 18 trong ảnh nhạy cảm: khoá tài khoản, không lưu hay gửi ảnh cho ai, và gọi 111 (tổng đài bảo vệ trẻ em).</p>
        {p.map((x) => <PhotoItem key={x.path + x.version} p={x} done={load} />)}{!p.length && <p className="muted">Không có ảnh nào chờ duyệt.</p>}</>
      : <>{r.map((x) => <ReportItem key={x.id} r={x} done={load} />)}{!r.length && <p className="muted">Chưa có báo cáo nào.</p>}</>}</div></>;
}

/** Công tắc Búp AI cho cả web. Tắt là ngừng gọi AI ngay. */
function BupSwitch() {
  const { toast, fail } = useApp(), { data, load } = useLoad(() => rpc<{ on: boolean; today: number }>('admin_bup'), []);
  const [out, setOut] = useState('');
  const test = () => { setOut('Đang thử…'); askBup({ test: true }).then((a) => setOut('advice' in a ? `Chạy tốt. Búp trả lời: ${[a.advice, ...a.lines].join(' / ')}` : 'Chưa chạy được.'), () => setOut('Chưa chạy được. Kiểm tra lại khoá GEMINI_API_KEY trong Supabase.')); };
  if (!data) return null;
  return <article className="fbi"><b>Búp AI: {data.on ? 'đang bật' : 'đang tắt'}</b><p className="muted">Hôm nay {data.today}/300 lượt. Bấm Thử để chắc khoá AI chạy được rồi hãy bật.</p>{out && <p className="pre" role="status">{out}</p>}
    <div className="chips"><button className="btn b-soft b-sm" disabled={out === 'Đang thử…'} onClick={test}>Thử một câu</button><button className="btn b-soft b-sm" onClick={() => rpc('admin_bup', { turn_on: !data.on }).then(() => { toast('Đã lưu'); void load(); }, fail)}>{data.on ? 'Tắt Búp AI' : 'Bật Búp AI'}</button></div></article>;
}

function FeedbackItem({ f, done }: { f: AdminFeedback; done: () => void }) {
  const t = useT(), { toast, fail } = useApp(), [status, setStatus] = useState(f.status), [reply, setReply] = useState(f.reply);
  return <article className="fbi"><div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}><b>{t('c_' + f.category)}</b>{f.rating && <span className="badge bd-pri" style={{ paddingLeft: 10 }}>{f.rating}/5</span>}<small className="muted">{when(f.at)} · {f.lang} · {f.screen}</small></div>
    {f.body ? <p className="pre">{f.body}</p> : <p className="muted">Chỉ chấm điểm.</p>}
    <Chips label="Trạng thái" list={STATUS} on={(v) => v === status} pick={setStatus} />
    {f.can_reply ? <textarea className="rtext" maxLength={1000} placeholder="Trả lời người gửi (hiện trong trang Góp ý của họ)" aria-label="Trả lời" value={reply} onChange={(e) => setReply(e.target.value)} /> : <p className="hint">Góp ý ẩn danh, không trả lời được.</p>}
    <button className="btn b-soft b-sm" disabled={status === f.status && reply === f.reply} onClick={() => rpc('admin_feedback_update', { fid: f.id, status, reply }).then(() => { toast('Đã lưu'); done(); }, fail)}>Lưu</button></article>;
}

/** Ảnh bị che cho tới khi bấm xem, để không đập vào mắt. */
function PhotoItem({ p, done }: { p: AdminPhoto; done: () => void }) {
  const { toast, fail, refresh } = useApp(), [show, setShow] = useState(false), [sure, setSure] = useState(false);
  const act = (a: 'ok' | 'reject' | 'ban') => rpc('admin_photo', { path: p.path, version: p.version, act: a }).then(() => { toast('Đã lưu'); done(); void refresh(); }, fail);
  const pct = (n: number) => Math.round(n * 100) + '%', s = p.scores;
  return <article className="fbi"><div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}><b>{p.name}</b>{p.rejected > 0 && <span className="badge bd-warn" style={{ paddingLeft: 10 }}>{p.rejected} ảnh từng bị từ chối</span>}<small className="muted">{when(p.at)}</small></div>
    <p className="muted">{s ? `Máy chấm: khoả thân ${pct(s.porn + s.hentai)}, hở hang ${pct(s.sexy)}` : 'Máy chưa chấm được ảnh này.'}</p>
    <div className="pslot" style={{ maxWidth: 220 }}>{show ? <Photo path={p.path} fallback={null} /> : <button className="veil" onClick={() => setShow(true)}>Có thể nhạy cảm. Bấm để xem</button>}</div>
    <div className="chips"><button className="btn b-soft b-sm" disabled={!show} onClick={() => act('ok')}>Cho hiện</button><button className="btn b-soft b-sm" onClick={() => act('reject')}>Từ chối ảnh</button>
      <button className="btn b-dan b-sm" onClick={() => (sure ? act('ban') : setSure(true))}>{sure ? 'Bấm lần nữa để khoá' : 'Khoá tài khoản'}</button></div></article>;
}

function ReportItem({ r, done }: { r: AdminReport; done: () => void }) {
  const t = useT(), { toast, fail } = useApp(), [sure, setSure] = useState(false);
  const act = (ban: boolean) => rpc('admin_resolve', { rid: r.id, ban }).then(() => { toast('Đã lưu'); done(); }, fail);
  return <article className="fbi"><div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}><b>{r.name}</b><span className="badge bd-warn" style={{ paddingLeft: 10 }}>{t('r_' + r.reason)}</span><small className="muted">{when(r.at)} · {r.total} người báo cáo</small></div>
    {r.note && <p className="pre">{r.note}</p>}
    {r.card ? <>{r.card.photos.length > 0 && <div className="pgrid">{r.card.photos.map((p, i) => <div key={p} className="pslot"><BigPhoto c={r.card!} i={i} /></div>)}</div>}{[r.card.a1, r.card.a2].filter(Boolean).map((a, i) => <p key={i} className="muted">“{a}”</p>)}</> : <p className="muted">Tài khoản đã xoá.</p>}
    {r.evidence.length > 0 && <details><summary>Xem {r.evidence.length} tin nhắn gần nhất</summary>{r.evidence.map((e, i) => <p key={i} className="pre" style={{ fontSize: 14 }}><b>{e.from === 'reported' ? r.name : 'Người báo cáo'}:</b> {e.body}{e.recalled && ' (đã thu hồi)'}</p>)}</details>}
    {r.status !== 'new' ? <p className="hint">{r.status === 'banned' ? 'Đã khoá tài khoản.' : 'Đã bỏ qua.'}</p> : <div className="chips">
      <button className="btn b-soft b-sm" onClick={() => act(false)}>Bỏ qua</button><button className="btn b-dan b-sm" disabled={!r.card} onClick={() => (sure ? act(true) : setSure(true))}>{sure ? 'Bấm lần nữa để khoá' : 'Khoá tài khoản'}</button></div>}</article>;
}
