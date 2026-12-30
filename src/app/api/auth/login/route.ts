import { createToken, publicUser, verifyPassword, type UserRow } from "@/server/auth"
import { sql } from "@/server/db"
import { env } from "@/server/env"
import { HttpError, json, readJson, route, str } from "@/server/http"
import { hubLogin, hubUser } from "@/server/hub"

/** Nhận cả tài khoản của website (email) lẫn tài khoản UEH Admin Hub (tên đăng nhập, không có @). */
export const POST = route(async (req) => {
  const body = await readJson(req)
  const email = str(body, "email", { min: 1, max: 255, label: "Tên đăng nhập" })!.trim().toLowerCase()
  const password = str(body, "password", { min: 1, max: 200, label: "Mật khẩu" })!
  const [user] = await sql<UserRow>("SELECT * FROM users WHERE lower(email) = $1", [email])
  if (!user && !email.includes("@")) {
    const access = await hubLogin(email, password)
    const hub = await hubUser(access)
    if (!hub.is_active) throw new HttpError(403, "Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.")
    return json({ access_token: await createToken(hub, access.grant), user: publicUser(hub) })
  }
  if (!user || !(await verifyPassword(password, user.password_hash))) {
    const [{ n }] = await sql<{ n: number }>("SELECT count(*)::int AS n FROM users")
    if (n === 0 && !env.adminPassword) {
      throw new HttpError(503, "Chưa có tài khoản quản trị. Hãy đặt ADMIN_EMAIL và ADMIN_PASSWORD trên Vercel rồi deploy lại.")
    }
    throw new HttpError(401, "Tên đăng nhập, email hoặc mật khẩu không đúng.")
  }
  if (!user.is_active) throw new HttpError(403, "Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.")
  return json({ access_token: await createToken(user), user: publicUser(user) })
})
