import { readFileSync, readdirSync } from 'node:fs';
import pg from 'pg';

const admin = process.env.TEST_PG ?? 'postgres://postgres@localhost:5544/postgres';
const root = new URL('../..', import.meta.url).pathname;

/** Tạo một cơ sở dữ liệu trống, chạy đúng migration thật lên đó. */
export async function freshDb(name: string) {
  const a = new pg.Client(admin);
  await a.connect();
  await a.query(`drop database if exists ${name} with (force)`);
  await a.query(`create database ${name}`);
  await a.end();
  const url = new URL(admin);
  url.pathname = '/' + name;
  const pool = new pg.Pool({ connectionString: url.href, max: 8 });
  // Vai trò (role) dùng chung cả cụm Postgres nên các file test chạy song song phải tạo lần lượt.
  const lock = new pg.Client(admin);
  await lock.connect();
  await lock.query('select pg_advisory_lock(54321)');
  await pool.query(readFileSync(root + 'web/e2e/stub.sql', 'utf8')).finally(() => lock.end());
  const dir = root + 'supabase/migrations/';
  for (const f of readdirSync(dir).sort()) await pool.query(readFileSync(dir + f, 'utf8'));
  return pool;
}

export type Role = 'authenticated' | 'anon';

/** Chạy một câu lệnh với đúng quyền của người dùng, như khi gọi từ trình duyệt. */
export async function asUser(pool: pg.Pool, uid: string | null, sql: string, params: unknown[] = [], claims: object = {}) {
  const c = await pool.connect();
  try {
    await c.query('begin');
    await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(uid ? { sub: uid, ...claims } : {})]);
    await c.query(`set local role ${uid ? 'authenticated' : 'anon'}`);
    const r = await c.query(sql, params);
    await c.query('commit');
    return r;
  } catch (e) {
    await c.query('rollback');
    throw e;
  } finally {
    c.release();
  }
}

/** Gọi hàm RPC theo tên tham số, giống PostgREST. */
export async function rpc(pool: pg.Pool, uid: string | null, fn: string, args: Record<string, unknown> = {}, claims: object = {}) {
  if (!/^[a-z_]+$/.test(fn) || !Object.keys(args).every((k) => /^[a-z_]+$/.test(k))) throw new Error('bad rpc');
  const keys = Object.keys(args);
  const r = await asUser(pool, uid, `select public.${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as r`,
    keys.map((k) => (args[k] && typeof args[k] === 'object' ? JSON.stringify(args[k]) : args[k])), claims);
  return r.rows[0].r;
}

/** Phiên đã nhập mã xác thực cách đây `hours` giờ. */
export const mfa = (hours = 0, session_id = 's1') => ({ aal: 'aal2', session_id, amr: [{ method: 'totp', timestamp: Math.floor(Date.now() / 1000 - hours * 3600) }, { method: 'password', timestamp: 1 }] });

export async function addUser(pool: pg.Pool, over: Record<string, unknown> = {}) {
  const id = (await pool.query('insert into auth.users default values returning id')).rows[0].id as string;
  await rpc(pool, id, 'save_profile', { p: { name: 'Lan', birth: '2005-04-02', gender: 'f', role: 'stu', school: 'NEU', consent_version: '1', ...over } });
  return id;
}
