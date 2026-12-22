// Sao lưu và khôi phục Leaf. Cách dùng: backup/README.md
//   node backup/leaf.mjs backup <file.gpg>    chép dữ liệu và ảnh, khoá bằng mật khẩu
//   node backup/leaf.mjs restore <file.gpg>   nạp vào một Supabase MỚI, chưa có người dùng
//   node backup/leaf.mjs check <file.gpg>     nạp thử vào Postgres trống rồi đếm lại
// Không in dữ liệu người dùng ra màn hình: nhật ký chỉ có tên bảng và số lượng.
import { spawn, spawnSync } from 'node:child_process';
import { closeSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const need = (k) => process.env[k]?.trim() || fail(`Thiếu ${k}`);
function fail(msg) { throw new Error(msg); }

/** Chạy psql hoặc pg_dump. PG_DOCKER=postgres:17 để dùng đúng phiên bản với Supabase. Địa chỉ đi qua biến môi trường để không lộ trong danh sách tiến trình. */
function pg(tool, args, { url, input, stdin = input === undefined ? 'ignore' : 'pipe', stdout = 'pipe' }) {
  const env = { ...process.env, LEAF_PG: url };
  const sh = ['-c', 'exec "$0" -d "$LEAF_PG" "$@"', tool, ...args];
  const image = process.env.PG_DOCKER;
  const r = image
    ? spawnSync('docker', ['run', '--rm', '-i', '--network', 'host', '-e', 'LEAF_PG', '-e', 'PGSSLMODE', image, 'sh', ...sh], { env, input, stdio: [stdin, stdout, 'pipe'], maxBuffer: 1 << 28 })
    : spawnSync('sh', sh, { env, input, stdio: [stdin, stdout, 'pipe'], maxBuffer: 1 << 28 });
  // Postgres có thể chép cả dòng dữ liệu vào phần DETAIL hay CONTEXT, nên chỉ giữ dòng báo lỗi chính.
  if (r.status !== 0) fail(`${tool} lỗi: ${String(r.stderr ?? r.error).split('\n').filter((l) => /error|fatal/i.test(l)).slice(0, 3).join(' | ').replaceAll(url, '***') || r.status}`);
  return String(r.stdout ?? '');
}
const psql = (url, input) => pg('psql', ['-XqAt', '-v', 'ON_ERROR_STOP=1', '-f', '-'], { url, input }).trim();

const wait = (p) => new Promise((ok, no) => { p.on('error', no); p.on('exit', (code) => (code === 0 ? ok() : no(new Error(`${p.spawnfile} lỗi ${code}`)))); });

async function lock(dir, out) {
  const tar = spawn('tar', ['-C', dir, '-cz', '.'], { stdio: ['ignore', 'pipe', 'inherit'] });
  const gpg = spawn('gpg', ['--batch', '--yes', '--quiet', '--pinentry-mode', 'loopback', '--passphrase-fd', '3', '--symmetric', '--cipher-algo', 'AES256', '--s2k-digest-algo', 'SHA512', '--s2k-count', '65011712', '-o', out], { stdio: [tar.stdout, 'inherit', 'inherit', 'pipe'] });
  tar.stdout.destroy(); // tiến trình con đã giữ đầu ống riêng
  gpg.stdio[3].end(password());
  await Promise.all([wait(tar), wait(gpg)]);
}
async function unlock(file, dir) {
  const gpg = spawn('gpg', ['--batch', '--quiet', '--pinentry-mode', 'loopback', '--passphrase-fd', '3', '-d', file], { stdio: ['ignore', 'pipe', 'inherit', 'pipe'] });
  const tar = spawn('tar', ['-C', dir, '-xz'], { stdio: [gpg.stdout, 'inherit', 'inherit'] });
  gpg.stdout.destroy();
  gpg.stdio[3].on('error', () => {});
  gpg.stdio[3].end(password());
  const [g, t] = await Promise.allSettled([wait(gpg), wait(tar)]);
  if (g.status === 'rejected') fail('Không mở được bản sao: sai BACKUP_PASSWORD hoặc file hỏng');
  if (t.status === 'rejected') fail('Bản sao hỏng');
}
function password() {
  const p = need('BACKUP_PASSWORD');
  return p.length >= 16 ? p : fail('BACKUP_PASSWORD cần ít nhất 16 ký tự');
}

/** Gọi kho ảnh của Supabase. Khoá kiểu mới (sb_secret_) chỉ đi trong apikey, khoá cũ (eyJ) cần thêm Authorization. */
async function storage(path, init = {}) {
  const key = need('LEAF_SECRET_KEY');
  const headers = { apikey: key, ...(key.startsWith('eyJ') && { authorization: `Bearer ${key}` }), ...init.headers };
  const url = `${need('LEAF_URL').replace(/\/$/, '')}/storage/v1/${path}`;
  for (let i = 0; ; i++) {
    const r = await fetch(url, { ...init, headers, signal: AbortSignal.timeout(60_000) }).catch((e) => e);
    if (r.ok) return r;
    if (i === 3 || (r.status && r.status < 500 && r.status !== 429)) fail(`Kho ảnh lỗi: ${r.status ?? r.name}`);
    await new Promise((ok) => setTimeout(ok, 1000 * 2 ** i));
  }
}
const seg = (name) => name.split('/').map(encodeURIComponent).join('/');

/** Đếm số dòng của từng bảng ngay trong file dump. */
export function countRows(sql) {
  const n = {};
  let t = null;
  for (const line of sql.split('\n')) {
    if (t) { if (line === '\\.') t = null; else n[t]++; } else {
      const m = /^COPY ([a-z_."]+) \(/.exec(line);
      if (m) n[t = m[1].replaceAll('"', '')] = 0;
    }
  }
  return n;
}

async function backup(out, dir) {
  const url = need('LEAF_DB_URL');
  password();
  await storage('bucket/photos'); // sai khoá thì dừng ngay, kể cả khi chưa có ảnh nào
  // Không chép phiên đăng nhập (ai cũng đăng nhập lại được) và nhật ký lỗi (tự xoá sau 30 ngày).
  const fd = openSync(join(dir, 'data.sql'), 'w', 0o600);
  pg('pg_dump', ['--data-only', '--no-owner', '--no-privileges', '-t', 'app.*', '-t', 'auth.users', '-t', 'auth.identities', '-t', 'public.waitlist', '--exclude-table-data', 'app.client_errors'], { url, stdout: fd });
  closeSync(fd);
  const rows = countRows(readFileSync(join(dir, 'data.sql'), 'utf8'));
  for (const t of ['auth.users', 'auth.identities', 'app.profiles', 'app.messages']) if (!(t in rows)) fail(`Bản sao thiếu bảng ${t}`);
  if (!rows['auth.users']) fail('Không có người dùng nào trong bản sao');

  const list = JSON.parse(psql(url, `select coalesce(json_agg(json_build_object('name', name, 'type', metadata->>'mimetype', 'version', version) order by name), '[]') from storage.objects where bucket_id = 'photos'`));
  mkdirSync(join(dir, 'photos'));
  const photos = [];
  for (const { name, type, version } of list) {
    const r = await storage(`object/photos/${seg(name)}`).catch((e) => e);
    if (r instanceof Error) { // người dùng vừa xoá ảnh thì bỏ qua, còn lại là lỗi thật
      if (psql(url, `select count(*) from storage.objects where bucket_id = 'photos' and name = '${name.replaceAll("'", "''")}'`) === '0') continue;
      throw r;
    }
    writeFileSync(join(dir, 'photos', String(photos.length)), Buffer.from(await r.arrayBuffer()));
    photos.push({ name, type: type ?? r.headers.get('content-type') ?? 'image/jpeg', version });
  }
  writeFileSync(join(dir, 'info.json'), JSON.stringify({ at: new Date().toISOString(), rows, photos }));
  await lock(dir, out);
  console.log(`Đã sao lưu ${rows['auth.users']} tài khoản, ${rows['app.messages']} tin nhắn, ${photos.length} ảnh.`);
}

function migrate(url) {
  const dir = join(root, 'supabase/migrations/');
  for (const f of readdirSync(dir).sort()) psql(url, readFileSync(dir + f, 'utf8'));
}

function load(url, dir, info) {
  if (psql(url, `select to_regclass('app.profiles') is null`) === 't') migrate(url);
  if (psql(url, 'select (select count(*) from auth.users) + (select count(*) from app.profiles)') !== '0') fail('Nơi khôi phục đã có người dùng. Hãy dùng một Supabase mới để không ghi đè dữ liệu.');
  // Dòng cài đặt có sẵn từ migration sẽ được thay bằng dòng trong bản sao.
  const file = join(dir, 'load.sql');
  // Tạm tắt việc tự thêm dòng chờ duyệt ảnh để không trùng với dòng trong bản sao; bản sao cũ chưa có bảng này thì thêm sau.
  writeFileSync(file, 'delete from app.bup_settings;\nalter table app.profiles disable trigger track_photos;\n' + readFileSync(join(dir, 'data.sql'), 'utf8')
    + '\nalter table app.profiles enable trigger track_photos;\ninsert into app.photos (path, owner) select f, p.id from app.profiles p, unnest(p.photos) f on conflict do nothing;\n', { mode: 0o600 });
  const input = openSync(file, 'r');
  pg('psql', ['-Xq', '-v', 'ON_ERROR_STOP=1', '--single-transaction', '-f', '-'], { url, stdin: input, stdout: 'ignore' });
  closeSync(input);
  const names = Object.keys(info.rows);
  const got = JSON.parse(psql(url, `select json_object_agg(t, n) from (${names.map((t) => `select '${t}' t, count(*) n from ${t}`).join(' union all ')}) x`));
  const bad = names.filter((t) => got[t] !== info.rows[t]);
  if (bad.length) fail(`Số dòng không khớp: ${bad.join(', ')}`);
}

async function restore(file, dir) {
  const info = await open(file, dir);
  await storage('bucket'); // sai khoá thì dừng trước khi nạp dữ liệu
  load(need('LEAF_DB_URL'), dir, info);
  for (const [i, { name, type }] of info.photos.entries())
    await storage(`object/photos/${seg(name)}`, { method: 'POST', headers: { 'content-type': type, 'x-upsert': 'true' }, body: readFileSync(join(dir, 'photos', String(i))) });
  // Tải lại thì tệp có phiên bản mới. Chỉ giữ kết quả duyệt của đúng phiên bản đã sao lưu, còn lại chờ duyệt lại.
  const old = JSON.stringify(info.photos.filter((p) => p.version).map(({ name, version }) => ({ name, version }))).replaceAll("'", "''");
  psql(need('LEAF_DB_URL'), `update app.photos a set version = app.photo_version(a.path) from json_to_recordset('${old}') x(name text, version text) where a.path = x.name and a.version = x.version and app.photo_version(a.path) is not null`);
  console.log(`Đã khôi phục bản sao lúc ${info.at}: ${info.rows['auth.users']} tài khoản, ${info.rows['app.messages']} tin nhắn, ${info.photos.length} ảnh.`);
}

async function check(file, dir) {
  const url = need('CHECK_DB_URL');
  const info = await open(file, dir);
  // Dựng phần Supabase tối thiểu, rồi thêm các cột mà bản sao có.
  psql(url, readFileSync(join(root, 'web/e2e/stub.sql'), 'utf8') + 'create table auth.identities (id uuid primary key, user_id uuid references auth.users(id));');
  const sql = readFileSync(join(dir, 'data.sql'), 'utf8');
  for (const [, t, cols] of sql.matchAll(/^COPY (auth\.\w+) \((.+)\) FROM stdin;$/gm))
    psql(url, cols.split(', ').map((c) => `alter table ${t} add column if not exists ${c} text;`).join('\n'));
  load(url, dir, info);
  const files = readdirSync(join(dir, 'photos')).length;
  if (files !== info.photos.length) fail('Thiếu ảnh trong bản sao');
  console.log(`Khôi phục thử thành công: ${Object.keys(info.rows).length} bảng khớp số dòng, ${files} ảnh.`);
}
async function open(file, dir) {
  await unlock(file, dir);
  return JSON.parse(readFileSync(join(dir, 'info.json'), 'utf8'));
}

const run = { backup, restore, check };
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [cmd, file] = process.argv.slice(2);
  const dir = mkdtempSync(join(tmpdir(), 'leaf-'));
  try {
    if (!run[cmd] || !file) fail('Cách dùng: node backup/leaf.mjs backup|restore|check <file.gpg>');
    await run[cmd](file, dir);
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
