"use client"

import { Folder, FolderPlus, Inbox } from "lucide-react"

import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { FolderItem } from "@/lib/types"

const OUTSIDE = "outside"
const CREATE = "create"
const ITEM = "min-h-10 cursor-pointer px-2.5"

export interface FolderChoice {
  folders: FolderItem[]
  /** null là để ở ngoài thư mục */
  value: number | null
  onChange: (id: number | null) => void
  /** Mở hộp thoại đặt tên thư mục mới */
  onCreate: () => void
}

/** Ô chọn nơi lưu khi tải tệp lên hoặc thêm link. */
export function FolderSelect({ id, choice, disabled }: { id: string; choice: FolderChoice; disabled?: boolean }) {
  const { folders, value, onChange, onCreate } = choice
  const current = folders.find((f) => f.id === value)
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>Lưu vào thư mục</Label>
      <Select
        value={current ? String(current.id) : OUTSIDE}
        onValueChange={(v) => {
          if (v === CREATE) onCreate()
          else onChange(v === OUTSIDE ? null : Number(v))
        }}
        disabled={disabled}
      >
        <SelectTrigger id={id} className="w-full min-w-0 rounded-xl px-3 data-[size=default]:h-10">
          <SelectValue className="min-w-0">
            {() => (
              <>
                {current ? <Folder className="text-primary" aria-hidden="true" /> : <Inbox className="text-muted-foreground" aria-hidden="true" />}
                <span className="truncate">{current?.name ?? "Để ở ngoài"}</span>
              </>
            )}
          </SelectValue>
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false} sideOffset={6} className="max-h-72 rounded-xl p-1.5">
          <SelectItem value={OUTSIDE} className={ITEM}>
            <Inbox className="text-muted-foreground" aria-hidden="true" /> Để ở ngoài
          </SelectItem>
          {folders.map((f) => (
            <SelectItem key={f.id} value={String(f.id)} className={`${ITEM} [&>span:first-child]:min-w-0 [&>span:first-child]:shrink`}>
              <Folder className="text-primary" aria-hidden="true" />
              <span className="min-w-0 truncate">{f.name}</span>
            </SelectItem>
          ))}
          <SelectSeparator />
          <SelectItem value={CREATE} className={`${ITEM} font-medium text-primary`}>
            <FolderPlus aria-hidden="true" /> Tạo thư mục mới…
          </SelectItem>
        </SelectContent>
      </Select>
    </div>
  )
}
