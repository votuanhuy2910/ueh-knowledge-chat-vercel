/**
 * Tải nội dung từ một link do quản trị viên nhập.
 * Chỉ nhận http(s) thuộc các tên miền trong LINK_DOMAINS (kiểm tra lại ở mỗi lần chuyển hướng) và không
 * kết nối tới địa chỉ mạng nội bộ, để không ai dùng máy chủ này đọc những trang không công khai.
 */
import { createHash } from "node:crypto"
import { lookup } from "node:dns"
import http from "node:http"
import https from "node:https"
import { BlockList, isIP, type LookupFunction } from "node:net"

import { env } from "./env"
import { HttpError } from "./http"
import { readWebPage } from "./rag/webpage"

const TIMEOUT_MS = 25_000
const MAX_REDIRECTS = 5
const MAX_HTML_BYTES = 8 * 1024 * 1024
const MIN_TEXT = 100

export interface LinkContent {
  /** Địa chỉ cuối cùng sau khi chuyển hướng */
  url: string
  title: string
  filename: string
  data: Uint8Array
  hash: string
}

const blocked = new BlockList()
for (const [net, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3],
] as const) blocked.addSubnet(net, prefix, "ipv4")
const publicV6 = new BlockList()
publicV6.addSubnet("2000::", 3, "ipv6")

const isPublic = (ip: string) => (isIP(ip) === 4 ? !blocked.check(ip, "ipv4") : isIP(ip) === 6 && publicV6.check(ip, "ipv6"))

/** Phân giải tên miền rồi chỉ giữ địa chỉ công khai; kết nối dùng đúng các địa chỉ đã kiểm tra này. */
const safeLookup: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { ...options, all: true }, (err, list) => {
    if (err) return callback(err, "")
    const ok = list.filter((a) => isPublic(a.address))
    if (!ok.length) return callback(Object.assign(new Error("private address"), { code: "EPRIVATE" }), "")
    if (options.all) callback(null, ok)
    else callback(null, ok[0].address, ok[0].family)
  })
}

/** Chuẩn hóa link và kiểm tra tên miền. */
export function checkLink(input: string, base?: string): URL {
  let url: URL
  try {
    url = new URL(input, base)
  } catch {
    throw new HttpError(400, "Link không hợp lệ.")
  }
  if (!/^https?:$/.test(url.protocol)) throw new HttpError(400, "Link phải bắt đầu bằng http:// hoặc https://.")
  const host = url.hostname.toLowerCase()
  if (!env.linkDomains.some((d) => host === d || host.endsWith(`.${d}`))) {
    throw new HttpError(400, `Chỉ nhận link thuộc ${env.linkDomains.join(", ")} (link này thuộc ${host}).`)
  }
  if (url.port || url.username || url.password) throw new HttpError(400, "Link không được chứa cổng hoặc mật khẩu.")
  url.hash = ""
  for (const key of [...url.searchParams.keys()]) {
    if (/^(utm_\w+|fbclid|gclid)$/i.test(key)) url.searchParams.delete(key)
  }
  if (url.href.length > 2000) throw new HttpError(400, "Link quá dài.")
  return url
}

const REASONS: Record<string, string> = {
  ENOTFOUND: "Không tìm thấy website này. Kiểm tra lại link.",
  EPRIVATE: "Link này trỏ tới địa chỉ mạng nội bộ nên không lấy được.",
  ECONNREFUSED: "Website từ chối kết nối.",
  ECONNRESET: "Website ngắt kết nối giữa chừng. Vui lòng thử lại.",
}

interface Reply {
  status: number
  type: string
  location: string | undefined
  body: Buffer
}

function request(url: URL, signal: AbortSignal): Promise<Reply> {
  return new Promise((resolve, reject) => {
    const req = (url.protocol === "https:" ? https : http).get(
      url,
      {
        lookup: safeLookup,
        signal,
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; KnowledgeChat/1.0)",
          Accept: "text/html,application/xhtml+xml,application/pdf;q=0.9,*/*;q=0.5",
          "Accept-Language": "vi,en;q=0.5",
          "Accept-Encoding": "identity",
        },
      },
      (res) => {
        const status = res.statusCode ?? 0
        const type = (res.headers["content-type"] ?? "").toLowerCase()
        if (status !== 200) {
          res.resume()
          resolve({ status, type, location: res.headers.location, body: Buffer.alloc(0) })
          return
        }
        const max = type.includes("html") ? MAX_HTML_BYTES : env.maxUploadMb * 1024 * 1024
        const parts: Buffer[] = []
        let size = 0
        res.on("data", (d: Buffer) => {
          size += d.length
          if (size > max) req.destroy(new HttpError(413, `Nội dung của link lớn hơn ${Math.round(max / 1024 / 1024)} MB.`))
          else parts.push(d)
        })
        res.on("end", () => resolve({ status, type, location: undefined, body: Buffer.concat(parts) }))
        res.on("error", reject)
      },
    )
    req.on("error", reject)
  })
}

