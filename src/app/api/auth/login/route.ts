import { createToken, publicUser, verifyPassword, type UserRow } from "@/server/auth"
import { sql } from "@/server/db"
import { env } from "@/server/env"
import { HttpError, json, readJson, route, str } from "@/server/http"

export const POST = route(async (req) => {
  const body = await readJson(req)
  const email = str(body, "email", { min: 1, max: 255, label: "Email" })!.trim().toLowerCase()
  const password = str(body, "password", { min: 1, max: 128, label: "Mật khẩu" })!
  const [user] = await sql<UserRow>("SELECT * FROM users WHERE lower(email) = $1", [email])
  if (!user || !(await verifyPassword(password, user.password_hash))) {
    const [{ n }] = await sql<{ n: number }>("SELECT count(*)::int AS n FROM users")
    if (n === 0 && !env.adminPassword) {
      throw new HttpError(503, "Chưa có tài khoản quản trị. Hãy đặt ADMIN_EMAIL và ADMIN_PASSWORD trên Vercel rồi deploy lại.")
    }
    throw new HttpError(401, "Email hoặc mật khẩu không đúng.")
  }
  if (!user.is_active) throw new HttpError(403, "Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.")
  return json({ access_token: await createToken(user), user: publicUser(user) })
})
