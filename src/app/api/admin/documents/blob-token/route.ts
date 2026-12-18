import { handleUpload, type HandleUploadBody } from "@vercel/blob/client"

import { requireAdmin } from "@/server/auth"
import { env } from "@/server/env"
import { HttpError, json, route } from "@/server/http"

const CONTENT_TYPES = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/plain",
  "text/markdown",
  "application/octet-stream",
]

/** Cấp token để trình duyệt tải tệp thẳng lên Vercel Blob (không qua giới hạn 4,5 MB của hàm). */
export const POST = route(async (req) => {
  await requireAdmin(req)
  const body = (await req.json()) as HandleUploadBody
  const result = await handleUpload({
    request: req,
    body,
    onBeforeGenerateToken: async (pathname) => {
      if (!pathname.startsWith("documents/")) throw new HttpError(400, "Đường dẫn tệp không hợp lệ.")
      return {
        allowedContentTypes: CONTENT_TYPES,
        maximumSizeInBytes: env.maxUploadMb * 1024 * 1024,
        addRandomSuffix: true,
      }
    },
  })
  return json(result)
})