async function download(input: string): Promise<{ url: URL; type: string; body: Buffer }> {
  const signal = AbortSignal.timeout(TIMEOUT_MS)
  let url = checkLink(input)
  try {
    for (let i = 0; i <= MAX_REDIRECTS; i++) {
      const res = await request(url, signal)
      if (res.status >= 300 && res.status < 400 && res.location) {
        url = checkLink(res.location, url.href)
        continue
      }
      if (res.status === 401 || res.status === 403) throw new HttpError(422, "Trang này cần đăng nhập hoặc chặn truy cập tự động.")
      if (res.status === 404 || res.status === 410) throw new HttpError(422, "Trang này không còn tồn tại (lỗi 404).")
      if (res.status !== 200) throw new HttpError(422, `Website trả về lỗi ${res.status}. Vui lòng thử lại sau.`)
      return { url, type: res.type, body: res.body }
    }
  } catch (e) {
    if (e instanceof HttpError) throw e
    if (signal.aborted) throw new HttpError(422, "Website phản hồi quá chậm. Vui lòng thử lại sau.")
    const code = (e as NodeJS.ErrnoException).code ?? ""
    console.warn("[link] Không tải được", url.href, code || e)
    const reason = /CERT|SSL|TLS|SIGNATURE/.test(code) ? "Chứng chỉ bảo mật (HTTPS) của website bị lỗi." : REASONS[code]
    throw new HttpError(422, reason ?? "Không kết nối được tới website này.")
  }
  throw new HttpError(422, "Link chuyển hướng quá nhiều lần.")
}

const FILE_TYPES: Record<string, string> = {
  "application/pdf": ".pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": ".pptx",
}

function decodeHtml(body: Buffer, type: string): string {
  const charset =
    /charset=["']?([\w-]+)/.exec(type)?.[1] ?? /<meta[^>]+charset=["']?([\w-]+)/i.exec(body.subarray(0, 4096).toString("latin1"))?.[1]
  try {
    return new TextDecoder(charset ?? "utf-8").decode(body)
  } catch {
    return new TextDecoder().decode(body)
  }
}

const safeName = (s: string) =>
  s
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 150)
    .trim() || "trang-web"

const sha256 = (data: Uint8Array) => createHash("sha256").update(data).digest("hex")

/** Trang web thành tệp .md; link trỏ thẳng tới tệp PDF/Word/PowerPoint thì giữ nguyên tệp. */
export async function fetchLink(input: string): Promise<LinkContent> {
  const { url, type, body } = await download(input)
  const mime = type.split(";")[0].trim()
  let last = url.pathname.split("/").filter(Boolean).pop() ?? ""
  try {
    last = decodeURIComponent(last)
  } catch {
    /* giữ nguyên */
  }
  const ext = FILE_TYPES[mime] ?? (mime === "application/octet-stream" ? /\.(pdf|docx|pptx)$/i.exec(last)?.[0].toLowerCase() : undefined)
  if (ext) {
    if (!body.length) throw new HttpError(422, "Tệp của link này rỗng.")
    const title = safeName(last.replace(/\.(pdf|docx|pptx)$/i, ""))
    return { url: url.href, title, filename: title + ext, data: body, hash: sha256(body) }
  }
  if (!/^(text\/html|application\/xhtml\+xml)$/.test(mime)) {
    throw new HttpError(422, "Link này không phải trang web hay tệp PDF, Word (.docx), PowerPoint (.pptx).")
  }
  const page = readWebPage(decodeHtml(body, type))
  if (page.markdown.replace(/[^\p{L}\p{N}]/gu, "").length < MIN_TEXT) {
    throw new HttpError(422, "Trang này gần như không có chữ: có thể cần đăng nhập, chỉ có hình ảnh, hoặc nội dung chỉ hiện trong trình duyệt.")
  }
  const title = page.title || url.hostname + url.pathname
  const data = new TextEncoder().encode(`# ${title}\n\nNguồn: ${url.href}\n\n${page.markdown}\n`)
  return { url: url.href, title, filename: `${safeName(title)}.md`, data, hash: sha256(data) }
}
