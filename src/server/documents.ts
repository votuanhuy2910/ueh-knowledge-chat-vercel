import { HttpError } from "./http"
import { sql } from "./db"

export const DOC_COLUMNS =
  "id, title, filename, size_bytes::float8 AS size_bytes, category, status, error, page_count, chunk_count, created_at, updated_at"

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
  created_at: Date
  updated_at: Date
}

export async function getDocument(id: number): Promise<DocumentOut & { storage_key: string }> {
  const [doc] = await sql<DocumentOut & { storage_key: string }>(
    `SELECT ${DOC_COLUMNS}, storage_key FROM documents WHERE id = $1`,
    [id],
  )
  if (!doc) throw new HttpError(404, "Không tìm thấy tài liệu.")
  return doc
}

export function publicDoc<T extends DocumentOut>(d: T): DocumentOut {
  const { id, title, filename, size_bytes, category, status, error, page_count, chunk_count, created_at, updated_at } = d
  return { id, title, filename, size_bytes, category, status, error, page_count, chunk_count, created_at, updated_at }
}
