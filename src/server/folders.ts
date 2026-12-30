import { sql } from "./db"
import { HttpError, str } from "./http"

export interface FolderOut {
  id: number
  name: string
  created_at: Date
}

export const FOLDER_COLUMNS = "id, name, created_at"

export const folderName = (body: Record<string, unknown>) =>
  str(body, "name", { min: 1, max: 100, label: "Tên thư mục" })!.replace(/\s+/g, " ").trim()

export async function assertNameFree(name: string, exceptId = 0) {
  const [same] = await sql("SELECT 1 FROM folders WHERE lower(name) = lower($1) AND id <> $2", [name, exceptId])
  if (same) throw new HttpError(409, `Đã có thư mục tên “${name}”.`)
}

/** Đọc `folder_id` gửi lên: bỏ trống hoặc null là để tài liệu ở ngoài thư mục. */
export async function readFolderId(body: Record<string, unknown>): Promise<number | null> {
  const id = body.folder_id
  if (id === undefined || id === null) return null
  if (typeof id !== "number" || !Number.isInteger(id)) throw new HttpError(400, "Thư mục không hợp lệ.")
  const [folder] = await sql("SELECT 1 FROM folders WHERE id = $1", [id])
  if (!folder) throw new HttpError(400, "Thư mục này không còn. Hãy chọn thư mục khác.")
  return id
}
