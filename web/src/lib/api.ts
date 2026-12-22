import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { BupAnswer } from './types';
import { ApiError, report, reportRpc } from './errors';
export { ApiError };

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const key = process.env.NEXT_PUBLIC_SUPABASE_KEY ?? '';
export const configured = Boolean(url && key);
export const authMethods = (process.env.NEXT_PUBLIC_AUTH_METHODS || 'google').split(',');

let client: SupabaseClient | null = null;
export function sb(): SupabaseClient {
  client ??= createClient(url, key, { auth: { flowType: 'pkce' } });
  return client;
}

export async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await sb().rpc(fn, args);
  if (error) { reportRpc(fn, error.code); throw new ApiError(error.message); }
  return data as T;
}

/** Hỏi Búp AI qua Edge Function; khoá AI chỉ nằm ở máy chủ. */
export async function askBup(q: { match: string; topic: string; question: string; lang: string; you: string; me: string } | { test: true }): Promise<BupAnswer> {
  const { data, error } = await sb().functions.invoke<BupAnswer | { error: string }>('bup', { body: q });
  if (error || !data) throw new ApiError('bup_fail');
  if ('error' in data) throw new ApiError(data.error);
  return data;
}

const signed = new Map<string, { url: string; exp: number }>();

/** Ảnh nằm trong kho riêng tư nên phải xin link có hạn. */
export async function photoUrl(path: string): Promise<string | null> {
  const hit = signed.get(path);
  if (hit && hit.exp > Date.now()) return hit.url;
  const { data } = await sb().storage.from('photos').createSignedUrl(path, 3600);
  if (!data) return null;
  signed.set(path, { url: data.signedUrl, exp: Date.now() + 50 * 60_000 });
  return data.signedUrl;
}

/** Thu nhỏ và vẽ lại ảnh trước khi tải lên. Việc vẽ lại cũng bỏ hết thông tin ẩn như vị trí chụp. */
export async function uploadPhoto(uid: string, file: File): Promise<string> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
  if (!bmp) throw new ApiError('photo');
  const k = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.82));
  if (!blob) throw new ApiError('photo');
  const path = `${uid}/${crypto.randomUUID()}.jpg`;
  const { error } = await sb().storage.from('photos').upload(path, blob, { contentType: 'image/jpeg' });
  if (error && 'statusCode' in error && error.statusCode) report('storage', 'http' + error.statusCode, 'upload');
  if (error) throw new ApiError('photo');
  return path;
}

/** Nhờ máy chủ Leaf chấm ảnh. Không chấm được thì ảnh nằm chờ quản trị viên, nên lỗi ở đây không chặn việc lưu ảnh. */
export async function checkPhoto(path: string): Promise<void> {
  const { error } = await sb().functions.invoke('photo-check', { body: { path } });
  if (error) report('storage', error.name, 'photo-check');
}

export async function removePhotos(paths: string[]) {
  if (!paths.length) return;
  const { error } = await sb().storage.from('photos').remove(paths);
  if (error) throw new ApiError('generic');
}

/** Xoá mọi ảnh trong thư mục của mình, kể cả ảnh cũ không còn trên hồ sơ, rồi xoá tài khoản. */
export async function deleteAccount(uid: string) {
  const { data, error } = await sb().storage.from('photos').list(uid);
  if (error) throw new ApiError('generic');
  await removePhotos(data.map((f) => `${uid}/${f.name}`));
  await rpc('delete_account');
  await sb().auth.signOut({ scope: 'local' });
}
