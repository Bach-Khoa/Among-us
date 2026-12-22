import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type pg from 'pg';
import { addUser, asUser, freshDb, mfa, rpc } from './db';

let db: pg.Pool;
beforeAll(async () => { db = await freshDb('leaf_test'); }, 30_000);
afterAll(() => db.end());

const newId = async () => (await db.query('insert into auth.users default values returning id')).rows[0].id as string;
async function pair(a = {}, b = {}) {
  const x = await addUser(db, a), y = await addUser(db, { name: 'Huy', gender: 'm', school: 'HUST', ...b });
  await rpc(db, x, 'swipe', { target: y, liked: true });
  return [x, y, await rpc(db, y, 'swipe', { target: x, liked: true })] as [string, string, string];
}
const yearsAgo = (n: number, days = 0) => {
  const d = new Date(Date.now() + 7 * 36e5); d.setUTCFullYear(d.getUTCFullYear() - n); d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

describe('quyền truy cập', () => {
  it('không đọc hay ghi thẳng được vào bảng', async () => {
    const [x] = await pair();
    for (const t of ['profiles', 'swipes', 'matches', 'blocks', 'reports', 'feedback', 'admins', 'recalled', 'daily_answers', 'usage', 'client_errors', 'admin_log'])
      await expect(asUser(db, x, `select * from app.${t}`)).rejects.toThrow(/permission denied/);
    await expect(asUser(db, x, 'select body from app.messages')).rejects.toThrow(/permission denied/);
    await expect(asUser(db, x, 'insert into app.admins values ($1)', [x])).rejects.toThrow(/permission denied/);
    await expect(asUser(db, x, 'select * from public.waitlist')).rejects.toThrow(/permission denied/);
  });
  it('khách chưa đăng nhập chỉ gọi được hàm ghi lỗi và kiểm tra sức khoẻ', async () => {
    const r = await db.query(`select p.oid::regprocedure f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ('app','public') and has_function_privilege('anon', p.oid, 'execute')`);
    expect(r.rows.map((x) => x.f.split('(')[0]).sort()).toEqual(['health', 'report_error']);
  });
  it('hàm nội bộ không gọi được từ trình duyệt', async () => {
    const [x, y] = await pair();
    await expect(asUser(db, x, 'select app.card($1)', [y])).rejects.toThrow(/permission denied/);
  });
  it('tín hiệu realtime chỉ tới người trong cuộc', async () => {
    const [x, , m] = await pair(); const z = await addUser(db);
    expect((await asUser(db, x, 'select id, match_id from app.messages where match_id = $1', [m])).rowCount).toBe(1);
    expect((await asUser(db, z, 'select id, match_id from app.messages where match_id = $1', [m])).rowCount).toBe(0);
  });
  it('hàm quản trị chặn người thường', async () => {
    const x = await addUser(db);
    for (const f of ['admin_overview', 'admin_feedback', 'admin_reports', 'admin_log', 'admin_bup']) await expect(rpc(db, x, f)).rejects.toThrow('not_admin');
    await expect(rpc(db, x, 'admin_resolve', { rid: 1, ban: true })).rejects.toThrow('not_admin');
    await expect(rpc(db, x, 'admin_feedback_update', { fid: 1, status: 'done' })).rejects.toThrow('not_admin');
  });
  it('quản trị viên phải qua mã xác thực trong 12 giờ gần nhất', async () => {
    const [x] = await pair(), ad = await addUser(db, { gender: 'f' }), f = `${x}/q.jpg`;
    await db.query('insert into app.admins values ($1)', [ad]);
    await asUser(db, x, `insert into storage.objects (bucket_id, name) values ('photos', $1)`, [f]);
    const photo = async (c: object) => (await asUser(db, ad, 'select 1 from storage.objects where name = $1', [f], c)).rowCount;
    const amr = mfa().amr;
    for (const c of [{}, { aal: 'aal1' }, { aal: 'aal2' }, { aal: 'aal1', amr }, { aal: 'aal2', amr: [amr[1]] }, mfa(12.1)]) {
      for (const fn of ['admin_overview', 'admin_feedback', 'admin_reports', 'admin_log', 'admin_bup']) await expect(rpc(db, ad, fn, {}, c)).rejects.toThrow('need_mfa');
      await expect(rpc(db, ad, 'admin_resolve', { rid: 1, ban: true }, c)).rejects.toThrow('need_mfa');
      expect(await photo(c)).toBe(0);
    }
    expect((await rpc(db, ad, 'me')).admin).toBe(true); // vẫn thấy nút để vào nhập mã
    await rpc(db, ad, 'admin_overview', {}, mfa(11.9));
    expect(await photo(mfa())).toBe(1);
    await expect(rpc(db, x, 'admin_overview', {}, mfa())).rejects.toThrow('not_admin');
  });
  it('nhật ký ghi mỗi lần vào và mỗi việc quản trị', async () => {
    const [x, bad] = await pair(), ad = await addUser(db);
    await db.query('insert into app.admins values ($1)', [ad]);
    await rpc(db, x, 'report_user', { target: bad, reason: 'scam' });
    const c = mfa(), rid = (await db.query('select id from app.reports where reported = $1', [bad])).rows[0].id;
    await rpc(db, ad, 'admin_overview', {}, c); await rpc(db, ad, 'admin_reports', {}, c);
    await rpc(db, ad, 'admin_resolve', { rid, ban: true }, c);
    await rpc(db, ad, 'admin_bup', { turn_on: true }, c); await rpc(db, ad, 'admin_bup', { turn_on: false }, c);
    const mine = (await db.query('select action, target from app.admin_log where admin = $1 order by id', [ad])).rows;
    expect(mine).toEqual([{ action: 'enter', target: null }, { action: 'ban', target: bad }, { action: 'bup_on', target: null }, { action: 'bup_off', target: null }]);
    const log = await rpc(db, ad, 'admin_log', {}, mfa(0, 's2'));
    expect(log[0]).toMatchObject({ action: 'enter', direct: false });
    expect(log.find((l: { action: string }) => l.action === 'admin_add')).toMatchObject({ direct: true });
  });
});

describe('hồ sơ', () => {
  it('chặn dưới 18 đúng tới từng ngày', async () => {
    await expect(addUser(db, { birth: yearsAgo(18, 1) })).rejects.toThrow('too_young');
    await expect(addUser(db, { birth: yearsAgo(18) })).resolves.toBeTruthy();
  });
  it('cần đồng ý trước khi lưu, và đồng ý riêng khi chọn giới muốn gặp', async () => {
    await expect(addUser(db, { consent_version: '' })).rejects.toThrow('consent_required');
    await expect(addUser(db, { seek: ['m'] })).rejects.toThrow('consent_sensitive_required');
    const x = await addUser(db);
    await expect(rpc(db, x, 'save_profile', { p: { seek: ['m'] } })).rejects.toThrow('consent_sensitive_required');
    expect((await rpc(db, x, 'save_profile', { p: { seek: ['m'], consent_sensitive: true } })).profile.seek).toEqual(['m']);
  });
  it('không tự gỡ khoá, đổi ngày sinh hay dùng ảnh người khác', async () => {
    const x = await addUser(db), y = await addUser(db);
    await db.query('update app.profiles set held = true where id = $1', [x]);
    await rpc(db, x, 'save_profile', { p: { id: y, held: false, birth: '1990-01-01', name: 'Mới' } });
    const r = (await db.query('select name, held, birth::text from app.profiles where id = $1', [x])).rows[0];
    expect(r).toEqual({ name: 'Mới', held: true, birth: '2005-04-02' });
    expect((await db.query('select name from app.profiles where id = $1', [y])).rows[0].name).toBe('Lan');
    await expect(rpc(db, x, 'save_profile', { p: { photos: [`${y}/a.jpg`] } })).rejects.toThrow('bad_photo');
  });
  it('không cho nhét số điện thoại vào hồ sơ', async () => {
    const x = await addUser(db);
    await expect(rpc(db, x, 'save_profile', { p: { a1: 'zalo mình 0912 345 678' } })).rejects.toThrow('profile_text');
  });
  it('không lộ ngày sinh cho người khác', async () => {
    const [x, y] = await pair();
    const c = await rpc(db, x, 'get_card', { target: y });
    expect(c).not.toHaveProperty('birth'); expect(c).not.toHaveProperty('seek'); expect(c.zodiac).toBe(0);
  });
  it('xoá tài khoản xoá hết dữ liệu nhưng giữ báo cáo', async () => {
    const [x, y] = await pair();
    await rpc(db, x, 'report_user', { target: y, reason: 'scam' });
    await rpc(db, y, 'delete_account');
    expect((await db.query('select 1 from app.profiles where id = $1', [y])).rowCount).toBe(0);
    expect((await db.query('select 1 from app.reports where reported = $1', [y])).rowCount).toBe(1);
  });
});

describe('gợi ý và ghép đôi', () => {
  const ids = async (u: string) => (await rpc(db, u, 'suggestions')).map((c: { id: string }) => c.id);
  it('lọc hai chiều theo tuổi, giới và trường', async () => {
    await db.query('truncate app.profiles cascade');
    const s = { consent_sensitive: true };
    const me = await addUser(db, { seek: ['m'], ...s });
    const ok = await addUser(db, { gender: 'm', school: 'FTU' });
    await addUser(db, { gender: 'f', school: 'FTU' });
    await addUser(db, { gender: 'm', school: 'FTU', seek: ['m'], ...s });
    await addUser(db, { gender: 'm', school: 'NEU' });
    await addUser(db, { gender: 'm', school: 'FTU', age_min: 30 });
    await addUser(db, { gender: 'm', school: 'FTU', hidden: true });
    await addUser(db, { gender: 'm', school: 'FTU', paused: true });
    expect(await ids(me)).toEqual([ok]);
    await rpc(db, me, 'swipe', { target: ok, liked: false });
    expect(await ids(me)).toEqual([]);
  });
  it('chỉ ghép khi cả hai cùng thích, kể cả bấm cùng lúc', async () => {
    const x = await addUser(db), y = await addUser(db, { school: 'VNU' });
    const r = await Promise.all([rpc(db, x, 'swipe', { target: y, liked: true }), rpc(db, y, 'swipe', { target: x, liked: true })]);
    expect(r.filter(Boolean)).toHaveLength(1);
    expect((await db.query('select 1 from app.matches where a = least($1::uuid,$2) and b = greatest($1::uuid,$2)', [x, y])).rowCount).toBe(1);
  });
  it('giới hạn 30 lượt thích mỗi ngày', async () => {
    const x = await addUser(db), y = await addUser(db, { school: 'VNU' });
    await db.query(`insert into app.usage values ($1, 'like', app.today(), 30)`, [x]);
    await expect(rpc(db, x, 'swipe', { target: y, liked: true })).rejects.toThrow('limit_like');
  });
});

describe('làm quen kèm lời nhắn', () => {
  const two = async () => [await addUser(db, { a1: 'Đạp xe quanh Hồ Tây' }), await addUser(db, { name: 'Huy', gender: 'm', school: 'HUST' })] as const;
  const likes = (u: string) => rpc(db, u, 'likes_me');
  it('người nhận thấy ai và lời nhắn, không lặp trong gợi ý, ghép đôi thì thành tin đầu tiên', async () => {
    const [x, y] = await two();
    await rpc(db, y, 'swipe', { target: x, liked: true, note: ' Đi buổi sáng hay tối? ', about: 'a1' });
    expect((await likes(x)).map((c: { id: string; like: object }) => [c.id, c.like])).toMatchObject([[y, { note: 'Đi buổi sáng hay tối?', quote: 'Đạp xe quanh Hồ Tây', photo: '' }]]);
    expect(await rpc(db, x, 'likes_count')).toBe(1);
    expect((await rpc(db, x, 'get_card', { target: y })).like.note).toBe('Đi buổi sáng hay tối?');
    expect((await rpc(db, x, 'suggestions')).map((c: { id: string }) => c.id)).not.toContain(y);
    expect(await likes(y)).toEqual([]);
    expect((await rpc(db, y, 'get_card', { target: x })).like).toBeNull();
    const m = await rpc(db, x, 'swipe', { target: y, liked: true, note: 'Tối nhé' });
    expect((await rpc(db, x, 'get_chat', { m })).messages.map((z: Record<string, unknown>) => [z.body, z.mine, z.reply])).toEqual([['matched', null, null], ['Đi buổi sáng hay tối?', false, 'Đạp xe quanh Hồ Tây'], ['Tối nhé', true, null]]);
    expect(await likes(x)).toEqual([]);
  });
  it('chặn liên lạc, link, tiền và lời xấu, không tính là đã thích', async () => {
    const [x, y] = await two();
    for (const note of ['zalo mình 0912 345 678', 'xem bit.ly/abc nha', 'vào shopxinh.vn đi', 'https://a.b', 'chuyển khoản giúp tớ', 'con điên'])
      await expect(rpc(db, y, 'swipe', { target: x, liked: true, note }), note).rejects.toThrow('note_text');
    await expect(rpc(db, y, 'swipe', { target: x, liked: true, note: 'a'.repeat(201) })).rejects.toThrow('too_long');
    expect(await likes(x)).toEqual([]);
    await rpc(db, y, 'swipe', { target: x, liked: true, note: 'Tớ cũng thích đạp xe.có dịp đi chung nhé' });
    expect(await likes(x)).toHaveLength(1);
  });
  it('tối đa 10 lời nhắn mỗi ngày nhưng vẫn thích được', async () => {
    const [x, y] = await two();
    await db.query(`insert into app.usage values ($1, 'note', app.today(), 10)`, [y]);
    await expect(rpc(db, y, 'swipe', { target: x, liked: true, note: 'chào cậu' })).rejects.toThrow('limit_note');
    await rpc(db, y, 'swipe', { target: x, liked: true });
    expect((await likes(x))[0].like.note).toBe('');
  });
  it('để sau, tạm ẩn và khoá thì không còn trong danh sách', async () => {
    const [x, y] = await two();
    await rpc(db, y, 'swipe', { target: x, liked: true, note: 'chào cậu' });
    await rpc(db, x, 'swipe', { target: y, liked: false });
    expect(await likes(x)).toEqual([]);
    await db.query(`update app.swipes set created_at = now() - interval '15 days' where src = $1`, [x]);
    expect(await likes(x)).toHaveLength(1);
    await db.query('update app.profiles set banned = true where id = $1', [y]);
    expect(await likes(x)).toEqual([]);
  });
  it('báo cáo khi chưa ghép đôi giữ lời nhắn làm bằng chứng, lời nhắn đã gửi không thay được', async () => {
    const [x, y] = await two();
    await rpc(db, y, 'swipe', { target: x, liked: true, note: 'câu gốc' });
    await rpc(db, y, 'swipe', { target: x, liked: true, note: 'câu khác' });
    await rpc(db, x, 'report_user', { target: y, reason: 'harass' });
    expect((await db.query('select evidence from app.reports where reported = $1', [y])).rows[0].evidence).toMatchObject([{ from: 'reported', body: 'câu gốc' }]);
    expect(await likes(x)).toEqual([]);
  });
});

describe('trò chuyện', () => {
  it('người ngoài không đọc, gửi, thả cảm xúc hay thu hồi được', async () => {
    const [x, , m] = await pair(); const z = await addUser(db);
    const { id } = await rpc(db, x, 'send_message', { m, body: 'chào cậu' });
    for (const [f, a] of [['get_chat', { m }], ['send_message', { m, body: 'hi' }], ['mark_read', { m, upto: 1 }], ['set_theme', { m, theme: 'ocean' }], ['end_chat', { m, body: 'x' }],
      ['game_state', { m }], ['react', { msg: id, emoji: '👍' }], ['recall_message', { msg: id }]] as const)
      await expect(rpc(db, z, f, a), f).rejects.toThrow('not_found');
  });
  it('cảnh báo trước khi gửi, gắn cờ cho người nhận', async () => {
    const [x, y, m] = await pair();
    const body = 'Cậu chuyển khoản giúp tớ 2 triệu nhé';
    expect(await rpc(db, x, 'send_message', { m, body })).toEqual({ warn: 'money' });
    expect((await rpc(db, y, 'get_chat', { m })).messages).toHaveLength(1);
    await rpc(db, x, 'send_message', { m, body, confirmed: true });
    expect((await rpc(db, y, 'get_chat', { m })).messages.at(-1).flag).toBe('money');
    expect((await rpc(db, x, 'get_chat', { m })).messages.at(-1).flag).toBe('');
  });
  it('thu hồi trong 2 phút, nội dung gốc vẫn vào báo cáo', async () => {
    const [x, y, m] = await pair();
    const { id } = await rpc(db, x, 'send_message', { m, body: 'lời khó nghe' });
    await rpc(db, x, 'recall_message', { msg: id });
    expect(JSON.stringify(await rpc(db, y, 'get_chat', { m }))).not.toContain('lời khó nghe');
    await rpc(db, y, 'report_user', { target: x, reason: 'harass' });
    expect(JSON.stringify((await db.query('select evidence from app.reports where reported = $1', [x])).rows)).toContain('lời khó nghe');
    const [p, , m2] = await pair();
    const late = await rpc(db, p, 'send_message', { m: m2, body: 'cũ' });
    await db.query(`update app.messages set created_at = now() - interval '3 minutes' where id = $1`, [late.id]);
    await expect(rpc(db, p, 'recall_message', { msg: late.id })).rejects.toThrow('too_late');
  });
  it('chặn xong là hết liên lạc', async () => {
    const [x, y, m] = await pair();
    await rpc(db, x, 'block_user', { target: y });
    await expect(rpc(db, y, 'send_message', { m, body: 'alo' })).rejects.toThrow('ended');
    expect(await rpc(db, x, 'my_matches')).toEqual([]);
    await expect(rpc(db, y, 'get_card', { target: x })).rejects.toThrow('not_found');
  });
  it('giới hạn 20 tin mỗi phút, tối đa 1000 ký tự', async () => {
    const [x, , m] = await pair();
    await expect(rpc(db, x, 'send_message', { m, body: 'a'.repeat(1001) })).rejects.toThrow('too_long');
    for (let i = 0; i < 20; i++) await rpc(db, x, 'send_message', { m, sticker: 1 });
    await expect(rpc(db, x, 'send_message', { m, sticker: 1 })).rejects.toThrow('limit_message');
  });
  it('trò chơi giấu đáp án tới khi mình trả lời', async () => {
    const [x, y, m] = await pair();
    await rpc(db, x, 'game_answer', { m, answers: 'aaaabbbb' });
    expect(await rpc(db, y, 'game_state', { m })).toEqual({ mine: null, theirs: null, waiting: true });
    expect((await rpc(db, y, 'game_answer', { m, answers: 'abababab' })).theirs).toBe('aaaabbbb');
  });
});

describe('ảnh', () => {
  it('chỉ mở cho người có thể gặp hoặc đã ghép đôi', async () => {
    const [x, y] = await pair(); const f = `${x}/a1.jpg`;
    const see = async (u: string) => (await asUser(db, u, 'select 1 from storage.objects where name = $1', [f])).rowCount;
    await asUser(db, x, `insert into storage.objects (bucket_id, name) values ('photos', $1)`, [f]);
    expect(await see(y)).toBe(0);
    await rpc(db, x, 'save_profile', { p: { photos: [f] } });
    expect(await see(y)).toBe(1);
    await rpc(db, x, 'block_user', { target: y });
    expect(await see(y)).toBe(0);
    await expect(asUser(db, y, `insert into storage.objects (bucket_id, name) values ('photos', $1)`, [`${x}/b.jpg`])).rejects.toThrow(/row-level security/);
  });
});

describe('góp ý', () => {
  it('không cho liên hệ thì không lưu người gửi; cho thì nhận được trả lời', async () => {
    const x = await addUser(db), ad = await addUser(db);
    await db.query('insert into app.admins values ($1)', [ad]);
    const base = { rating: 4, category: 'idea', screen: 'feedback', lang: 'vi' };
    await rpc(db, x, 'send_feedback', { ...base, body: 'ẩn danh', contact: false });
    await rpc(db, x, 'send_feedback', { ...base, body: 'có tên', contact: true });
    const all = await rpc(db, ad, 'admin_feedback', {}, mfa());
    const anon = all.find((f: { body: string }) => f.body === 'ẩn danh'), named = all.find((f: { body: string }) => f.body === 'có tên');
    expect([anon.can_reply, named.can_reply]).toEqual([false, true]);
    expect((await db.query(`select user_id from app.feedback where body = 'ẩn danh'`)).rows[0].user_id).toBeNull();
    await rpc(db, ad, 'admin_feedback_update', { fid: named.id, status: 'done', reply: 'Đã thêm rồi nhé' }, mfa());
    expect((await rpc(db, x, 'me')).replies).toBe(1);
    const mine = await rpc(db, x, 'my_feedback');
    expect(mine).toHaveLength(1); expect(mine[0]).toMatchObject({ status: 'done', reply: 'Đã thêm rồi nhé' });
    expect((await rpc(db, x, 'me')).replies).toBe(0);
  });
  it('giới hạn 10 góp ý mỗi ngày, không nhận góp ý trống', async () => {
    const x = await addUser(db); const f = { rating: 5, category: 'love', body: '', contact: false, screen: '', lang: 'en' };
    await expect(rpc(db, x, 'send_feedback', { ...f, rating: null })).rejects.toThrow('empty');
    for (let i = 0; i < 10; i++) await rpc(db, x, 'send_feedback', f);
    await expect(rpc(db, x, 'send_feedback', f)).rejects.toThrow('limit_feedback');
  });
});

describe('báo cáo và khoá', () => {
  it('3 người báo cáo thì tạm ẩn; quản trị khoá thì mất quyền', async () => {
    const [, bad] = await pair(); const ad = await addUser(db);
    await db.query('insert into app.admins values ($1)', [ad]);
    for (const s of ['VNU', 'FTU', 'NEU']) await rpc(db, await addUser(db, { school: s }), 'report_user', { target: bad, reason: 'fake' });
    expect((await db.query('select held from app.profiles where id = $1', [bad])).rows[0].held).toBe(true);
    const r = (await rpc(db, ad, 'admin_reports', {}, mfa())).find((q: { reported: string }) => q.reported === bad);
    expect(r.total).toBe(3);
    await rpc(db, ad, 'admin_resolve', { rid: r.id, ban: true }, mfa());
    await expect(rpc(db, bad, 'suggestions')).rejects.toThrow('banned');
    await expect(rpc(db, bad, 'delete_account')).rejects.toThrow('banned');
    expect((await rpc(db, bad, 'me')).banned).toBe(true);
  });
});

describe('bộ lọc nội dung', () => {
  const risk = async (s: string) => (await db.query('select app.risk($1) r', [s])).rows[0].r;
  it.each([
    ['Cho mình xin stk nhé', 'money'], ['c.h.u.y.e.n k.h.o.a.n đi', 'money'], ['Đầu tư lãi 30%/tháng', 'money'], ['send me money', 'money'], ['계좌 알려줘', 'money'], ['mã OTP là gì', 'money'],
    ['kb z4lo mình', 'off'], ['0912 345 678', 'off'], ['加我微信', 'off'], ['add me on LINE', 'off'], ['z.a.l.o', 'off'], ['đồ ngu', 'harass'],
    ['Cuối tuần này cậu định làm gì vui không?', ''], ['Tớ học khoa Kinh tế đầu tư', ''], ['nạp tiền điện thoại', ''], ['Hẹn 8 giờ sáng ở Hồ Tây nhé', ''], ['Trà sữa 50k ngon lắm', ''], ['', ''],
  ])('%s → %s', async (s, r) => expect(await risk(s)).toBe(r));
});

describe('ghi lỗi', () => {
  const e = { kind: 'js', name: 'TypeError', place: 'a1.js:1:20', screen: 'tin', version: 'aaaaaaa', browser: 'chrome' };
  const rows = async () => (await db.query('select name, n, status from app.client_errors order by id')).rows;
  it('gộp lỗi giống nhau; lỗi đã vá gặp lại ở bản khác thì thành mới', async () => {
    await rpc(db, null, 'report_error', e); await rpc(db, null, 'report_error', e);
    expect(await rows()).toEqual([{ name: 'TypeError', n: 2, status: 'new' }]);
    await db.query(`update app.client_errors set status = 'fixed'`);
    await rpc(db, null, 'report_error', e);
    expect((await rows())[0].status).toBe('fixed');
    await rpc(db, null, 'report_error', { ...e, version: 'bbbbbbb' });
    expect((await rows())[0].status).toBe('new');
  });
  it('không nhận chữ tự do', async () => {
    for (const bad of [{ name: 'gọi 0912345678' }, { place: 'xin chào @ai' }, { screen: 'chat/123' }, { browser: 'x' }, { place: 'a'.repeat(301) }])
      await expect(rpc(db, null, 'report_error', { ...e, place: 'b.js:1:1', ...bad })).rejects.toThrow(/check constraint/);
  });
  it('mỗi ngày thêm tối đa 50 lỗi khác nhau, xoá lỗi cũ quá 30 ngày', async () => {
    for (let i = 0; i < 55; i++) await rpc(db, null, 'report_error', { ...e, place: `c.js:1:${i}` });
    expect((await rows()).length).toBe(50);
    await db.query(`update app.client_errors set last_at = now() - interval '31 days', first_at = now() - interval '31 days'`);
    await rpc(db, null, 'report_error', e);
    expect((await rows()).length).toBe(1);
  });
  it('kiểm tra sức khoẻ trả lời cho khách', async () => { expect(await rpc(db, null, 'health')).toBe(true); });
});
