# Leaf 🌱

Leaf là web hẹn hò dành cho sinh viên Hà Nội (HUST, NEU, FTU, VNU) và người trẻ đi làm. Mục tiêu là một môi trường cởi mở, an toàn, giúp mọi người tìm được nửa kia hợp mình qua tính cách, trò chơi gắn kết và gợi ý mở lời tự nhiên.

> **Web thật:** `web/` + `supabase/`, chạy ở https://bach-khoa.github.io/Among-us/app/
> **Bản demo** (dữ liệu mẫu): `demo/`, chạy ở https://bach-khoa.github.io/Among-us/

## Điểm khác biệt

- **Không bắt buộc xác minh sinh viên**: đăng nhập bằng Google, hồ sơ một bước.
- **Gợi ý mở lời theo tính cách**, tự nhiên, không rập khuôn.
- **Trò chơi gắn kết online** để hai người hiểu nhau trước khi nhắn tin nhiều.
- **% hợp nhau vui theo ngày sinh / cung hoàng đạo** (chỉ để vui, không quyết định ghép đôi).
- **Sticker, icon dễ thương** trong chat, linh vật **Búp** (mầm lá tròn, 6 cảm xúc).
- **Chủ đề chat** riêng cho mỗi cặp (Lá non, Lãng mạn, Cổ kính, Huyền bí, Thu Hà Nội, Biển xanh, Hoài cổ 8x).
- **An toàn**: chặn thật, lọc lừa đảo / kéo ra ngoài app / kỳ thị vùng miền, góp ý ngay trong app.
- **Đa ngôn ngữ**: Tiếng Việt, English, 中文, 日本語, 한국어.

## Cấu trúc thư mục

```
.
├── demo/
│   └── index.html   # Bản demo giao diện Leaf (một file HTML, mở trực tiếp bằng trình duyệt)
├── web/             # Web thật: Next.js xuất trang tĩnh, xem web/README.md
├── supabase/        # Cơ sở dữ liệu: bảng, hàm, phân quyền
├── docs/            # Tài liệu dự án
└── README.md
```

## Chạy bản demo

Bản online: https://bach-khoa.github.io/Among-us/ (tự cập nhật mỗi khi `demo/` trên nhánh `main` thay đổi).

Chạy ở máy:

Không cần cài đặt. Mở `demo/index.html` bằng trình duyệt, hoặc chạy một server tĩnh:

```bash
npx serve demo
# hoặc
python3 -m http.server -d demo 8000
```

## Công nghệ

- Next.js (xuất trang tĩnh) + next-intl, 5 ngôn ngữ
- Supabase: đăng nhập, Postgres, Realtime, kho ảnh riêng tư
- Vitest (cơ sở dữ liệu và logic) + Playwright (luồng hai người dùng)

## Tài liệu

Xem [docs/README.md](docs/README.md).

## Lộ trình gần

1. Thử với nhóm nhỏ, đọc góp ý trong trang Quản trị.
2. Đăng nhập bằng số điện thoại (đã có trong mã, bật khi có tài khoản SMS).
3. Hẹn gặp, tin thoại, Thư chậm, xác minh selfie như trong bản demo.
