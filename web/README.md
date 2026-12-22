# Leaf web

Trang tĩnh (Next.js `output: 'export'`) gọi thẳng Supabase. Không có máy chủ riêng, nên **mọi quyền và giới hạn nằm trong cơ sở dữ liệu**: trình duyệt không đọc hay ghi được bảng nào, chỉ gọi các hàm trong `supabase/migrations/`. Khi thêm tính năng, kiểm tra quyền trong hàm SQL, đừng chỉ kiểm tra ở giao diện.

## Chạy

```bash
npm ci
npm run dev        # cần NEXT_PUBLIC_SUPABASE_URL và NEXT_PUBLIC_SUPABASE_KEY trong .env.local
npm run typecheck
npm test           # cần Postgres 16+, mặc định postgres://postgres@localhost:5544/postgres, đổi bằng TEST_PG
npm run e2e        # cần thêm Playwright; hai người dùng giả đi hết luồng chính
```

## Cấu hình Supabase

1. Chạy các file trong `supabase/migrations/` theo thứ tự.
2. Authentication > Providers > Google: điền Client ID và Client Secret.
3. Authentication > URL Configuration: thêm địa chỉ web vào Site URL và Redirect URLs.
4. Điền Project URL và khoá **publishable** vào `.env.production`. Không bao giờ điền khoá secret hay service_role.

5. Búp AI (tuỳ chọn, mặc định tắt): đưa `supabase/functions/bup/` lên (`supabase functions deploy bup`), đặt secret `GEMINI_API_KEY` trong Edge Functions > Secrets, rồi bật ở Hồ sơ > Trang quản trị. Khoá không bao giờ nằm trong web hay repo.

6. Lọc ảnh: đưa `supabase/functions/photo-check/` lên (`supabase functions deploy photo-check`). Không cần khoá nào. Phải chạy migration 6 trước khi đưa web lên. Chưa đưa function lên thì mọi ảnh mới nằm chờ duyệt.

Thêm quản trị viên (người đó phải đăng nhập web một lần trước):

```sql
insert into app.admins select id from auth.users where email = 'email-cua-ban';
```

## Chỗ cần biết

- Lỗi trên máy người dùng: `src/lib/errors.ts` ghi vào `app.client_errors`, chỉ có loại lỗi và vị trí, không có câu báo lỗi hay danh tính. Mở file `.map` cùng tên trong `out/_next/static/` của đúng phiên bản (cột `version` là mã commit) để ra dòng mã gốc.
- `.github/workflows/health.yml` mở thử web mỗi giờ, hỏng thì mở issue.
- `messages/*.json`: 5 ngôn ngữ, phải cùng khoá (có test).
- `src/lib/social.ts`: xưng hô, câu gợi ý của Búp (soạn sẵn, không dùng AI, không đọc tin nhắn).
- Búp AI: `supabase/functions/bup/core.ts` (lời dặn AI), `bup_start` trong `supabase/migrations/20261222000004_bup.sql` (dữ liệu nào được gửi đi, 10 lượt/người và 300 lượt/web mỗi ngày). Gửi thêm loại dữ liệu nào thì phải sửa `ai_c`, `pol8` và xin đồng ý lại.
- Lọc ảnh: `photo-check` chấm ảnh trên máy chủ Supabase bằng mô hình NSFWJS (MIT, tệp `public/photo-model.bin`), không gửi ảnh đi đâu. Người khác chỉ thấy ảnh có trạng thái `ok` trong `app.photos`; bỏ qua bước chấm, lỗi hay thay tệp đều thành chờ duyệt ở Trang quản trị. Ngưỡng ở `core.ts`. Mô hình có thể sót hoặc giữ nhầm, nên vẫn cần nút báo cáo.
- Đổi nội dung chính sách dữ liệu thì đổi `POLICY_VERSION` trong `src/screens/Start.tsx`.
- `NEXT_PUBLIC_AUTH_METHODS=google,phone` bật đăng nhập SMS, sau khi cấu hình nhà cung cấp SMS trong Supabase.
