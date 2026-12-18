import { requireAdmin } from "@/server/auth"
import { sql } from "@/server/db"
import { getDocument } from "@/server/documents"
import { intParam, json, route } from "@/server/http"

export const GET = route<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  await requireAdmin(req)
  const id = intParam((await params).id)
  await getDocument(id)
  return json(
    await sql(
      `SELECT id, chunk_index, heading, content, page_start, page_end FROM chunks WHERE document_id = $1 ORDER BY chunk_index`,
      [id],
    ),
  )
})
