import { requireUser } from "@/server/auth"
import { ownConversation } from "@/server/chat"
import { sql } from "@/server/db"
import { HttpError, intParam, json, readJson, route, str } from "@/server/http"
import { GenerationError, isNoAnswer, NO_ANSWER, streamAnswer, type History } from "@/server/rag/generator"
import { fallbackTitle, generateTitle } from "@/server/rag/title"
import { retrieve, tokenize, type Retrieved } from "@/server/rag/retriever"

export const maxDuration = 60

type StoredSource = { document_id: number }
type Ctx = { params: Promise<{ id: string }> }

export const GET = route<Ctx>(async (req, { params }) => {
  const user = await requireUser(req)
  const id = intParam((await params).id)
  await ownConversation(id, user.id)
  const messages = await sql<{ sources: StoredSource[] | null }>(
    "SELECT id, role, content, sources, no_answer, created_at FROM messages WHERE conversation_id = $1 ORDER BY id",
    [id],
  )
  // Lấy tên tệp hiện tại từ kho: tin nhắn cũ chưa lưu tên tệp, và tài liệu có thể đã bị xóa
  const ids = [...new Set(messages.flatMap((m) => m.sources?.map((s) => s.document_id) ?? []))]
  const docs = ids.length
    ? await sql<{ id: number; filename: string }>("SELECT id, filename FROM documents WHERE id = ANY($1::int[])", [ids])
    : []
  const filenames = new Map(docs.map((d) => [d.id, d.filename]))
  return json(
    messages.map((m) => ({
      ...m,
      sources: m.sources?.map((s) => ({ ...s, filename: filenames.get(s.document_id) ?? null })) ?? null,
    })),
  )
})

// Mở đầu thường gặp của câu hỏi nối tiếp: "còn…", "vậy…", "thế còn…", "nếu…", "trường hợp…", "ngoài ra…"
const FOLLOW_UP = /^\s*(còn|vậy|thế|nếu|trường hợp|ngoài ra)(?=[\s,?]|$)/iu

const sse = (event: string, data: unknown) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`

const toSources = (chunks: Retrieved[]) =>
  chunks.map((c, i) => ({
    n: i + 1,
    chunk_id: c.chunk_id,
    document_id: c.document_id,
    title: c.title,
    filename: c.filename,
    heading: c.heading,
    page_start: c.page_start,
    page_end: c.page_end,
  }))

export const POST = route<Ctx>(async (req, { params }) => {
  const user = await requireUser(req)
  const convId = intParam((await params).id)
  await ownConversation(convId, user.id)
  const question = str(await readJson(req), "question", { min: 1, max: 4000, label: "Câu hỏi" })!.trim()
  if (!question) throw new HttpError(400, "Câu hỏi không được để trống.")

  const past = await sql<{ role: "user" | "assistant"; content: string }>(
    "SELECT role, content FROM messages WHERE conversation_id = $1 ORDER BY id DESC LIMIT 12",
    [convId],
  )
  const history: History = past.reverse()
  const [userMsg] = await sql<{ id: number }>(
    "INSERT INTO messages (conversation_id, role, content) VALUES ($1, 'user', $2) RETURNING id",
    [convId, question],
  )
  // Câu hỏi đầu tiên: đặt tên tạm ngay, rồi nhờ AI đặt tên ngắn gọn song song với lúc trả lời
  const isFirst = history.length === 0
  const tempTitle = fallbackTitle(question)
  await sql(
    `UPDATE conversations SET updated_at = now(),
       title = CASE WHEN $3 THEN $2 ELSE title END
     WHERE id = $1`,
    [convId, tempTitle, isFirst],
  )
  const titlePromise = isFirst ? generateTitle(question) : Promise.resolve(null)

  // Câu hỏi nối tiếp ("còn sinh viên năm nhất thì sao?") có thể không tự tìm ra tài liệu: khi đó mới ghép
  // với câu hỏi trước. Không ghép ngay từ đầu, kẻo câu hỏi sang chủ đề mới bị kéo về tài liệu cũ.
  const prevQuestion = [...history].reverse().find((m) => m.role === "user")?.content
  const followUp = !!prevQuestion && (tokenize(question).length <= 5 || FOLLOW_UP.test(question.normalize("NFC")))
  const findChunks = async () => {
    const own = await retrieve(question)
    return own.length || !followUp ? own : retrieve(`${prevQuestion}\n${question}`)
  }

  const encoder = new TextEncoder()
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: string, data: unknown) => controller.enqueue(encoder.encode(sse(event, data)))
      let answer = ""
      let sources: ReturnType<typeof toSources> = []
      let noAnswer = false
      try {
        const chunks = await findChunks()
        sources = toSources(chunks)
        send("sources", sources)
        if (!chunks.length) {
          noAnswer = true
          answer = `${NO_ANSWER} Bạn có thể thử diễn đạt lại câu hỏi hoặc liên hệ đơn vị phụ trách.`
          send("delta", { text: answer })
        } else {
          for await (const text of streamAnswer(history, question, chunks)) {
            answer += text
            send("delta", { text })
          }
          noAnswer = isNoAnswer(answer)
        }
      } catch (e) {
        if (!(e instanceof GenerationError)) console.error("[chat] Lỗi khi trả lời", e)
        send("error", {
          message: e instanceof GenerationError ? e.message : "Đã có lỗi xảy ra khi tạo câu trả lời. Vui lòng thử lại.",
        })
      }
      try {
        answer = answer.trim()
        if (answer) {
          const [msg] = await sql<{ id: number }>(
            `INSERT INTO messages (conversation_id, role, content, sources, no_answer)
             VALUES ($1, 'assistant', $2, $3::jsonb, $4) RETURNING id`,
            [convId, answer, JSON.stringify(noAnswer ? [] : sources), noAnswer],
          )
          await sql("UPDATE conversations SET updated_at = now() WHERE id = $1", [convId])
          send("done", { message_id: msg.id, user_message_id: userMsg.id, no_answer: noAnswer })
        }
      } catch (e) {
        console.error("[chat] Không lưu được câu trả lời", e)
      }
      try {
        const title = await titlePromise
        // Chỉ thay tên tạm: người dùng có thể đã tự đổi tên trong lúc chờ
        if (title) await sql("UPDATE conversations SET title = $2 WHERE id = $1 AND title = $3", [convId, title, tempTitle])
      } catch (e) {
        console.error("[chat] Không lưu được tên cuộc trò chuyện", e)
      }
      controller.close()
    },
  })

  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no" },
  })
})
