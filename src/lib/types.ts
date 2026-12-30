export type Role = "admin" | "user"

export interface User {
  id: number
  email: string
  full_name: string
  role: Role
  is_active: boolean
  created_at: string
  /** Tài khoản của UEH Admin Hub: tên và mật khẩu sửa ở đây sẽ lưu về Hub, vai trò chỉ đổi được ở Hub */
  from_hub: boolean
  /** Chủ Hub: Quản trị cấp cao duy nhất, quản lý được cả tài khoản quản trị */
  is_owner: boolean
}

export type DocStatus = "processing" | "ready" | "failed"

export interface DocumentItem {
  id: number
  title: string
  filename: string
  size_bytes: number
  category: string | null
  status: DocStatus
  error: string | null
  page_count: number | null
  chunk_count: number
  /** Địa chỉ trang web nếu thêm từ link; null nếu là tệp tải lên */
  source_url: string | null
  /** null là để ở ngoài thư mục */
  folder_id: number | null
  created_at: string
  updated_at: string
}

export interface FolderItem {
  id: number
  name: string
  created_at: string
}

export interface ChunkItem {
  id: number
  chunk_index: number
  heading: string | null
  content: string
  page_start: number | null
  page_end: number | null
}

export interface Source {
  n: number
  chunk_id: number
  document_id: number
  title: string
  /** Tên tệp gốc kèm đuôi; null khi tài liệu đã bị xóa */
  filename: string | null
  heading: string | null
  page_start: number | null
  page_end: number | null
}

/** Đoạn của tài liệu mà câu trả lời đã trích dẫn */
export type Excerpt = Omit<ChunkItem, "chunk_index">

export interface Conversation {
  id: number
  title: string
  created_at: string
  updated_at: string
}

/** Một cuộc trò chuyện có từ khóa đang tìm, kèm đoạn chữ quanh chỗ tìm thấy */
export interface SearchHit {
  conversation_id: number
  title: string
  before: string
  match: string
  after: string
}

export interface ChatMessage {
  id: number | string
  role: "user" | "assistant"
  content: string
  sources: Source[] | null
  no_answer: boolean
  created_at: string
  // chỉ có ở phía giao diện
  pending?: boolean
  error?: string
}

export interface ModelQuota {
  model: string
  role: "primary" | "fallback" | "title"
  tokens: { limit: number; used: number; remaining: number }
  requests: { limit: number; remaining: number } | null
  tokens_per_minute: number | null
  answers_left: number | null
  exhausted_until: string | null
  last_used_at: string | null
}

export interface EmbeddingQuota {
  model: string
  limit: number
  used: number
  remaining: number
  reset_at: string
  exhausted_until: string | null
  last_used_at: string | null
}

export interface AiUsage {
  /** null khi chưa có khóa Gemini */
  embedding: EmbeddingQuota | null
  avg_tokens_per_answer: number | null
  models: ModelQuota[]
}

export interface Stats {
  documents: { total: number; ready: number; processing: number; failed: number }
  chunks: number
  users: number
  conversations: number
  questions: number
  unanswered: number
  questions_per_day: { date: string; count: number }[]
  recent_unanswered: { question: string; created_at: string }[]
}
