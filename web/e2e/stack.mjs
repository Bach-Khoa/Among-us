// Máy chủ giả thay cho Supabase khi kiểm thử giao diện: chạy đúng migration thật trên Postgres,
// gọi RPC bằng đúng quyền của người dùng. Mỗi lần "đăng nhập Google" tạo một người mới;
// đặt mật khẩu và đăng nhập bằng mật khẩu trả lời theo đúng mã lỗi của Supabase Auth.
import { createServer } from 'node:http';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { extname } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import pg from 'pg';
import { answer } from '../../supabase/functions/bup/core.ts';

const root = new URL('../..', import.meta.url).pathname;
const admin = process.env.TEST_PG ?? 'postgres://postgres@localhost:5544/postgres';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const sha = (s) => createHash('sha256').update(s).digest('hex');
const body = async (q) => { const c = []; for await (const x of q) c.push(x); return Buffer.concat(c); };

export async function start({ api = 54999, web = 4300 } = {}) {
  const a = new pg.Client(admin);
  await a.connect();
  await a.query('drop database if exists leaf_e2e with (force)');
  await a.query('create database leaf_e2e');
  await a.end();
  const url = new URL(admin); url.pathname = '/leaf_e2e';
  const db = new pg.Pool({ connectionString: url.href });
  await db.query(readFileSync(root + 'web/e2e/stub.sql', 'utf8'));
  const dir = root + 'supabase/migrations/';
  for (const f of readdirSync(dir).sort()) await db.query(readFileSync(dir + f, 'utf8'));

  const as = async (uid, sql, params, claims = {}) => {
    const c = await db.connect();
    try {
      await c.query('begin');
      await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(uid ? { ...claims, sub: uid } : {})]);
      await c.query(`set local role ${uid ? 'authenticated' : 'anon'}`);
      const r = await c.query(sql, params);
      await c.query('commit');
      return r;
    } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); }
  };
  const claimsOf = (q) => { try { return JSON.parse(Buffer.from((q.headers.authorization ?? '').split('.')[1], 'base64url')); } catch { return {}; } };
  const uidOf = (q) => claimsOf(q).sub ?? null;
  const now = () => Math.floor(Date.now() / 1e3);
  const factors = async (id) => (await db.query(`select id, status, 'totp' factor_type from auth.mfa_factors where user_id = $1`, [id])).rows;
  const session = async (id, email, claims = {}) => {
    const exp = now() + 3600, user = { id, email, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '', factors: await factors(id) };
    return { access_token: `${b64({ alg: 'none' })}.${b64({ sub: id, exp, role: 'authenticated', aal: 'aal1', session_id: randomUUID(), ...claims })}.x`, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: exp, user };
  };

  const gateway = createServer(async (q, s) => {
    const u = new URL(q.url, 'http://x'), p = decodeURIComponent(u.pathname);
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    const json = (code, o) => { s.writeHead(code, { ...cors, 'content-type': 'application/json' }); s.end(JSON.stringify(o)); };
    if (q.method === 'OPTIONS') { s.writeHead(204, cors); return s.end(); }
    try {
      if (p === '/auth/v1/authorize') { s.writeHead(302, { location: u.searchParams.get('redirect_to') + '?code=' + randomUUID() }); return s.end(); }
      if (p === '/auth/v1/token') {
        let user;
        if (u.searchParams.get('grant_type') === 'password') {
          const { email, password } = JSON.parse(await body(q));
          user = (await db.query('select id, email from auth.users where email = $1 and encrypted_password = $2', [email, sha(password)])).rows[0];
          if (!user) return json(400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
        } else user = (await db.query(`insert into auth.users (email) values ('u' || floor(random() * 1e12) || '@example.invalid') returning id, email`)).rows[0];
        return json(200, await session(user.id, user.email));
      }
      if (p === '/auth/v1/logout') return json(200, {});
      if (p === '/auth/v1/user' && q.method === 'PUT') {
        const id = uidOf(q), hash = sha(JSON.parse(await body(q)).password);
        const { rows: [old] } = await db.query('select email, encrypted_password from auth.users where id = $1', [id]);
        if (old.encrypted_password === hash) return json(422, { code: 422, error_code: 'same_password', msg: 'same' });
        await db.query('update auth.users set encrypted_password = $2 where id = $1', [id, hash]);
        return json(200, { id, email: old.email, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '' });
      }
      if (p === '/auth/v1/user') { const id = uidOf(q); return json(200, { id, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '', factors: await factors(id) }); }
      // Mã xác thực: chỉ 123456 là đúng.
      const f = p.match(/^\/auth\/v1\/factors(?:\/([\w-]+)(?:\/(challenge|verify))?)?$/);
      if (f) {
        const id = uidOf(q);
        if (q.method === 'DELETE') { await db.query('delete from auth.mfa_factors where id = $1 and user_id = $2', [f[1], id]); return json(200, { id: f[1] }); }
        if (f[2] === 'challenge') return json(200, { id: randomUUID(), type: 'totp', expires_at: now() + 300 });
        if (f[2] === 'verify') {
          if (JSON.parse(await body(q)).code !== '123456') return json(422, { code: 422, error_code: 'mfa_verification_failed', msg: 'Invalid TOTP code entered' });
          await db.query(`update auth.mfa_factors set status = 'verified' where id = $1 and user_id = $2`, [f[1], id]);
          return json(200, await session(id, '', { aal: 'aal2', amr: [{ method: 'totp', timestamp: now() }] }));
        }
        const r = await db.query('insert into auth.mfa_factors (user_id) values ($1) returning id', [id]);
        return json(200, { id: r.rows[0].id, type: 'totp', friendly_name: '', totp: { qr_code: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><path d="M1 1h3v3H1zM5 1h3v3H5zM1 5h3v3H1zM6 6h1v1H6z"/></svg>', secret: 'JBSWY3DPEHPK3PXP', uri: 'otpauth://totp/Leaf?secret=JBSWY3DPEHPK3PXP' } });
      }
      const uid = uidOf(q), rpc = p.match(/^\/rest\/v1\/rpc\/([a-z_]+)$/);
      if (rpc) {
        const args = JSON.parse((await body(q)).toString() || '{}'), k = Object.keys(args);
        const r = await as(uid, `select public.${rpc[1]}(${k.map((x, i) => `${x.replace(/[^a-z_]/g, '')} => $${i + 1}`)}) r`, k.map((x) => (args[x] && typeof args[x] === 'object' ? JSON.stringify(args[x]) : args[x])), claimsOf(q));
        return json(200, r.rows[0].r);
      }
      if (p === '/functions/v1/bup') {
        // Chạy đúng phần lõi thật, chỉ thay câu trả lời của AI.
        const call = async (fn, a) => { const k = Object.keys(a); return (await as(uid, `select public.${fn}(${k.map((x, i) => `${x} => $${i + 1}`)}) r`, Object.values(a), claimsOf(q))).rows[0].r; };
        return json(200, await answer(JSON.parse(await body(q)), { rpc: call, ask: async () => JSON.stringify({ advice: 'Hỏi một câu dễ trả lời về sở thích chung nhé.', lines: ['Cậu mới chụp cuộn film nào chưa?', 'Cuối tuần cậu hay đi đâu?'] }) }));
      }
      const o = p.replace('/storage/v1/object/', '');
      if (p.startsWith('/storage/v1/object/sign/photos')) {
        const name = o.replace('sign/photos/', '');
        const r = await as(uid, `select id from storage.objects where bucket_id = 'photos' and name = $1`, [name], claimsOf(q));
        return r.rowCount ? json(200, { signedURL: '/object/raw/' + r.rows[0].id }) : json(400, { message: 'not found' });
      }
      if (p.startsWith('/storage/v1/object/raw/')) {
        const r = await db.query('select body from storage.objects where id = $1', [o.replace('raw/', '')]);
        s.writeHead(200, { ...cors, 'content-type': 'image/jpeg' }); return s.end(r.rows[0].body);
      }
      if (p === '/storage/v1/object/list/photos') {
        const { prefix } = JSON.parse(await body(q));
        const r = await as(uid, `select name from storage.objects where bucket_id = 'photos' and name like $1`, [prefix + '/%']);
        return json(200, r.rows.map((x) => ({ name: x.name.split('/').pop() })));
      }
      if (p === '/storage/v1/object/photos' && q.method === 'DELETE') {
        const { prefixes } = JSON.parse(await body(q));
        await as(uid, `delete from storage.objects where bucket_id = 'photos' and name = any($1)`, [prefixes]); return json(200, []);
      }
      if (p.startsWith('/storage/v1/object/photos/') && q.method === 'POST') {
        const raw = await body(q), i = raw.indexOf(Buffer.from([0xff, 0xd8])), j = raw.lastIndexOf(Buffer.from([0xff, 0xd9]));
        await as(uid, `insert into storage.objects (bucket_id, name, body) values ('photos', $1, $2)`, [o.replace('photos/', ''), raw.subarray(i, j + 2)]); return json(200, { Key: o });
      }
      json(404, { message: 'stub: ' + p });
    } catch (e) { json(400, { message: e.message, code: e.code }); }
  }).listen(api);

  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
  const site = createServer((q, s) => {
    let f = root + 'web/out' + new URL(q.url, 'http://x').pathname;
    if (f.includes('..')) f = '';
    if (f.endsWith('/')) f += 'index.html';
    if (!existsSync(f)) { s.writeHead(404); return s.end(); }
    s.writeHead(200, { 'content-type': types[extname(f)] ?? 'application/octet-stream' }); s.end(readFileSync(f));
  }).listen(web);
  return { db, url: `http://localhost:${web}/`, stop: async () => { gateway.closeAllConnections(); site.closeAllConnections(); gateway.close(); site.close(); await db.end(); } };
}
