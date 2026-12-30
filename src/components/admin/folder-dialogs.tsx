"use client"

import { Check, Folder, Inbox, Loader2 } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { api } from "@/lib/api"
import type { DocumentItem, FolderItem } from "@/lib/types"

const createFolder = (name: string) => api<FolderItem>("/api/admin/folders", { method: "POST", json: { name } })

/** Tạo thư mục mới, hoặc đổi tên khi có `folder`. */
export function FolderNameDialog({ folder, onClose, onSaved }: { folder: FolderItem | null; onClose: () => void; onSaved: (f: FolderItem) => void }) {
  const [name, setName] = useState(folder?.name ?? "")
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      onSaved(folder ? await api<FolderItem>(`/api/admin/folders/${folder.id}`, { method: "PATCH", json: { name } }) : await createFolder(name))
    } catch (err) {
      setError((err as Error).message)
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{folder ? "Đổi tên thư mục" : "Tạo thư mục mới"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={save} className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="folder-name">Tên thư mục</Label>
            <Input
              id="folder-name"
              className="h-10"
              placeholder="Ví dụ: Chương trình đào tạo UEH"
              value={name}
              maxLength={100}
              onChange={(e) => setName(e.target.value)}
              aria-invalid={!!error || undefined}
              autoFocus
            />
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button type="submit" className="h-10 px-4" disabled={!name.trim() || saving}>
              {saving && <Loader2 className="animate-spin" aria-hidden="true" />}
              {folder ? "Lưu tên mới" : "Tạo thư mục"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

interface MoveProps {
  docs: DocumentItem[]
  folders: FolderItem[]
  onClose: () => void
  /** `folder` khác null khi vừa tạo thư mục mới */
  onMoved: (folderId: number | null, folder: FolderItem | null) => void
}

/** Chọn nơi chuyển tới; bấm là chuyển ngay. Có thể tạo thư mục mới tại chỗ. */
export function MoveDialog({ docs, folders, onClose, onMoved }: MoveProps) {
  const [name, setName] = useState("")
  const [busy, setBusy] = useState(false)
  // Mọi tài liệu đang ở cùng một nơi thì đánh dấu nơi đó
  const same = docs.every((d) => d.folder_id === docs[0].folder_id)
  const here = same ? docs[0].folder_id : undefined

  async function move(target: number | null | "new") {
    setBusy(true)
    let created: FolderItem | null = null
    try {
      if (target === "new") created = await createFolder(name)
      const id = created ? created.id : (target as number | null)
      await api("/api/admin/documents/bulk", { method: "POST", json: { action: "move", ids: docs.map((d) => d.id), folder_id: id } })
      const place = id === null ? "ra ngoài" : `vào “${(created ?? folders.find((f) => f.id === id))?.name}”`
      toast.success(`Đã chuyển ${docs.length} tài liệu ${place}.`)
      onMoved(id, created)
    } catch (e) {
      toast.error((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Chuyển {docs.length > 1 ? `${docs.length} tài liệu` : "tài liệu"}</DialogTitle>
          <DialogDescription className="line-clamp-2 wrap-anywhere">
            {docs.length > 1 ? "Chọn nơi muốn chuyển tới." : `Chọn nơi muốn chuyển “${docs[0].title}” tới.`}
          </DialogDescription>
        </DialogHeader>
        <ul className="-mx-1 max-h-64 space-y-0.5 overflow-y-auto px-1 [scrollbar-width:thin]">
          {[null, ...folders].map((f) => {
            const current = here === (f?.id ?? null)
            const Icon = f ? Folder : Inbox
            return (
              <li key={f?.id ?? "outside"}>
                <button
                  type="button"
                  disabled={busy || current}
                  onClick={() => move(f?.id ?? null)}
                  className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:text-muted-foreground"
                >
                  <Icon className={f ? "size-4 shrink-0 text-primary" : "size-4 shrink-0 text-muted-foreground"} aria-hidden="true" />
                  <span className="min-w-0 flex-1 wrap-anywhere">{f?.name ?? "Để ở ngoài"}</span>
                  {current && (
                    <span className="flex shrink-0 items-center gap-1 text-xs">
                      <Check className="size-3.5" aria-hidden="true" /> Đang ở đây
                    </span>
                  )}
                </button>
              </li>
            )
          })}
        </ul>
        <form
          className="grid gap-1.5 border-t pt-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (name.trim()) void move("new")
          }}
        >
          <Label htmlFor="move-new-folder">Hoặc chuyển vào thư mục mới</Label>
          <div className="flex gap-2">
            <Input id="move-new-folder" className="h-10" placeholder="Tên thư mục" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} disabled={busy} />
            <Button type="submit" className="h-10 px-4" disabled={busy || !name.trim()}>
              Tạo và chuyển
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

interface DeleteProps {
  folder: FolderItem
  count: number
  onClose: () => void
  onDeleted: (withDocuments: boolean) => void
}

export function DeleteFolderDialog({ folder, count, onClose, onDeleted }: DeleteProps) {
  const [busy, setBusy] = useState(false)

  async function remove(withDocuments: boolean) {
    setBusy(true)
    try {
      const res = await api<{ deleted: number }>(`/api/admin/folders/${folder.id}${withDocuments ? "?documents=delete" : ""}`, { method: "DELETE" })
      toast.success(`Đã xóa thư mục “${folder.name}”${withDocuments ? ` và ${res.deleted} tài liệu bên trong` : ""}.`)
      onDeleted(withDocuments)
    } catch (e) {
      toast.error((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <AlertDialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <AlertDialogContent className="data-[size=default]:sm:max-w-lg">
        <AlertDialogHeader>
          <AlertDialogTitle>Xóa thư mục?</AlertDialogTitle>
          <AlertDialogDescription className="wrap-anywhere">
            {count
              ? `“${folder.name}” đang có ${count} tài liệu. Bạn có thể chỉ bỏ thư mục và đưa tài liệu ra ngoài, hoặc xóa luôn các tài liệu. Tài liệu đã xóa thì không khôi phục được.`
              : `Thư mục “${folder.name}” đang trống.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Hủy</AlertDialogCancel>
          <Button variant={count ? "outline" : "destructive"} disabled={busy} onClick={() => remove(false)}>
            {count ? "Chỉ bỏ thư mục" : "Xóa thư mục"}
          </Button>
          {count > 0 && (
            <Button variant="destructive" disabled={busy} onClick={() => remove(true)}>
              Xóa cả {count} tài liệu
            </Button>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
