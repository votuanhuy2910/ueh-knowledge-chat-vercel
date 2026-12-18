import { requireAdmin } from "@/server/auth"
import { sql } from "@/server/db"
import { DOC_COLUMNS, getDocument } from "@/server/documents"
import { intParam, json, noContent, readJson, route, str } from "@/server/http"
import { deleteFile } from "@/server/storage"

type Ctx = { params: Promise<{ id: string }> }

export const PATCH = route<Ctx>(async (req, { params }) => {
  await requireAdmin(req)
  const id = intParam((await params).id)
  await getDocument(id)
  const body = await readJson(req)
  const title = str(body, "title", { min: 1, max: 500, optional: true, label: "Tên tài liệu" })?.trim()
  const category = str(body, "category", { max: 200, optional: true, label: "Danh mục" })
  const [doc] = await sql(
    `UPDATE documents SET
       title = COALESCE($2, title),
       category = CASE WHEN $3::text IS NULL THEN category ELSE NULLIF(trim($3::text), '') END,
       updated_at = now()
     WHERE id = $1 RETURNING ${DOC_COLUMNS}`,
    [id, title ?? null, category ?? null],
  )
  return json(doc)
})

export const DELETE = route<Ctx>(async (req, { params }) => {
  await requireAdmin(req)
  const id = intParam((await params).id)
  const doc = await getDocument(id)
  await sql("DELETE FROM documents WHERE id = $1", [id])
  await deleteFile(doc.storage_key)
  return noContent()
})
