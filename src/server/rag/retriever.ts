/**
 * Tìm kiếm lai: vector (Gemini embedding + pgvector) + từ khóa (full-text search của Postgres),
 * gộp hai danh sách bằng Reciprocal Rank Fusion.
 */
import { sql, toVector } from "../db"
import { embeddingsEnabled, env } from "../env"
import { embedQuery } from "./embed"

// Hư từ tiếng Việt rất phổ biến, bỏ đi để tìm theo từ khóa chính xác hơn
const STOP = new Set(
  (
    "và của là có được cho các những một trong với không thì này đó khi để về như từ theo tại do bị " +
    "nào gì sao bao nhiêu ai đâu ra vào lên cũng đã đang sẽ rất hay hoặc nếu thế tôi bạn em anh chị " +
    "làm việc nhé ạ à ơi vậy"
  ).split(" "),
)

export function tokenize(text: string): string[] {
  return (text.normalize("NFC").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((t) => !STOP.has(t))
}

export interface Retrieved {
  chunk_id: number
  document_id: number
  title: string
  filename: string
  heading: string | null
  content: string
  page_start: number | null
  page_end: number | null
}

const READY = "d.status = 'ready'"

/**
 * Tiếng Việt viết theo âm tiết, nên một âm tiết lẻ ("nội", "giá") trùng rất dễ mà không cùng nghĩa.
 * Vì vậy ưu tiên khớp cặp âm tiết liền nhau ("hà <-> nội", "học <-> phí"); chỉ khi câu hỏi
 * không có cặp nào (chỉ một từ khóa) mới tìm theo âm tiết lẻ.
 */
function keywordQuery(question: string): string | null {
  const words = question.normalize("NFC").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []
  const pairs = new Set<string>()
  const singles = new Set<string>()
  words.forEach((w, i) => {
    if (STOP.has(w)) return
    singles.add(w)
    const next = words[i + 1]
    if (next && !STOP.has(next)) pairs.add(`${w} <-> ${next}`)
  })
  if (pairs.size) return [...pairs].slice(0, 16).join(" | ")
  return singles.size ? [...singles].slice(0, 4).join(" | ") : null
}

async function keywordSearch(question: string): Promise<number[]> {
  const query = keywordQuery(question)
  if (!query) return []
  const rows = await sql<{ id: number }>(
    `SELECT c.id FROM chunks c JOIN documents d ON d.id = c.document_id,
            to_tsquery('simple', $1) q
     WHERE ${READY} AND c.tsv @@ q
     ORDER BY ts_rank_cd(c.tsv, q) DESC, c.id
     LIMIT $2`,
    [query, env.candidateK],
  )
  return rows.map((r) => r.id)
}

async function vectorSearch(question: string): Promise<number[]> {
  const v = toVector(await embedQuery(question))
  const rows = await sql<{ id: number; sim: number }>(
    `SELECT c.id, 1 - (c.embedding <=> $1::vector) AS sim
     FROM chunks c JOIN documents d ON d.id = c.document_id
     WHERE ${READY} AND c.embedding IS NOT NULL
     ORDER BY c.embedding <=> $1::vector
     LIMIT $2`,
    [v, env.candidateK],
  )
  return rows.filter((r) => Number(r.sim) >= env.minVectorSim).map((r) => r.id)
}

function rrf(lists: number[][], k = 60): number[] {
  const score = new Map<number, number>()
  for (const list of lists) list.forEach((id, rank) => score.set(id, (score.get(id) ?? 0) + 1 / (k + rank + 1)))
  return [...score.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id)
}

export async function retrieve(question: string): Promise<Retrieved[]> {
  const [keyword, vector] = await Promise.all([
    keywordSearch(question),
    embeddingsEnabled()
      ? vectorSearch(question).catch((e) => {
          // Gemini lỗi/hết hạn mức: vẫn trả lời được nhờ tìm theo từ khóa
          console.warn("[retrieve] Bỏ qua tìm theo nghĩa:", (e as Error).message)
          return [] as number[]
        })
      : Promise.resolve([] as number[]),
  ])
  const ids = rrf([vector, keyword]).slice(0, env.finalK)
  if (!ids.length) return []
  const rows = await sql<Retrieved>(
    `SELECT c.id AS chunk_id, c.document_id, d.title, d.filename, c.heading, c.content, c.page_start, c.page_end
     FROM chunks c JOIN documents d ON d.id = c.document_id
     WHERE c.id = ANY($1::int[])`,
    [ids],
  )
  const byId = new Map(rows.map((r) => [r.chunk_id, r]))
  return ids.map((id) => byId.get(id)).filter((r): r is Retrieved => !!r)
}
