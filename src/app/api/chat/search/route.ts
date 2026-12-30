import { stripCitations } from "@/lib/citations"
import { findAll, looseText, toNeedle } from "@/lib/find"
import type { SearchHit, Source } from "@/lib/types"
import { requireUser } from "@/server/auth"
import { sql } from "@/server/db"
import { HttpError, json, route } from "@/server/http"

const MAX_RESULTS = 20
const BEFORE = 40
const AFTER = 90

// Phần chữ người dùng nhìn thấy: bỏ số nguồn và ký hiệu định dạng của câu trả lời
const visibleText = (content: string, sources: Source[] | null) =>
  stripCitations(content, sources ?? [])
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/^\s*(?:#{1,6}\s|\|?[\s:|-]+\|?$)/gm, " ")
    .replace(/[*`|]/g, "")

/**
 * Tìm chữ trong các cuộc trò chuyện của chính người đang đăng nhập (?q=, ?except=<cuộc đang mở>).
 * Mỗi cuộc trò chuyện một kết quả: chỗ tìm thấy đầu tiên.
 */
export const GET = route(async (req) => {
  const user = await requireUser(req)
  const params = new URL(req.url).searchParams
  const q = (params.get("q") ?? "").trim()
  if (q.length < 2) return json([])
  if (q.length > 100) throw new HttpError(400, "Từ khóa quá dài.")
  const rows = await sql<{ conversation_id: number; title: string; content: string; sources: Source[] | null }>(
    `SELECT m.conversation_id, c.title, m.content, m.sources
     FROM messages m JOIN conversations c ON c.id = m.conversation_id
     WHERE c.user_id = $1 AND c.id <> $3 AND strpos(
       lower(translate(regexp_replace(regexp_replace(normalize(m.content, NFD), '[\\u0300-\\u036f*\`]', '', 'g'), '\\s+', ' ', 'g'), 'đĐ', 'dd')), $2) > 0
     ORDER BY c.updated_at DESC, c.id DESC, m.id LIMIT 500`,
    [user.id, looseText(q), Number(params.get("except")) || 0],
  )
  const needle = toNeedle(q)
  const hits = new Map<number, SearchHit>()
  for (const r of rows) {
    if (hits.size >= MAX_RESULTS) break
    if (hits.has(r.conversation_id)) continue
    const text = visibleText(r.content, r.sources).replace(/\s+/g, " ").trim()
    const [first] = findAll(text, needle)
    if (!first) continue
    const [from, to] = first
    const start = from > BEFORE ? text.indexOf(" ", from - BEFORE) + 1 : 0
    const begin = start > from ? from : start
    hits.set(r.conversation_id, {
      conversation_id: r.conversation_id,
      title: r.title,
      before: (begin > 0 ? "…" : "") + text.slice(begin, from),
      match: text.slice(from, to),
      after: text.slice(to, to + AFTER) + (text.length > to + AFTER ? "…" : ""),
    })
  }
  return json([...hits.values()])
})
