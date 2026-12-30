/**
 * Xử lý tài liệu theo từng lượt ngắn (hợp với hàm serverless của Vercel):
 *  1. Đọc tệp → chia đoạn → lưu các đoạn (chưa có embedding).
 *  2. Tạo embedding theo lô cho các đoạn còn thiếu, tới khi hết thời gian của lượt.
 * Trạng thái nằm trong CSDL nên lượt sau làm tiếp phần còn lại. Mỗi tài liệu được "thuê" (lease_until)
 * để hai lượt chạy song song không xử lý trùng.
 */
import { sql, toVector, transaction } from "../db"
import { embeddingsEnabled, env } from "../env"
import { readFile } from "../storage"
import { geminiExhaustedUntil } from "../usage"
import { chunkSections } from "./chunker"
import { embed, EmbedRateLimited } from "./embed"
import { parseDocument } from "./parser"

interface DocRow {
  id: number
  title: string
  filename: string
  storage_key: string
  chunk_count: number
}

const LEASE_SECONDS = 90
// Hết lượt ngày vẫn thử lại mỗi 15 phút, phòng khi quản trị viên đổi khóa hoặc nâng gói trước giờ reset
const DAILY_RETRY_SECONDS = 900

async function claimNext(): Promise<DocRow | null> {
  const rows = await sql<DocRow>(
    `UPDATE documents SET lease_until = now() + make_interval(secs => $1)
     WHERE id = (
       SELECT id FROM documents
       WHERE status = 'processing' AND (lease_until IS NULL OR lease_until < now())
       ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED
     )
     RETURNING id, title, filename, storage_key, chunk_count`,
    [LEASE_SECONDS],
  )
  return rows[0] ?? null
}

const stem = (filename: string) => filename.replace(/\.[^.]+$/, "")

async function parseAndStore(doc: DocRow) {
  const parsed = await parseDocument(await readFile(doc.storage_key), doc.filename)
  const chunks = chunkSections(parsed.sections, env.chunkSize, env.chunkOverlap)
  if (!chunks.length) {
    throw new Error(
      "Không trích xuất được chữ từ tài liệu. Nếu là bản scan (ảnh chụp), hãy dùng bản có thể chọn/sao chép chữ.",
    )
  }
  await transaction(async (q) => {
    await q("DELETE FROM chunks WHERE document_id = $1", [doc.id])
    const BATCH = 200
    for (let i = 0; i < chunks.length; i += BATCH) {
      const part = chunks.slice(i, i + BATCH)
      await q(
        `INSERT INTO chunks (document_id, chunk_index, heading, content, page_start, page_end)
         SELECT $1::int, * FROM unnest($2::int[], $3::text[], $4::text[], $5::int[], $6::int[])`,
        [
          doc.id,
          part.map((_, j) => i + j),
          part.map((c) => c.heading),
          part.map((c) => c.content),
          part.map((c) => c.pageStart),
          part.map((c) => c.pageEnd),
        ],
      )
    }
    // Tên tự nhận diện chỉ thay tên mặc định (tên tệp), không đè tên quản trị viên đã sửa
    await q(
      `UPDATE documents SET page_count = $2, chunk_count = $3, updated_at = now(),
         title = CASE WHEN $4::text IS NOT NULL AND title = $5 THEN $4 ELSE title END
       WHERE id = $1`,
      [doc.id, parsed.pageCount, chunks.length, parsed.title?.slice(0, 500) ?? null, stem(doc.filename)],
    )
  })
}

/** Tạo embedding cho các đoạn còn thiếu. Trả về true khi đã xong toàn bộ. */
async function embedPending(doc: DocRow, deadline: number): Promise<boolean> {
  while (Date.now() < deadline) {
    const rows = await sql<{ id: number; heading: string | null; content: string; title: string }>(
      `SELECT c.id, c.heading, c.content, d.title FROM chunks c JOIN documents d ON d.id = c.document_id
       WHERE c.document_id = $1 AND c.embedding IS NULL ORDER BY c.chunk_index LIMIT $2`,
      [doc.id, env.embedBatch],
    )
    if (!rows.length) return true
    const vectors = await embed(
      rows.map((r) => ({ kind: "document", title: r.title, text: r.heading ? `${r.heading}\n${r.content}` : r.content })),
    )
    await sql(
      `UPDATE chunks SET embedding = v.e::vector
       FROM (SELECT unnest($1::int[]) AS id, unnest($2::text[]) AS e) v WHERE chunks.id = v.id`,
      [rows.map((r) => r.id), vectors.map(toVector)],
    )
    // Gia hạn "thuê" vì lượt này vẫn đang chạy
    await sql("UPDATE documents SET lease_until = now() + make_interval(secs => $2) WHERE id = $1", [doc.id, LEASE_SECONDS])
  }
  return false
}

export interface ProcessResult {
  /** Số tài liệu còn đang xử lý */
  pending: number
  /** Gemini yêu cầu chờ (giây) trước khi tiếp tục, nếu có */
  waitSeconds: number | null
  /** Gemini đã hết lượt trong ngày: thời điểm có lượt lại */
  dailyUntil: string | null
}

export async function processPending(budgetMs = 45_000): Promise<ProcessResult> {
  const deadline = Date.now() + budgetMs
  let waitSeconds: number | null = null

  while (Date.now() < deadline - 3_000) {
    const doc = await claimNext()
    if (!doc) break
    try {
      if (doc.chunk_count === 0) await parseAndStore(doc)
      const done = embeddingsEnabled() ? await embedPending(doc, deadline - 2_000) : true
      if (done) {
        await sql(
          "UPDATE documents SET status = 'ready', error = NULL, lease_until = NULL, updated_at = now() WHERE id = $1",
          [doc.id],
        )
      } else {
        await sql("UPDATE documents SET lease_until = NULL WHERE id = $1", [doc.id])
      }
    } catch (e) {
      if (e instanceof EmbedRateLimited) {
        // Giữ trạng thái "đang xử lý", hẹn lượt sau sau khoảng thời gian Gemini yêu cầu
        waitSeconds = e.retryAfterSec
        await sql("UPDATE documents SET lease_until = now() + make_interval(secs => $2) WHERE id = $1", [
          doc.id,
          e.dailyUntil ? 0 : e.retryAfterSec,
        ])
        break
      }
      console.error(`[ingest] Tài liệu ${doc.id} lỗi`, e)
      const message = e instanceof Error ? e.message : "Không xử lý được tài liệu."
      await sql(
        "UPDATE documents SET status = 'failed', error = $2, lease_until = NULL, updated_at = now() WHERE id = $1",
        [doc.id, message.slice(0, 1000)],
      )
    }
  }

  const [{ n }] = await sql<{ n: number }>("SELECT count(*)::int AS n FROM documents WHERE status = 'processing'")
  // Đọc từ CSDL vì lượt chạy khác (ví dụ ngay lúc tải lên) có thể là nơi gặp giới hạn
  const daily = n && embeddingsEnabled() ? await geminiExhaustedUntil() : null
  if (daily) waitSeconds = Math.min(DAILY_RETRY_SECONDS, Math.ceil((daily.getTime() - Date.now()) / 1000) + 30)
  return { pending: n, waitSeconds, dailyUntil: daily?.toISOString() ?? null }
}
