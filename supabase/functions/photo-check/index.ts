// Edge Function "photo-check": chấm ảnh hồ sơ ngay trên máy chủ Supabase của Leaf, không gửi ảnh cho dịch vụ nào khác.
// Mô hình nằm ở trang web Leaf (web/public/photo-model.bin). Mã SHA-256 bên dưới bảo đảm đúng tệp; sai thì không chấm.
import jpeg from 'npm:jpeg-js@0.4.4';
import { check } from './core.ts';
import { classify, parseModel, type Model } from './model.ts';

const MODEL_URL = Deno.env.get('PHOTO_MODEL_URL') ?? 'https://bach-khoa.github.io/Among-us/app/photo-model.bin';
const MODEL_SHA256 = '836201720e405319b028c1531070922ea816d9bd404ddc5f6432a716b96c2207';
const URL_ = Deno.env.get('SUPABASE_URL');

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-api-version, traceparent, tracestate, baggage',
};

let model: Promise<Model> | null = null;
async function loadModel(): Promise<Model> {
  const r = await fetch(MODEL_URL, { signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`model_http_${r.status}`);
  const file = new Uint8Array(await r.arrayBuffer());
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', file)), (b) => b.toString(16).padStart(2, '0')).join('');
  if (hash !== MODEL_SHA256) throw new Error('model_hash');
  return parseModel(file);
}

/** Khoá máy chủ do Supabase tự đặt sẵn: kiểu mới (sb_secret_…) hoặc kiểu cũ (service_role, dạng JWT). */
function serverHeaders(): Record<string, string> {
  const key = (JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '') as string;
  return { apikey: key, ...(key.startsWith('eyJ') ? { authorization: `Bearer ${key}` } : {}) };
}

async function rpc(fn: string, args: unknown, headers: Record<string, string>) {
  const r = await fetch(`${URL_}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(`${fn}_${r.status}`);
  return r.json();
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return Response.json({ status: 'pending' }, { status: 405, headers: cors });
  const user = { apikey: req.headers.get('apikey') ?? '', authorization: req.headers.get('authorization') ?? '' };
  const body = await req.json().catch(() => null);
  const verdict = await check(body?.path, {
    begin: (path) => rpc('photo_begin', { path }, user),
    save: (path, ok, scores) => rpc('photo_score', { path, ok, scores }, serverHeaders()),
    classify: async (path) => {
      model ??= loadModel();
      const m = await model.catch((e) => { model = null; throw e; });
      const r = await fetch(`${URL_}/storage/v1/object/authenticated/photos/${path}`, { headers: user });
      if (!r.ok) throw new Error(`photo_${r.status}`);
      // Web luôn thu ảnh về tối đa 1280x1280. Ảnh lớn hơn là gửi thẳng, để người xem.
      const px = jpeg.decode(new Uint8Array(await r.arrayBuffer()), { useTArray: true, formatAsRGBA: true, maxResolutionInMP: 2, maxMemoryUsageInMB: 100 });
      return classify(m, px);
    },
  });
  return Response.json(verdict, { headers: cors });
});
