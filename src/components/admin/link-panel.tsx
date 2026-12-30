"use client"

import { AlertCircle, Check, Link2, Loader2, RotateCw } from "lucide-react"
import { useEffect, useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { api } from "@/lib/api"
import type { DocumentItem } from "@/lib/types"
import { cn } from "@/lib/utils"

const MAX_LINKS = 100

type State = "waiting" | "loading" | "done" | "failed"
type Item = { url: string; state: State; title?: string; error?: string }

/** Mỗi dòng (hoặc khoảng trắng) một link; thiếu https:// thì tự thêm; bỏ link trùng. */
const readLinks = (text: string) => [
  ...new Set(
    text
      .split(/\s+/)
      .filter(Boolean)
      .map((s) => (/^[a-z][a-z\d+.-]*:/i.test(s) ? s : `https://${s}`)),
  ),
]

interface Props {
  categories: string[]
  onAdded: (docs: DocumentItem[]) => void
  /** Gọi khi đã đi hết các link, để tải lại danh sách */
  onFinished: () => void
}

export function LinkPanel({ categories, onAdded, onFinished }: Props) {
  const [text, setText] = useState("")
  const [category, setCategory] = useState("")
  const [items, setItems] = useState<Item[]>([])
  const [busy, setBusy] = useState(false)
  const [domains, setDomains] = useState<string[]>([])

  useEffect(() => {
    api<{ link_domains: string[] }>("/api/admin/system")
      .then((s) => setDomains(s.link_domains))
      .catch(() => {})
  }, [])

  const links = readLinks(text)
  const tooMany = links.length > MAX_LINKS
  const failed = items.filter((it) => it.state === "failed")
  const finished = items.filter((it) => it.state === "done" || it.state === "failed").length

  async function add(urls: string[]) {
    if (busy || !urls.length) return
    setBusy(true)
    setText("")
    setItems(urls.map((url) => ({ url, state: "waiting" })))
    const patch = (url: string, change: Partial<Item>) =>
      setItems((list) => list.map((it) => (it.url === url ? { ...it, ...change } : it)))

    // Lấy lần lượt để không dồn dập vào website; một link hỏng không làm dừng các link còn lại
    let added = 0
    for (const url of urls) {
      patch(url, { state: "loading" })
      try {
        const doc = await api<DocumentItem>("/api/admin/documents/links", {
          method: "POST",
          json: { url, category: category.trim() || null },
        })
        added++
        patch(url, { state: "done", title: doc.title })
        onAdded([doc])
      } catch (e) {
        patch(url, { state: "failed", error: (e as Error).message })
      }
    }
    if (added) toast.success(`Đã thêm ${added} link. Hệ thống đang xử lý, vui lòng giữ trang mở.`)
    setBusy(false)
    onFinished()
  }

  return (
    <section
      aria-label="Thêm tài liệu từ link"
      className="grid grid-cols-[minmax(0,1fr)] gap-4 rounded-3xl bg-card p-5 text-card-foreground shadow-[0_1px_2px_rgb(15_23_42/0.04),0_24px_48px_-28px_rgb(0_71_79/0.35)] ring-1 ring-foreground/10"
    >
      <div>
        <h2 className="font-heading text-lg leading-snug font-semibold">Thêm từ link</h2>
        <p className="text-sm text-muted-foreground">Hệ thống lấy phần chữ của trang web, hoặc tệp PDF, Word, PowerPoint nếu link trỏ thẳng tới tệp.</p>
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="links">Link, mỗi dòng một link</Label>
        <Textarea
          id="links"
          rows={6}
          placeholder={"https://tuyensinh.ueh.edu.vn/bai-viet/…"}
          className="max-h-72 min-h-36 rounded-xl break-all"
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={busy}
          spellCheck={false}
          aria-invalid={tooMany || undefined}
          aria-describedby="links-help"
        />
        <p id="links-help" className={cn("text-xs text-muted-foreground", tooMany && "text-destructive")}>
          {tooMany
            ? `Tối đa ${MAX_LINKS} link mỗi lần, bạn đang nhập ${links.length} link.`
            : domains.length
              ? `Chỉ nhận trang công khai thuộc ${domains.join(", ")}.`
              : "Chỉ nhận trang công khai."}
        </p>
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="link-category">Danh mục (không bắt buộc)</Label>
        <Input
          id="link-category"
          list="link-category-options"
          placeholder="Ví dụ: Chương trình đào tạo"
          className="h-10 rounded-xl"
          value={category}
          maxLength={200}
          onChange={(e) => setCategory(e.target.value)}
          disabled={busy}
        />
        <datalist id="link-category-options">
          {categories.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </div>

      <Button className="h-12 rounded-full text-[15px] font-semibold" disabled={busy || !links.length || tooMany} onClick={() => add(links)}>
        {busy ? <Loader2 className="size-5 animate-spin" aria-hidden="true" /> : <Link2 className="size-5" aria-hidden="true" />}
        {busy ? `Đang lấy ${Math.min(finished + 1, items.length)}/${items.length}` : links.length ? `Thêm ${links.length} link` : "Thêm link"}
      </Button>

      {items.length > 0 && (
        <ul className="-mr-2 grid max-h-80 grid-cols-[minmax(0,1fr)] gap-2 overflow-y-auto pr-2 [scrollbar-width:thin]" aria-label="Kết quả thêm link">
          {items.map((it) => (
            <li
              key={it.url}
              className={cn("flex items-start gap-2.5 rounded-xl border bg-muted/40 px-3 py-2.5", it.state === "failed" && "border-destructive/30 bg-destructive/5")}
            >
              <span className="mt-0.5 shrink-0" aria-hidden="true">
                {it.state === "done" ? (
                  <Check className="size-4 text-success" strokeWidth={3} />
                ) : it.state === "failed" ? (
                  <AlertCircle className="size-4 text-destructive" />
                ) : (
                  <Loader2 className={cn("size-4 text-muted-foreground", it.state === "loading" && "animate-spin text-primary")} />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium" title={it.url}>
                  {it.title ?? it.url.replace(/^https?:\/\//, "")}
                </p>
                <p className={cn("text-xs text-muted-foreground", it.state === "failed" && "wrap-anywhere text-destructive")}>
                  {{ waiting: "Đang chờ", loading: "Đang lấy nội dung…", done: "Đã thêm vào danh sách", failed: it.error }[it.state]}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
      {failed.length > 0 && !busy && (
        <Button variant="ghost" className="-my-1 h-9 justify-self-start rounded-full px-3 text-primary" onClick={() => add(failed.map((it) => it.url))}>
          <RotateCw aria-hidden="true" /> Thử lại {failed.length} link lỗi
        </Button>
      )}
      <p className="sr-only" role="status">
        {busy ? `Đang lấy ${items.length} link` : items.length ? `Đã thêm ${items.length - failed.length} link, ${failed.length} link lỗi` : ""}
      </p>
    </section>
  )
}
