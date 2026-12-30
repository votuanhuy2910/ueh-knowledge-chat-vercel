import { citedSources } from "@/lib/citations"
import type { Excerpt } from "@/lib/types"
import { requireUser } from "@/server/auth"
import { sql } from "@/server/db"
import { HttpError, intParam, json, route } from "@/server/http"

type StoredSource = { n: number; chunk_id: number; document_id: number }

/**
 * Các đoạn của một tài liệu (?document=<id>) mà câu trả lời đã trích dẫn. Chỉ chủ cuộc trò chuyện xem được, và chỉ
 * những đoạn có số nguồn trong câu trả lời: các đoạn khác tìm thấy nhưng không được trích thì không gửi về.
 */
export const GET = route<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  const user = await requireUser(req)
  const id = intParam((await params).id)
  const documentId = intParam(new URL(req.url).searchParams.get("document") ?? "")
  const [message] = await sql<{ content: string; sources: StoredSource[] | null }>(
    `SELECT m.content, m.sources FROM messages m JOIN conversations c ON c.id = m.conversation_id
     WHERE m.id = $1 AND c.user_id = $2 AND m.role = 'assistant'`,
    [id, user.id],
  )
  if (!message) throw new HttpError(404, "Không tìm thấy câu trả lời.")
  const chunkIds = citedSources(message.content, message.sources ?? [])
    .filter((s) => s.document_id === documentId)
    .map((s) => s.chunk_id)
  if (!chunkIds.length) throw new HttpError(404, "Câu trả lời này không trích dẫn tài liệu đó.")
  return json(
    await sql<Excerpt>(
      `SELECT id, heading, content, page_start, page_end FROM chunks
       WHERE id = ANY($1::int[]) AND document_id = $2 ORDER BY chunk_index`,
      [chunkIds, documentId],
    ),
  )
})
