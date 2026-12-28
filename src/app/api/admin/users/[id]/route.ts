import { hashPassword, isOwner, publicUser, requireAdmin, USER_COLUMNS, type UserRow } from "@/server/auth"
import { sql } from "@/server/db"
import { editHubUser } from "@/server/hub"
import { HttpError, intParam, json, noContent, readJson, route, str } from "@/server/http"

type Ctx = { params: Promise<{ id: string }> }

/** Tài khoản sắp bị sửa hoặc xóa, sau khi kiểm tra người gọi có quyền: quản trị viên chỉ quản lý được người dùng và chính mình. */
async function target(admin: UserRow, id: number): Promise<UserRow> {
  const [user] = await sql<UserRow>("SELECT * FROM users WHERE id = $1", [id])
  if (!user || (isOwner(user) && !isOwner(admin))) throw new HttpError(404, "Không tìm thấy người dùng.")
  if (user.role === "admin" && user.id !== admin.id && !isOwner(admin)) {
    throw new HttpError(403, "Chỉ Quản trị cấp cao (Chủ Hub) quản lý được tài khoản quản trị.")
  }
  return user
}

export const PATCH = route<Ctx>(async (req, { params }) => {
  const admin = await requireAdmin(req)
  const id = intParam((await params).id)
  const body = await readJson(req)
  const user = await target(admin, id)
  if (user.id === admin.id && (body.role === "user" || body.is_active === false)) {
    throw new HttpError(400, "Bạn không thể tự hạ quyền hoặc khóa tài khoản của chính mình.")
  }
  let fullName = str(body, "full_name", { min: 1, max: 255, optional: true, label: "Họ và tên" })?.trim()
  const role = body.role === "admin" || body.role === "user" ? body.role : undefined
  const isActive = typeof body.is_active === "boolean" ? body.is_active : undefined
  if (role === "admin" && user.role !== "admin" && !isOwner(admin)) {
    throw new HttpError(403, "Chỉ Quản trị cấp cao (Chủ Hub) cấp được quyền quản trị.")
  }
  if (isOwner(user) && (fullName || body.password)) throw new HttpError(400, "Tài khoản Chủ Hub không sửa ở đây. Mật khẩu đổi trên Vercel.")
  let password = str(body, "password", { min: 8, max: 128, optional: true, label: "Mật khẩu" })
  if (user.hub_id) {
    if (role && role !== user.role) throw new HttpError(400, "Vai trò của tài khoản từ Hub phải đổi ở mục Người dùng của Admin Hub.")
    if (fullName || password) {
      // Hub giữ tài khoản này: lưu ở Hub trước, thành công mới cập nhật tên ở đây. Mật khẩu không lưu ở Chat.
      fullName = await editHubUser(admin, user.hub_id, { name: fullName, password })
      password = undefined
    }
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
  await target(admin, id)
  const rows = await sql("DELETE FROM users WHERE id = $1 RETURNING id", [id])
  if (!rows.length) throw new HttpError(404, "Không tìm thấy người dùng.")
  return noContent()
})
