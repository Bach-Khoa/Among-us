import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import vi from '../messages/vi.json';
import en from '../messages/en.json';
import zh from '../messages/zh.json';
import ja from '../messages/ja.json';
import ko from '../messages/ko.json';
import { bupLines, openers, pronouns, zodiacFun } from '../src/lib/social';
import { browserOf, frames } from '../src/lib/errors';
import { authCode, normPass, passIssue } from '../src/lib/password';
import { TAGS, type Card } from '../src/lib/types';

const all = { vi, en, zh, ja, ko } as Record<string, Record<string, string>>;
const other = { id: '1', name: 'Quang Huy', age: 25, gender: 'm', tags: ['run', 'film'], style: 'deep', a1: '', a2: '' } as unknown as Card;
const me = { age: 20, gender: 'f' as const, tags: ['film' as const], xh: 'auto' as const };

describe('bản dịch', () => {
  it('5 ngôn ngữ có cùng khoá và cùng chỗ điền', () => {
    const slots = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join();
    for (const [l, m] of Object.entries(all)) {
      expect(Object.keys(m), l).toEqual(Object.keys(vi));
      for (const k of Object.keys(vi)) expect(slots(m[k]), `${l}.${k}`).toBe(slots(all.vi[k]));
    }
  });
  it('mọi khoá viết thẳng trong giao diện đều có bản dịch', () => {
    const dir = new URL('../src/', import.meta.url).pathname;
    const src = (readdirSync(dir, { recursive: true }) as string[]).filter((f) => f.endsWith('.tsx')).map((f) => readFileSync(dir + f, 'utf8')).join('\n');
    const used = [...src.matchAll(/\bt\('(\w+)'(?=[,)])/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(100);
    expect(used.filter((k) => !(k in vi))).toEqual([]);
  });
  it('mọi mã lỗi của cơ sở dữ liệu mà người dùng gặp được đều có câu giải thích', () => {
    for (const k of ['too_young', 'bad_birth', 'profile_text', 'limit_like', 'limit_note', 'note_text', 'limit_message', 'limit_feedback', 'limit_report', 'too_late', 'not_found', 'too_long', 'ended', 'limit_bup', 'bup_busy', 'bup_off', 'bup_fail', 'login', 'login_wait', 'pass_short', 'pass_long', 'pass_weak', 'pass_reauth']) expect(vi).toHaveProperty('e_' + k);
  });
});

describe('câu gợi ý', () => {
  it('ưu tiên sở thích chung và xưng hô đúng tuổi', () => {
    const [first] = openers(me, other, 'vi');
    expect(first).toBe('Anh hay chụp film ở góc nào của Hà Nội nhất?');
  });
  it('hỏi tiếp từ điều người kia tự viết, giữ nguyên chữ và cắt gọn', () => {
    const at = (a1: string, a2 = '') => openers(me, { ...other, a1, a2 }, 'vi')[1];
    expect(at('Đạp xe quanh Hồ Tây.')).toBe('Anh viết “Đạp xe quanh Hồ Tây”, kể thêm cho em nghe với!');
    expect(at(' ', 'trà {me} $& chanh')).toContain('“trà {me} $& chanh”');
    expect(at('đi bộ '.repeat(30))).toMatch(/^Anh viết “(đi bộ )+đi bộ…”/);
    expect(openers({ ...me, tags: [] }, { ...other, a1: 'Đọc sách' }, 'vi')[0]).toContain('“Đọc sách”');
    expect(openers(me, { ...other, a1: '', a2: '' }, 'vi').join()).not.toContain('viết “');
  });
  it('không sót chỗ điền ở ngôn ngữ nào', () => {
    for (const l of ['vi', 'en', 'zh', 'ja', 'ko'] as const) for (const tag of TAGS) for (const topic of ['open', 'stuck', 'meet'] as const)
      for (const s of bupLines(topic, me, { ...other, tags: [tag] }, l)) expect(s).not.toMatch(/[{}]/);
  });
  it('xưng hô theo tuổi, giới và lựa chọn', () => {
    expect(pronouns(me, { ...other, age: 21 })).toEqual({ you: 'cậu', me: 'tớ' });
    expect(pronouns({ ...me, age: 28 }, other)).toEqual({ you: 'em', me: 'chị' });
    expect(pronouns({ ...me, xh: 'minh' }, other)).toEqual({ you: 'bạn', me: 'mình' });
  });
  it('điểm cung hoàng đạo giống nhau dù xem từ phía nào', () => {
    for (let a = 0; a < 12; a++) for (let b = 0; b < 12; b++) { expect(zodiacFun(a, b)).toBe(zodiacFun(b, a)); expect(zodiacFun(a, b)).toBeGreaterThan(60); }
  });
});

describe('ghi lỗi', () => {
  it('chỉ giữ vị trí trong mã của Leaf, không giữ câu báo lỗi', () => {
    const at = (n: string) => `    at x (https://a.io/Among-us/app/_next/static/chunks/${n}.js:1:23)`;
    expect(frames(['TypeError: tin của Lan', '    at y (chrome-extension://abc/z.js:1:2)', at('k1'), at('k2'), at('k3'), at('k4')].join('\n'))).toBe('k1.js:1:23 > k2.js:1:23 > k3.js:1:23');
    expect(frames('g@https://a.io/_next/static/chunks/k~1.js:4:5')).toBe('k~1.js:4:5');
    expect(frames('Error: x\n at chrome-extension://abc/z.js:1:2')).toBe('');
  });
  it('nhận ra trình duyệt trong app', () => {
    expect(browserOf('Mozilla/5.0 Chrome/140 Safari/537 Zalo android')).toBe('inapp');
    expect(browserOf('Mozilla/5.0 (iPhone) Version/26 Mobile Safari/604')).toBe('safari');
  });
});

describe('mật khẩu', () => {
  it('ít nhất 8 ký tự, tối đa 72 byte', () => {
    expect(passIssue('1234567')).toBe('pass_short');
    expect(passIssue('🌿🌿🌿🌿')).toBe('pass_short');
    expect(passIssue('a'.repeat(72))).toBeNull();
    expect(passIssue('ậ'.repeat(25))).toBe('pass_long');
  });
  it('chữ có dấu gõ kiểu nào cũng ra một mật khẩu', () => expect(normPass('mật khẩu'.normalize('NFD'))).toBe('mật khẩu'.normalize('NFC')));
  it('mã lỗi lạ thành câu chung', () => { expect(authCode('invalid_credentials')).toBe('login'); expect(authCode('constructor_x')).toBe('generic'); });
});
