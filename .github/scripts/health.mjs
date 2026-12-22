// Mở thử web và cơ sở dữ liệu như một người khách. In ra chỗ hỏng; không có gì hỏng thì in rỗng.
import { readFileSync } from 'node:fs';

const site = process.env.SITE ?? 'https://bach-khoa.github.io/Among-us/';
const env = Object.fromEntries(readFileSync(new URL('../../web/.env.production', import.meta.url), 'utf8').split('\n').filter((l) => /^\w+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
const get = (url, init) => fetch(url, { ...init, signal: AbortSignal.timeout(20_000) });

async function check() {
  const bad = [];
  const step = async (name, fn) => { try { const e = await fn(); if (e) bad.push(`${name}: ${e}`); } catch (e) { bad.push(`${name}: ${e.name}`); } };
  for (const [name, path] of [['Trang chủ', ''], ['Web', 'app/'], ['Trang chính sách', 'app/privacy/']])
    await step(name, async () => {
      const r = await get(site + path);
      if (!r.ok) return `mã ${r.status}`;
      const html = await r.text();
      if (!html.includes('Leaf')) return 'nội dung lạ';
      if (path !== 'app/') return;
      const js = [...new Set([...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]))];
      if (!js.length) return 'không thấy mã giao diện';
      for (const s of js) { const f = await get(new URL(s, r.url)); await f.arrayBuffer(); if (!f.ok) return `thiếu mã giao diện, mã ${f.status}`; }
    });
  await step('Cơ sở dữ liệu', async () => {
    const key = env.NEXT_PUBLIC_SUPABASE_KEY;
    const r = await get(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/health`, { method: 'POST', headers: { apikey: key, 'content-type': 'application/json' }, body: '{}' });
    if (!r.ok || (await r.json()) !== true) return `mã ${r.status}`;
  });
  return bad;
}

let bad = await check();
if (bad.length) {
  await new Promise((ok) => setTimeout(ok, Number(process.env.WAIT_MS ?? 180_000)));
  bad = await check(); // hỏng hai lần liền mới tính
}
console.log(bad.join('\n'));
