import { requireAdmin } from "@/server/auth"
import { transaction } from "@/server/db"
import { DOC_COLUMNS, type DocumentOut, getDocument } from "@/server/documents"
import { HttpError, intParam, json, route } from "@/server/http"
import { deleteFile, saveFile } from "@/server/storage"
import { fetchLink } from "@/server/weblink"

export const maxDuration = 60

/** Tải lại nội dung từ link. Nội dung không đổi thì giữ nguyên, không tốn lượt Gemini. */
export const POST = route<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  await requireAdmin(req)
  const id = intParam((await params).id)
  const current = await getDocument(id)
  if (!current.source_url) throw new HttpError(400, "Tài liệu này được tải lên từ tệp, không có link để cập nhật.")
  if (current.status === "processing") throw new HttpError(409, "Tài liệu đang được xử lý.")
  const page = await fetchLink(current.source_url)
  if (page.hash === current.source_hash && current.status === "ready") return json({ changed: false, document: current })

  const key = await saveFile(page.filename, page.data)
  let doc: DocumentOut | undefined
  try {
    doc = await transaction(async (q) => {
      // Chỉ thay khi chưa có lượt cập nhật nào khác chen vào; tên và danh mục đã sửa được giữ nguyên
      const [d] = await q<DocumentOut>(
        `UPDATE documents SET filename = $2, storage_key = $3, size_bytes = $4, source_hash = $5, status = 'processing',
           error = NULL, chunk_count = 0, page_count = NULL, lease_until = NULL, updated_at = now()
         WHERE id = $1 AND storage_key = $6 AND status <> 'processing' RETURNING ${DOC_COLUMNS}`,
        [id, page.filename, key, page.data.byteLength, page.hash, current.storage_key],
      )
      if (d) await q("DELETE FROM chunks WHERE document_id = $1", [id])
      return d
    })
  } finally {
    if (!doc) await deleteFile(key)
  }
  if (!doc) throw new HttpError(409, "Tài liệu đang được xử lý.")
  await deleteFile(current.storage_key)
  return json({ changed: true, document: doc })
})
