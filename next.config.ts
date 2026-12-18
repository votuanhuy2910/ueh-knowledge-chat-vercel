import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // Thư viện có tệp WebAssembly/native: để Node tải trực tiếp thay vì đóng gói
  serverExternalPackages: ["@electric-sql/pglite", "@electric-sql/pglite-pgvector", "pg"],
  // Trên Vercel dùng Neon, không cần PGlite (chỉ để chạy trên máy): bỏ khỏi gói hàm cho nhẹ
  ...(process.env.VERCEL ? { outputFileTracingExcludes: { "*": ["node_modules/@electric-sql/**"] } } : {}),
  partialPrefetching: true,
  experimental: {
    // Các trang đều kiểm tra đăng nhập ở phía trình duyệt nên không thể hiển thị "tức thì";
    // chỉ kiểm tra instant navigation với segment nào khai báo `instant` rõ ràng.
    instantInsights: { validationLevel: "manual-warning" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
