import bcrypt from "bcryptjs"
import { jwtVerify, SignJWT } from "jose"

import { sql } from "./db"
import { env } from "./env"
import { HttpError } from "./http"

export interface UserRow {
  id: number
  email: string
  full_name: string
  role: "admin" | "user"
  is_active: boolean
  created_at: Date
  password_hash: string
}

export const USER_COLUMNS = "id, email, full_name, role, is_active, created_at"

export function publicUser(u: Omit<UserRow, "password_hash"> & { password_hash?: string }) {
  return { id: u.id, email: u.email, full_name: u.full_name, role: u.role, is_active: u.is_active, created_at: u.created_at }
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

export async function createToken(user: { id: number; role: string }) {
  return new SignJWT({ role: user.role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(user.id))
    .setIssuedAt()
    .setExpirationTime(`${env.jwtExpireHours}h`)
    .sign(secret())
}

export async function requireUser(req: Request): Promise<UserRow> {
  const header = req.headers.get("authorization") ?? ""
  const token = header.startsWith("Bearer ") ? header.slice(7) : ""
  if (!token) throw new HttpError(401, "Bạn cần đăng nhập.")
  let userId: number
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] })
    userId = Number(payload.sub)
  } catch (e) {
    if (e instanceof HttpError) throw e
    throw new HttpError(401, "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.")
  }
  const [user] = await sql<UserRow>("SELECT * FROM users WHERE id = $1", [userId])
  if (!user || !user.is_active) throw new HttpError(401, "Tài khoản không tồn tại hoặc đã bị khóa.")
  return user
}

export async function requireAdmin(req: Request): Promise<UserRow> {
  const user = await requireUser(req)
  if (user.role !== "admin") throw new HttpError(403, "Chức năng này chỉ dành cho quản trị viên.")
  return user
}
