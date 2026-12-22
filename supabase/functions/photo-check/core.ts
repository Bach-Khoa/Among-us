import type { Scores } from './model.ts';

export type Verdict = { status: 'ok' | 'pending' };
export type Deps = {
  /** Gọi hàm cơ sở dữ liệu bằng quyền của người tải ảnh. */
  begin: (path: string) => Promise<boolean>;
  /** Ghi kết quả bằng quyền máy chủ; trả trạng thái cuối cùng. */
  save: (path: string, ok: boolean, scores: Scores) => Promise<string>;
  classify: (path: string) => Promise<Scores>;
};

/** Nghi ngờ thì để người xem, không tự xoá. Ngưỡng thấp: thà giữ lại nhầm một ảnh áo tắm còn hơn để lọt ảnh khoả thân. */
export function risky(s: Scores): boolean {
  const explicit = s.porn + s.hentai;
  return !(explicit < 0.4 && explicit + s.sexy < 0.7); // viết ngược để điểm NaN cũng bị giữ lại
}

/** Lỗi ở bất kỳ bước nào cũng trả "pending": ảnh nằm ở hàng chờ, không tự hiện. */
export async function check(path: unknown, d: Deps): Promise<Verdict> {
  if (typeof path !== 'string' || !/^[0-9a-f-]{36}\/[a-z0-9-]+\.jpg$/.test(path)) return { status: 'pending' };
  try {
    if (!(await d.begin(path))) return { status: 'pending' };
    const s = await d.classify(path);
    return { status: (await d.save(path, !risky(s), s)) === 'ok' ? 'ok' : 'pending' };
  } catch (e) {
    console.error('photo-check', e instanceof Error ? e.message : 'unknown'); // không ghi đường dẫn hay danh tính
    return { status: 'pending' };
  }
}
