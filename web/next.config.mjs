/** Xuất ra trang tĩnh: toàn bộ kiểm tra quyền nằm ở cơ sở dữ liệu (supabase/migrations). */
export default {
  output: 'export',
  trailingSlash: true,
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || '',
  productionBrowserSourceMaps: true, // để đổi vị trí lỗi ra dòng mã; npm run build xoá file .map (chứa nguyên mã gốc) trước khi đưa lên web
  env: { NEXT_PUBLIC_VERSION: process.env.NEXT_PUBLIC_VERSION || process.env.CF_PAGES_COMMIT_SHA || '' },
  images: { unoptimized: true },
};
