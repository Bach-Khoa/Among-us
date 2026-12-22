// File .map chứa nguyên mã gốc, không đưa lên web. Bật map rồi xoá (thay vì tắt) để tên file .js giữ nguyên khi build lại để dò lỗi.
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const dir = new URL('out/', import.meta.url).pathname;
for (const f of readdirSync(dir, { recursive: true })) {
  if (f.endsWith('.map')) rmSync(dir + f);
  else if (f.endsWith('.js')) writeFileSync(dir + f, readFileSync(dir + f, 'utf8').replace(/\n\/\/# sourceMappingURL=.*\s*$/, '\n'));
}
