"use client"

import { Download, FileText, Loader2 } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"

import { downloadDocument } from "@/lib/api"
import { useAuth } from "@/lib/auth"
import type { Source } from "@/lib/types"

function DocumentName({ source: s }: { source: Source }) {
  return (
    <>
      <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium break-words">{s.title}</span>
        {s.filename && <span className="block text-xs break-all text-muted-foreground">{s.filename}</span>}
      </span>
    </>
  )
}

/**
 * Tên các tài liệu được trích dẫn. Quản trị viên bấm vào để tải tệp gốc; người dùng chỉ xem tên
 * (máy chủ cũng chặn ở api/documents/[id]/file).
 */
export function SourceList({ documents }: { documents: Source[] }) {
  const [downloading, setDownloading] = useState<number | null>(null)
  const canDownload = useAuth().user?.role === "admin"
  if (!documents.length) return null

  async function download(s: Source) {
    setDownloading(s.document_id)
    try {
      await downloadDocument(s.document_id, s.filename ?? s.title)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setDownloading(null)
    }
  }

  return (
    <div className="mt-4">
      <p className="mb-2 text-xs font-medium text-muted-foreground">Tài liệu trích dẫn</p>
      <ul className="grid grid-cols-1 gap-2">
        {documents.map((s) => (
          <li key={s.document_id}>
            {!canDownload ? (
              <div className="flex min-h-11 items-center gap-2.5 rounded-lg border bg-card px-3 py-2">
                <DocumentName source={s} />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => download(s)}
                disabled={downloading !== null}
                aria-label={`Tải về ${s.title}${s.filename ? ` (${s.filename})` : ""}`}
                className="flex min-h-11 w-full items-center gap-2.5 rounded-lg border bg-card px-3 py-2 text-left transition-colors duration-200 hover:border-primary/40 hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
              >
                <DocumentName source={s} />
                {downloading === s.document_id ? (
                  <Loader2 className="size-4 shrink-0 animate-spin text-primary" aria-hidden="true" />
                ) : (
                  <Download className="size-4 shrink-0 text-primary" aria-hidden="true" />
                )}
              </button>
            )}
          </li>
        ))}
      </ul>
      {!canDownload && <p className="mt-2 text-xs text-muted-foreground">Cần tệp gốc, hãy liên hệ Quản trị viên.</p>}
    </div>
  )
}
