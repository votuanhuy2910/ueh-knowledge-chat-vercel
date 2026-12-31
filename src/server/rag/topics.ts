/**
 * Nhận ra câu hỏi nhắc tới nhiều tài liệu ("Phân biệt ngành Marketing và Công nghệ Marketing?") để tìm riêng cho
 * từng bên. Tìm chung một lần thì tài liệu lặp lại từ khóa nhiều nhất chiếm hết chỗ, bên kia không có đoạn nào.
 */
export interface DocName {
  id: number
  title: string
  filename: string
}

export interface Topic {
  text: string
  /** Tài liệu nói riêng về chủ đề này; rỗng khi không nhận ra từ tên tài liệu */
  documentIds: number[]
}

const MAX_TOPICS = 4

/** Chữ thường, chỉ còn các từ cách nhau một dấu cách, có dấu cách ở hai đầu để so khớp trọn từ. */
const words = (s: string) => ` ${(s.normalize("NFC").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).join(" ")} `

/** Tên gọn: "20 - Marketing.md" và "Cử nhân … chương trình Marketing (Chương trình Tiếng Việt)" → "marketing". */
function subjects(doc: DocName): string[] {
  const stem = doc.filename.replace(/\.[^.]+$/, "").replace(/^\s*\d+\s*[-–._]\s*/, "")
  const title = doc.title.replace(/\([^)]*\)/g, " ")
  return [stem, title.replace(/^.*(?:chương trình|ngành)\s+(?=\S)/iu, "")].map(words).filter((s) => s.trim().length >= 3)
}

/** Các tài liệu được gọi tên trong câu. Tên dài xét trước, để "Công nghệ Marketing" không bị tính là "Marketing". */
function mentioned(text: string, docs: DocName[]): Topic[] {
  const bySubject = new Map<string, Set<number>>()
  for (const d of docs) for (const s of subjects(d)) bySubject.set(s, (bySubject.get(s) ?? new Set()).add(d.id))

  // Tên trường có chữ "Kinh tế", trùng tên một ngành
  let rest = words(text).replaceAll(" đại học kinh tế ", " | ")
  const found: (Topic & { at: number })[] = []
  for (const [subject, ids] of [...bySubject].sort((a, b) => b[0].length - a[0].length)) {
    const at = rest.indexOf(subject)
    if (at < 0) continue
    // Giữ nguyên độ dài để vị trí của các tên tìm thấy sau vẫn đúng
    while (rest.includes(subject)) rest = rest.replace(subject, ` ${"|".repeat(subject.length - 2)} `)
    if (found.some((t) => [...ids].every((id) => t.documentIds.includes(id)))) continue
    found.push({ text: subject.trim(), documentIds: [...ids], at })
  }
  return found.sort((a, b) => a.at - b.at).map(({ text, documentIds }) => ({ text, documentIds }))
}

const COMPARE = /phân biệt|so sánh|so với|khác (?:nhau|biệt|gì|với|thế nào|như thế nào|ở)|giống (?:nhau|và khác)|điểm (?:giống|khác)|nên (?:chọn|học|theo) .+ (?:hay|hoặc) /iu
const LEAD = /^.*?(?:phân biệt|so sánh|giữa|nên (?:chọn|học|theo))\s+(?:giữa\s+)?/iu
const TAIL = /\s+(?:(?:có\s+)?(?:gì\s+)?(?:khác|giống)(?:\s+(?:nhau|biệt|gì|thế nào|như thế nào|ở)).*|như thế nào|thế nào|ra sao)\s*$/iu

/** Tách các vế của câu so sánh khi tên trong câu không trùng tên tài liệu. */
function split(question: string): string[] {
  const q = question.normalize("NFC").replace(/[?!.]+\s*$/, "")
  if (!COMPARE.test(`${q} `)) return []
  const body = q.replace(LEAD, "")
  // "với", "hay" tách rõ hai vế; "và" có thể nằm ngay trong tên nên chỉ dùng khi không còn cách khác
  for (const sep of [/\s+(?:so với|khác gì(?: với| so với)?|khác với|với|hay|hoặc|vs\.?)\s+/iu, /\s+và\s+|\s*,\s*/iu]) {
    const parts = body
      .split(sep)
      .map((p) => p.replace(TAIL, "").trim())
      .filter((p) => words(p).trim().length >= 2)
    if (parts.length >= 2) return parts
  }
  return []
}

/** Trả về từ 2 chủ đề trở lên khi cần tìm riêng từng bên; mảng rỗng khi tìm chung như bình thường. */
export function findTopics(question: string, docs: DocName[]): Topic[] {
  const named = mentioned(question, docs)
  if (named.length >= 2) return named.slice(0, MAX_TOPICS)
  const parts = split(question)
  return parts.slice(0, MAX_TOPICS).map((text) => ({ text, documentIds: mentioned(text, docs)[0]?.documentIds ?? [] }))
}
