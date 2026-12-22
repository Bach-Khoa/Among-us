import { sb } from './api';
import { ApiError } from './errors';

export const PASS_MIN = 8;
/** Bàn phím tiếng Việt có thể gõ cùng một chữ có dấu thành hai dãy mã khác nhau; đưa về một dạng để máy nào cũng đăng nhập được. */
export const normPass = (s: string) => s.normalize('NFC');

/** Mã lỗi, hoặc null nếu dùng được. bcrypt chỉ nhận tối đa 72 byte. */
export function passIssue(s: string): 'pass_short' | 'pass_long' | null {
  const n = normPass(s);
  if ([...n].length < PASS_MIN) return 'pass_short';
  return new TextEncoder().encode(n).length > 72 ? 'pass_long' : null;
}

const CODES: Record<string, string> = {
  invalid_credentials: 'login', over_request_rate_limit: 'login_wait',
  weak_password: 'pass_weak', reauthentication_needed: 'pass_reauth', reauthentication_not_valid: 'pass_reauth',
};
export const authCode = (code: string | undefined) => CODES[code ?? ''] ?? 'generic';

/** Đặt mật khẩu cho tài khoản đang đăng nhập. Supabase chỉ lưu bản băm; Leaf không ghi mật khẩu vào bảng nào. */
export async function setPassword(raw: string) {
  const issue = passIssue(raw);
  if (issue) throw new ApiError(issue);
  const { error } = await sb().auth.updateUser({ password: normPass(raw) });
  // Trùng mật khẩu cũ: gặp khi lần tạo hồ sơ trước đã đặt xong mật khẩu nhưng lưu hồ sơ bị lỗi.
  if (error && error.code !== 'same_password') throw new ApiError(authCode(error.code));
}

export async function signInPassword(email: string, raw: string) {
  const { error } = await sb().auth.signInWithPassword({ email: email.trim(), password: normPass(raw) });
  if (error) throw new ApiError(authCode(error.code));
}
