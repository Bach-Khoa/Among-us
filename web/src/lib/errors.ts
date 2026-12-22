/** Ghi lỗi kỹ thuật để biết web hỏng ở đâu. Không bao giờ gửi câu báo lỗi, địa chỉ trang hay danh tính người dùng. */
type Kind = 'js' | 'rpc' | 'storage' | 'auth';

/** Lỗi mang mã ngắn do cơ sở dữ liệu trả về, ví dụ "too_young"; giao diện dịch bằng khoá e_<mã>. */
export class ApiError extends Error {}

const MAX_PER_LOAD = 5;
const sent = new Set<string>();

/** Giữ tối đa 3 vị trí nằm trong mã của Leaf; bỏ phần của tiện ích trình duyệt và trang khác. */
export function frames(stack: string): string {
  return [...stack.matchAll(/\/_next\/static\/[^\s?#)]*?([\w.~-]+\.js)(?:\?[^\s:)]*)?:(\d+):(\d+)/g)].slice(0, 3).map((m) => `${m[1]}:${m[2]}:${m[3]}`).join(' > ');
}

export function browserOf(ua: string): string {
  if (/FBAN|FBAV|Instagram|Zalo|Line\//i.test(ua)) return 'inapp';
  if (/Firefox|FxiOS/.test(ua)) return 'firefox';
  if (/Chrome|CriOS/.test(ua)) return 'chrome';
  return /Safari/.test(ua) ? 'safari' : 'other';
}

/** Tên máy và trình duyệt cho nhật ký quản trị. */
export function deviceOf(ua: string): string {
  const os = /iPhone|iPad/.exec(ua)?.[0] ?? (/Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Macintosh/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'không rõ máy');
  const b = browserOf(ua);
  return b === 'other' ? os : `${os}, ${b === 'inapp' ? 'trong app khác' : b[0].toUpperCase() + b.slice(1)}`;
}

export function report(kind: Kind, name: string, place: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_KEY;
  const id = `${kind}|${name}|${place}`;
  if (!url || !key || sent.has(id) || sent.size >= MAX_PER_LOAD) return;
  sent.add(id);
  // Không gửi kèm phiên đăng nhập nên máy chủ không biết lỗi của ai.
  fetch(`${url}/rest/v1/rpc/report_error`, {
    method: 'POST', keepalive: true, headers: { apikey: key, 'content-type': 'application/json' },
    body: JSON.stringify({
      kind, name: name.replace(/\W/g, '').slice(0, 60) || 'unknown', place,
      screen: location.hash.match(/^#\/?([a-z]{1,20})(?=\/|$)/)?.[1] ?? '',
      version: (process.env.NEXT_PUBLIC_VERSION || 'dev').slice(0, 7), browser: browserOf(navigator.userAgent),
    }),
  }).catch(() => {});
}

/** Lỗi trong mã giao diện. ApiError đã được reportRpc xét rồi. Lỗi không có vị trí trong mã của Leaf thì bỏ qua. */
export function reportJs(e: unknown) {
  if (!(e instanceof Error) || e instanceof ApiError) return;
  const place = frames(e.stack ?? '');
  if (place) report('js', e.name, place);
}

/** Lỗi máy chủ. P0001 là lời từ chối có chủ ý (ví dụ hết lượt thích); không có mã nghĩa là mất mạng. */
export function reportRpc(fn: string, code: string | undefined) {
  if (code && code !== 'P0001') report('rpc', code, fn);
}

export function watchErrors() {
  addEventListener('error', (e) => reportJs(e.error));
  addEventListener('unhandledrejection', (e) => reportJs(e.reason));
  // Google hoặc Supabase trả lỗi đăng nhập qua địa chỉ trang; người dùng tự bấm Huỷ thì không tính.
  const q = new URLSearchParams(location.search), h = new URLSearchParams(location.hash.slice(1));
  const code = q.get('error_code') ?? h.get('error_code') ?? q.get('error') ?? h.get('error');
  if (code && code !== 'access_denied' && /^\w{1,60}$/.test(code)) report('auth', code, 'callback');
}
