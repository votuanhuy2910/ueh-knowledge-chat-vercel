/**
 * Lưu tệp gốc của tài liệu.
 * - Có BLOB_READ_WRITE_TOKEN (Vercel Blob): tệp ở chế độ private, chỉ máy chủ đọc được.
 * - Chạy trên máy: thư mục .data/uploads.
 */
import { del, get, put } from "@vercel/blob"

import { env } from "./env"

export type StorageMode = "blob" | "local"

export function storageMode(): StorageMode {
  if (env.blobToken) return "blob"
  if (env.isVercel) {
    throw new Error("Chưa kết nối Vercel Blob. Hãy tạo Blob store trong Vercel → Storage rồi deploy lại.")
  }
  return "local"
}

/** Tên tệp an toàn cho đường dẫn lưu trữ: bỏ dấu tiếng Việt, chỉ giữ chữ, số, gạch nối. */
export function storageKeyFor(filename: string): string {
  const dot = filename.lastIndexOf(".")
  const ext = dot >= 0 ? filename.slice(dot).toLowerCase() : ""
  const base = (dot >= 0 ? filename.slice(0, dot) : filename)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .toLowerCase()
  return `documents/${base || "tai-lieu"}${ext}`
}

async function localPath(key: string) {
  const path = await import("node:path")
  const root = path.join(process.cwd(), ".data", "uploads")
  const full = path.resolve(root, key)
  if (!full.startsWith(root + path.sep)) throw new Error("Đường dẫn tệp không hợp lệ.")
  return full
}

export async function saveLocal(key: string, data: Uint8Array): Promise<string> {
  const fs = await import("node:fs/promises")
  const path = await import("node:path")
  const { randomUUID } = await import("node:crypto")
  // Thêm hậu tố ngẫu nhiên giống Vercel Blob để không ghi đè tệp trùng tên
  const unique = key.replace(/(\.[a-z0-9]+)?$/, (ext) => `-${randomUUID().slice(0, 8)}${ext}`)
  const full = await localPath(unique)
  await fs.mkdir(path.dirname(full), { recursive: true })
  await fs.writeFile(full, data)
  return unique
}

/** Lưu tệp do máy chủ tạo ra (nội dung lấy từ link). Trả về đường dẫn lưu trữ. */
export async function saveFile(filename: string, data: Uint8Array): Promise<string> {
  const key = storageKeyFor(filename)
  if (storageMode() === "local") return saveLocal(key, data)
  return (await put(key, Buffer.from(data), { access: "private", addRandomSuffix: true })).pathname
}

export async function readFile(key: string): Promise<Uint8Array> {
  if (storageMode() === "blob") {
    const res = await get(key, { access: "private" })
    if (!res || res.statusCode !== 200) throw new Error("Không đọc được tệp gốc trên Vercel Blob.")
    return new Uint8Array(await new Response(res.stream).arrayBuffer())
  }
  const fs = await import("node:fs/promises")
  return new Uint8Array(await fs.readFile(await localPath(key)))
}

/** Luồng dữ liệu để tải tệp về (không đọc hết vào bộ nhớ khi dùng Blob). */
export async function openFile(key: string): Promise<{ stream: ReadableStream<Uint8Array>; size: number | null } | null> {
  if (storageMode() === "blob") {
    const res = await get(key, { access: "private" })
    if (!res || res.statusCode !== 200) return null
    return { stream: res.stream, size: res.blob.size }
  }
  try {
    const data = await readFile(key)
    return { stream: new Response(data as BodyInit).body!, size: data.byteLength }
  } catch {
    return null
  }
}

export async function deleteFile(key: string) {
  try {
    if (storageMode() === "blob") await del(key)
    else await (await import("node:fs/promises")).unlink(await localPath(key))
  } catch (e) {
    console.warn("[storage] Không xóa được tệp", key, e)
  }
}

/** Xóa nhiều tệp; tệp nào không xóa được thì bỏ qua (đã ghi log). */
export async function deleteFiles(keys: string[]) {
  const BATCH = 20
  for (let i = 0; i < keys.length; i += BATCH) await Promise.all(keys.slice(i, i + BATCH).map(deleteFile))
}
