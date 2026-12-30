"use client"

import { upload as blobUpload } from "@vercel/blob/client"
import { Check, FolderUp, Loader2, Plus, RotateCw, X } from "lucide-react"
import { type CSSProperties, useEffect, useId, useRef, useState } from "react"
import { toast } from "sonner"

import "./upload-panel.css"

import { CategoryInput } from "@/components/admin/category-input"
import { type FolderChoice, FolderSelect } from "@/components/admin/folder-select"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { api, authHeaders, uploadWithProgress } from "@/lib/api"
import { formatBytes } from "@/lib/format"
import type { DocumentItem } from "@/lib/types"
import { cn } from "@/lib/utils"

const ACCEPT = [".pdf", ".docx", ".pptx", ".txt", ".md"]
const MAX_MB = 50
/** Máy chủ nhận tối đa 20 tệp mỗi lần ghi vào danh sách: tải nhiều hơn thì tự chia đợt */
const BATCH = 20

/** waiting: chờ bấm tải; uploading: đang gửi; sent: đã gửi, chờ ghi vào danh sách; done: xong; failed: hỏng, bấm thử lại. */
type State = "waiting" | "uploading" | "sent" | "done" | "failed"
/** ref có sẵn nghĩa là tệp đã nằm trên nơi lưu trữ: thử lại thì không gửi tệp lần nữa. */
type Item = { id: number; file: File; state: State; loaded: number; error?: string; ref?: UploadedRef }
type UploadedRef = { key: string; filename: string; size: number }

/** Đường dẫn trên Vercel Blob: bỏ dấu tiếng Việt, ký tự lạ; máy chủ thêm hậu tố ngẫu nhiên. */
function blobPath(name: string) {
  const dot = name.lastIndexOf(".")
  const ext = name.slice(dot).toLowerCase()
  const base = name
    .slice(0, dot)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .toLowerCase()
  return `documents/${base || "tai-lieu"}${ext}`
}

let nextId = 1

const TAG: Record<string, string> = { pdf: "#d93025", docx: "#2563eb", pptx: "#c2410c", txt: "#64748b", md: "#475569" }
const extOf = (name: string) => name.slice(name.lastIndexOf(".") + 1).toLowerCase()

const brief = (name: string) => (name.length > 48 ? `${name.slice(0, 30)}…${name.slice(-14)}` : name)

function FileTile({ name, mini }: { name: string; mini?: boolean }) {
  const ext = extOf(name)
  return (
    <span className={cn("up-tile", mini && "up-tile-mini")} aria-hidden="true">
      <span style={{ background: TAG[ext] ?? TAG.txt }}>{ext.toUpperCase()}</span>
    </span>
  )
}

/** Tên dài thì cắt ở giữa, luôn thấy phần cuối và đuôi tệp. */
function FileName({ name }: { name: string }) {
  const cut = Math.max(0, name.lastIndexOf(".") - 6)
  return (
    <span className="flex min-w-0 text-sm font-medium" title={name}>
      <span className="truncate whitespace-pre">{name.slice(0, cut)}</span>
      <span className="shrink-0 whitespace-pre">{name.slice(cut)}</span>
    </span>
  )
}

const CLOUD = "M44 112 A34 34 0 0 1 38 45 A44.5 44.5 0 0 1 126 40 A36.2 36.2 0 0 1 130 112 Z"

function Cloud() {
  const id = useId()
  return (
    <svg className="up-cloud" viewBox="0 0 170 118" aria-hidden="true">
      <defs>
        <clipPath id={`${id}c`}>
          <path d={CLOUD} />
        </clipPath>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="0.2" y2="1">
          <stop offset="0" stopColor="#fff" />
          <stop offset="1" stopColor="#bcd5da" />
        </linearGradient>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.75" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g clipPath={`url(#${id}c)`}>
        <rect width="170" height="118" fill={`url(#${id}b)`} />
        <g className="up-liquid">
          <path
            className="up-wave"
            fill="currentColor"
            d="M0 0 Q21.25 -9 42.5 0 T85 0 T127.5 0 T170 0 T212.5 0 T255 0 V130 H0 Z"
          />
        </g>
        <ellipse cx="82" cy="24" rx="50" ry="18" fill={`url(#${id}s)`} />
      </g>
      <path d={CLOUD} fill="none" stroke="var(--primary)" strokeOpacity="0.28" strokeWidth="1.5" />
      <circle cx="85" cy="74" r="27" className="up-disc" />
      <path className="up-glyph up-arrow" pathLength={1} d="M85 88 V60 M73 71 L85 59 L97 71" />
      <path className="up-glyph up-check" pathLength={1} d="M73 75 L82 84 L98 66" />
    </svg>
  )
}

