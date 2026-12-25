import { createToken } from "@/server/auth"
import { HttpError, route } from "@/server/http"
import { hubUser, redeemTicket } from "@/server/hub"

/** UEH Admin Hub gửi vé tới đây để vào Knowledge Chat mà không phải nhập mật khẩu. */
export const POST = route(async (req) => {
  const form = await req.formData().catch(() => null)
  const ticket = form?.get("ticket")
  if (typeof ticket !== "string") throw new HttpError(400, "Thiếu vé đăng nhập từ Hub.")
  const access = await redeemTicket(ticket)
  if (!access) throw new HttpError(401, "Phiên mở từ Hub đã hết hạn hoặc bạn chưa được giao ứng dụng này. Hãy mở lại từ Hub.")
  const user = await hubUser(access)
  if (!user.is_active) throw new HttpError(403, "Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.")
  // Giao diện giữ token trong localStorage (lib/api.ts) nên trả về trang nhỏ ghi token rồi chuyển vào trong.
  // JWT chỉ gồm chữ, số và . _ - nên đặt thẳng vào chuỗi JavaScript là an toàn.
  const token = await createToken(user, access.grant)
  return new Response(
    `<!doctype html><meta charset="utf-8"><script>localStorage.setItem("ueh_kc_token","${token}");location.replace("/")</script>`,
    { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } },
  )
})
