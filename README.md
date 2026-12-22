# Leaf 🌱

Leaf là web hẹn hò dành cho sinh viên Hà Nội (HUST, NEU, FTU, VNU) và người trẻ đi làm. Mục tiêu là một môi trường cởi mở, an toàn, giúp mọi người tìm được nửa kia hợp mình qua tính cách, trò chơi gắn kết và gợi ý mở lời tự nhiên.

> Trạng thái: **bản demo giao diện**. Chưa có backend; mọi dữ liệu trong demo là dữ liệu mẫu.

## Điểm khác biệt

- **Không bắt buộc xác minh sinh viên**: đăng ký bằng số điện thoại (OTP).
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

## Công nghệ dự kiến cho MVP

- Next.js (PWA) + next-intl cho đa ngôn ngữ
- Supabase (Auth OTP, Postgres, Realtime, Storage)
- Vitest + Playwright cho kiểm thử

## Tài liệu

Xem [docs/README.md](docs/README.md).

## Lộ trình gần

1. Dựng khung Next.js + Supabase theo kế hoạch MVP.
2. Bộ lọc tuổi, giới hạn phía server, kiểm thử với người dùng thật.
