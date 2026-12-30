/** Lấy phần nội dung chính của một trang web và chuyển sang Markdown (bỏ menu, chân trang, nút bấm…). */
import { HTMLElement, type Node, parse as parseHtml, TextNode } from "node-html-parser"

import { cleanText } from "@/lib/document-text"

export interface WebPage {
  title: string
  markdown: string
}

/** Bảng dài được tách thành nhiều bảng nhỏ, mỗi bảng có lại dòng tiêu đề, để mỗi đoạn tìm kiếm vẫn đủ nghĩa. */
const TABLE_CHARS = 900

const NOISE = [
  "script, style, noscript, template, svg, iframe, form, nav, footer, aside, [hidden]",
  ".skip-link, .screen-reader-text",
  "[role=navigation], [role=banner], [role=contentinfo], [role=search], [role=dialog]",
  ".elementor-location-header, .elementor-location-footer, .elementor-location-popup",
  ".breadcrumb, .breadcrumbs, #breadcrumbs, .sidebar, .widget-area, .related-posts, .comments-area, .sharedaddy",
].join(", ")

// Từ khung sát nội dung bài viết nhất tới khung rộng nhất
const CONTENT = [
  "[data-elementor-type$='-post']", // bài viết dựng bằng Elementor (tuyensinh.ueh.edu.vn)
  ".elementor-widget-theme-post-content",
  ".entry-content",
  ".post-content",
  ".article-content",
  ".news-content",
  "article",
  "main",
  "[role=main]",
  "#content",
]
const MIN_CONTENT_CHARS = 300

const BLOCK = new Set(
  "address article blockquote body center dd details div dl dt fieldset figcaption figure header h1 h2 h3 h4 h5 h6 hr li main ol p pre section summary table ul".split(" "),
)
const tagOf = (el: HTMLElement) => el.tagName?.toLowerCase() ?? ""

/** Chữ của một phần tử trên một dòng; các khối con cách nhau bằng dấu cách. */
function inline(node: Node): string {
  if (node instanceof TextNode) return node.text
  if (!(node instanceof HTMLElement)) return ""
  const tag = tagOf(node)
  if (tag === "br") return " "
  const text = node.childNodes.map(inline).join("")
  return BLOCK.has(tag) || tag === "td" || tag === "th" ? ` ${text} ` : text
}
const oneLine = (node: Node) => cleanText(inline(node).replace(/\s+/g, " "))

const span = (el: HTMLElement, name: string) => Math.min(Math.max(Number(el.getAttribute(name)) || 1, 1), 200)

/** Bảng → Markdown. Ô gộp được lặp lại ở từng dòng ("Học kỳ 1" có mặt ở mọi môn của học kỳ đó). */
function tableToMarkdown(table: HTMLElement): string {
  const grid: string[][] = []
  table.querySelectorAll("tr").forEach((tr, r) => {
    grid[r] ??= []
    let c = 0
    for (const cell of tr.childNodes) {
      if (!(cell instanceof HTMLElement) || !/^t[dh]$/.test(tagOf(cell))) continue
      while (grid[r][c] !== undefined) c++
      const items = cell.querySelectorAll("li").map(oneLine).filter(Boolean)
      const text = (items.length > 1 ? items.join("; ") : oneLine(cell)).replace(/\|/g, "\\|")
      const [rows, cols] = [span(cell, "rowspan"), span(cell, "colspan")]
      for (let i = 0; i < rows; i++) {
        for (let j = 0; j < cols; j++) (grid[r + i] ??= [])[c + j] = text
      }
      c += cols
    }
  })
  const width = Math.max(0, ...grid.map((r) => r.length))
  const rows = grid.map((r) => Array.from({ length: width }, (_, i) => r[i] ?? "")).filter((r) => r.some(Boolean))
  if (!rows.length) return ""
  const line = (r: string[]) => `| ${r.map((c) => c || " ").join(" | ")} |`
  const head = [line(rows[0]), `| ${Array(width).fill("---").join(" | ")} |`]
  const parts: string[][] = [[...head]]
  let size = head.join("\n").length
  for (const row of rows.slice(1).map(line)) {
    const last = parts[parts.length - 1]
    if (last.length > head.length && size + row.length > TABLE_CHARS) {
      parts.push([...head, row])
      size = head.join("\n").length + row.length
    } else {
      last.push(row)
      size += row.length + 1
    }
  }
  return parts.map((p) => p.join("\n")).join("\n\n")
}

