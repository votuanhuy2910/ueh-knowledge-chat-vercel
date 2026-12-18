/** Chia các section thành đoạn (chunk) kích thước vừa phải, giữ tiêu đề mục và số trang. */
import type { Section } from "./parser"

export interface TextChunk {
  content: string
  heading: string | null
  pageStart: number | null
  pageEnd: number | null
}

const SENTENCE_END = /(?<=[.!?;:…])\s+|\n+/

/** Cắt đoạn văn quá dài theo câu; câu quá dài thì cắt cứng. */
function splitLong(text: string, size: number): string[] {
  if (text.length <= size) return [text]
  const parts: string[] = []
  let buf = ""
  for (let sent of text.split(SENTENCE_END)) {
    sent = sent.trim()
    if (!sent) continue
    while (sent.length > size) {
      if (buf) {
        parts.push(buf)
        buf = ""
      }
      parts.push(sent.slice(0, size))
      sent = sent.slice(size)
    }
    if (buf && buf.length + sent.length + 1 > size) {
      parts.push(buf)
      buf = sent
    } else {
      buf = `${buf} ${sent}`.trim()
    }
  }
  if (buf) parts.push(buf)
  return parts
}

/** Phần cuối của đoạn trước (bắt đầu từ đầu một câu) làm phần gối đầu cho đoạn sau. */
function tail(text: string, overlap: number): string {
  if (overlap <= 0 || text.length <= overlap) return ""
  const t = text.slice(-overlap)
  const m = /[.!?;…]\s+/.exec(t)
  return m ? t.slice(m.index + m[0].length) : ""
}

export function chunkSections(sections: Section[], size: number, overlap: number): TextChunk[] {
  const chunks: TextChunk[] = []
  let buf: string[] = []
  let bufLen = 0
  let heading: string | null | undefined = undefined
  let pStart: number | null = null
  let pEnd: number | null = null

  const flush = (carry: boolean) => {
    if (!buf.length) return
    const content = buf.join("\n").trim()
    if (content) chunks.push({ content, heading: heading ?? null, pageStart: pStart, pageEnd: pEnd })
    const t = carry ? tail(content, overlap) : ""
    buf = t ? [t] : []
    bufLen = t.length
    pStart = t ? pEnd : null
  }

  for (const sec of sections) {
    if (sec.heading !== heading) {
      flush(false)
      heading = sec.heading
      pStart = pEnd = null
    }
    for (const piece of splitLong(sec.text, size)) {
      if (bufLen > 0 && bufLen + piece.length + 1 > size) flush(true)
      buf.push(piece)
      bufLen += piece.length + 1
      if (sec.page !== null) {
        pStart = pStart ?? sec.page
        pEnd = sec.page
      }
    }
  }
  flush(false)
  return chunks
}
