// Edge Function "bup": giữ khoá AI ở máy chủ. Khoá đặt trong Supabase > Edge Functions > Secrets, tên GEMINI_API_KEY.
// Đang dùng gói miễn phí của Gemini: Google có thể dùng nội dung và người của họ có thể đọc, nên chỉ gửi phần đã che trong core.ts.
import { answer, SCHEMA } from './core.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-api-version, traceparent, tracestate, baggage',
};

const MODEL = 'gemini-3.5-flash-lite';

async function ask(system: string, user: string): Promise<string> {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': Deno.env.get('GEMINI_API_KEY') ?? '' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: user }] }],
      generationConfig: { maxOutputTokens: 2000, responseFormat: { text: { mimeType: 'APPLICATION_JSON', schema: SCHEMA } } },
    }),
    signal: AbortSignal.timeout(20_000),
  });
  if (r.status === 429) throw new Error('quota');
  if (!r.ok) throw new Error(`http_${r.status}`);
  const c = (await r.json()).candidates?.[0];
  if (c?.finishReason !== 'STOP') throw new Error(`stop_${c?.finishReason ?? 'BLOCKED'}`);
  return (c.content?.parts ?? []).map((p: { text?: string; thought?: boolean }) => (p.thought ? '' : p.text ?? '')).join('');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return Response.json({ error: 'bup_fail' }, { status: 405, headers: cors });
  // Dùng lại đúng quyền của người gọi, không cần khoá quản trị; cơ sở dữ liệu tự kiểm tra đăng nhập.
  const rpc = async (fn: string, args: Record<string, unknown>) => {
    const r = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', apikey: req.headers.get('apikey') ?? '', authorization: req.headers.get('authorization') ?? '' },
      body: JSON.stringify(args),
    });
    const data = await r.json();
    if (!r.ok) throw new Error(data?.message ?? 'bup_fail');
    return data;
  };
  return Response.json(await answer(await req.json().catch(() => null), { rpc, ask }), { headers: cors });
});
