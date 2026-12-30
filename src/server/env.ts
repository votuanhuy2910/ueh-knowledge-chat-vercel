/** Cấu hình đọc từ biến môi trường (Vercel → Settings → Environment Variables, hoặc .env.local khi chạy máy). */

function num(name: string, fallback: number): number {
  const v = Number(process.env[name])
  return Number.isFinite(v) && process.env[name] !== "" ? v : fallback
}

// Bỏ khoảng trắng/dấu ngoặc thừa thường dính vào khi dán khóa vào Vercel
const cleanKey = (v: string | undefined) => (v ?? "").trim().replace(/^["']|["']$/g, "")

const isVercel = !!process.env.VERCEL
const isProd = process.env.NODE_ENV === "production"

export const env = {
  isVercel,
  isProd,

  // Cơ sở dữ liệu: Neon/Postgres khi có DATABASE_URL, ngược lại dùng PGlite (Postgres chạy trong Node) ở .data/pglite
  databaseUrl: process.env.DATABASE_URL || process.env.POSTGRES_URL || "",

  // Đăng nhập
  jwtSecret: process.env.JWT_SECRET || "",
  jwtExpireHours: num("JWT_EXPIRE_HOURS", 12),
  adminEmail: (process.env.ADMIN_EMAIL || "admin@ueh.edu.vn").toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD || (isProd ? "" : "Admin@123"),
  // Khóa chung với máy chủ UEH Admin Hub, để quản trị viên có tài khoản riêng của website sửa được người dùng của Hub
  hubAdminKey: cleanKey(process.env.HUB_ADMIN_KEY),
  adminName: process.env.ADMIN_NAME || "Quản trị viên",

  // Groq (sinh câu trả lời)
  groqApiKey: cleanKey(process.env.GROQ_API_KEY),
  groqBaseUrl: process.env.GROQ_BASE_URL || undefined,
  groqModel: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
  // Khi mô hình chính hết hạn mức (lỗi 429), thử lại bằng mô hình này (hạn mức tính riêng)
  groqFallbackModel: process.env.GROQ_FALLBACK_MODEL ?? "openai/gpt-oss-20b",
  // Đặt tên cuộc trò chuyện. Mô hình riêng để không tốn lượt gọi của mô hình trả lời; để trống để tắt
  groqTitleModel: process.env.GROQ_TITLE_MODEL ?? "qwen/qwen3.8-27b",
  groqMaxTokens: num("GROQ_MAX_TOKENS", 1500),
  // Hạn mức token mỗi ngày của TỪNG mô hình (Groq không trả số này qua API); chỉ để hiển thị ở trang quản trị
  groqTokensPerDay: num("GROQ_TOKENS_PER_DAY", 200_000),
  historyTurns: num("HISTORY_TURNS", 3),

  // Gemini (embedding cho tìm kiếm theo nghĩa). Không có khóa thì chỉ tìm theo từ khóa.
  geminiApiKey: cleanKey(process.env.GEMINI_API_KEY),
  embedModel: process.env.GEMINI_EMBED_MODEL || "gemini-embedding-2",
  embedDim: num("EMBED_DIM", 768),
  embedBatch: num("EMBED_BATCH", 20),
  // Hạn mức lượt gọi mỗi ngày của Gemini (không có API trả số này); chỉ để hiển thị ở trang quản trị
  geminiRequestsPerDay: num("GEMINI_REQUESTS_PER_DAY", 1000),

  // Tìm kiếm
  chunkSize: num("CHUNK_SIZE", 1200),
  chunkOverlap: num("CHUNK_OVERLAP", 200),
  candidateK: num("CANDIDATE_K", 30),
  finalK: num("FINAL_K", 6),
  // Đo với gemini-embedding-2: câu hỏi liên quan ≥ 0,75; câu không liên quan ≤ 0,70
  minVectorSim: num("MIN_VECTOR_SIM", 0.72),

  // Tệp
  blobToken: process.env.BLOB_READ_WRITE_TOKEN || "",
  maxUploadMb: num("MAX_UPLOAD_MB", 50),
  // "Thêm từ link" chỉ nhận các tên miền này và tên miền con của chúng, cách nhau bằng dấu phẩy
  linkDomains: (process.env.LINK_DOMAINS || "ueh.edu.vn")
    .split(",")
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean),
}

export const ALLOWED_EXTENSIONS = [".pdf", ".docx", ".pptx", ".txt", ".md"] as const

export function embeddingsEnabled() {
  return !!env.geminiApiKey
}
