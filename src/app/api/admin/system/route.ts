import { requireAdmin } from "@/server/auth"
import { embeddingsEnabled, env } from "@/server/env"
import { json, route } from "@/server/http"
import { checkGemini } from "@/server/rag/embed"
import { checkGroq } from "@/server/rag/generator"
import { storageMode } from "@/server/storage"

/** Tình trạng cấu hình (không lộ khóa) để trang quản trị nhắc khi còn thiếu. */
export const GET = route(async (req) => {
  await requireAdmin(req)
  let storage: "blob" | "local" | "missing"
  try {
    storage = storageMode()
  } catch {
    storage = "missing"
  }
  // ?check=1: gọi thử từng dịch vụ để phát hiện khóa sai/bị chặn ngay trên trang Tổng quan
  const check = new URL(req.url).searchParams.get("check") === "1"
  const [llmError, embedError] = check
    ? await Promise.all([env.groqApiKey ? checkGroq() : null, embeddingsEnabled() ? checkGemini() : null])
    : [null, null]
  return json({
    llm: { configured: !!env.groqApiKey, model: env.groqModel, error: llmError },
    embeddings: { configured: embeddingsEnabled(), model: embeddingsEnabled() ? env.embedModel : null, error: embedError },
    storage,
    database: env.databaseUrl ? "postgres" : "local",
    max_upload_mb: env.maxUploadMb,
    link_domains: env.linkDomains,
  })
})
