"use client"

import { Download, FileText, Loader2 } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { downloadDocument } from "@/lib/api"
import { pageLabel } from "@/lib/format"
import type { Source } from "@/lib/types"

export function SourceSheet({ source, onClose }: { source: Source | null; onClose: () => void }) {
  const [downloading, setDownloading] = useState(false)

  async function download() {
    if (!source) return
    setDownloading(true)
    try {
      await downloadDocument(source.document_id, source.title)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setDownloading(false)
    }
  }

  const page = source ? pageLabel(source.page_start, source.page_end) : null

  return (
    <Sheet open={!!source} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full gap-0 sm:max-w-lg">
        {source && (
          <>
            <SheetHeader className="border-b pr-12">
              <p className="text-xs font-semibold tracking-wide text-primary uppercase">Nguồn {source.n}</p>
              <SheetTitle className="font-heading text-lg leading-snug">{source.title}</SheetTitle>
              <SheetDescription>
                {[source.heading, page].filter(Boolean).join(" · ") || "Đoạn trích từ tài liệu"}
              </SheetDescription>
            </SheetHeader>
            <div className="flex-1 overflow-y-auto p-4">
              <p className="mb-2 text-xs font-medium text-muted-foreground">Đoạn văn bản được dùng để trả lời</p>
              <blockquote className="rounded-lg border-l-4 border-primary bg-muted/60 p-4 text-sm leading-relaxed whitespace-pre-wrap">
                {source.snippet}
              </blockquote>
            </div>
            <div className="border-t p-4">
              <Button variant="outline" className="h-10 w-full" onClick={download} disabled={downloading}>
                {downloading ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Download aria-hidden="true" />}
                Tải tài liệu gốc
              </Button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}

export function SourceList({ sources, onOpen }: { sources: Source[]; onOpen: (s: Source) => void }) {
  if (!sources.length) return null
  return (
    <div className="mt-4">
      <p className="mb-2 text-xs font-medium text-muted-foreground">Nguồn tham khảo</p>
      <ul className="grid gap-2 sm:grid-cols-2">
        {sources.map((s) => {
          const page = pageLabel(s.page_start, s.page_end)
          return (
            <li key={s.n}>
              <button
                type="button"
                onClick={() => onOpen(s)}
                className="flex min-h-11 w-full items-start gap-2.5 rounded-lg border bg-card px-3 py-2 text-left transition-colors duration-200 hover:border-primary/40 hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
              >
                <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-md bg-secondary text-[11px] font-semibold text-secondary-foreground">
                  {s.n}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-sm font-medium">
                    <FileText className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="truncate">{s.title}</span>
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {[page, s.heading].filter(Boolean).join(" · ") || "Xem đoạn trích"}
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