function toMarkdown(root: HTMLElement, title: string): string {
  const out: string[] = []
  let level = 2 // cấp của tiêu đề gần nhất; tiêu đề cấp 1 dành cho tên trang
  let line = ""
  const push = (s: string) => {
    // Khối giống hệt khối ngay trước thường là bản lặp cho điện thoại/máy tính
    if (s && s !== out[out.length - 1]) out.push(s)
  }
  const flush = () => {
    // Dấu # hoặc | ở đầu câu thường không phải là tiêu đề hay bảng
    push(cleanText(line.replace(/\s+/g, " ")).replace(/^(#{1,6}\s|\|)/, "\\$1"))
    line = ""
  }
  const heading = (n: number, el: HTMLElement) => {
    flush()
    const text = oneLine(el)
    if (text && text !== title) push(`${"#".repeat(Math.min(n, 6))} ${text}`)
  }
  const list = (el: HTMLElement, depth: number): string[] =>
    el.childNodes.flatMap((li, i) => {
      if (!(li instanceof HTMLElement)) return []
      if (tagOf(li) !== "li") return list(li, depth)
      const nested = li.childNodes.filter((c): c is HTMLElement => c instanceof HTMLElement && /^[uo]l$/.test(tagOf(c)))
      const own = cleanText(li.childNodes.filter((c) => !nested.includes(c as HTMLElement)).map(inline).join("").replace(/\s+/g, " "))
      const mark = tagOf(el) === "ol" ? `${el.childNodes.slice(0, i + 1).filter((c) => c instanceof HTMLElement && tagOf(c) === "li").length}.` : "-"
      return [...(own ? [`${"  ".repeat(depth)}${mark} ${own}`] : []), ...nested.flatMap((n) => list(n, depth + 1))]
    })

  const walk = (node: Node) => {
    if (node instanceof TextNode) {
      line += node.text
      return
    }
    if (!(node instanceof HTMLElement)) return
    const tag = tagOf(node)
    const h = /^h([1-6])$/.exec(tag)
    if (h) {
      level = Math.max(2, Number(h[1]))
      heading(level, node)
    } else if (tag === "summary" || ((tag === "button" || node.getAttribute("role") === "button") && node.getAttribute("aria-controls"))) {
      heading(level + 1, node) // tên của mục bấm để mở ra
    } else if (tag === "button") {
      return
    } else if (tag === "br") {
      flush()
    } else if (tag === "table" && !node.querySelector("table") && node.querySelectorAll("td, th").length > 1) {
      flush()
      push(tableToMarkdown(node))
    } else if ((tag === "ul" || tag === "ol") && !node.querySelector("table, h1, h2, h3, h4, h5, h6")) {
      flush()
      push(list(node, 0).join("\n"))
    } else if (BLOCK.has(tag) || /^t(able|body|head|foot|r|d|h)$/.test(tag)) {
      flush()
      node.childNodes.forEach(walk)
      flush()
    } else {
      node.childNodes.forEach(walk)
    }
  }
  walk(root)
  flush()
  return out.join("\n\n")
}

function pageTitle(root: HTMLElement): string {
  const meta = (p: string) => cleanText(root.querySelector(`meta[property="${p}"]`)?.getAttribute("content") ?? "")
  const raw = meta("og:title") || (root.querySelector("title") ? oneLine(root.querySelector("title")!) : "")
  // Thẻ <title> thường có thêm tên website ở cuối: lấy tiêu đề trong bài nếu trùng phần đầu
  const inPage = root
    .querySelectorAll("h1, h2")
    .map(oneLine)
    .find((t) => t.length >= 10 && raw.toLowerCase().startsWith(t.toLowerCase()))
  if (inPage) return inPage
  const site = meta("og:site_name")
  const short = site && raw.endsWith(site) ? raw.slice(0, -site.length).replace(/[\s|–—-]+$/, "") : raw
  return short || (root.querySelector("h1") ? oneLine(root.querySelector("h1")!) : "")
}

const textLength = (el: HTMLElement) => oneLine(el).length

export function readWebPage(html: string): WebPage {
  const root = parseHtml(html, { comment: false })
  const title = pageTitle(root).slice(0, 300)
  const body = root.querySelector("body") ?? root
  body.querySelectorAll(NOISE).forEach((el) => el.remove())
  // <header> của website thì bỏ, <header> nằm trong bài viết thì giữ
  body.querySelectorAll("header").forEach((el) => {
    if (!el.closest("article, main")) el.remove()
  })
  const total = textLength(body)
  let content = body
  for (const selector of CONTENT) {
    const best = body.querySelectorAll(selector).reduce<{ el: HTMLElement; n: number } | null>((max, el) => {
      const n = textLength(el)
      return !max || n > max.n ? { el, n } : max
    }, null)
    // Khung quá nhỏ so với cả trang thường chỉ là một thẻ tóm tắt
    if (best && best.n >= MIN_CONTENT_CHARS && best.n >= total * 0.3) {
      content = best.el
      break
    }
  }
  return { title, markdown: toMarkdown(content, title) }
}
