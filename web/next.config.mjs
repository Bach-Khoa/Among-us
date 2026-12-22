/** Xuất ra trang tĩnh: toàn bộ kiểm tra quyền nằm ở cơ sở dữ liệu (supabase/migrations). */
export default {
  output: 'export',
  trailingSlash: true,
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || '',
  images: { unoptimized: true },
};
