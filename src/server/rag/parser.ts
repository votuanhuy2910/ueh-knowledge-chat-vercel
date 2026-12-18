/** Đọc nội dung tài liệu thành các đoạn (section) có tiêu đề mục và số trang. */
import JSZip from "jszip"
import mammoth from "mammoth"
import { HTMLElement, parse as parseHtml } from "node-html-parser"
import { extractText, getDocumentProxy, getMeta } from "unpdf"

export interface Section {
  heading: string | null
  text: string
  page: number | null
}

export interface ParsedDocument {
  sections: Section[]
  pageCount: number | null
  title: string | null
}

const clean = (s: string) =>
  s
    .normalize("NFC")
    .replace(/\u0000/g, "")
    .replace(/[ \t ]+/g, " ")
    .trim()

// ---------------------------------------------------------------- nhận biết tiêu đề trong văn bản thuần
function headingLevel(line: string): number | null {
  if (line.length > 120 || /[,;]$/.test(line)) return null
  if (/^(phần|chương)\s+([0-9]+|[IVXLC]+)\b/i.test(line)) return 1
  if (/^(mục|phụ lục)\s+([0-9]+|[IVXLC]+)\b/i.test(line)) return 2
  if (/^điều\s+\d+/i.test(line)) return 3
  if (/^[IVX]+\.\s+\S/.test(line) && line.length <= 100) return 2
  // Mục đánh số ngắn, không kết thúc bằng dấu câu: "1. Đối tượng", "2.1 Hồ sơ"
  const numbered = /^(\d+(?:\.\d+)*)\.?\s+\p{Lu}/u.exec(line)
  if (numbered && line.length <= 70 && !/[.,;:!?…]$/.test(line)) return 3 + (numbered[1].split(".").length - 1)
  const letters = line.replace(/[^\p{L}]/gu, "")
  if (letters.length >= 4 && letters === letters.toUpperCase() && line.length <= 100) return 1
  return null
}

class HeadingStack {
  private stack: { level: number; text: string }[] = []
  push(level: number, text: string) {
    while (this.stack.length && this.stack[this.stack.length - 1].level >= level) this.stack.pop()
    this.stack.push({ level, text })
  }
  get path(): string | null {
    return this.stack.length ? this.stack.map((s) => s.text).join(" > ") : null
  }
}

