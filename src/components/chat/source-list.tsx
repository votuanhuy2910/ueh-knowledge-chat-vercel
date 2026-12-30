"use client"

import { Eye, FileText } from "lucide-react"
import { useState } from "react"

import { useAuth } from "@/lib/auth"
import type { Source } from "@/lib/types"

import { DocumentPreview } from "./document-preview"

/**
 * Tên các tài liệu được trích dẫn, bấm vào để xem trước: quản trị viên xem toàn bộ tệp và tải về được, người dùng chỉ
 * xem các đoạn được trích dẫn (máy chủ cũng chặn tệp gốc ở api/documents/[id]/file).
 */
export function SourceList({ messageId, documents }: { messageId: number | string; documents: Source[] }) {
  const [viewing, setViewing] = useState<Source | null>(null)
  const [open, setOpen] = useState(false)
  const isAdmin = useAuth().user?.role === "admin"
  if (!documents.length) return null

  return (
    <div className="mt-4">
      <p className="mb-2 text-xs font-medium text-muted-foreground">Tài liệu trích dẫn</p>
      <ul className="grid grid-cols-1 gap-2">
        {documents.map((s) => (
          <li key={s.document_id}>
            <button
              type="button"
              onClick={() => {
                setViewing(s)
                setOpen(true)
              }}
              aria-label={`${isAdmin ? "Xem trước" : "Xem đoạn trích"} ${s.title}${s.filename ? ` (${s.filename})` : ""}`}
              className="flex min-h-11 w-full items-center gap-2.5 rounded-lg border bg-card px-3 py-2 text-left transition-colors duration-200 hover:border-primary/40 hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
            >
              <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium break-words">{s.title}</span>
                {s.filename && <span className="block text-xs break-all text-muted-foreground">{s.filename}</span>}
              </span>
              <span className="flex shrink-0 items-center gap-1.5 text-xs font-medium text-primary">
                <Eye className="size-4" aria-hidden="true" />
                <span className="hidden sm:inline">{isAdmin ? "Xem trước" : "Xem đoạn trích"}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {viewing && (
        <DocumentPreview
          key={viewing.document_id}
          source={viewing}
          messageId={messageId}
          isAdmin={isAdmin}
          open={open}
          onOpenChange={setOpen}
        />
      )}
    </div>
  )
}
