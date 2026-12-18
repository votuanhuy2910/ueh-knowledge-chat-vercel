"use client"

import { upload as blobUpload } from "@vercel/blob/client"
import { FileUp, Loader2, X } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import { api, authHeaders, uploadWithProgress } from "@/lib/api"
import { formatBytes } from "@/lib/format"
import type { DocumentItem } from "@/lib/types"
import { cn } from "@/lib/utils"

const ACCEPT = [".pdf", ".docx", ".pptx", ".txt", ".md"]
const MAX_MB = 50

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

interface Props {
  categories: string[]
  onUploaded: (docs: DocumentItem[]) => void
}

export function UploadPanel({ categories, onUploaded }: Props) {
  const [files, setFiles] = useState<File[]>([])
  const [category, setCategory] = useState("")
  const [dragging, setDragging] = useState(false)
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [storage, setStorage] = useState<"blob" | "local" | "missing" | null>(null)

  useEffect(() => {
    api<{ storage: "blob" | "local" | "missing" }>("/api/admin/system")
      .then((s) => setStorage(s.storage))
      .catch(() => setStorage(null))
  }, [])

  function addFiles(list: FileList | null) {
    if (!list) return
    const accepted: File[] = []
    const rejected: string[] = []
    for (const f of Array.from(list)) {
      const ext = f.name.slice(f.name.lastIndexOf(".")).toLowerCase()
      if (!ACCEPT.includes(ext)) rejected.push(`“${f.name}” sai định dạng`)
      else if (f.size > MAX_MB * 1024 * 1024) rejected.push(`“${f.name}” lớn hơn ${MAX_MB} MB`)
      else if (f.size === 0) rejected.push(`“${f.name}” rỗng`)
      else accepted.push(f)
    }
    setError(rejected.length ? `Đã bỏ qua: ${rejected.join("; ")}.` : null)
    setFiles((prev) => {
      const names = new Set(prev.map((p) => p.name + p.size))
      return [...prev, ...accepted.filter((f) => !names.has(f.name + f.size))]
    })
  }

  async function upload() {
    if (!files.length) return
    if (storage === "missing") {
      setError("Chưa kết nối Vercel Blob để lưu tệp. Xem hướng dẫn trong README (bước tạo Blob store).")
      return
    }
    setProgress(0)
    setError(null)
    try {
      // Tải từng tệp lên nơi lưu trữ, tiến độ tính theo tổng dung lượng
      const total = files.reduce((s, f) => s + f.size, 0)
      let done = 0
      const uploaded: UploadedRef[] = []
      for (const f of files) {
        const report = (loaded: number) => setProgress(Math.min(99, Math.round(((done + loaded) / total) * 100)))
        if (storage === "blob") {
          const blob = await blobUpload(blobPath(f.name), f, {
            access: "private",
            handleUploadUrl: "/api/admin/documents/blob-token",
            headers: authHeaders(),
            multipart: f.size > 8 * 1024 * 1024,
            onUploadProgress: (e) => report(e.loaded),
          })
          uploaded.push({ key: blob.pathname, filename: f.name, size: f.size })
        } else {
          const form = new FormData()
          form.append("file", f)
          const pct = (p: number) => report((p / 100) * f.size)
          uploaded.push(await uploadWithProgress<UploadedRef>("/api/admin/documents/upload-local", form, pct))
        }
        done += f.size
      }
      setProgress(100)
      const docs = await api<DocumentItem[]>("/api/admin/documents", {
        method: "POST",
        json: { files: uploaded, category: category.trim() || null },
      })
      toast.success(`Đã tải lên ${docs.length} tài liệu. Hệ thống đang xử lý, vui lòng giữ trang mở.`)
      setFiles([])
      onUploaded(docs)
    } catch (e) {
      const msg = (e as Error).message
      setError(/fetch|network/i.test(msg) ? "Tải tệp lên thất bại do lỗi mạng. Vui lòng thử lại." : msg)
    } finally {
      setProgress(null)
    }
  }

  const uploading = progress !== null
  const totalSize = files.reduce((s, f) => s + f.size, 0)

  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-heading">Tải tài liệu lên</CardTitle>
        <CardDescription>
          Hỗ trợ PDF, Word (.docx), PowerPoint (.pptx), TXT, Markdown. Tối đa {MAX_MB} MB mỗi tệp.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragging(false)
            if (!uploading) addFiles(e.dataTransfer.files)
          }}
          className={cn(
            "flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors duration-200",
            dragging ? "border-primary bg-accent" : "border-border bg-muted/40",
          )}
        >
          <span className="grid size-11 place-items-center rounded-full bg-card shadow-sm">
            <FileUp className="size-5 text-primary" aria-hidden="true" />
          </span>
          <p className="mt-3 text-sm font-medium">Kéo thả tệp vào đây</p>
          <p className="mt-0.5 text-sm text-muted-foreground">hoặc</p>
          <Button variant="outline" className="mt-2 h-10 px-4" onClick={() => inputRef.current?.click()} disabled={uploading}>
            Chọn tệp từ máy
          </Button>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept={ACCEPT.join(",")}
            className="sr-only"
            tabIndex={-1}
            aria-label="Chọn tệp tài liệu"
            onChange={(e) => {
              addFiles(e.target.files)
              e.target.value = ""
            }}
          />
        </div>

        {files.length > 0 && (
          <ul className="divide-y rounded-lg border" aria-label="Tệp đã chọn">
            {files.map((f, i) => (
              <li key={f.name + f.size} className="flex items-center gap-3 px-3 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{f.name}</span>
                  <span className="text-xs text-muted-foreground">{formatBytes(f.size)}</span>
                </span>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="size-9 text-muted-foreground"
                  disabled={uploading}
                  onClick={() => setFiles((fs) => fs.filter((_, j) => j !== i))}
                  aria-label={`Bỏ chọn ${f.name}`}
                >
                  <X aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        )}

        <div className="grid gap-1.5">
          <Label htmlFor="category">Danh mục (không bắt buộc)</Label>
          <Input
            id="category"
            list="category-options"
            placeholder="Ví dụ: Quy chế đào tạo, Học phí, Biểu mẫu…"
            className="h-10"
            value={category}
            maxLength={200}
            onChange={(e) => setCategory(e.target.value)}
            disabled={uploading}
          />
          <datalist id="category-options">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>

        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}

        {uploading && (
          <div className="grid gap-1.5" aria-live="polite">
            <Progress value={progress} aria-label="Tiến độ tải lên" />
            <p className="text-xs text-muted-foreground">Đang tải lên… {progress}%</p>
          </div>
        )}

        <Button className="h-10" onClick={upload} disabled={!files.length || uploading}>
          {uploading && <Loader2 className="animate-spin" aria-hidden="true" />}
          {files.length ? `Tải lên ${files.length} tệp (${formatBytes(totalSize)})` : "Tải lên"}
        </Button>
      </CardContent>
    </Card>
  )
}
