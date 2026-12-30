/** Tạo embedding bằng Gemini API (gói miễn phí của Google AI Studio). */
import { env } from "../env"
import { geminiDay, recordUsage } from "../usage"

export class EmbedRateLimited extends Error {
  constructor(
    public retryAfterSec: number,
    /** Hết lượt của cả NGÀY: thời điểm có lượt lại. Không có khi chỉ là giới hạn mỗi phút */
    public dailyUntil: Date | null = null,
  ) {
    super(
      dailyUntil
        ? `Gemini đã hết lượt trong ngày, dùng lại được từ ${dailyUntil.toISOString()}.`
        : `Gemini đang giới hạn tốc độ, thử lại sau ${retryAfterSec} giây.`,
    )
  }
}

const API = process.env.GEMINI_API_BASE || "https://generativelanguage.googleapis.com/v1beta"
// gemini-embedding-001 dùng trường taskType; các mô hình mới hơn ghi nhiệm vụ ngay trong văn bản
const usesTaskType = () => env.embedModel.includes("embedding-001")

function normalize(v: number[]): number[] {
  const norm = Math.hypot(...v) || 1
  return v.map((x) => x / norm)
}

interface EmbedItem {
  text: string
  kind: "document" | "query"
  title?: string
}

function toRequest(item: EmbedItem) {
  const base = { model: `models/${env.embedModel}`, outputDimensionality: env.embedDim }
  if (usesTaskType()) {
    return {
      ...base,
      content: { parts: [{ text: item.text }] },
      taskType: item.kind === "query" ? "RETRIEVAL_QUERY" : "RETRIEVAL_DOCUMENT",
      ...(item.kind === "document" && item.title ? { title: item.title } : {}),
    }
  }
  const text =
    item.kind === "query" ? `task: search result | query: ${item.text}` : `title: ${item.title || "none"} | text: ${item.text}`
  return { ...base, content: { parts: [{ text }] } }
}

function retryDelay(body: string, header: string | null): number {
  const fromHeader = Number(header)
  if (Number.isFinite(fromHeader) && fromHeader > 0) return Math.ceil(fromHeader)
  const m = /"retryDelay":\s*"(\d+(?:\.\d+)?)s"/.exec(body)
  return m ? Math.ceil(Number(m[1])) : 30
}

export async function embed(items: EmbedItem[]): Promise<number[][]> {
  if (!items.length) return []
  const res = await fetch(`${API}/models/${env.embedModel}:batchEmbedContents`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": env.geminiApiKey },
    body: JSON.stringify({ requests: items.map(toRequest) }),
  })
  if (res.status === 429) {
    const body = await res.text()
    // Google ghi loại hạn mức trong quotaId, ví dụ "EmbedContentRequestsPerDayPerProjectPerModel-FreeTier"
    if (/per\s?day/i.test(body)) {
      const { reset } = geminiDay()
      await recordUsage({ model: env.embedModel, promptTokens: 0, completionTokens: 0, requests: 0, exhaustedUntil: reset })
      throw new EmbedRateLimited(Math.ceil((reset.getTime() - Date.now()) / 1000), reset)
    }
    throw new EmbedRateLimited(retryDelay(body, res.headers.get("retry-after")))
  }
  if (!res.ok) {
    const body = await res.text()
    console.error("[gemini] Lỗi embedding", res.status, body.slice(0, 1000))
    throw new Error(explainGeminiError(res.status, body))
  }
  await recordUsage({ model: env.embedModel, promptTokens: 0, completionTokens: 0, requests: items.length })
  const data = (await res.json()) as { embeddings?: { values: number[] }[] }
  if (!data.embeddings || data.embeddings.length !== items.length) throw new Error("Gemini trả về embedding không đầy đủ.")
  return data.embeddings.map((e) => normalize(e.values))
}

export async function embedQuery(question: string): Promise<number[]> {
  const [v] = await embed([{ text: question, kind: "query" }])
  return v
}

/** Dịch lỗi của Gemini API thành hướng dẫn xử lý bằng tiếng Việt (kèm thông điệp gốc để tra cứu). */
export function explainGeminiError(status: number, body: string): string {
  let message = ""
  let reason = ""
  try {
    const err = (JSON.parse(body) as { error?: { message?: string; status?: string; details?: { reason?: string }[] } }).error
    message = err?.message ?? ""
    reason = err?.details?.find((d) => d.reason)?.reason ?? err?.status ?? ""
  } catch {
    message = body.slice(0, 200)
  }
  const text = `${reason} ${message}`
  let hint: string
  if (/CONSUMER_SUSPENDED|has been suspended/i.test(text)) {
    hint =
      "Dự án Google Cloud chứa khóa GEMINI_API_KEY đã bị Google tạm ngưng. Hãy tạo khóa trong một dự án mới tại aistudio.google.com/apikey (hoặc bằng tài khoản Google khác), rồi bấm “Xử lý lại” các tài liệu bị lỗi."
  } else if (/leaked/i.test(text)) {
    hint = "Khóa GEMINI_API_KEY đã bị Google khóa vì bị lộ công khai. Hãy tạo khóa mới tại aistudio.google.com/apikey."
  } else if (/SERVICE_DISABLED|has not been used|is disabled/i.test(text)) {
    hint =
      "Dự án Google Cloud chứa khóa chưa bật Generative Language API. Bật API này trong Google Cloud Console, hoặc tạo khóa mới tại aistudio.google.com/apikey."
  } else if (/HTTP_REFERRER_BLOCKED|IP_ADDRESS_BLOCKED|ANDROID_APP_BLOCKED|IOS_APP_BLOCKED|referer|referrer/i.test(text)) {
    hint =
      "Khóa đang giới hạn theo website/IP nên máy chủ Vercel bị chặn. Trong Google Cloud Console → Credentials, đặt Application restrictions = None cho khóa này."
  } else if (/API_KEY_SERVICE_BLOCKED|are blocked/i.test(text)) {
    hint =
      "Khóa đang giới hạn API được phép gọi. Trong Google Cloud Console → Credentials, thêm Generative Language API vào API restrictions (hoặc chọn Don't restrict key)."
  } else if (/API_KEY_INVALID|API key not valid|unregistered callers/i.test(text) || status === 401) {
    hint = "Khóa GEMINI_API_KEY không đúng hoặc chưa được đặt. Kiểm tra lại biến môi trường rồi deploy lại."
  } else if (/location is not supported/i.test(text)) {
    hint = "Gemini API chưa hỗ trợ khu vực của máy chủ. Đổi Function Region của dự án Vercel sang Singapore hoặc Mỹ."
  } else if (/not found|is not supported for/i.test(text) || status === 404) {
    hint = `Không dùng được mô hình ${env.embedModel}. Thử đặt GEMINI_EMBED_MODEL=gemini-embedding-001.`
  } else if (status === 403) {
    hint = "Google từ chối quyền truy cập của khóa GEMINI_API_KEY. Hãy tạo khóa mới tại aistudio.google.com/apikey."
  } else {
    hint = `Gemini trả lỗi ${status} khi tạo embedding.`
  }
  return message ? `${hint} (Chi tiết từ Google: ${message.slice(0, 200)})` : hint
}

/** Gọi thử Gemini với một câu ngắn để kiểm tra khóa. Trả về null khi ổn. */
export async function checkGemini(): Promise<string | null> {
  try {
    await embedQuery("kiểm tra")
    return null
  } catch (e) {
    if (e instanceof EmbedRateLimited) return null // khóa đúng, chỉ đang hết lượt (thẻ hạn mức sẽ báo)
    return (e as Error).message
  }
}
