import { head } from "@vercel/blob"
import { after } from "next/server"

import { requireAdmin } from "@/server/auth"
import { sql } from "@/server/db"
import { DOC_COLUMNS, type DocumentOut } from "@/server/documents"
import { ALLOWED_EXTENSIONS, env } from "@/server/env"
import { readFolderId } from "@/server/folders"
import { HttpError, json, readJson, route } from "@/server/http"
import { processPending } from "@/server/rag/ingest"
import { storageMode } from "@/server/storage"

export const maxDuration = 60

export const GET = route(async (req) => {
  await requireAdmin(req)
  const url = new URL(req.url)
  const q = url.searchParams.get("q")?.trim().slice(0, 200)
  const status = url.searchParams.get("status")
  const where: string[] = []
  const params: unknown[] = []
  if (q) {
    params.push(`%${q}%`)
    where.push(`(title ILIKE $${params.length} OR filename ILIKE $${params.length} OR category ILIKE $${params.length})`)
  }
  if (status === "processing" || status === "ready" || status === "failed") {
    params.push(status)
    where.push(`status = $${params.length}`)
  }
  const rows = await sql(
    `SELECT ${DOC_COLUMNS} FROM documents ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY created_at DESC, id DESC`,
    params,
  )
  return json(rows)
})

interface UploadedFile {
  key: string
  filename: string
  size: number
}

/** Đăng ký các tệp vừa tải lên (Vercel Blob hoặc thư mục máy) và bắt đầu xử lý. */
export const POST = route(async (req) => {
  const user = await requireAdmin(req)
  const body = await readJson(req)
  const files = Array.isArray(body.files) ? (body.files as UploadedFile[]) : []
  if (!files.length || files.length > 20) throw new HttpError(400, "Danh sách tệp không hợp lệ (tối đa 20 tệp mỗi lần).")
  const category = typeof body.category === "string" && body.category.trim() ? body.category.trim().slice(0, 200) : null
  const folderId = await readFolderId(body)
  const mode = storageMode()

  const created: DocumentOut[] = []
  for (const f of files) {
    if (typeof f?.key !== "string" || !f.key.startsWith("documents/") || f.key.includes("..")) {
      throw new HttpError(400, "Đường dẫn tệp không hợp lệ.")
    }
    const filename = String(f.filename ?? "").split(/[\\/]/).pop()!.slice(0, 255)
    const ext = filename.slice(filename.lastIndexOf(".")).toLowerCase()
    if (!(ALLOWED_EXTENSIONS as readonly string[]).includes(ext)) {
      throw new HttpError(400, `Tệp “${filename}” không đúng định dạng. Chấp nhận: ${ALLOWED_EXTENSIONS.join(", ")}.`)
    }
    let size = Number(f.size) || 0
    if (mode === "blob") {
      try {
        size = (await head(f.key)).size
      } catch {
        throw new HttpError(400, `Không tìm thấy tệp “${filename}” trên Vercel Blob. Vui lòng tải lại.`)
      }
    }
    if (size > env.maxUploadMb * 1024 * 1024) throw new HttpError(413, `Tệp “${filename}” vượt quá ${env.maxUploadMb} MB.`)
    const [doc] = await sql<DocumentOut>(
      `INSERT INTO documents (title, filename, storage_key, size_bytes, category, uploaded_by, folder_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ${DOC_COLUMNS}`,
      [filename.replace(/\.[^.]+$/, ""), filename, f.key, size, category, user.id, folderId],
    )
    created.push(doc)
  }

  // Bắt đầu xử lý ngay sau khi trả lời; phần còn lại do trang quản trị gọi /process tiếp
  after(() => processPending(45_000).catch((e) => console.error("[ingest] after()", e)))
  return json(created, 201)
})
