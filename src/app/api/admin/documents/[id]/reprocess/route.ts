import { after } from "next/server"

import { requireAdmin } from "@/server/auth"
import { transaction } from "@/server/db"
import { DOC_COLUMNS, getDocument } from "@/server/documents"
import { HttpError, intParam, json, route } from "@/server/http"
import { processPending } from "@/server/rag/ingest"

export const maxDuration = 60

export const POST = route<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  await requireAdmin(req)
  const id = intParam((await params).id)
  const current = await getDocument(id)
  if (current.status === "processing") throw new HttpError(409, "Tài liệu đang được xử lý.")
  const doc = await transaction(async (q) => {
    await q("DELETE FROM chunks WHERE document_id = $1", [id])
    const [d] = await q(
      `UPDATE documents SET status = 'processing', error = NULL, chunk_count = 0, lease_until = NULL, updated_at = now()
       WHERE id = $1 RETURNING ${DOC_COLUMNS}`,
      [id],
    )
    return d
  })
  after(() => processPending(45_000).catch((e) => console.error("[ingest] after()", e)))
  return json(doc)
})
