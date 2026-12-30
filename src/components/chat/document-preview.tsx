"use client"

import { AlertCircle, Download, FileText, Loader2, XIcon } from "lucide-react"
import { useEffect, useState, type ReactNode } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { api, documentBlob, downloadDocument } from "@/lib/api"
import type { Slide } from "@/lib/document-text"
import type { Excerpt, Source } from "@/lib/types"
import { cn } from "@/lib/utils"

import { AnswerMarkdown } from "./answer-markdown"

const extensionOf = (filename: string | null) => (filename ? filename.slice(filename.lastIndexOf(".")).toLowerCase() : "")

function Notice({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="m-auto flex max-w-md flex-col items-center gap-2 p-6 text-center text-sm text-muted-foreground">
      <AlertCircle className="size-5" aria-hidden="true" />
      <p>{children}</p>
    </div>
  )
}

function Loading({ label }: { label: string }) {
  return (
    <div role="status" className="m-auto flex items-center gap-2 p-6 text-sm text-muted-foreground">
      <Loader2 className="size-4 animate-spin text-primary" aria-hidden="true" /> {label}
    </div>
  )
}

// ---------------------------------------------------------------- các đoạn được trích dẫn
/** Nội dung đoạn trích: giữ nguyên cách xuống dòng, riêng phần bảng thì hiện thành bảng. */
function ExcerptText({ text, markdown }: { text: string; markdown: boolean }) {
  if (markdown) return <AnswerMarkdown text={text} />
  return (
    <div className="space-y-3">
      {text.split(/((?:^\|.*(?:\n|$))+)/m).map((part, i) =>
        !part.trim() ? null : part.startsWith("|") ? (
          <AnswerMarkdown key={i} text={part} />
        ) : (
          <p key={i} className="text-[15px] leading-relaxed break-words whitespace-pre-wrap">
            {part.trim()}
          </p>
        ),
      )}
    </div>
  )
}

function pageLabel({ page_start: from, page_end: to }: Excerpt, ext: string) {
  if (!from) return null
  const unit = ext === ".pptx" ? "Slide" : "Trang"
  return to && to !== from ? `${unit} ${from}–${to}` : `${unit} ${from}`
}

