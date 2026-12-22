// Hai người dùng giả đi hết luồng chính trên bản build thật. Cần Postgres (TEST_PG) và Playwright.
// Chạy: npm run e2e   (tự build với địa chỉ máy chủ giả)
import { execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { start } from './stack.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const web = new URL('..', import.meta.url).pathname, shots = process.env.SHOTS;
if (!process.env.SKIP_BUILD) execSync('npx next build', { cwd: web, stdio: 'inherit', env: { ...process.env, NEXT_PUBLIC_SUPABASE_URL: 'http://localhost:54999', NEXT_PUBLIC_SUPABASE_KEY: 'test' } });
if (shots) mkdirSync(shots, { recursive: true });
const s = await start(), b = await chromium.launch(), errors = [];
const TIMEOUT = 8000, PASS = 'la xanh 2026';
const phone = { viewport: { width: 390, height: 844 }, locale: 'vi-VN', colorScheme: 'light', deviceScaleFactor: 1 };
const snap = (p, n) => shots && p.screenshot({ path: `${shots}/${n}.png` });
const btn = (p, name, exact = true) => p.getByRole('button', { name, exact });

async function join(name, { gender, school, home = '', ctx = phone }) {
  const p = await (await b.newContext(ctx)).newPage();
  p.setDefaultTimeout(TIMEOUT);
  p.on('pageerror', (e) => errors.push(`${name}: ${e}`));
  p.on('console', (m) => m.type() === 'error' && !/WebSocket|400|ERR_|Failed to load/.test(m.text()) && errors.push(`${name}: ${m.text()}`));
  await p.goto(s.url);
  if (name === 'Lan') await snap(p, '01-welcome');
  await btn(p, 'Đăng nhập bằng Google').click();
  await p.getByLabel('Tên hoặc biệt danh').fill(name);
  await p.getByLabel('Mật khẩu', { exact: true }).fill('ngan');
  const born = async (d, m, y) => { for (const [k, v] of [['Ngày', d], ['Tháng', m], ['Năm', y]]) await p.getByLabel(k, { exact: true }).selectOption(String(v)); };
  await born(1, 1, 2010);
  await p.getByRole('group', { name: 'Giới tính' }).getByText(gender, { exact: true }).click();
  await btn(p, school).click();
  if (home) await p.getByLabel(/^Quê/).fill(home);
  assert(await btn(p, 'Tạo hồ sơ').isDisabled(), 'phải đồng ý trước');
  await p.getByRole('checkbox').check();
  await p.getByText(/Còn thiếu: Mật khẩu$/).waitFor();
  assert(await btn(p, 'Tạo hồ sơ').isDisabled(), 'phải có mật khẩu đủ dài');
  await p.getByLabel('Mật khẩu', { exact: true }).fill(PASS);
  await p.getByRole('checkbox').uncheck();
  await p.getByText('Còn thiếu: ô đồng ý').waitFor();
  await p.getByRole('checkbox').check();
  await btn(p, 'Tạo hồ sơ').click();
  await p.getByRole('alert').getByText('Leaf dành cho người từ 18 tuổi').waitFor();
  await born(2, 4, 2005);
  if (name === 'Lan') await snap(p, '02-onboarding');
  await btn(p, 'Tạo hồ sơ').click();
  await p.getByText('Gợi ý hôm nay', { exact: true }).waitFor();
  return p;
}

try {
  const lan = await join('Lan', { gender: 'Nữ', school: 'NEU', home: 'Nam Định' });
  await btn(lan, 'Thêm ngay').click();
  await btn(lan, 'Chụp film').click();
  await btn(lan, 'Ấm áp, chu đáo').click();
  const jpg = await lan.evaluate(() => { const c = document.createElement('canvas'); c.width = 900; c.height = 1200; const x = c.getContext('2d'); x.fillStyle = '#7CC48E'; x.fillRect(0, 0, 900, 1200); return c.toDataURL('image/jpeg').split(',')[1]; });
  await lan.locator('input[type=file]').setInputFiles({ name: 'a.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(jpg, 'base64') });
  await lan.locator('.pslot img').waitFor();
  await lan.locator('textarea').first().fill('Zalo mình 0912345678');
  await btn(lan, 'Lưu').click();
  await lan.locator('.err[role=alert]').waitFor(); // Next cũng có một vùng role=alert ẩn
  await lan.locator('textarea').first().fill('Đạp xe quanh Hồ Tây');
  await snap(lan, '03-edit');
  await btn(lan, 'Lưu').click();
  await lan.getByText('Đã lưu hồ sơ').waitFor();

  const huy = await join('Huy', { gender: 'Nam', school: 'HUST', home: 'Nam Định', ctx: { ...phone, viewport: { width: 1280, height: 800 } } });
  await huy.getByText('Đồng hương').waitFor();
  await huy.locator('.pcard img').waitFor();
  await snap(huy, '04-suggest-desktop');
  await btn(huy, 'Trả lời').waitFor();
  await huy.locator('.pcard .ph').click();
  await huy.getByText('Chỉ để vui thôi nhé').waitFor();
  await snap(huy, '05-detail-desktop');
  await btn(huy, 'Nhắn về ảnh này').click();
  await huy.locator('.sheet .notepic img').waitFor();
  await btn(huy, 'Đóng').click();
  await btn(huy, 'Trả lời').click();
  await huy.locator('.sheet .opener').click();
  await huy.getByLabel('Viết một câu ngắn').fill('Kết bạn zalo 0912345678 nhé');
  await btn(huy, 'Gửi lời làm quen').click();
  await huy.locator('.sheet .err').waitFor();
  await snap(huy, '05a-note-desktop');
  await huy.getByLabel('Viết một câu ngắn').fill('Cậu đạp buổi sáng hay tối?');
  await btn(huy, 'Gửi lời làm quen').click();
  await huy.getByText('Đã gửi lời làm quen').waitFor();

  await btn(lan, 'Chơi').click();
  await lan.locator('.bnav .count').getByText('1').waitFor();

  await btn(lan, 'Gợi ý', false).click();
  await lan.getByText('Muốn làm quen với cậu (1)').waitFor();
  await lan.getByText('Cậu đạp buổi sáng hay tối?').waitFor();
  await snap(lan, '06-suggest');
  await lan.locator('.pcard .ph').click();
  await btn(lan, 'Đồng ý làm quen').waitFor();
  await snap(lan, '06a-detail');
  await btn(lan, 'Quay lại').click();
  // Để sau rồi hoàn tác: người đó hiện lại, máy chủ chưa ghi gì
  await btn(lan, 'Để sau').click();
  await lan.getByText('Hết gợi ý hôm nay rồi').waitFor();
  await btn(lan, 'Hoàn tác').click();
  assert.equal((await s.db.query('select 1 from app.swipes where not liked')).rowCount, 0);
  await btn(lan, 'Đồng ý làm quen').click();
  await lan.getByText('Hai cậu ghép đôi rồi!').waitFor();
  await snap(lan, '07-match');
  await lan.locator('.opener').first().click();
  // Tin soạn dở còn nguyên khi rời đi rồi quay lại
  const first = await lan.locator('textarea').inputValue();
  await btn(lan, 'Quay lại').click();
  await lan.locator('.mrow').click();
  assert.equal(await lan.locator('textarea').inputValue(), first);
  await btn(lan, 'Gửi').click();
  await lan.locator('.bub.me').waitFor();

  await btn(huy, 'Tin nhắn', false).click();
  await huy.locator('.mrow').click();
  await huy.locator('.bub.them').waitFor();
  assert.equal(await huy.locator('.mrow').count(), 1, 'máy tính: danh sách nằm cạnh khung chat');
  await btn(huy, 'Hỏi Búp').click();
  await btn(huy, 'Bắt chuyện').click();
  await huy.locator('.opener', { hasText: 'viết “Đạp xe quanh Hồ Tây”' }).waitFor();
  await snap(huy, '07a-openers-desktop');
  await btn(huy, 'Đóng').click();
  await huy.getByLabel('Nhắn gì đó dễ thương…').fill('Cậu chuyển khoản giúp tớ 2 triệu nhé');
  await btn(huy, 'Gửi').click();
  await huy.getByRole('dialog').waitFor();
  await snap(huy, '08-warn-desktop');
  assert.equal(await huy.locator('.bub.me').count(), 1, 'chỉ có lời nhắn làm quen, chưa gửi khi chưa xác nhận');
  await btn(huy, 'Vẫn gửi').click();
  await lan.getByText('Tin có nhắc tới tiền').waitFor({ timeout: 10_000 });
  await lan.locator('.seen').waitFor({ state: 'detached' });
  await btn(lan, 'Hỏi Búp').click();
  await btn(lan, 'Rủ gặp mặt').click();
  assert.equal(await lan.getByText('Búp AI').count(), 0, 'chưa bật thì không hiện');
  await s.db.query('update app.bup_settings set enabled = true');
  await lan.reload();
  await btn(lan, 'Hỏi Búp').click();
  await btn(lan, 'Đồng ý và dùng Búp AI').click();
  await lan.getByLabel(/^Ví dụ: người ấy/).fill('Bạn ấy nhờ chuyển khoản, có nên không?');
  await btn(lan, 'Nhờ Búp nghĩ giúp').click();
  await lan.getByRole('status').getByText('Đừng gửi tiền').waitFor();
  await lan.getByLabel(/^Ví dụ: người ấy/).fill('Nên hỏi gì tiếp?');
  await btn(lan, 'Nhờ Búp nghĩ giúp').click();
  await lan.getByText('Hôm nay còn 9 lượt.').waitFor();
  await lan.locator('.bupai').scrollIntoViewIfNeeded();
  await snap(lan, '09a-bup-ai');
  await btn(lan, 'Cậu mới chụp cuộn film nào chưa?').click();
  assert.equal(await lan.locator('textarea').inputValue(), 'Cậu mới chụp cuộn film nào chưa?', 'chỉ điền vào ô nhắn, không tự gửi');
  await btn(lan, 'Hỏi Búp').click();
  await btn(lan, 'Rủ gặp mặt').click();
  await snap(lan, '09-bup');
  await lan.locator('.opener').first().click();
  assert.match(await lan.locator('textarea').inputValue(), /cà phê/);
  await btn(lan, 'Gửi').click();
  await btn(lan, 'Sticker').click();
  await btn(lan, 'Trà sữa?').click();
  await lan.locator('.bub.stk').waitFor();
  await lan.locator('.bub.me').nth(1).click();
  await btn(lan, 'Thu hồi').click();
  await lan.getByText('Cậu đã thu hồi một tin nhắn').waitFor();
  await huy.getByText('Tin nhắn đã được thu hồi').waitFor({ timeout: 10_000 });
  await btn(lan, 'Tuỳ chọn trò chuyện').click();
  await btn(lan, 'Biển xanh').click();
  await lan.locator('.ct-ocean .msgs').waitFor();
  await snap(lan, '10-chat');

  await btn(lan, 'Chọn một trong hai').click();
  for (let i = 0; i < 8; i++) await lan.locator('.gopt').first().click();
  await lan.getByText('Búp sẽ mở đáp án khi Huy trả lời').waitFor();
  await btn(huy, 'Chọn một trong hai').click();
  for (let i = 0; i < 8; i++) await huy.locator('.gopt').nth(i % 2).click();
  await huy.getByText('Hai cậu giống nhau 4/8 câu').waitFor();
  await snap(huy, '11-game-desktop');

  // Góp ý, rồi chủ web trả lời
  await btn(lan, 'Quay lại').click();
  await btn(lan, 'Hồ sơ').click();
  await snap(lan, '12-profile');
  await lan.getByRole('button', { name: /Góp ý cho Leaf/ }).click();
  await btn(lan, 'Rất thích').click();
  await lan.getByLabel('Nội dung góp ý').fill('Cho thêm sticker đồ ăn nhé');
  await snap(lan, '13-feedback');
  await btn(lan, 'Gửi góp ý').click();
  await lan.getByText('Cảm ơn cậu nhiều!').waitFor();

  const boss = await join('Chủ', { gender: 'Khác', school: 'FTU' });
  await boss.goto(s.url + '#/admin');
  await boss.getByText('Gợi ý hôm nay', { exact: true }).waitFor(); // người thường không vào được
  await s.db.query(`insert into app.admins select id from app.profiles where name = 'Chủ'`);
  await boss.reload();
  await btn(boss, 'Cài mã xác thực').click(); // quản trị viên chưa có mã cũng chưa thấy gì
  assert.equal(await boss.getByText('Cho thêm sticker đồ ăn nhé').count(), 0);
  await boss.getByAltText(/Mã QR/).waitFor();
  await snap(boss, '14-admin-setup');
  await boss.getByLabel('Mã 6 số').fill('000000');
  await btn(boss, 'Xác nhận').click();
  await boss.getByText('Mã chưa đúng').waitFor();
  await boss.getByLabel('Mã 6 số').fill('123456');
  await btn(boss, 'Xác nhận').click();
  await boss.getByText('Cho thêm sticker đồ ăn nhé').waitFor();
  await btn(boss, 'Thử một câu').click();
  await boss.getByText('Chạy tốt. Búp trả lời').waitFor();
  await btn(boss, 'Tắt Búp AI').click();
  await btn(boss, 'Bật Búp AI').waitFor();
  await boss.locator('.fbi').getByText('Đang làm').click();
  await boss.getByLabel('Trả lời').fill('Tuần sau có nhé!');
  await snap(boss, '14-admin');
  await btn(boss, 'Lưu').click();
  await boss.getByText('Đã lưu').waitFor();
  await lan.reload();
  await lan.getByText('Tuần sau có nhé!').waitFor();
  await snap(lan, '15-reply');

  // Báo cáo và chặn, khoá tài khoản
  await btn(lan, 'Tin nhắn', false).click();
  await lan.locator('.mrow').click();
  await btn(lan, 'Báo cáo và chặn').click();
  await lan.getByRole('radio', { name: 'Lừa đảo, hỏi vay tiền' }).click();
  await snap(lan, '16-report');
  await btn(lan, 'Gửi báo cáo và chặn').click();
  await lan.getByText('Chưa có cuộc trò chuyện nào.').waitFor();
  await boss.reload();
  await btn(boss, 'Báo cáo (1)').click();
  await btn(boss, 'Khoá tài khoản').click();
  await btn(boss, 'Bấm lần nữa để khoá').click();
  await boss.getByText('Đã khoá tài khoản.').waitFor();
  await boss.reload();
  await boss.getByText(/Nhật ký quản trị/).click();
  await boss.getByText('Khoá tài khoản: Huy').waitFor();
  await boss.locator('details', { hasText: 'Nhật ký quản trị' }).scrollIntoViewIfNeeded();
  await snap(boss, '14-admin-log');
  await huy.reload();
  await huy.getByText('Tài khoản này đã bị khoá').waitFor();

  // Đổi mật khẩu, đăng xuất, sai rồi đúng mật khẩu: vào lại đúng hồ sơ cũ
  await btn(lan, 'Hồ sơ').click();
  await lan.getByRole('button', { name: /Đặt mới hoặc đổi/ }).click();
  const box = lan.getByRole('dialog'), mail = (await s.db.query(`select email from auth.users u join app.profiles p using (id) where p.name = 'Lan'`)).rows[0].email;
  await box.getByText(mail).waitFor();
  await box.getByLabel('Mật khẩu', { exact: true }).fill('mật khẩu mới');
  await snap(lan, '16a-password');
  await btn(box, 'Lưu').click();
  await lan.getByText('Đã lưu mật khẩu').waitFor();
  await btn(lan, 'Đăng xuất').click();
  await lan.getByLabel('Email').fill(mail);
  await lan.getByLabel('Mật khẩu', { exact: true }).fill(PASS);
  await btn(lan, 'Đăng nhập').click();
  await lan.getByRole('alert').getByText('Email hoặc mật khẩu chưa đúng').waitFor();
  await snap(lan, '16b-login');
  await lan.getByLabel('Mật khẩu', { exact: true }).fill('mật khẩu mới'.normalize('NFD'));
  await btn(lan, 'Đăng nhập').click();

  // Ngôn ngữ, giao diện tối, xoá tài khoản
  await btn(lan, 'Hồ sơ').click();
  await btn(lan, 'English').click();
  await lan.getByRole('switch', { name: 'Dark mode' }).click();
  await snap(lan, '17-dark-en');
  await btn(lan, 'Delete account').click();
  await btn(lan, 'Delete forever').click();
  await btn(lan, 'Continue with Google').waitFor();
  assert.equal((await s.db.query(`select 1 from app.profiles where name = 'Lan'`)).rowCount, 0);
  assert.equal((await s.db.query('select 1 from storage.objects')).rowCount, 0, 'ảnh phải bị xoá');
  assert.deepEqual(errors, []);

  // Diễn tập ghi lỗi: đi hết luồng thật không được sinh lỗi nào, rồi gây hai lỗi giả
  const log = async () => (await s.db.query('select kind, name, place, screen from app.client_errors order by id')).rows;
  assert.deepEqual(await log(), []);
  await s.db.query('alter function public.my_feedback() rename to my_feedback_off');
  await boss.evaluate(() => { location.hash = '/feedback'; });
  for (let i = 0; i < 50 && !(await log()).length; i++) await boss.waitForTimeout(100);
  await s.db.query('alter function public.my_feedback_off() rename to my_feedback');
  assert.deepEqual(await log(), [{ kind: 'rpc', name: '42883', place: 'my_feedback', screen: 'feedback' }]);
  await boss.evaluate(() => {
    const src = [...document.scripts].find((x) => x.src.includes('/_next/static/')).src, e = new TypeError('tin nhắn riêng');
    e.stack = `TypeError: tin nhắn riêng\n    at f (${src}:1:2)`;
    dispatchEvent(new ErrorEvent('error', { error: e }));
  });
  for (let i = 0; i < 50 && (await log()).length < 2; i++) await boss.waitForTimeout(100);
  const [, js] = await log();
  assert.equal(js.name, 'TypeError'); assert.match(js.place, /^[\w.~-]+\.js:1:2$/);
  console.log('E2E đạt');
} catch (e) {
  for (const [i, c] of b.contexts().entries()) for (const p of c.pages()) await p.screenshot({ path: `/tmp/e2e-fail-${i}.png` }).catch(() => {});
  console.error(errors); throw e;
} finally { await b.close(); await s.stop(); }
