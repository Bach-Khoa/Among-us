import type { Metadata } from 'next';
import vi from '../../../messages/vi.json';
import en from '../../../messages/en.json';
import zh from '../../../messages/zh.json';
import ja from '../../../messages/ja.json';
import ko from '../../../messages/ko.json';

export const metadata: Metadata = {
  title: 'Leaf: Chính sách dữ liệu / Privacy policy',
  description: 'Leaf lưu gì, để làm gì, ai xem được và quyền của cậu.',
};

const LANGS: [string, string, Record<string, string>][] = [
  ['vi', 'Tiếng Việt', vi], ['en', 'English', en], ['zh', '中文', zh], ['ja', '日本語', ja], ['ko', '한국어', ko],
];

/** Trang tĩnh, mở được khi chưa đăng nhập và không cần JavaScript. Google yêu cầu địa chỉ này ở mục Branding. */
export default function Privacy() {
  return <div className="app"><main><div className="scr"><div className="pad stack">
    <p><a href="../">Leaf</a> · <a href="../terms/">Điều khoản / Terms</a></p>
    <p className="muted">{LANGS.map(([code, name], i) => <span key={code}>{i > 0 && ' · '}<a href={'#' + code}>{name}</a></span>)}</p>
    {LANGS.map(([code, , m]) => <section key={code} id={code} lang={code} className="stack">
      <h1 style={{ fontSize: 24 }}>{m.pol_t}</h1>
      {[0, 7, 1, 8, 2, 3, 4, 5, 6].map((i) => <p key={i}>{m['pol' + i]}</p>)}
    </section>)}
  </div></div></main></div>;
}
