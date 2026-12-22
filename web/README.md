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

Thêm quản trị viên (người đó phải đăng nhập web một lần trước):

```sql
insert into app.admins select id from auth.users where email = 'email-cua-ban';
```

Lần đầu mở Trang quản trị phải cài mã xác thực (TOTP); sau đó mỗi 12 giờ nhập lại một lần. Mất điện thoại thì chạy câu này trong Supabase > SQL Editor rồi cài lại:

```sql
delete from auth.mfa_factors where user_id in (select user_id from app.admins);
```

Hàm quản trị mới phải gọi `app.need_admin()` và để `volatile` để lần gọi được ghi nhật ký; chỗ cho quản trị viên xem thêm dữ liệu thì dùng `app.admin_ok()`, không dùng `app.is_admin()`.

## Chạy trên Cloudflare Pages

Nối repo (riêng tư được), đặt Root directory `web`, Build command `npm run build`, Build output `out`. Không cần biến môi trường nào. `public/_headers` chặn trang khác nhúng Leaf vào khung (Cloudflare đọc file này, GitHub Pages thì không).

## Chỗ cần biết

- Lỗi trên máy người dùng: `src/lib/errors.ts` ghi vào `app.client_errors`, chỉ có loại lỗi và vị trí, không có câu báo lỗi hay danh tính. Để ra dòng mã gốc: checkout đúng commit (cột `version`), chạy `npx next build` (không phải `npm run build`, lệnh đó xoá file `.map`) với cùng `NEXT_PUBLIC_BASE_PATH`, `NEXT_PUBLIC_VERSION` (mã commit đầy đủ), rồi mở file `.map` cùng tên trong `out/_next/static/`. File `.map` không có trên web.
- `.github/workflows/health.yml` mở thử web mỗi giờ, hỏng thì mở issue.
- `messages/*.json`: 5 ngôn ngữ, phải cùng khoá (có test).
- `src/lib/social.ts`: xưng hô, câu gợi ý của Búp (soạn sẵn, không dùng AI, không đọc tin nhắn).
- Búp AI: `supabase/functions/bup/core.ts` (lời dặn AI), `bup_start` trong `supabase/migrations/20261222000004_bup.sql` (dữ liệu nào được gửi đi, 10 lượt/người và 300 lượt/web mỗi ngày). Gửi thêm loại dữ liệu nào thì phải sửa `ai_c`, `pol8` và xin đồng ý lại.
- Đổi nội dung chính sách dữ liệu thì đổi `POLICY_VERSION` trong `src/screens/Start.tsx`.
- Làm quen kèm lời nhắn (`src/screens/Like.tsx`, migration 8): tối đa 200 ký tự, 10 lời nhắn/người/ngày. Lời nhắn đến trước khi ghép đôi nên `swipe` từ chối hẳn liên lạc, link, tiền và lời xấu; ghép đôi xong thì thành tin đầu tiên.
- Mật khẩu (`src/lib/password.ts`): tài khoản luôn tạo qua Google (email đã xác minh), rồi bắt buộc đặt mật khẩu ở bước tạo hồ sơ. Supabase Auth giữ bản băm, không bảng nào của Leaf có mật khẩu. Quên thì vào bằng Google rồi đặt lại ở Hồ sơ. Muốn cho đăng ký thẳng bằng email thì phải cài SMTP riêng trước: dịch vụ email mặc định của Supabase chỉ gửi cho thành viên dự án. Đừng tắt xác nhận email để thay thế, vì ai cũng chiếm được email của người khác.
- `NEXT_PUBLIC_AUTH_METHODS=google,password,phone` bật đăng nhập SMS, sau khi cấu hình nhà cung cấp SMS trong Supabase.
