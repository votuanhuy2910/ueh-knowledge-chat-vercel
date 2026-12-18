import { AdminShell } from "@/components/admin/admin-shell"

// Trang quản trị chỉ hiển thị sau khi xác thực đăng nhập ở phía trình duyệt,
// nên việc chuyển trang vào khu vực này được phép chờ (không yêu cầu "instant navigation").
export const instant = false

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return <AdminShell>{children}</AdminShell>
}
