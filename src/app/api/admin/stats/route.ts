import { isOwner, requireAdmin } from "@/server/auth"
import { sql } from "@/server/db"
import { json, route } from "@/server/http"

const VN_OFFSET_MS = 7 * 3600_000
const vnDate = (d: Date) => new Date(d.getTime() + VN_OFFSET_MS).toISOString().slice(0, 10)

export const GET = route(async (req) => {
  const admin = await requireAdmin(req)
  const days = Math.max(1, Math.min(Number(new URL(req.url).searchParams.get("days")) || 14, 90))

  const [docs, [counts], perDayRows, unansweredRows] = await Promise.all([
    sql<{ status: string; n: number }>("SELECT status, count(*)::int AS n FROM documents GROUP BY status"),
    sql<{ chunks: number; users: number; conversations: number; questions: number; unanswered: number }>(
      `SELECT (SELECT count(*)::int FROM chunks) AS chunks,
              (SELECT count(*)::int FROM users WHERE $1 OR hub_id IS DISTINCT FROM 'owner') AS users,
              (SELECT count(*)::int FROM conversations) AS conversations,
              (SELECT count(*)::int FROM messages WHERE role = 'user') AS questions,
              (SELECT count(*)::int FROM messages WHERE role = 'assistant' AND no_answer) AS unanswered`,
      [isOwner(admin)],
    ),
    sql<{ created_at: Date }>(
      "SELECT created_at FROM messages WHERE role = 'user' AND created_at >= now() - make_interval(days => $1)",
      [days + 1],
    ),
    // Câu hỏi gần đây hệ thống không trả lời được: gợi ý tài liệu cần bổ sung
    sql<{ question: string; created_at: Date }>(
      `SELECT (SELECT u.content FROM messages u
               WHERE u.conversation_id = a.conversation_id AND u.role = 'user' AND u.id < a.id
               ORDER BY u.id DESC LIMIT 1) AS question, a.created_at
       FROM messages a WHERE a.role = 'assistant' AND a.no_answer ORDER BY a.id DESC LIMIT 10`,
    ),
  ])

  const byStatus = Object.fromEntries(docs.map((d) => [d.status, d.n]))
  const perDay = new Map<string, number>()
  for (const r of perDayRows) perDay.set(vnDate(new Date(r.created_at)), (perDay.get(vnDate(new Date(r.created_at))) ?? 0) + 1)
  const today = new Date(Date.now() + VN_OFFSET_MS)
  const series = Array.from({ length: days }, (_, i) => {
    const d = new Date(today.getTime() - (days - 1 - i) * 86400_000).toISOString().slice(0, 10)
    return { date: d, count: perDay.get(d) ?? 0 }
  })

  return json({
    documents: {
      total: docs.reduce((s, d) => s + d.n, 0),
      ready: byStatus.ready ?? 0,
      processing: byStatus.processing ?? 0,
      failed: byStatus.failed ?? 0,
    },
    ...counts,
    questions_per_day: series,
    recent_unanswered: unansweredRows.filter((r) => r.question),
  })
})
