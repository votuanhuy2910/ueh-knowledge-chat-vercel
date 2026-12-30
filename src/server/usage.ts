/**
 * Theo dõi hạn mức miễn phí của Groq.
 * Groq chỉ báo số LƯỢT còn lại trong ngày (header x-ratelimit-*-requests) và giới hạn token mỗi PHÚT;
 * số token còn lại trong NGÀY không có API nào trả về, nên phải tự cộng token của từng câu trả lời.
 */
import { sql } from "./db"
import { env } from "./env"

export interface UsageRecord {
  model: string
  promptTokens: number
  completionTokens: number
  /** Header của Groq; không có khi lỗi kết nối */
  headers?: Headers
  /** Groq báo đã hết hạn mức theo ngày: thời điểm thử lại được */
  exhaustedUntil?: Date
}

/** "14m24s", "764ms", "1h2m3.5s" → mili giây */
export function parseDuration(v: string | null | undefined): number | null {
  if (!v) return null
  const unit = { h: 3600_000, m: 60_000, s: 1000, ms: 1 } as const
  let total = 0
  let found = false
  for (const [, n, u] of v.matchAll(/([\d.]+)(ms|h|m|s)/g)) {
    total += Number(n) * unit[u as keyof typeof unit]
    found = true
  }
  return found ? total : null
}

const headerInt = (h: Headers | undefined, name: string) => {
  const v = h?.get(name)
  return v && Number.isFinite(Number(v)) ? Math.round(Number(v)) : null
}

/** Ghi lại một lần gọi. Không bao giờ ném lỗi: ghi thống kê hỏng thì câu trả lời vẫn phải tới người dùng. */
export async function recordUsage(r: UsageRecord): Promise<void> {
  try {
    const reset = parseDuration(r.headers?.get("x-ratelimit-reset-requests"))
    await sql(
      `INSERT INTO ai_usage (model, prompt_tokens, completion_tokens, limit_requests, remaining_requests,
                             requests_reset_at, limit_tokens_minute, exhausted_until)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        r.model,
        r.promptTokens,
        r.completionTokens,
        headerInt(r.headers, "x-ratelimit-limit-requests"),
        headerInt(r.headers, "x-ratelimit-remaining-requests"),
        reset === null ? null : new Date(Date.now() + reset).toISOString(),
        headerInt(r.headers, "x-ratelimit-limit-tokens"),
        r.exhaustedUntil?.toISOString() ?? null,
      ],
    )
  } catch (e) {
    console.error("[usage] Không ghi được lượng token đã dùng", e)
  }
}

export async function usageSummary() {
  const answerModels = [env.groqModel, env.groqFallbackModel].filter((m, i, a) => m && a.indexOf(m) === i)
  const models = [...answerModels, env.groqTitleModel].filter((m, i, a) => m && a.indexOf(m) === i)
  const [totals, snapshots, exhausted] = await Promise.all([
    sql<{ model: string; used: number; answers: number }>(
      `SELECT model, sum(prompt_tokens + completion_tokens)::float8 AS used,
              (count(*) FILTER (WHERE prompt_tokens + completion_tokens > 0))::int AS answers
       FROM ai_usage WHERE created_at > now() - interval '24 hours' GROUP BY model`,
    ),
    sql<{
      model: string
      limit_requests: number
      remaining_requests: number
      requests_reset_at: Date | null
      limit_tokens_minute: number | null
      created_at: Date
    }>(
      `SELECT DISTINCT ON (model) model, limit_requests, remaining_requests, requests_reset_at, limit_tokens_minute, created_at
       FROM ai_usage WHERE limit_requests IS NOT NULL AND remaining_requests IS NOT NULL ORDER BY model, id DESC`,
    ),
    sql<{ model: string; until: Date }>(
      "SELECT model, max(exhausted_until) AS until FROM ai_usage WHERE exhausted_until > now() GROUP BY model",
    ),
  ])

  // Trung bình token mỗi câu (gộp các mô hình) để ước tính còn trả lời được bao nhiêu câu
  const answerTotals = totals.filter((t) => answerModels.includes(t.model))
  const answers = answerTotals.reduce((s, t) => s + t.answers, 0)
  const avg = answers ? answerTotals.reduce((s, t) => s + t.used, 0) / answers : null

  return {
    avg_tokens_per_answer: avg === null ? null : Math.round(avg),
    models: models.map((model, i) => {
      const total = totals.find((t) => t.model === model)
      const snap = snapshots.find((s) => s.model === model)
      const until = exhausted.find((e) => e.model === model)?.until ?? null
      const limit = env.groqTokensPerDay
      const used = total?.used ?? 0
      const remaining = until ? 0 : Math.max(0, limit - used)
      // Qua thời điểm hồi đầy thì số lượt trong lần gọi gần nhất không còn đúng nữa
      const refilled = !!snap?.requests_reset_at && new Date(snap.requests_reset_at).getTime() <= Date.now()
      const requests = snap
        ? { limit: snap.limit_requests, remaining: refilled ? snap.limit_requests : snap.remaining_requests }
        : null
      const byTokens = avg === null || !answerModels.includes(model) ? null : Math.floor(remaining / avg)
      return {
        model,
        role: !answerModels.includes(model) ? ("title" as const) : i === 0 ? ("primary" as const) : ("fallback" as const),
        tokens: { limit, used, remaining },
        requests,
        tokens_per_minute: snap?.limit_tokens_minute ?? null,
        answers_left: byTokens === null ? null : Math.min(byTokens, requests?.remaining ?? byTokens),
        exhausted_until: until,
        last_used_at: snap?.created_at ?? null,
      }
    }),
  }
}
