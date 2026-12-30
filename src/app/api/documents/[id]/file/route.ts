import { requireAdmin } from "@/server/auth"
import { getDocument } from "@/server/documents"
import { HttpError, intParam, route } from "@/server/http"
import { openFile } from "@/server/storage"

const TYPES: Record<string, string> = {
  ".pdf": "application/pdf",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
}

/** Chỉ quản trị viên (gồm Chủ Hub) tải được tệp gốc. Người dùng chỉ thấy tên tài liệu dưới câu trả lời. */
export const GET = route<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  await requireAdmin(req)
  const doc = await getDocument(intParam((await params).id))
  const file = await openFile(doc.storage_key)
  if (!file) throw new HttpError(404, "Tệp gốc không còn trên máy chủ.")
  const ext = doc.filename.slice(doc.filename.lastIndexOf(".")).toLowerCase()
  const ascii = doc.filename.normalize("NFD").replace(/[^\x20-\x7e]/g, "").replace(/"/g, "") || "tai-lieu"
  return new Response(file.stream, {
    headers: {
      "Content-Type": TYPES[ext] ?? "application/octet-stream",
      "Content-Disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(doc.filename)}`,
      ...(file.size ? { "Content-Length": String(file.size) } : {}),
      "Cache-Control": "private, no-store",
    },
  })
})
