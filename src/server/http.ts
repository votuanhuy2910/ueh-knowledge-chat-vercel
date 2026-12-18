/** Tiện ích chung cho các Route Handler: lỗi có thông báo tiếng Việt, kiểm tra dữ liệu, bọc xử lý lỗi. */

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

export const json = (data: unknown, status = 200) => Response.json(data, { status })
export const noContent = () => new Response(null, { status: 204 })

type Handler<C> = (req: Request, ctx: C) => Promise<Response>

/** Bọc handler: trả lỗi dạng `{ detail }` mà giao diện đang dùng, ghi log lỗi không lường trước. */
export function route<C = unknown>(fn: Handler<C>): Handler<C> {
  return async (req, ctx) => {
    try {
      return await fn(req, ctx)
    } catch (e) {
      if (e instanceof HttpError) return json({ detail: e.message }, e.status)
      console.error(`[api] ${req.method} ${new URL(req.url).pathname}`, e)
      const msg = e instanceof Error && /DATABASE_URL|Neon|Blob/.test(e.message) ? e.message : null
      return json({ detail: msg ?? "Đã có lỗi xảy ra ở máy chủ. Vui lòng thử lại." }, 500)
    }
  }
}

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  try {
    const body = await req.json()
    if (body && typeof body === "object" && !Array.isArray(body)) return body as Record<string, unknown>
  } catch {
    /* rơi xuống lỗi bên dưới */
  }
  throw new HttpError(400, "Dữ liệu gửi lên không hợp lệ.")
}

export function str(
  body: Record<string, unknown>,
  key: string,
  opts: { min?: number; max?: number; optional?: boolean; label?: string } = {},
): string | undefined {
  const v = body[key]
  if (v === undefined || v === null) {
    if (opts.optional) return undefined
    throw new HttpError(400, `Thiếu ${opts.label ?? key}.`)
  }
  if (typeof v !== "string") throw new HttpError(400, `${opts.label ?? key} không hợp lệ.`)
  if (opts.min !== undefined && v.trim().length < opts.min) {
    throw new HttpError(400, opts.min <= 1 ? `${opts.label ?? key} không được để trống.` : `${opts.label ?? key} cần ít nhất ${opts.min} ký tự.`)
  }
  if (opts.max !== undefined && v.length > opts.max) throw new HttpError(400, `${opts.label ?? key} quá dài (tối đa ${opts.max} ký tự).`)
  return v
}

export const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)

export function intParam(value: string): number {
  const n = Number(value)
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(404, "Không tìm thấy.")
  return n
}