/** Ghép các dòng thành đoạn văn; dòng tiêu đề mở mục mới. */
function linesToSections(lines: string[], page: number | null, headings: HeadingStack, out: Section[], markdown = false) {
  let para: string[] = []
  const flush = () => {
    const text = clean(para.join(" ").replace(/\n /g, "\n"))
    if (text) out.push({ heading: headings.path, text, page })
    para = []
  }
  for (const raw of lines) {
    const line = clean(raw)
    if (!line) {
      flush()
      continue
    }
    const md = markdown ? /^(#{1,6})\s+(.*)$/.exec(line) : null
    const level = md ? md[1].length : markdown ? null : headingLevel(line)
    if (level !== null) {
      flush()
      headings.push(level, md ? clean(md[2]) : line)
      continue
    }
    // Dòng bảng Markdown hoặc gạch đầu dòng giữ nguyên xuống dòng
    if (markdown && /^(\||[-*+]\s|\d+\.\s)/.test(line)) {
      if (para.length && !/^(\||[-*+]\s|\d+\.\s)/.test(para[para.length - 1])) flush()
      para.push(line + "\n")
      continue
    }
    para.push(line)
    if (/[.!?:…]$/.test(line)) flush()
  }
  flush()
}

// ---------------------------------------------------------------- PDF
async function parsePdf(data: Uint8Array): Promise<ParsedDocument> {
  const pdf = await getDocumentProxy(new Uint8Array(data))
  const { totalPages, text } = await extractText(pdf, { mergePages: false })
  let title: string | null = null
  try {
    const meta = await getMeta(pdf)
    const t = clean(String((meta.info as unknown as Record<string, unknown>)?.Title ?? ""))
    if (t.length >= 3 && t.length <= 200 && !/microsoft|untitled|\.docx?$/i.test(t)) title = t
  } catch {
    /* không có metadata */
  }
  const headings = new HeadingStack()
  const sections: Section[] = []
  text.forEach((pageText, i) => linesToSections(pageText.split(/\r?\n/), i + 1, headings, sections))
  return { sections, pageCount: totalPages, title: title ?? leadingTitle(text[0] ?? "") }
}

/** Dòng đầu tiên là tiêu đề lớn (chữ in hoa, không phải "Chương/Phần") thì dùng làm tên tài liệu. */
function leadingTitle(text: string): string | null {
  const first = text.split(/\r?\n/).map(clean).find(Boolean)
  if (!first || headingLevel(first) !== 1 || /^(phần|chương)\s/i.test(first)) return null
  return first.slice(0, 200)
}

// ---------------------------------------------------------------- Word (.docx)
function tableToMarkdown(table: HTMLElement): string {
  const rows = table.querySelectorAll("tr").map((tr) =>
    tr.querySelectorAll("td, th").map((c) => clean(c.text).replace(/\|/g, "\\|") || " "),
  )
  if (!rows.length) return ""
  const width = Math.max(...rows.map((r) => r.length))
  const line = (r: string[]) => `| ${[...r, ...Array(width - r.length).fill(" ")].join(" | ")} |`
  return [line(rows[0]), `| ${Array(width).fill("---").join(" | ")} |`, ...rows.slice(1).map(line)].join("\n")
}

async function parseDocx(data: Uint8Array): Promise<ParsedDocument> {
  const { value: html } = await mammoth.convertToHtml(
    { buffer: Buffer.from(data) },
    // Style "Title"/"Subtitle" của Word là tên tài liệu, không phải đoạn văn thường
    { styleMap: ["p[style-name='Title'] => h1.doc-title:fresh", "p[style-name='Subtitle'] => p.doc-subtitle:fresh"] },
  )
  const root = parseHtml(html)
  const headings = new HeadingStack()
  const sections: Section[] = []
  let title: string | null = null
  let seenContent = false
  const push = (text: string) => {
    const t = text.trim()
    if (t) sections.push({ heading: headings.path, text: t, page: null })
  }
  for (const el of root.childNodes) {
    if (!(el instanceof HTMLElement)) continue
    const tag = el.tagName?.toLowerCase()
    const m = tag ? /^h([1-6])$/.exec(tag) : null
    if (tag === "h1" && el.classList.contains("doc-title")) {
      title ??= clean(el.text) || null
      continue
    }
    if (m) {
      const text = clean(el.text)
      if (!text) continue
      // Không có style Title: tiêu đề cấp 1 đứng đầu văn bản được coi là tên tài liệu
      if (!title && !seenContent && m[1] === "1") title = text
      seenContent = true
      headings.push(Number(m[1]), text)
    } else if (tag === "table") {
      seenContent = true
      push(tableToMarkdown(el))
    } else if (tag === "ul" || tag === "ol") {
      push(el.querySelectorAll("li").map((li, i) => `${tag === "ol" ? `${i + 1}.` : "-"} ${clean(li.text)}`).join("\n"))
    } else {
      const text = clean(el.text)
      if (text) seenContent = true
      // Đoạn ngắn in đậm/hoa kiểu "Điều 3. ..." trong tài liệu không dùng style Heading
      const level = text ? headingLevel(text) : null
      if (level !== null && text.length <= 100) headings.push(level + 1, text)
      else push(text)
    }
  }
  return { sections, pageCount: null, title }
}

// ---------------------------------------------------------------- PowerPoint (.pptx)
async function parsePptx(data: Uint8Array): Promise<ParsedDocument> {
  const zip = await JSZip.loadAsync(data)
  const slides = Object.keys(zip.files)
    .map((name) => /^ppt\/slides\/slide(\d+)\.xml$/.exec(name))
    .filter((m): m is RegExpExecArray => !!m)
    .sort((a, b) => Number(a[1]) - Number(b[1]))
  const sections: Section[] = []
  let title: string | null = null
  for (const [name, num] of slides) {
    const xml = await zip.files[name].async("string")
    const paras = [...xml.matchAll(/<a:p>([\s\S]*?)<\/a:p>/g)]
      .map((p) => clean([...p[1].matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((t) => decodeXml(t[1])).join("")))
      .filter(Boolean)
    if (!paras.length) continue
    const n = Number(num)
    const heading = `Slide ${n}: ${paras[0].slice(0, 120)}`
    if (n === 1) title = paras[0].slice(0, 200)
    const body = paras.slice(1).join("\n")
    sections.push({ heading, text: body || paras[0], page: n })
  }
  return { sections, pageCount: slides.length, title }
}

const decodeXml = (s: string) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&")

// ---------------------------------------------------------------- TXT / Markdown
function decodeText(data: Uint8Array): string {
  if (data[0] === 0xff && data[1] === 0xfe) return new TextDecoder("utf-16le").decode(data.subarray(2))
  if (data[0] === 0xfe && data[1] === 0xff) return new TextDecoder("utf-16be").decode(data.subarray(2))
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(data)
  } catch {
    return new TextDecoder("windows-1258").decode(data) // mã hóa tiếng Việt cũ của Windows
  }
}

function parseText(data: Uint8Array, markdown: boolean): ParsedDocument {
  const text = decodeText(data).replace(/\r\n?/g, "\n")
  const lines = text.split("\n")
  let title: string | null = null
  if (markdown) {
    const first = lines.find((l) => l.trim())
    if (first?.startsWith("# ")) title = clean(first.slice(2))
  }
  const sections: Section[] = []
  linesToSections(lines, null, new HeadingStack(), sections, markdown)
  return { sections, pageCount: null, title }
}

export async function parseDocument(data: Uint8Array, filename: string): Promise<ParsedDocument> {
  const ext = filename.slice(filename.lastIndexOf(".")).toLowerCase()
  switch (ext) {
    case ".pdf":
      return parsePdf(data)
    case ".docx":
      return parseDocx(data)
    case ".pptx":
      return parsePptx(data)
    case ".md":
      return parseText(data, true)
    case ".txt":
      return parseText(data, false)
    default:
      throw new Error(`Định dạng ${ext} chưa được hỗ trợ.`)
  }
}
