"use client"

import { memo } from "react"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"

import type { Source } from "@/lib/types"

/** Đổi [1], [2][3] thành link #cite-n để hiển thị thành nút trích dẫn. */
export function linkCitations(text: string, max: number): string {
  return text.replace(/\[(\d{1,2})\](?!\()/g, (m, n) => {
    const i = Number(n)
    return i >= 1 && i <= max ? `[${n}](#cite-${n})` : m
  })
}

export function citedNumbers(text: string): Set<number> {
  return new Set([...text.matchAll(/\[(\d{1,2})\](?!\()/g)].map((m) => Number(m[1])))
}

interface Props {
  text: string
  sources: Source[]
  onCite: (source: Source) => void
}

export const AnswerMarkdown = memo(function AnswerMarkdown({ text, sources, onCite }: Props) {
  return (
    <div className="prose-chat text-[15px]">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a({ href, children }) {
            if (href?.startsWith("#cite-")) {
              const n = Number(href.slice(6))
              const src = sources.find((s) => s.n === n)
              if (!src) return <>{children}</>
              return (
                <button
                  type="button"
                  onClick={() => onCite(src)}
                  className="mx-0.5 inline-flex h-5 min-w-5 -translate-y-px items-center justify-center rounded-md bg-secondary px-1 align-middle text-[11px] font-semibold text-secondary-foreground no-underline transition-colors duration-200 hover:bg-primary hover:text-primary-foreground focus-visible:outline-2 focus-visible:outline-ring"
                  aria-label={`Nguồn ${n}: ${src.title}`}
                  title={src.title}
                >
                  {n}
                </button>
              )
            }
            return (
              <a href={href} target="_blank" rel="noopener noreferrer">
                {children}
              </a>
            )
          },
        }}
      >
        {linkCitations(text, sources.length)}
      </ReactMarkdown>
    </div>
  )
})
