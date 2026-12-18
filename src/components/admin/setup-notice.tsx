"use client"

import { Settings2 } from "lucide-react"
import { useEffect, useState } from "react"

import { api } from "@/lib/api"

interface SystemStatus {
  llm: { configured: boolean; model: string; error: string | null }
  embeddings: { configured: boolean; model: string | null; error: string | null }
  storage: "blob" | "local" | "missing"
  database: "postgres" | "local"
}

/** Nhắc quản trị viên khi cấu hình triển khai còn thiếu (khóa API, nơi lưu tệp). */
export function SetupNotice() {
  const [status, setStatus] = useState<SystemStatus | null>(null)

  useEffect(() => {
    api<SystemStatus>("/api/admin/system?check=1")
      .then(setStatus)
      .catch(() => setStatus(null))
  }, [])

  if (!status) return null
  const issues: { text: string; severe: boolean }[] = []
  if (!status.llm.configured) issues.push({ text: "Chưa có GROQ_API_KEY: người dùng chưa hỏi đáp được.", severe: true })
  if (status.storage === "missing") issues.push({ text: "Chưa kết nối Vercel Blob: chưa tải tài liệu lên được.", severe: true })
  if (status.llm.error) issues.push({ text: `Groq: ${status.llm.error}`, severe: true })
  if (status.embeddings.error) {
    issues.push({ text: `Gemini: ${status.embeddings.error} Tài liệu mới sẽ báo lỗi khi xử lý cho tới khi sửa xong.`, severe: true })
  }
  if (!status.embeddings.configured) {
    issues.push({ text: "Chưa có GEMINI_API_KEY: hệ thống chỉ tìm theo từ khóa, kém chính xác hơn khi câu hỏi diễn đạt khác tài liệu.", severe: false })
  }
  if (!issues.length) return null

  return (
    <section
      aria-labelledby="setup-title"
      className="mb-6 rounded-xl border border-brand-orange/40 bg-brand-orange/5 p-4"
    >
      <h2 id="setup-title" className="flex items-center gap-2 font-heading text-sm font-semibold">
        <Settings2 className="size-4 text-brand-orange" aria-hidden="true" /> Cấu hình hệ thống chưa đầy đủ
      </h2>
      <ul className="mt-2 grid gap-1 pl-6 text-sm">
        {issues.map((i) => (
          <li key={i.text} className={i.severe ? "list-disc text-foreground" : "list-disc text-muted-foreground"}>
            {i.text}
          </li>
        ))}
      </ul>
      <p className="mt-2 pl-6 text-xs text-muted-foreground">
        Thêm biến môi trường trong Vercel → Settings → Environment Variables (hoặc tệp .env.local khi chạy trên máy), rồi deploy/khởi động lại.
      </p>
    </section>
  )
}
