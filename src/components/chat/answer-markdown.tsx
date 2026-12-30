"use client"

import { memo } from "react"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"

type Node = { type: string; value?: string; children?: Node[] }

/**
 * Mô hình hay viết <br> để xuống dòng trong ô bảng. Chỉ đổi đúng thẻ này thành xuống dòng (các thẻ HTML khác vẫn hiện
 * dạng chữ cho an toàn), và đổi gạch đầu dòng ngay sau đó thành dấu chấm tròn.
 */
function remarkLineBreaks() {
  const walk = (node: Node) => {
    node.children?.forEach((child, i, list) => {
      if (child.type === "html" && /^<br\s*\/?>$/i.test(child.value ?? "")) list[i] = { type: "break" }
      else if (child.type === "text" && list[i - 1]?.type === "break") child.value = child.value?.replace(/^\s*[-*•]\s+/, "• ").trimStart()
      walk(child)
    })
  }
  return walk
}

const textLength = (node?: Node): number => (node?.value?.length ?? 0) + (node?.children ?? []).reduce((n, c) => n + textLength(c), 0)
/** Cột ít chữ vẫn đủ rộng để không bị cột nhiều chữ ép xuống từng dòng một. */
const cellStyle = (node: unknown) => ({ minWidth: `${Math.min(textLength(node as Node) + 3, 21)}ch` })

export const AnswerMarkdown = memo(function AnswerMarkdown({ text }: { text: string }) {
  return (
    <div className="prose-chat text-[15px]">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkLineBreaks]}
        components={{
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noopener noreferrer">
              {children}
            </a>
          ),
          table: ({ children }) => (
            <div className="table-scroll">
              <table>{children}</table>
            </div>
          ),
          th: ({ node, children, style }) => <th style={{ ...style, ...cellStyle(node) }}>{children}</th>,
          td: ({ node, children, style }) => <td style={{ ...style, ...cellStyle(node) }}>{children}</td>,
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  )
})
