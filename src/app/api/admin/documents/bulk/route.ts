import { requireAdmin } from "@/server/auth"
import { sql } from "@/server/db"
import { readFolderId } from "@/server/folders"
import { HttpError, json, readJson, route } from "@/server/http"
import { deleteFiles } from "@/server/storage"

export const maxDuration = 60

/** Chuyển thư mục hoặc xóa nhiều tài liệu cùng lúc: `{ action: "move" | "delete", ids, folder_id? }`. */
export const POST = route(async (req) => {
  await requireAdmin(req)
  const body = await readJson(req)
  const ids = Array.isArray(body.ids) ? body.ids : []
  if (!ids.length || ids.length > 1000 || !ids.every((n) => Number.isInteger(n) && n > 0)) {
    throw new HttpError(400, "Danh sách tài liệu không hợp lệ.")
  }
  if (body.action === "move") {
    const folderId = await readFolderId(body)
    const rows = await sql("UPDATE documents SET folder_id = $2 WHERE id = ANY($1::int[]) RETURNING id", [ids, folderId])
    return json({ count: rows.length })
  }
  if (body.action === "delete") {
    const rows = await sql<{ storage_key: string }>("DELETE FROM documents WHERE id = ANY($1::int[]) RETURNING storage_key", [ids])
    await deleteFiles(rows.map((r) => r.storage_key))
    return json({ count: rows.length })
  }
  throw new HttpError(400, "Thao tác không hợp lệ.")
})
