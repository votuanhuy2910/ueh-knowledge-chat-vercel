/** Đọc chữ trong tệp PowerPoint và tệp văn bản: máy chủ dùng khi nhập tài liệu, trình duyệt dùng khi xem trước. */
import JSZip from "jszip"

export const cleanText = (s: string) =>
  s
    .normalize("NFC")
    .replace(/\u0000/g, "")
    .replace(/[ \t\u00a0]+/g, " ")
    .trim()

const decodeXml = (s: string) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&")

export interface Slide {
  number: number
  paragraphs: string[]
}

/** Chữ trong từng slide, theo thứ tự; slide không có chữ thì `paragraphs` rỗng. */
export async function readSlides(data: Uint8Array): Promise<Slide[]> {
  const zip = await JSZip.loadAsync(data)
  const names = Object.keys(zip.files)
    .map((name) => /^ppt\/slides\/slide(\d+)\.xml$/.exec(name))
    .filter((m): m is RegExpExecArray => !!m)
    .sort((a, b) => Number(a[1]) - Number(b[1]))
  const slides: Slide[] = []
  for (const [name, number] of names) {
    const xml = await zip.files[name].async("string")
    const paragraphs = [...xml.matchAll(/<a:p>([\s\S]*?)<\/a:p>/g)]
      .map((p) => cleanText([...p[1].matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((t) => decodeXml(t[1])).join("")))
      .filter(Boolean)
    slides.push({ number: Number(number), paragraphs })
  }
  return slides
}

export function decodeText(data: Uint8Array): string {
  if (data[0] === 0xff && data[1] === 0xfe) return new TextDecoder("utf-16le").decode(data.subarray(2))
  if (data[0] === 0xfe && data[1] === 0xff) return new TextDecoder("utf-16be").decode(data.subarray(2))
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(data)
  } catch {
    return new TextDecoder("windows-1258").decode(data) // mã hóa tiếng Việt cũ của Windows
  }
}
