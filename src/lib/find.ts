/** Tìm chữ tiếng Việt: gõ không dấu thì bỏ qua dấu ("hoc phi" ra "học phí"), gõ có dấu thì phải đúng dấu. */
const MARKS = /[\u0300-\u036f]/g

const dropMarks = (s: string) => s.normalize("NFD").replace(MARKS, "").replace(/[đĐ]/g, "d").toLowerCase()

export interface Needle {
  text: string
  /** Người dùng gõ không dấu */
  loose: boolean
}

export function toNeedle(query: string): Needle {
  const exact = query.normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase()
  const loose = dropMarks(exact)
  return { text: exact === loose ? loose : exact, loose: exact === loose }
}

/** Dạng không dấu của từ khóa, dùng để lọc trước ở cơ sở dữ liệu. */
export const looseText = (query: string) => dropMarks(query.replace(/\s+/g, " ").trim())

/** Các vị trí [đầu, cuối) của từ khóa trong văn bản gốc. */
export function findAll(source: string, needle: Needle): [number, number][] {
  if (!needle.text) return []
  let folded = ""
  const starts: number[] = []
  const ends: number[] = []
  // Một chữ có thể gồm nhiều ký tự (chữ cái + dấu rời), nên ghi lại vị trí gốc của từng ký tự sau khi đổi
  for (const m of source.matchAll(/\s+|[^\s][\u0300-\u036f]*/gu)) {
    const unit = /^\s/.test(m[0]) ? " " : needle.loose ? dropMarks(m[0]) : m[0].normalize("NFC").toLowerCase()
    for (let i = 0; i < unit.length; i++) {
      starts.push(m.index)
      ends.push(m.index + m[0].length)
    }
    folded += unit
  }
  const found: [number, number][] = []
  for (let at = folded.indexOf(needle.text); at >= 0; at = folded.indexOf(needle.text, at + needle.text.length)) {
    found.push([starts[at], ends[at + needle.text.length - 1]])
  }
  return found
}
