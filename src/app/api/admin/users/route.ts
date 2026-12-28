import { hashPassword, isOwner, publicUser, requireAdmin, USER_COLUMNS, type UserRow } from "@/server/auth"
import { sql } from "@/server/db"
import { HttpError, isEmail, json, readJson, route, str } from "@/server/http"

export const GET = route(async (req) => {
  const admin = await requireAdmin(req)
  const rows = await sql<UserRow>(`SELECT ${USER_COLUMNS} FROM users ORDER BY created_at DESC, id DESC`)
  return json(rows.filter((u) => isOwner(admin) || !isOwner(u)).map(publicUser))
})

export const POST = route(async (req) => {
  const admin = await requireAdmin(req)
  const body = await readJson(req)
  const email = str(body, "email", { min: 1, max: 255, label: "Email" })!.trim().toLowerCase()
  if (!isEmail(email)) throw new HttpError(400, "Email không hợp lệ.")
  const fullName = str(body, "full_name", { min: 1, max: 255, label: "Họ và tên" })!.trim()
  const password = str(body, "password", { min: 8, max: 128, label: "Mật khẩu" })!
  const role = body.role === "admin" ? "admin" : "user"
  if (role === "admin" && !isOwner(admin)) throw new HttpError(403, "Chỉ Quản trị cấp cao (Chủ Hub) tạo được tài khoản quản trị.")
  const [exists] = await sql("SELECT 1 FROM users WHERE lower(email) = $1", [email])
  if (exists) throw new HttpError(409, "Email này đã có tài khoản.")
  const [user] = await sql<UserRow>(
    `INSERT INTO users (email, full_name, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING ${USER_COLUMNS}`,
    [email, fullName, await hashPassword(password), role],
  )
  return json(publicUser(user), 201)
})
