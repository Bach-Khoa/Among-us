# Sao lưu Leaf

Mỗi thứ Hai khoảng 3 giờ sáng (giờ Hà Nội), GitHub chép tài khoản, hồ sơ, tin nhắn và ảnh của Leaf thành một file khoá bằng mật khẩu (AES-256), khôi phục thử vào một cơ sở dữ liệu trống, rồi cất file 28 ngày. Hỏng ở bước nào thì GitHub gửi email.

Việc này chạy trong một **kho riêng tư**, theo mẫu [workflow.yml](workflow.yml). Kho này công khai nên không được chứa bản sao hay khoá. Kho riêng tư luôn dùng `leaf.mjs` ở nhánh `main` của kho này.

## Các khoá (Settings > Secrets and variables > Actions của kho riêng tư)

| Tên | Lấy ở đâu |
|---|---|
| `LEAF_DB_URL` | Supabase > Connect > **Session pooler**, thay `[YOUR-PASSWORD]` bằng mật khẩu cơ sở dữ liệu. Direct connection không dùng được vì GitHub không có IPv6. Mật khẩu có ký tự đặc biệt thì phải mã hoá kiểu URL. |
| `LEAF_SECRET_KEY` | Supabase > Settings > API Keys > Secret keys |
| `BACKUP_PASSWORD` | Tự đặt, từ 16 ký tự. Cất thêm một bản ở nơi khác: GitHub không cho xem lại, và mất mật khẩu là không mở được bản sao. |

## Khôi phục

1. Tạo một Supabase mới. Kịch bản từ chối nơi đã có người dùng, nên không ghi đè được.
2. Trong kho riêng tư, thêm `RESTORE_URL` (Project URL), `RESTORE_DB_URL` và `RESTORE_SECRET_KEY` của Supabase mới.
3. Actions > Sao lưu Leaf, mở lần chạy cần lấy, chép số cuối trong địa chỉ. Bấm **Run workflow** và dán số đó.
4. Cài lại Google, Redirect URLs và Búp AI theo `web/README.md`, đổi địa chỉ và khoá trong `web/.env.production`.

Mọi người phải đăng nhập lại. Ai xoá tài khoản sau lúc sao lưu sẽ xuất hiện lại, nên cần xoá lại theo yêu cầu của họ. Dữ liệu tạo sau lần sao lưu cuối thì mất.

## Khi sửa

- Bảng mới trong schema `app` được chép tự động. Bảng ở schema khác thì thêm vào lệnh `pg_dump`.
- Bảng nào có dòng do migration tạo sẵn thì xoá dòng đó trong `load` trước khi nạp.
- Test: `web/tests/backup.test.ts`, chạy cùng `npm test`.
