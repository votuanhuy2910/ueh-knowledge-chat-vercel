import { requireAdmin } from "@/server/auth"
import { json, route } from "@/server/http"
import { usageSummary } from "@/server/usage"

/** Hạn mức miễn phí còn lại của từng mô hình trả lời. */
export const GET = route(async (req) => {
  await requireAdmin(req)
  return json(await usageSummary())
})
