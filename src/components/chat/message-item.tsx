"use client"

import { AlertCircle, Check, Copy, RotateCcw, SearchX } from "lucide-react"
import { useMemo, useState } from "react"

import { BrandMark } from "@/components/brand"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { citedDocuments, stripCitations } from "@/lib/citations"
import type { ChatMessage } from "@/lib/types"

import { AnswerMarkdown } from "./answer-markdown"
import { SourceList } from "./source-list"

interface Props {
  message: ChatMessage
  onRetry?: () => void
}

function TypingDots() {
  return (
    <span className="inline-flex items-center gap-1 py-2" role="status" aria-label="Đang tìm trong tài liệu">
      {[0, 150, 300].map((d) => (
        <span key={d} className="size-1.5 animate-bounce rounded-full bg-muted-foreground/60" style={{ animationDelay: `${d}ms` }} />
      ))}
    </span>
  )
}

export function MessageItem({ message, onRetry }: Props) {
  const [copied, setCopied] = useState(false)
  const sources = useMemo(() => message.sources ?? [], [message.sources])

  const text = useMemo(
    () => stripCitations(message.content, sources, message.pending),
    [message.content, message.pending, sources],
  )
  // Chỉ liệt kê những tài liệu thực sự được trích dẫn trong câu trả lời
  const documents = useMemo(
    () => (message.pending ? [] : citedDocuments(message.content, sources)),
    [message.content, message.pending, sources],
  )

  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <div data-find="" className="max-w-[85%] rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-[15px] leading-relaxed whitespace-pre-wrap text-primary-foreground">
          {message.content}
        </div>
      </div>
    )
  }

  async function copy() {
    const plain = text.replace(/\s*<br\s*\/?>\s*/gi, " ")
    const list = documents.map((s) => `- ${s.title}${s.filename ? ` (${s.filename})` : ""}`).join("\n")
    await navigator.clipboard.writeText(list ? `${plain}\n\nTài liệu trích dẫn:\n${list}` : plain)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div className="flex gap-3">
      <BrandMark className="mt-0.5 size-7 shrink-0" />
      <div className="min-w-0 flex-1">
        {message.no_answer && (
          <p className="mb-2 inline-flex items-center gap-1.5 rounded-md bg-warning/10 px-2 py-1 text-xs font-medium text-warning">
            <SearchX className="size-3.5" aria-hidden="true" /> Không tìm thấy trong tài liệu
          </p>
        )}

        {message.content ? (
          <div data-find="">
            <AnswerMarkdown text={text} />
          </div>
        ) : message.pending ? (
          <TypingDots />
        ) : null}

        {message.error && (
          <div role="alert" className="mt-2 flex flex-wrap items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm text-destructive">
            <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
            <span className="flex-1">{message.error}</span>
            {onRetry && (
              <Button size="sm" variant="outline" className="h-8" onClick={onRetry}>
                <RotateCcw aria-hidden="true" /> Thử lại
              </Button>
            )}
          </div>
        )}

        <SourceList messageId={message.id} documents={documents} />

        {!message.pending && message.content && (
          <div className="mt-2 flex items-center gap-1">
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button variant="ghost" size="icon-sm" className="size-9 text-muted-foreground" onClick={copy} aria-label="Sao chép câu trả lời" />
                }
              >
                {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
              </TooltipTrigger>
              <TooltipContent>{copied ? "Đã sao chép" : "Sao chép"}</TooltipContent>
            </Tooltip>
          </div>
        )}
      </div>
    </div>
  )
}
