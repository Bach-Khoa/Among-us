import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { addUser, freshDb, rpc } from './db';

const root = new URL('../..', import.meta.url).pathname;
const admin = process.env.TEST_PG ?? 'postgres://postgres@localhost:5544/postgres';
const urlOf = (name: string) => { const u = new URL(admin); u.pathname = '/' + name; return u.href; };
const dir = mkdtempSync(join(tmpdir(), 'leaf-test-'));
const file = join(dir, 'leaf.gpg');
const KEY = 'sb_secret_test', PASSWORD = 'mat khau gia de thu 123';
const secret = 'Hẹn cậu ở hồ Gươm\t"8h"\n\\.\nnhé';
const photo = Buffer.from([0xff, 0xd8, 0, 1, 2, 3, 0xff]);

/** Kho ảnh giả, chỉ hiểu các đường dẫn mà kịch bản dùng. */
const objects = new Map<string, Buffer>();
let server: Server, db: pg.Pool, a: string, uploaded: (name: string) => Promise<unknown> = async () => {};
const identities = 'create table auth.identities (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade, provider text, provider_id text)';

function run(cmd: string, env: Record<string, string> = {}, path = file) {
  return new Promise<{ code: number | null; out: string }>((done) => {
    const p = spawn('node', [root + 'backup/leaf.mjs', cmd, path], {
      env: { ...process.env, PGSSLMODE: 'disable', LEAF_DB_URL: urlOf('leaf_bk_src'), LEAF_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, LEAF_SECRET_KEY: KEY, BACKUP_PASSWORD: PASSWORD, ...env },
    });
    let out = '';
    p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (out += d));
    p.on('close', (code) => done({ code, out }));
  });
}
/** Cơ sở dữ liệu trống như một Supabase vừa tạo. */
async function blank(name: string, stub: boolean) {
  const c = new pg.Client(admin);
  await c.connect();
  await c.query(`drop database if exists ${name} with (force)`);
  await c.query(`create database ${name}`);
  await c.end();
  const pool = new pg.Pool({ connectionString: urlOf(name), max: 2 });
  if (stub) { await pool.query(readFileSync(root + 'web/e2e/stub.sql', 'utf8')); await pool.query(identities); }
  return pool;
}

beforeAll(async () => {
  server = createServer(async (q, s) => {
    const chunks: Buffer[] = [];
    for await (const c of q) chunks.push(c as Buffer);
    const name = decodeURIComponent(q.url!.replace('/storage/v1/object/photos/', ''));
    if (q.headers.apikey !== KEY) s.statusCode = 403;
    else if (q.url!.startsWith('/storage/v1/bucket')) s.end('[]');
    else if (q.method === 'POST') { objects.set(name, Buffer.concat(chunks)); await uploaded(name); }
    else if (objects.has(name)) return void s.end(objects.get(name));
    else s.statusCode = 404;
    s.end();
  }).listen(0, '127.0.0.1');
  db = await freshDb('leaf_bk_src');
  await db.query(identities);
  a = await addUser(db);
  const b = await addUser(db, { name: 'Huy', gender: 'm', school: 'HUST' });
  await db.query(`update auth.users set email = 'lan@example.invalid' where id = $1`, [a]);
  await db.query(`insert into auth.identities (user_id, provider, provider_id) values ($1, 'google', 'g-1')`, [a]);
  await rpc(db, a, 'swipe', { target: b, liked: true });
  const m = await rpc(db, b, 'swipe', { target: a, liked: true });
  const first = (await db.query(`insert into app.messages (match_id, sender, kind, body) values ($1, $2, 'text', $3) returning id`, [m, a, secret])).rows[0].id;
  await db.query(`insert into app.messages (match_id, sender, kind, body, reply_to) values ($1, $2, 'text', 'ừ', $3)`, [m, b, first]);
  await db.query('update app.bup_settings set enabled = true');
  for (const n of [`${a}/ảnh 1.jpg`, `${a}/deleted.jpg`]) await db.query(`insert into storage.objects (bucket_id, name) values ('photos', $1)`, [n]);
  objects.set(`${a}/ảnh 1.jpg`, photo);
  // Một ảnh đã duyệt, một ảnh bị thay tệp sau khi duyệt
  for (const n of ['ok', 'swap']) {
    const f = `${a}/${n}.jpg`;
    objects.set(f, photo);
    await db.query(`insert into storage.objects (bucket_id, name) values ('photos', $1)`, [f]);
    await rpc(db, a, 'photo_begin', { path: f });
    await db.query(`select public.photo_score($1, true, '{}')`, [f]);
  }
  await rpc(db, a, 'save_profile', { p: { photos: [`${a}/ok.jpg`, `${a}/swap.jpg`] } });
  await db.query(`update storage.objects set version = 'khác' where name = $1`, [`${a}/swap.jpg`]);
}, 30_000);
afterAll(async () => { server.close(); await db.end(); rmSync(dir, { recursive: true, force: true }); });

