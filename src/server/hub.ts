/**
 * Đăng nhập từ UEH Admin Hub. Tài khoản và quyền nằm ở máy chủ của Hub (admin-hub/sync):
 * Hub gửi vé dùng một lần tới /api/hub-login, ta đổi vé lấy thông tin người dùng và giấy phép,
 * rồi định kỳ hỏi lại giấy phép để biết người đó còn quyền hay không.
 * Người vào thẳng website thì nhập tài khoản Hub (tên đăng nhập) hoặc tài khoản riêng của Knowledge Chat (email).
 */
import type { UserRow } from "./auth"
import { transaction } from "./db"
import { env } from "./env"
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

const LOGIN_ERRORS: Record<string, [number, string]> = {
  login: [401, "Tên đăng nhập, email hoặc mật khẩu không đúng."],
  locked: [429, "Nhập sai quá nhiều lần. Hãy thử lại sau 5 phút."],
  inactive: [403, "Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên."],
  forbidden: [403, "Tài khoản của bạn chưa được giao Knowledge Chat ở Hub. Vui lòng liên hệ quản trị viên."],
}

/** Người dùng nhập tài khoản Hub ngay trên website: Hub kiểm tra mật khẩu rồi cấp giấy phép như khi mở từ Hub. */
export async function hubLogin(username: string, password: string): Promise<HubAccess & { grant: string }> {
  let res: Response | undefined
  let data: ((HubAccess & { grant: string }) & { error?: string }) | null = null
  try {
    res = await fetch(`${HUB_URL}/api/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password, app: HUB_APP }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    })
    data = await res.json()
  } catch (e) {
    console.error("[hub] login", res?.status, e)
  }
  if (res?.ok && data?.grant) return data
  const known = data?.error ? LOGIN_ERRORS[data.error] : undefined
  if (known) throw new HttpError(...known)
  if (res) console.error("[hub] login", res.status, data?.error)
  throw new HttpError(502, "Không kết nối được máy chủ của Hub. Vui lòng thử lại sau.")
}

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

const EDIT_ERRORS: Record<string, [number, string]> = {
  weak: [400, "Mật khẩu cần từ 8 đến 200 ký tự."],
  ticket: [401, "Quyền mở từ Hub đã hết. Hãy đóng tab rồi mở lại từ Hub."],
  forbidden: [403, "Bạn không còn quyền quản trị ở Hub."],
  rank: [403, "Chỉ Quản trị cấp cao (Chủ Hub) sửa được tài khoản quản trị."],
  unassigned: [403, "Tài khoản này đang bị khóa ở Hub hoặc không còn được giao Knowledge Chat. Hãy sửa ở Admin Hub."],
  gone: [404, "Tài khoản này không còn ở Hub."],
  nokey: [503, "Máy chủ của Hub chưa đặt HUB_ADMIN_KEY nên tài khoản quản trị của website chưa sửa được người dùng của Hub."],
  key: [503, "HUB_ADMIN_KEY ở Knowledge Chat và ở máy chủ của Hub không giống nhau."],
}

/**
 * Sửa họ tên, mật khẩu của người dùng Hub: lưu ở Hub nên áp dụng cho mọi ứng dụng. Trả về họ tên sau khi lưu.
 * Quản trị viên mở từ Hub dùng giấy phép của chính họ; quản trị viên của website dùng khóa chung HUB_ADMIN_KEY.
 */
export async function editHubUser(admin: UserRow, id: string, change: { name?: string; password?: string }): Promise<string> {
  if (!admin.grant && !env.hubAdminKey) {
    throw new HttpError(503, "Knowledge Chat chưa đặt HUB_ADMIN_KEY nên tài khoản quản trị của website chưa sửa được người dùng của Hub.")
  }
  let res: Response | undefined
  let data: { name?: string; error?: string } | null = null
  try {
    res = await fetch(`${HUB_URL}/api/app-users`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...change, id, app: HUB_APP, ...(admin.grant ? { grant: admin.grant } : { key: env.hubAdminKey }) }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    })
    data = await res.json()
  } catch (e) {
    console.error("[hub] app-users", res?.status, e)
  }
  if (res?.ok && data?.name) return data.name
  const known = data?.error ? EDIT_ERRORS[data.error] : undefined
  if (known) throw new HttpError(...known)
  if (res) console.error("[hub] app-users", res.status, data?.error)
  throw new HttpError(502, "Chưa lưu được vào máy chủ của Hub. Vui lòng thử lại sau.")
}

/** Tài khoản Chat gắn với một người của Hub, tự tạo ở lần vào đầu tiên. Không lưu mật khẩu ở đây: Hub giữ và kiểm tra. */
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
