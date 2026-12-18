import { hashPassword, requireUser, verifyPassword } from "@/server/auth"
import { sql } from "@/server/db"
import { HttpError, noContent, readJson, route, str } from "@/server/http"

export const POST = route(async (req) => {
  const user = await requireUser(req)
  const body = await readJson(req)
  const current = str(body, "current_password", { min: 1, label: "Mật khẩu hiện tại" })!
  const next = str(body, "new_password", { min: 8, max: 128, label: "Mật khẩu mới" })!
  if (!(await verifyPassword(current, user.password_hash))) throw new HttpError(400, "Mật khẩu hiện tại không đúng.")
  await sql("UPDATE users SET password_hash = $2 WHERE id = $1", [user.id, await hashPassword(next)])
  return noContent()
})