interface Props {
  categories: string[]
  folder: FolderChoice
  onUploaded: (docs: DocumentItem[]) => void
  /** Gọi khi đã đi hết các tệp, để tải lại danh sách */
  onFinished: () => void
}

export function UploadPanel({ categories, folder, onUploaded, onFinished }: Props) {
  const [items, setItems] = useState<Item[]>([])
  const [category, setCategory] = useState("")
  const [dragging, setDragging] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [storage, setStorage] = useState<"blob" | "local" | "missing" | null>(null)

  useEffect(() => {
    api<{ storage: "blob" | "local" | "missing" }>("/api/admin/system")
      .then((s) => setStorage(s.storage))
      .catch(() => setStorage(null))
  }, [])

  const browse = () => inputRef.current?.click()
  const patch = (id: number, change: Partial<Item>) =>
    setItems((list) => list.map((it) => (it.id === id ? { ...it, ...change } : it)))

  function addFiles(list: FileList | null) {
    if (!list) return
    const accepted: File[] = []
    const rejected: string[] = []
    for (const f of Array.from(list)) {
      if (!ACCEPT.includes(`.${extOf(f.name)}`)) rejected.push(`“${brief(f.name)}” sai định dạng`)
      else if (f.size > MAX_MB * 1024 * 1024) rejected.push(`“${brief(f.name)}” lớn hơn ${MAX_MB} MB`)
      else if (f.size === 0) rejected.push(`“${brief(f.name)}” rỗng`)
      else accepted.push(f)
    }
    setError(rejected.length ? `Đã bỏ qua: ${rejected.join("; ")}.` : null)
    const added = accepted.map((file): Item => ({ id: nextId++, file, state: "waiting", loaded: 0 }))
    setItems((prev) => {
      const kept = prev.filter((it) => it.state !== "done")
      const names = new Set(kept.map((it) => it.file.name + it.file.size))
      return [...kept, ...added.filter((it) => !names.has(it.file.name + it.file.size))]
    })
  }

  async function send(it: Item): Promise<UploadedRef> {
    const f = it.file
    if (storage === "blob") {
      const blob = await blobUpload(blobPath(f.name), f, {
        access: "private",
        handleUploadUrl: "/api/admin/documents/blob-token",
        headers: authHeaders(),
        multipart: f.size > 8 * 1024 * 1024,
        onUploadProgress: (e) => patch(it.id, { loaded: Math.min(e.loaded, f.size) }),
      })
      return { key: blob.pathname, filename: f.name, size: f.size }
    }
    const form = new FormData()
    form.append("file", f)
    return uploadWithProgress<UploadedRef>("/api/admin/documents/upload-local", form, (p) =>
      patch(it.id, { loaded: (p / 100) * f.size }),
    )
  }

  async function upload(batch: Item[]) {
    if (!batch.length || busy) return
    if (storage === "missing") {
      setError("Chưa kết nối Vercel Blob để lưu tệp. Xem hướng dẫn trong README (bước tạo Blob store).")
      return
    }
    setBusy(true)
    setError(null)
    const ids = new Set(batch.map((it) => it.id))
    setItems((list) => list.map((it) => (ids.has(it.id) ? { ...it, state: "waiting", error: undefined, loaded: it.ref ? it.file.size : 0 } : it)))
    const text = (e: unknown) => {
      const msg = (e as Error).message
      return /fetch|network/i.test(msg) ? "Lỗi mạng, chưa tải lên được" : msg
    }

    // Gửi lần lượt; một tệp hỏng không làm dừng các tệp còn lại
    let sent: { id: number; ref: UploadedRef }[] = []
    const gone = new Set<number>()
    const register = async () => {
      const part = sent
      sent = []
      if (!part.length) return
      const all = (change: Partial<Item>) => part.forEach((s) => patch(s.id, change))
      try {
        const docs = await api<DocumentItem[]>("/api/admin/documents", {
          method: "POST",
          json: { files: part.map((s) => s.ref), category: category.trim() || null, folder_id: folder.value },
        })
        all({ state: "done" })
        part.forEach((s) => gone.add(s.id))
        onUploaded(docs)
      } catch (e) {
        all({ state: "failed", error: text(e) })
      }
    }
    for (const it of batch) {
      try {
        patch(it.id, { state: "uploading" })
        const ref = it.ref ?? (await send(it))
        sent.push({ id: it.id, ref })
        patch(it.id, { state: "sent", ref, loaded: it.file.size })
      } catch (e) {
        patch(it.id, { state: "failed", error: text(e) })
      }
      if (sent.length === BATCH) await register()
    }
    await register()
    if (gone.size) {
      toast.success(`Đã tải lên ${gone.size} tài liệu. Hệ thống đang xử lý, vui lòng giữ trang mở.`)
      setTimeout(() => setItems((list) => list.filter((it) => !gone.has(it.id))), 2600)
    }
    setBusy(false)
    onFinished()
  }

  const open = items.filter((it) => it.state !== "done")
  const failed = items.filter((it) => it.state === "failed")
  const finished = items.length > 0 && !open.length
  const phase = busy ? "uploading" : finished ? "done" : "idle"
  const total = items.reduce((s, it) => s + it.file.size, 0)
  const loaded = items.reduce((s, it) => s + it.loaded, 0)
  const percent = finished ? 100 : busy ? Math.min(99, Math.round((loaded / total) * 100)) : 0
  const allFailed = !busy && failed.length > 0 && failed.length === open.length
  const step = Math.min(items.length, items.filter((it) => ["done", "sent", "failed"].includes(it.state)).length + 1)

  const title = busy ? "Đang tải lên" : finished ? "Đã tải lên xong" : allFailed ? `${failed.length} tệp chưa tải lên được` : "Tải tài liệu lên"
  const label = busy
    ? `Đang tải ${step}/${items.length}`
    : finished
      ? "Đã tải lên xong"
      : allFailed
        ? `Thử lại ${failed.length} tệp`
        : open.length
          ? `Tải lên ${open.length} tệp`
          : "Chọn tệp từ máy"
  const right = busy ? `${percent}%` : null

  // Ba thẻ đầu còn chờ nằm dưới đám mây; tệp gửi xong thì bay vào đám mây
  const waiting = items.filter((it) => it.state !== "done" && it.state !== "sent")
  const tray = items.filter((it) => !waiting.includes(it) || waiting.indexOf(it) < 3).slice(-6)
  const spread = (Math.min(waiting.length, 3) - 1) / 2

  return (
    <section
      aria-label="Tải tài liệu lên"
      className="grid grid-cols-[minmax(0,1fr)] gap-4 rounded-3xl bg-card p-5 text-card-foreground shadow-[0_1px_2px_rgb(15_23_42/0.04),0_24px_48px_-28px_rgb(0_71_79/0.35)] ring-1 ring-foreground/10"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-heading text-lg leading-snug font-semibold">{title}</h2>
          <p className="text-sm text-muted-foreground tabular-nums">
            {items.length ? `${items.length} tệp · ${formatBytes(total)}` : "Kéo thả hoặc chọn từ máy"}
          </p>
        </div>
        <span className="shrink-0 rounded-full border bg-card px-2.5 py-1 text-xs font-medium text-secondary-foreground shadow-sm">
          Tối đa {MAX_MB} MB
        </span>
      </div>

      <div
        className={cn("up-well", !busy && "cursor-pointer")}
        data-phase={phase}
        data-drag={dragging || undefined}
        style={{ "--level": finished ? 1 : busy ? 0.12 + percent * 0.0088 : 0.45 } as CSSProperties}
        onClick={() => !busy && browse()}
        onDragOver={(e) => {
          e.preventDefault()
          if (!busy) setDragging(true)
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false)
        }}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          if (!busy) addFiles(e.dataTransfer.files)
        }}
      >
        <Cloud />
        {[-1, 0, 1].map((x) => (
          <span key={x} className="up-beam" style={{ "--x": x, animationDelay: `${(x + 1) * 0.25}s` } as CSSProperties} aria-hidden="true" />
        ))}
        {items.length ? (
          <div className="up-tray" aria-hidden="true">
            {tray.map((it) => {
              const at = waiting.indexOf(it)
              return (
                <span key={it.id} data-gone={at < 0 || undefined} style={{ "--x": at < 0 ? 0 : at - spread } as CSSProperties}>
                  <FileTile name={it.file.name} />
                </span>
              )
            })}
          </div>
        ) : (
          <div className="absolute inset-x-3 bottom-4 text-center">
            <p className="font-heading font-semibold">{dragging ? "Thả ra để thêm tệp" : "Kéo thả tệp vào đây"}</p>
            <p className="mt-1 text-xs text-muted-foreground">PDF · Word (.docx) · PowerPoint (.pptx) · TXT · MD</p>
          </div>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={ACCEPT.join(",")}
        className="hidden"
        aria-label="Chọn tệp tài liệu"
        onChange={(e) => {
          addFiles(e.target.files)
          e.target.value = ""
        }}
      />

      {items.length > 0 && (
        <ul className="-mr-2 grid max-h-[19rem] auto-rows-max grid-cols-[minmax(0,1fr)] gap-2 overflow-y-auto pr-2 [scrollbar-width:thin]" aria-label="Tệp đã chọn">
          {items.map((it) => {
            const pct = Math.min(100, Math.round((it.loaded / it.file.size) * 100))
            const size = formatBytes(it.file.size)
            return (
              <li key={it.id} className="up-row flex items-center gap-3 px-3 py-2.5" data-state={it.state}>
                <FileTile name={it.file.name} mini />
                <div className="min-w-0 flex-1">
                  <FileName name={it.file.name} />
                  <p className={cn("text-xs text-muted-foreground tabular-nums", it.state === "failed" && "wrap-anywhere text-destructive")}>
                    {it.state === "failed"
                      ? it.error
                      : it.state === "uploading"
                        ? `${formatBytes(it.loaded)} / ${size}`
                        : `${size} · ${{ waiting: "Chờ tải lên", sent: "Đang hoàn tất…", done: "Đã tải lên" }[it.state]}`}
                  </p>
                  {it.state === "uploading" && (
                    <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-border" aria-hidden="true">
                      <span className="block h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${pct}%` }} />
                    </span>
                  )}
                </div>
                {it.state === "uploading" && <span className="shrink-0 text-sm font-semibold text-primary tabular-nums">{pct}%</span>}
                {it.state === "sent" && <Loader2 className="size-5 shrink-0 animate-spin text-primary" aria-hidden="true" />}
                {it.state === "done" && (
                  <span className="up-pop grid size-7 shrink-0 place-items-center rounded-full bg-success text-white">
                    <Check className="size-4" strokeWidth={3} aria-hidden="true" />
                  </span>
                )}
                {(it.state === "waiting" || it.state === "failed") && !busy && (
                  <span className="-mr-1.5 flex shrink-0 items-center">
                    {it.state === "failed" && (
                      <Button variant="ghost" size="icon" className="size-9 rounded-full text-primary" onClick={() => upload([it])} aria-label={`Thử lại ${it.file.name}`} title="Thử lại">
                        <RotateCw aria-hidden="true" />
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-9 rounded-full text-muted-foreground hover:text-destructive"
                      onClick={() => setItems((list) => list.filter((x) => x.id !== it.id))}
                      aria-label={`Bỏ ${it.file.name}`}
                      title="Bỏ tệp này"
                    >
                      <X aria-hidden="true" />
                    </Button>
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {open.length > 0 && !busy && (
        <Button variant="ghost" className="-my-1 h-9 justify-self-start rounded-full px-3 text-primary" onClick={browse}>
          <Plus aria-hidden="true" /> Thêm tệp
        </Button>
      )}

      <FolderSelect id="folder" choice={folder} disabled={busy} />

      <div className="grid gap-1.5">
        <Label htmlFor="category">Danh mục (không bắt buộc)</Label>
        <CategoryInput id="category" value={category} onChange={setCategory} categories={categories} placeholder="Ví dụ: Quy chế đào tạo, Học phí…" disabled={busy} className="rounded-xl" />
      </div>

      {error && (
        <p role="alert" className="text-sm wrap-anywhere text-destructive">
          {error}
        </p>
      )}

      {/* Nút chính, khi đang tải thì thành thanh tiến độ: chữ vẽ hai lớp để đổi màu đúng chỗ phần đã chạy tới */}
      <button
        type="button"
        disabled={busy || finished}
        onClick={() => (open.length ? upload(open) : browse())}
        className={cn(
          "relative h-13 overflow-hidden rounded-full text-[15px] font-semibold transition-[background-color,scale] duration-300 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:not-disabled:scale-[0.98]",
          busy ? "bg-muted" : finished ? "bg-success text-white" : allFailed ? "bg-destructive text-white" : "bg-primary text-primary-foreground hover:bg-primary/90",
        )}
      >
        <span className={cn("flex h-full items-center gap-2 px-6", busy ? "justify-between" : "justify-center")}>
          <span className="flex items-center gap-2">
            {!busy && (finished ? <Check className="size-5" aria-hidden="true" /> : allFailed ? <RotateCw className="size-4.5" aria-hidden="true" /> : <FolderUp className="size-5" aria-hidden="true" />)}
            {label}
          </span>
          {right && <span className="tabular-nums">{right}</span>}
        </span>
        {busy && (
          <span
            aria-hidden="true"
            className="absolute inset-0 flex items-center justify-between bg-primary px-6 text-primary-foreground transition-[clip-path] duration-300"
            style={{ clipPath: `inset(0 ${100 - percent}% 0 0)` }}
          >
            <span>{label}</span>
            <span className="tabular-nums">{right}</span>
          </span>
        )}
      </button>
      <p className="sr-only" role="status">
        {busy ? `Đang tải lên ${items.length} tệp` : finished ? "Đã tải lên xong" : failed.length ? `${failed.length} tệp chưa tải lên được` : ""}
      </p>
    </section>
  )
}