function Excerpts({ messageId, documentId, ext }: { messageId: number | string; documentId: number; ext: string }) {
  const [items, setItems] = useState<Excerpt[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Câu trả lời chưa lưu được trên máy chủ thì chưa có số tin nhắn
  const saved = typeof messageId === "number"

  useEffect(() => {
    if (!saved) return
    const ctrl = new AbortController()
    api<Excerpt[]>(`/api/chat/messages/${messageId}/excerpts?document=${documentId}`, { signal: ctrl.signal })
      .then(setItems)
      .catch((e) => !ctrl.signal.aborted && setError((e as Error).message))
    return () => ctrl.abort()
  }, [saved, messageId, documentId])

  if (!saved) return <Notice>Câu trả lời này chưa được lưu nên chưa xem được đoạn trích. Hãy hỏi lại.</Notice>
  if (error) return <Notice>{error}</Notice>
  if (!items) return <Loading label="Đang mở đoạn trích…" />
  if (!items.length)
    return <Notice>Đoạn trích không còn vì tài liệu đã bị xóa hoặc được xử lý lại sau câu trả lời này. Hãy hỏi lại để xem đoạn mới.</Notice>
  return (
    <ul className="w-full space-y-4 p-4 sm:p-5">
      {items.map((c) => {
        const page = pageLabel(c, ext)
        return (
          <li key={c.id} className="rounded-lg border-l-3 border-primary bg-muted/50 px-4 py-3">
            {(c.heading || page) && (
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                {c.heading && <p className="min-w-0 text-sm font-semibold break-words text-primary">{c.heading}</p>}
                {page && <p className="text-xs font-medium text-muted-foreground">{page}</p>}
              </div>
            )}
            <ExcerptText text={c.content} markdown={ext === ".md"} />
          </li>
        )
      })}
    </ul>
  )
}

// ---------------------------------------------------------------- toàn bộ tệp (chỉ quản trị viên)
type FileView =
  | { kind: "pdf"; url: string }
  | { kind: "word"; html: string }
  | { kind: "slides"; slides: Slide[] }
  | { kind: "text"; text: string; markdown: boolean }

// Trang Word hiện trong khung cách ly: không chạy mã lệnh, không tải gì từ mạng, liên kết không mở được
const wordPage = (body: string) => `<!doctype html><html lang="vi"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
<base target="_blank"><style>
body{margin:0 auto;max-width:760px;padding:32px 24px;font:16px/1.65 "Segoe UI",Arial,sans-serif;color:#1c2b2d;background:#fff;overflow-wrap:break-word}
h1,h2,h3,h4{line-height:1.35;color:#005f69}h1{font-size:1.5em}h2{font-size:1.25em}h3,h4{font-size:1.08em}
img{max-width:100%;height:auto}table{border-collapse:collapse;width:100%;margin:16px 0}
td,th{border:1px solid #c9d5d7;padding:6px 10px;vertical-align:top;text-align:left}td p,th p{margin:0}
</style></head><body>${body}</body></html>`

async function readFile(blob: Blob, ext: string): Promise<FileView> {
  if (ext === ".pdf") return { kind: "pdf", url: URL.createObjectURL(new Blob([blob], { type: "application/pdf" })) }
  const data = await blob.arrayBuffer()
  if (ext === ".docx") {
    const { default: mammoth } = await import("mammoth")
    return { kind: "word", html: wordPage((await mammoth.convertToHtml({ arrayBuffer: data })).value) }
  }
  const { decodeText, readSlides } = await import("@/lib/document-text")
  if (ext === ".pptx") return { kind: "slides", slides: await readSlides(new Uint8Array(data)) }
  return { kind: "text", text: decodeText(new Uint8Array(data)), markdown: ext === ".md" }
}

function WholeFile({ source, ext }: { source: Source; ext: string }) {
  const [view, setView] = useState<FileView | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Phần lớn trình duyệt điện thoại không xem được PDF ngay trong trang
  const noPdf = ext === ".pdf" && navigator.pdfViewerEnabled === false

  useEffect(() => {
    if (noPdf) return
    const ctrl = new AbortController()
    let url: string | null = null
    async function load() {
      let blob: Blob
      try {
        blob = await documentBlob(source.document_id, ctrl.signal)
      } catch (e) {
        if (!ctrl.signal.aborted) setError((e as Error).message)
        return
      }
      try {
        const v = await readFile(blob, ext)
        if (v.kind === "pdf") url = v.url
        if (!ctrl.signal.aborted) setView(v)
        else if (url) URL.revokeObjectURL(url)
      } catch {
        if (!ctrl.signal.aborted) setError("Không đọc được tệp này để xem trước. Bạn vẫn có thể bấm Tải xuống để mở trên máy.")
      }
    }
    void load()
    return () => {
      ctrl.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [source.document_id, ext, noPdf])

  if (noPdf) return <Notice>Trình duyệt này không xem trực tiếp được tệp PDF. Hãy bấm Tải xuống, hoặc xem mục Đoạn trích dẫn.</Notice>
  if (error) return <Notice>{error}</Notice>
  if (!view) return <Loading label="Đang mở tệp…" />
  switch (view.kind) {
    case "pdf":
      return (
        <iframe
          title={source.title}
          src={`${view.url}${source.page_start ? `#page=${source.page_start}` : ""}`}
          className="size-full border-0"
        />
      )
    case "word":
      return <iframe title={source.title} sandbox="" srcDoc={view.html} className="size-full border-0 bg-white" />
    case "slides":
      return (
        <ol className="w-full space-y-4 p-4 sm:p-6">
          <li className="mx-auto max-w-3xl text-xs text-muted-foreground">Bản xem trước chỉ gồm phần chữ của từng slide. Tải xuống để xem hình ảnh và bố cục.</li>
          {view.slides.map((s) => (
            <li key={s.number} className="mx-auto max-w-3xl rounded-xl border bg-card p-5">
              <p className="mb-2 text-xs font-medium text-muted-foreground">Slide {s.number}</p>
              {s.paragraphs.length ? (
                s.paragraphs.map((p, i) => (
                  <p key={i} className={cn("break-words", i ? "mt-1.5 text-[15px] leading-relaxed" : "text-lg font-semibold text-primary")}>
                    {p}
                  </p>
                ))
              ) : (
                <p className="text-sm text-muted-foreground">Slide này không có chữ.</p>
              )}
            </li>
          ))}
        </ol>
      )
    case "text":
      return (
        <div className="mx-auto w-full max-w-3xl p-5 sm:p-8">
          {view.markdown ? (
            <AnswerMarkdown text={view.text} />
          ) : (
            <p className="text-[15px] leading-relaxed break-words whitespace-pre-wrap">{view.text}</p>
          )}
        </div>
      )
  }
}

// ---------------------------------------------------------------- khung xem trước
interface Props {
  source: Source
  messageId: number | string
  isAdmin: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function DocumentPreview({ source, messageId, isAdmin, open, onOpenChange }: Props) {
  const [whole, setWhole] = useState(isAdmin)
  const [downloading, setDownloading] = useState(false)
  const ext = extensionOf(source.filename)
  const showWhole = isAdmin && whole

  async function download() {
    setDownloading(true)
    try {
      await downloadDocument(source.document_id, source.filename ?? source.title)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setDownloading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className={cn(
          "flex flex-col gap-0 overflow-hidden p-0",
          isAdmin ? "h-[calc(100dvh-2rem)] sm:max-w-5xl" : "max-h-[calc(100dvh-2rem)] sm:max-w-2xl",
        )}
      >
        <header className="flex shrink-0 items-center gap-3 border-b px-4 py-3">
          <FileText className="size-5 shrink-0 text-primary" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <DialogTitle className="line-clamp-2 leading-snug break-words">{source.title}</DialogTitle>
            <DialogDescription className="truncate text-xs">
              {isAdmin ? (source.filename ?? "Tài liệu đã bị xóa") : "Đoạn được AI trích dẫn trong câu trả lời"}
            </DialogDescription>
          </div>
          {isAdmin && source.filename && (
            <Button variant="outline" className="h-9" onClick={download} disabled={downloading} aria-label="Tải xuống tệp gốc">
              {downloading ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Download aria-hidden="true" />}
              <span className="hidden sm:inline">Tải xuống</span>
            </Button>
          )}
          <DialogClose render={<Button variant="ghost" size="icon-lg" aria-label="Đóng" />}>
            <XIcon aria-hidden="true" />
          </DialogClose>
        </header>

        {isAdmin && (
          <div role="group" aria-label="Phần muốn xem" className="flex shrink-0 gap-1 border-b bg-muted/40 px-4 py-2">
            {[true, false].map((v) => (
              <Button
                key={String(v)}
                variant={whole === v ? "default" : "ghost"}
                className="h-9"
                aria-pressed={whole === v}
                onClick={() => setWhole(v)}
              >
                {v ? "Toàn bộ tệp" : "Đoạn trích dẫn"}
              </Button>
            ))}
          </div>
        )}

        <div className="flex min-h-40 flex-1 overflow-auto">
          {showWhole ? (
            <WholeFile source={source} ext={ext} />
          ) : (
            <Excerpts messageId={messageId} documentId={source.document_id} ext={ext} />
          )}
        </div>
        {!isAdmin && (
          <p className="shrink-0 border-t px-4 py-3 text-xs text-muted-foreground">Cần tệp gốc, hãy liên hệ Quản trị viên.</p>
        )}
      </DialogContent>
    </Dialog>
  )
}
