/** Xuất ra trang tĩnh: toàn bộ kiểm tra quyền nằm ở cơ sở dữ liệu (supabase/migrations). */
export default {
  output: 'export',
  trailingSlash: true,
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || '',
  productionBrowserSourceMaps: true, // repo công khai; cần để đổi vị trí lỗi ra dòng mã gốc
  images: { unoptimized: true },
};
