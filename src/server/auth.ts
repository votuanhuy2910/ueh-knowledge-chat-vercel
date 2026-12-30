import bcrypt from "bcryptjs"
import { jwtVerify, SignJWT } from "jose"

import { sql } from "./db"
import { env } from "./env"
import { HttpError } from "./http"
import { hubRole } from "./hub"

export interface UserRow {
  id: number
  email: string
  full_name: string
  role: "admin" | "user"
  is_active: boolean
  created_at: Date
  password_hash: string
  hub_id: string | null
  /** Giấy phép của Hub, chỉ có ở người đang gọi API bằng tài khoản Hub. Không lưu vào cơ sở dữ liệu. */
  grant?: string
}

/** Chủ Hub: Quản trị cấp cao duy nhất. Chỉ người này quản lý được tài khoản quản trị; quản trị viên khác không thấy tài khoản này. */
export const isOwner = (u: { hub_id: string | null }) => u.hub_id === "owner"

export const USER_COLUMNS = "id, email, full_name, role, is_active, created_at, hub_id"

export function publicUser(u: Omit<UserRow, "password_hash"> & { password_hash?: string }) {
  return { id: u.id, email: u.email, full_name: u.full_name, role: u.role, is_active: u.is_active, created_at: u.created_at, from_hub: !!u.hub_id, is_owner: isOwner(u) }
}

export const hashPassword = (pw: string) => bcrypt.hash(pw, 10)
export const verifyPassword = (pw: string, hash: string) => bcrypt.compare(pw, hash).catch(() => false)

function secret(): Uint8Array {
  let s = env.jwtSecret
  if (!s) {
    if (env.isProd) throw new HttpError(500, "Máy chủ chưa cấu hình JWT_SECRET. Vui lòng báo quản trị viên.")
    s = "dev-only-secret-khong-dung-khi-deploy"
  }
  return new TextEncoder().encode(s)
}

/** `grant`: giấy phép của Hub, chỉ có ở phiên của tài khoản Hub. Phiên này dài hơn vì quyền được hỏi lại liên tục. */
export async function createToken(user: { id: number; role: string }, grant?: string) {
  return new SignJWT({ role: user.role, ...(grant && { hub: grant }) })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(user.id))
    .setIssuedAt()
    .setExpirationTime(grant ? "7d" : `${env.jwtExpireHours}h`)
    .sign(secret())
}

export async function requireUser(req: Request): Promise<UserRow> {
  const header = req.headers.get("authorization") ?? ""
  const token = header.startsWith("Bearer ") ? header.slice(7) : ""
  if (!token) throw new HttpError(401, "Bạn cần đăng nhập.")
  let userId: number
  let grant: unknown
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] })
    userId = Number(payload.sub)
    grant = payload.hub
  } catch (e) {
    if (e instanceof HttpError) throw e
    throw new HttpError(401, "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.")
  }
  const [user] = await sql<UserRow>("SELECT * FROM users WHERE id = $1", [userId])
  if (!user || !user.is_active) throw new HttpError(401, "Tài khoản không tồn tại hoặc đã bị khóa.")
  if (user.hub_id) {
    const role = typeof grant === "string" ? await hubRole(grant) : null
    if (!role) throw new HttpError(401, "Phiên đăng nhập đã hết hạn hoặc quyền của bạn ở Hub đã thay đổi. Hãy đăng nhập lại, hoặc mở lại từ Hub.")
    user.role = role
    user.grant = grant as string
  }
  return user
}

export async function requireAdmin(req: Request): Promise<UserRow> {
  const user = await requireUser(req)
  if (user.role !== "admin") throw new HttpError(403, "Chức năng này chỉ dành cho quản trị viên.")
  return user
}