it('thiếu ảnh thì báo hỏng, không lặng lẽ bỏ qua', async () => {
  const r = await run('backup');
  expect(r.code).toBe(1);
  expect(r.out).toContain('404');
  await db.query(`delete from storage.objects where name like '%deleted.jpg'`);
}, 30_000);

it('sao lưu rồi khôi phục ra đúng dữ liệu, ảnh và đăng nhập', async () => {
  const saved = await run('backup');
  expect(saved.out).toContain('2 tài khoản, 3 tin nhắn, 3 ảnh');
  expect(saved.code).toBe(0);
  const raw = readFileSync(file);
  for (const s of ['lan@example.invalid', 'COPY', 'data.sql']) expect(raw.includes(s)).toBe(false);

  objects.clear();
  const to = await blank('leaf_bk_dst', true);
  uploaded = (n) => to.query(`insert into storage.objects (bucket_id, name) values ('photos', $1)`, [n]);
  const back = await run('restore', { LEAF_DB_URL: urlOf('leaf_bk_dst') });
  expect(back.out).toContain('Đã khôi phục');
  for (const s of ['lan@example.invalid', 'Lan', 'Gươm']) expect(saved.out + back.out).not.toContain(s);
  for (const t of ['auth.users', 'auth.identities', 'app.profiles', 'app.matches', 'app.messages', 'app.swipes', 'app.bup_settings']) {
    const q = `select to_jsonb(x) j from ${t} x order by to_jsonb(x)::text`;
    expect((await to.query(q)).rows, t).toEqual((await db.query(q)).rows);
  }
  expect(objects.get(`${a}/ảnh 1.jpg`)).toEqual(photo);
  // Người dùng cũ dùng tiếp được, và mã số mới không đè lên mã cũ.
  expect(await rpc(to, a, 'me')).toMatchObject({ profile: { name: 'Lan' }, photo_status: { [`${a}/swap.jpg`]: 'pending' } });
  expect((await to.query('select app.photo_status($1) s', [`${a}/ok.jpg`])).rows[0].s).toBe('ok');
  await to.query(`insert into app.messages (match_id, sender, kind, body) select match_id, sender, kind, 'mới' from app.messages limit 1`);
  // Chạy lần hai thì từ chối, không ghi đè.
  const again = await run('restore', { LEAF_DB_URL: urlOf('leaf_bk_dst') });
  expect(again.code).toBe(1);
  expect(again.out).toContain('đã có người dùng');
  await to.end();
}, 60_000);

it('khôi phục thử hằng tuần chạy trên Postgres trống', async () => {
  const c = await blank('leaf_bk_check', false);
  const r = await run('check', { CHECK_DB_URL: urlOf('leaf_bk_check') });
  expect(r.out).toContain('Khôi phục thử thành công');
  expect(r.code).toBe(0);
  await c.end();
}, 60_000);

it('sai mật khẩu, sai khoá hay file hỏng đều báo lỗi', async () => {
  const wrong = await run('check', { BACKUP_PASSWORD: 'sai mat khau hoan toan', CHECK_DB_URL: urlOf('leaf_bk_check') });
  expect(wrong.code).toBe(1);
  expect(wrong.out).toContain('Không mở được');
  expect((await run('backup', { BACKUP_PASSWORD: 'ngan' })).out).toContain('ít nhất 16');
  expect((await run('backup', { LEAF_SECRET_KEY: 'sai' })).out).toContain('403');
  const bad = readFileSync(file); bad[bad.length >> 1]! ^= 1;
  writeFileSync(file + '.bad', bad);
  expect((await run('check', { CHECK_DB_URL: urlOf('leaf_bk_check') }, file + '.bad')).code).toBe(1);
}, 60_000);
