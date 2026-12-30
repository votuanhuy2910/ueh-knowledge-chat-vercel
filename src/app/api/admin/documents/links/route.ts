import { requireAdmin } from "@/server/auth"
import { sql } from "@/server/db"
import { DOC_COLUMNS, type DocumentOut } from "@/server/documents"
import { readFolderId } from "@/server/folders"
import { HttpError, json, readJson, route, str } from "@/server/http"
import { deleteFile, saveFile } from "@/server/storage"
import { checkLink, fetchLink } from "@/server/weblink"

export const maxDuration = 60

async function assertNew(url: string) {
  const [old] = await sql<{ title: string }>("SELECT title FROM documents WHERE source_url = $1", [url])
  if (old) throw new HttpError(409, `Link này đã có: “${old.title}”. Để lấy nội dung mới, chọn “Cập nhật từ link” ở tài liệu đó.`)
}

/** Thêm MỘT link vào kho tài liệu. Trang quản trị gọi lần lượt từng link, sau đó gọi /process để xử lý. */
export const POST = route(async (req) => {
  const user = await requireAdmin(req)
  const body = await readJson(req)
  const category = str(body, "category", { max: 200, optional: true, label: "Danh mục" })?.trim() || null
  const folderId = await readFolderId(body)
  const link = checkLink(str(body, "url", { min: 1, max: 2000, label: "Link" })!.trim()).href
  await assertNew(link)
  const page = await fetchLink(link)
  if (page.url !== link) await assertNew(page.url)

  const key = await saveFile(page.filename, page.data)
  let doc: DocumentOut | undefined
  try {
    ;[doc] = await sql<DocumentOut>(
      `INSERT INTO documents (title, filename, storage_key, size_bytes, category, uploaded_by, source_url, source_hash, folder_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) ON CONFLICT (source_url) DO NOTHING RETURNING ${DOC_COLUMNS}`,
      [page.title, page.filename, key, page.data.byteLength, category, user.id, page.url, page.hash, folderId],
    )
  } finally {
    if (!doc) await deleteFile(key)
  }
  if (!doc) await assertNew(page.url) // vừa được thêm ở một lần gọi khác
  return json(doc, 201)
})
