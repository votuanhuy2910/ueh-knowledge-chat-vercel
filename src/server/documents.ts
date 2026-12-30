import { HttpError } from "./http"
import { sql } from "./db"

export const DOC_COLUMNS =
  "id, title, filename, size_bytes::float8 AS size_bytes, category, status, error, page_count, chunk_count, source_url, folder_id, created_at, updated_at"

export interface DocumentOut {
  id: number
  title: string
  filename: string
  size_bytes: number
  category: string | null
  status: "processing" | "ready" | "failed"
  error: string | null
  page_count: number | null
  chunk_count: number
  /** Địa chỉ trang web nếu thêm từ link */
  source_url: string | null
  /** Thư mục ở trang quản trị; null là để ở ngoài */
  folder_id: number | null
  created_at: Date
  updated_at: Date
}

type StoredDocument = DocumentOut & { storage_key: string; source_hash: string | null }

export async function getDocument(id: number): Promise<StoredDocument> {
  const [doc] = await sql<StoredDocument>(
    `SELECT ${DOC_COLUMNS}, storage_key, source_hash FROM documents WHERE id = $1`,
    [id],
  )
  if (!doc) throw new HttpError(404, "Không tìm thấy tài liệu.")
  return doc
}

export function publicDoc<T extends DocumentOut>(d: T): DocumentOut {
  const { id, title, filename, size_bytes, category, status, error, page_count, chunk_count, source_url, folder_id, created_at, updated_at } = d
  return { id, title, filename, size_bytes, category, status, error, page_count, chunk_count, source_url, folder_id, created_at, updated_at }
}
