import { requireAdmin } from "@/server/auth"
import { json, route } from "@/server/http"
import { processPending } from "@/server/rag/ingest"

export const maxDuration = 60

/** Xử lý tiếp các tài liệu đang chờ (trang quản trị gọi lặp lại khi còn tài liệu "Đang xử lý"). */
export const POST = route(async (req) => {
  await requireAdmin(req)
  return json(await processPending(45_000))
})
