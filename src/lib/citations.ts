import type { Source } from "./types"

// Mô hình ghi số nguồn theo nhiều kiểu: "[1]", "[1, 2]", "【1】", "【1†L3-L5】"
const CITATION = /\[(\d{1,2}(?:\s*[,;]\s*\d{1,2})*)\](?!\()|【(\d{1,2})[^】]*】/g

const numbersOf = (list: string) => list.split(/[,;]/).map((n) => Number(n.trim()))

/** Các đoạn thực sự được trích dẫn trong câu trả lời, theo thứ tự xuất hiện, không lặp. */
export function citedSources<T extends { n: number }>(text: string, sources: T[]): T[] {
  const cited = new Set<T>()
  for (const m of text.matchAll(CITATION)) {
    for (const n of numbersOf(m[1] ?? m[2])) {
      const s = sources.find((x) => x.n === n)
      if (s) cited.add(s)
    }
  }
  return [...cited]
}

/** Các tài liệu được trích dẫn trong câu trả lời; mỗi tài liệu chỉ có một lần (lấy đoạn được trích đầu tiên). */
export function citedDocuments(text: string, sources: Source[]): Source[] {
  const docs = new Map<number, Source>()
  for (const s of citedSources(text, sources)) if (!docs.has(s.document_id)) docs.set(s.document_id, s)
  return [...docs.values()]
}

/** Bỏ số nguồn khỏi câu trả lời (tên tài liệu được liệt kê riêng ở cuối). Số không khớp nguồn nào thì giữ nguyên. */
export function stripCitations(text: string, sources: Source[], streaming = false): string {
  const known = new Set(sources.map((s) => s.n))
  const clean = text.replace(new RegExp(`[ \\t]*(?:${CITATION.source})`, "g"), (m, a?: string, b?: string) =>
    numbersOf(a ?? b ?? "").some((n) => known.has(n)) ? "" : m,
  )
  // Đang trả lời: giấu số nguồn mới nhận được một nửa, ví dụ "[1" hoặc "【2†"
  return streaming ? clean.replace(/[ \t]*(?:\[[\d,;\s]*|【[^】]*)$/, "") : clean
}
