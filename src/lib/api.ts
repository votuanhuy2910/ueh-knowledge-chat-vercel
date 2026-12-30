import type { Source } from "./types"

// Giao diện và API chạy chung một tên miền (Next.js Route Handlers) nên mặc định gọi đường dẫn tương đối
export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/$/, "")
const TOKEN_KEY = "ueh_kc_token"

export function getToken(): string | null {
  if (typeof window === "undefined") return null
  return window.localStorage.getItem(TOKEN_KEY)
}

export function setToken(token: string) {
  window.localStorage.setItem(TOKEN_KEY, token)
}

export function clearToken() {
  window.localStorage.removeItem(TOKEN_KEY)
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message)
  }
}

export function authHeaders(): Record<string, string> {
  const token = getToken()
  return token ? { Authorization: `Bearer ${token}` } : {}
}

async function errorFrom(res: Response): Promise<ApiError> {
  let message = "Đã có lỗi xảy ra. Vui lòng thử lại."
  try {
    const body = await res.json()
    if (typeof body?.detail === "string") message = body.detail
    else if (Array.isArray(body?.detail)) message = "Dữ liệu nhập chưa hợp lệ. Vui lòng kiểm tra lại."
  } catch {
    /* không có nội dung JSON */
  }
  if (res.status === 401) {
    clearToken()
    window.dispatchEvent(new Event("auth:expired"))
  }
  return new ApiError(message, res.status)
}

type ApiInit = Omit<RequestInit, "body"> & { json?: unknown; body?: BodyInit }

export async function api<T = unknown>(path: string, init: ApiInit = {}): Promise<T> {
  const { json, headers, ...rest } = init
  let res: Response
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...rest,
      headers: {
        ...(json !== undefined ? { "Content-Type": "application/json" } : {}),
        ...authHeaders(),
        ...headers,
      },
      body: json !== undefined ? JSON.stringify(json) : rest.body,
    })
  } catch {
    throw new ApiError("Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.", 0)
  }
  if (!res.ok) throw await errorFrom(res)
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}

/** Tải tệp lên có báo tiến độ (fetch chưa hỗ trợ tiến độ upload). */
export function uploadWithProgress<T>(path: string, form: FormData, onProgress: (pct: number) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open("POST", `${API_URL}${path}`)
    const token = getToken()
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`)
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100))
    }
    xhr.onload = () => {
      let body: { detail?: unknown } | null = null
      try {
        body = JSON.parse(xhr.responseText)
      } catch {
        /* bỏ qua */
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(body as T)
      else {
        if (xhr.status === 401) {
          clearToken()
          window.dispatchEvent(new Event("auth:expired"))
        }
        const msg = typeof body?.detail === "string" ? body.detail : "Tải tệp lên thất bại."
        reject(new ApiError(msg, xhr.status))
      }
    }
    xhr.onerror = () => reject(new ApiError("Không kết nối được máy chủ.", 0))
    xhr.send(form)
  })
}

/** Tệp gốc của tài liệu (máy chủ chỉ trả cho quản trị viên). */
async function fetchDocument(documentId: number, signal?: AbortSignal): Promise<Response> {
  let res: Response
  try {
    res = await fetch(`${API_URL}/api/documents/${documentId}/file`, { headers: authHeaders(), signal })
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e
    throw new ApiError("Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.", 0)
  }
  if (!res.ok) throw await errorFrom(res)
  return res
}

export const documentBlob = async (documentId: number, signal?: AbortSignal) => (await fetchDocument(documentId, signal)).blob()

export async function downloadDocument(documentId: number, filename: string) {
  const res = await fetchDocument(documentId)
  // Lấy tên tệp gốc (kèm đuôi) từ header nếu có
  const cd = res.headers.get("Content-Disposition") ?? ""
  const star = /filename\*=UTF-8''([^;]+)/i.exec(cd)
  const plain = /filename="?([^";]+)"?/i.exec(cd)
  const name = star ? decodeURIComponent(star[1]) : plain ? plain[1] : filename
  const url = URL.createObjectURL(await res.blob())
  const a = document.createElement("a")
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export interface AskHandlers {
  onSources: (sources: Source[]) => void
  onDelta: (text: string) => void
  onDone: (info: { message_id: number; user_message_id: number; no_answer: boolean }) => void
  onError: (message: string) => void
}

/** Gửi câu hỏi và đọc câu trả lời dạng Server-Sent Events. */
export async function askStream(conversationId: number, question: string, h: AskHandlers, signal?: AbortSignal) {
  let res: Response
  try {
    res = await fetch(`${API_URL}/api/chat/conversations/${conversationId}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders() },
      body: JSON.stringify({ question }),
      signal,
    })
  } catch (e) {
    if ((e as Error).name === "AbortError") return
    h.onError("Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.")
    return
  }
  if (!res.ok || !res.body) {
    h.onError((await errorFrom(res)).message)
    return
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ""
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let idx: number
      while ((idx = buffer.indexOf("\n\n")) !== -1) {
        const raw = buffer.slice(0, idx)
        buffer = buffer.slice(idx + 2)
        let event = "message"
        let data = ""
        for (const line of raw.split("\n")) {
          if (line.startsWith("event:")) event = line.slice(6).trim()
          else if (line.startsWith("data:")) data += line.slice(5).trim()
        }
        if (!data) continue
        const payload = JSON.parse(data)
        if (event === "sources") h.onSources(payload)
        else if (event === "delta") h.onDelta(payload.text)
        else if (event === "done") h.onDone(payload)
        else if (event === "error") h.onError(payload.message)
      }
    }
  } catch (e) {
    if ((e as Error).name !== "AbortError") h.onError("Kết nối bị gián đoạn khi đang nhận câu trả lời.")
  }
}
