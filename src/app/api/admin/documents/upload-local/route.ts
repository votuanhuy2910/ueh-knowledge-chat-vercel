import { requireAdmin } from "@/server/auth"
import { env } from "@/server/env"
import { HttpError, json, route } from "@/server/http"
import { saveLocal, storageKeyFor, storageMode } from "@/server/storage"

/** Chỉ dùng khi chạy trên máy (chưa có Vercel Blob): lưu tệp vào .data/uploads. */
export const POST = route(async (req) => {
  await requireAdmin(req)
  if (storageMode() !== "local") throw new HttpError(400, "Hệ thống đang dùng Vercel Blob để lưu tệp.")
  const form = await req.formData()
  const file = form.get("file")
  if (!(file instanceof File)) throw new HttpError(400, "Thiếu tệp tải lên.")
  if (file.size === 0) throw new HttpError(400, `Tệp “${file.name}” rỗng.`)
  if (file.size > env.maxUploadMb * 1024 * 1024) throw new HttpError(413, `Tệp “${file.name}” vượt quá ${env.maxUploadMb} MB.`)
  const key = await saveLocal(storageKeyFor(file.name), new Uint8Array(await file.arrayBuffer()))
  return json({ key, filename: file.name, size: file.size })
})
