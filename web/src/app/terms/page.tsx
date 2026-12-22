import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Leaf: Điều khoản sử dụng / Terms of service',
  description: 'Quy tắc khi dùng Leaf.',
};

const VI = [
  'Leaf là web giúp sinh viên và người trẻ đi làm ở Hà Nội làm quen, trò chuyện. Cậu phải từ 18 tuổi trở lên.',
  'Dùng thông tin và ảnh của chính mình. Không giả làm người khác.',
  'Không xin tiền, lừa đảo, quấy rối, đe doạ, gửi nội dung khiêu dâm hay trái pháp luật.',
  'Tin nhắn có dấu hiệu lừa đảo hoặc xúc phạm có thể bị cảnh báo. Hồ sơ bị nhiều người báo cáo có thể bị ẩn hoặc khoá.',
  'Leaf không kiểm tra lý lịch người dùng. Hãy gặp nhau ở nơi đông người và báo cho người thân biết.',
  'Leaf đang thử nghiệm và miễn phí, nên có thể có lỗi hoặc tạm ngừng.',
  'Cậu có thể xoá tài khoản bất cứ lúc nào trong mục Hồ sơ, và gửi câu hỏi trong mục Góp ý.',
];
const EN = [
  'Leaf helps students and young workers in Hanoi meet and chat. You must be 18 or older.',
  'Use your own details and photos. Do not impersonate anyone.',
  'No asking for money, scams, harassment, threats, sexual content or anything illegal.',
  'Messages that look like scams or insults may trigger a warning. Profiles reported by several people may be hidden or banned.',
  'Leaf does not run background checks. Meet in public places and tell someone you trust.',
  'Leaf is a free trial service, so it may have errors or be paused.',
  'You can delete your account at any time in Profile, and send questions through Feedback.',
];

/** Trang tĩnh, mở được khi chưa đăng nhập. Google yêu cầu địa chỉ này ở mục Branding. */
export default function Terms() {
  return <div className="app"><main><div className="scr"><div className="pad stack">
    <p><a href="../">Leaf</a> · <a href="../privacy/">Chính sách dữ liệu / Privacy</a></p>
    <section lang="vi" className="stack"><h1 style={{ fontSize: 24 }}>Điều khoản sử dụng</h1>{VI.map((s) => <p key={s}>{s}</p>)}</section>
    <section lang="en" className="stack"><h1 style={{ fontSize: 24 }}>Terms of service</h1>{EN.map((s) => <p key={s}>{s}</p>)}</section>
  </div></div></main></div>;
}
