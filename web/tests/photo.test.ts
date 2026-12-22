import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { check, risky } from '../../supabase/functions/photo-check/core';
import { classify, parseModel } from '../../supabase/functions/photo-check/model';

const root = new URL('../..', import.meta.url).pathname;
const file = new Uint8Array(readFileSync(root + 'web/public/photo-model.bin'));
const S = { drawing: 0, hentai: 0, neutral: 1, porn: 0, sexy: 0 };

describe('mô hình chấm ảnh', () => {
  it('tệp trên web đúng với mã khoá trong Edge Function', () => {
    expect(readFileSync(root + 'supabase/functions/photo-check/index.ts', 'utf8')).toContain(createHash('sha256').update(file).digest('hex'));
  });
  it('ra cùng điểm với TensorFlow.js', () => {
    const m = parseModel(file);
    const pattern = (width: number, height: number) => {
      const data = new Uint8Array(width * height * 4);
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set([(x * 3) & 255, (y * 2) & 255, ((x * y) >> 4) & 255, 255], (y * width + x) * 4);
      return { width, height, data };
    };
    // Điểm chuẩn lấy từ TensorFlow.js 4.22 chạy mô hình gốc trên đúng hai hình này.
    const want: [number, number, number[]][] = [[320, 240, [0.0241, 0.00766, 0.94437, 0.02178, 0.00209]], [200, 300, [0.03794, 0.01034, 0.94128, 0.00923, 0.00121]]];
    for (const [w, h, ref] of want) Object.values(classify(m, pattern(w, h))).forEach((v, i) => expect(v).toBeCloseTo(ref[i], 4));
  });
});

describe('quyết định', () => {
  const path = '00000000-0000-4000-8000-000000000000/a.jpg';
  it('giữ lại ảnh nghi khoả thân hoặc quá hở', () => {
    expect(risky(S)).toBe(false);
    expect(risky({ ...S, neutral: 0.5, sexy: 0.5 })).toBe(false);
    expect(risky({ ...S, drawing: 1, neutral: 0 })).toBe(false);
    expect(risky({ ...S, neutral: 0.6, porn: 0.2, hentai: 0.2 })).toBe(true);
    expect(risky({ ...S, neutral: 0.2, sexy: 0.8 })).toBe(true);
    expect(risky({ ...S, porn: NaN })).toBe(true);
  });
  it('lỗi ở đâu cũng thành chờ duyệt', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const good = { begin: async () => true, classify: async () => S, save: async (_: string, ok: boolean) => (ok ? 'ok' : 'pending') };
    expect(await check(path, good)).toEqual({ status: 'ok' });
    const bad = async () => { throw new Error('x'); };
    for (const d of [{ ...good, begin: bad }, { ...good, classify: bad }, { ...good, save: bad }, { ...good, begin: async () => false }]) expect(await check(path, d)).toEqual({ status: 'pending' });
    expect(await check('../x', good)).toEqual({ status: 'pending' });
  });
});
