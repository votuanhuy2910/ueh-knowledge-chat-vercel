import { hashPassword, publicUser, requireAdmin, USER_COLUMNS, type UserRow } from "@/server/auth"
import { sql } from "@/server/db"
import { HttpError, intParam, json, noContent, readJson, route, str } from "@/server/http"

type Ctx = { params: Promise<{ id: string }> }

export const PATCH = route<Ctx>(async (req, { params }) => {
  const admin = await requireAdmin(req)
  const id = intParam((await params).id)
  const body = await readJson(req)
  const [user] = await sql<UserRow>("SELECT * FROM users WHERE id = $1", [id])
  if (!user) throw new HttpError(404, "Không tìm thấy người dùng.")
  if (user.id === admin.id && (body.role === "user" || body.is_active === false)) {
    throw new HttpError(400, "Bạn không thể tự hạ quyền hoặc khóa tài khoản của chính mình.")
  }
  const fullName = str(body, "full_name", { min: 1, max: 255, optional: true, label: "Họ và tên" })?.trim()
  const role = body.role === "admin" || body.role === "user" ? body.role : undefined
  const isActive = typeof body.is_active === "boolean" ? body.is_active : undefined
  const password = str(body, "password", { min: 8, max: 128, optional: true, label: "Mật khẩu" })
  if (user.hub_id && (password || fullName || (role && role !== user.role))) {
    throw new HttpError(400, "Tài khoản này đến từ UEH Admin Hub. Hãy sửa ở mục Người dùng của Hub.")
  }
  const [saved] = await sql<UserRow>(
    `UPDATE users SET
       full_name = COALESCE($2, full_name),
       role = COALESCE($3, role),
       is_active = COALESCE($4, is_active),
       password_hash = COALESCE($5, password_hash)
     WHERE id = $1 RETURNING ${USER_COLUMNS}`,
    [id, fullName ?? null, role ?? null, isActive ?? null, password ? await hashPassword(password) : null],
  )
  return json(publicUser(saved))
})

export const DELETE = route<Ctx>(async (req, { params }) => {
  const admin = await requireAdmin(req)
  const id = intParam((await params).id)
  if (id === admin.id) throw new HttpError(400, "Bạn không thể xóa tài khoản của chính mình.")
  const rows = await sql("DELETE FROM users WHERE id = $1 RETURNING id", [id])
  if (!rows.length) throw new HttpError(404, "Không tìm thấy người dùng.")
  return noContent()
})
