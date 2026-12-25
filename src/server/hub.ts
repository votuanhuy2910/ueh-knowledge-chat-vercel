/**
 * Đăng nhập từ UEH Admin Hub. Tài khoản và quyền nằm ở máy chủ của Hub (admin-hub/sync):
 * Hub gửi vé dùng một lần tới /api/hub-login, ta đổi vé lấy thông tin người dùng và giấy phép,
 * rồi định kỳ hỏi lại giấy phép để biết người đó còn quyền hay không.
 * Người vào thẳng website vẫn dùng tài khoản riêng của Knowledge Chat như trước.
 */
import type { UserRow } from "./auth"
import { transaction } from "./db"
import { HttpError } from "./http"

const HUB_URL = (process.env.HUB_URL || "https://admin-hub-sync.vercel.app").replace(/\/$/, "")
const HUB_APP = process.env.HUB_APP || "knowledge-chat"

export interface HubAccess {
  user: { id: string; username: string; name: string }
  level: "admin" | "edit" | "view"
}

/** Trả về null khi Hub từ chối (hết hạn, bị khóa, bị thu quyền). */
async function ask<T extends HubAccess>(body: { ticket: string } | { grant: string }): Promise<T | null> {
  try {
    const res = await fetch(`${HUB_URL}/api/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, app: HUB_APP }),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    })
    if ([400, 401, 403].includes(res.status)) return null
    if (res.ok) return (await res.json()) as T
    console.error("[hub] verify", res.status)
  } catch (e) {
    console.error("[hub] verify", e)
  }
  throw new HttpError(502, "Không kết nối được máy chủ của Hub. Vui lòng thử lại sau.")
}

export const redeemTicket = (ticket: string) => ask<HubAccess & { grant: string }>({ ticket })

// Nhớ kết quả 2 phút để không hỏi Hub ở mỗi yêu cầu
const seen = new Map<string, { role: UserRow["role"] | null; until: number }>()

/** Vai trò hiện tại của phiên mở từ Hub; null nếu không còn quyền. */
export async function hubRole(grant: string): Promise<UserRow["role"] | null> {
  const hit = seen.get(grant)
  if (hit && hit.until > Date.now()) return hit.role
  const a = await ask({ grant })
  const role = a && (a.level === "admin" ? "admin" : "user")
  if (seen.size > 500) seen.clear()
  seen.set(grant, { role, until: Date.now() + 120_000 })
  return role
}

/** Tài khoản Chat gắn với một người của Hub, tự tạo ở lần mở đầu tiên. Không có mật khẩu nên không đăng nhập trên web được. */
export async function hubUser({ user, level }: HubAccess): Promise<UserRow> {
  const email = `${user.username}@hub`
  return transaction(async (q) => {
    // Tên đăng nhập được tạo lại cho người khác: nhường địa chỉ, giữ riêng lịch sử của người cũ
    await q("UPDATE users SET email = hub_id || '@hub' WHERE email = $1 AND hub_id <> $2", [email, user.id])
    const [row] = await q<UserRow>(
      `INSERT INTO users (hub_id, email, full_name, role, password_hash) VALUES ($1, $2, $3, $4, '!')
       ON CONFLICT (hub_id) DO UPDATE SET email = EXCLUDED.email, full_name = EXCLUDED.full_name, role = EXCLUDED.role
       RETURNING *`,
      [user.id, email, user.name, level === "admin" ? "admin" : "user"],
    )
    return row
  })
}
