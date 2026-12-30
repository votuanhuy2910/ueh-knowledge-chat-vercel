"use client"

import { Autocomplete } from "@base-ui/react/autocomplete"
import { Check, ChevronDown, FolderPlus, Tag, X } from "lucide-react"
import { useState } from "react"

import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

/** So khớp không phân biệt hoa thường và dấu: gõ "hoc phi" vẫn ra "Học phí". */
const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .trim()

const ICON_BUTTON =
  "grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"

interface Props {
  id: string
  value: string
  onChange: (value: string) => void
  categories: string[]
  placeholder?: string
  disabled?: boolean
  className?: string
}

/** Ô danh mục: chọn danh mục đã có hoặc gõ tên mới. */
export function CategoryInput({ id, value, onChange, categories, placeholder, disabled, className }: Props) {
  const [open, setOpen] = useState(false)
  // Chỉ lọc khi đang gõ; vừa mở ra thì hiện đủ danh sách dù ô đã có sẵn danh mục
  const [typed, setTyped] = useState(false)
  const shown = typed && value.trim() ? categories.filter((c) => plain(c).includes(plain(value))) : categories
  const hasList = categories.length > 0

  return (
    <Autocomplete.Root
      items={categories}
      filteredItems={shown}
      value={value}
      onValueChange={(next, details) => {
        setTyped(details.reason === "input-change")
        onChange(next)
      }}
      open={open && hasList}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setTyped(false)
      }}
      openOnInputClick
      disabled={disabled}
    >
      <Autocomplete.InputGroup className="relative">
        <Autocomplete.Input
          id={id}
          maxLength={200}
          placeholder={placeholder}
          render={<Input className={cn("h-10", hasList ? (value ? "pr-19" : "pr-11") : value && "pr-11", className)} />}
        />
        <div className="absolute inset-y-0 right-1 flex items-center">
          {value && !disabled && (
            <Autocomplete.Clear className={ICON_BUTTON} aria-label="Xóa danh mục">
              <X className="size-4" aria-hidden="true" />
            </Autocomplete.Clear>
          )}
          {hasList && (
            <Autocomplete.Trigger className={cn(ICON_BUTTON, "disabled:opacity-50")} aria-label="Mở danh sách danh mục">
              <ChevronDown className={cn("size-4 transition-transform duration-200", open && "rotate-180")} aria-hidden="true" />
            </Autocomplete.Trigger>
          )}
        </div>
      </Autocomplete.InputGroup>

      <Autocomplete.Portal>
        <Autocomplete.Positioner sideOffset={6} className="isolate z-50 outline-none">
          <Autocomplete.Popup className="w-(--anchor-width) origin-(--transform-origin) overflow-hidden rounded-xl bg-popover text-popover-foreground shadow-lg ring-1 ring-foreground/10 duration-100 outline-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95">
            {shown.length > 0 && <p className="px-3.5 pt-2.5 pb-1 text-xs font-medium text-muted-foreground">Danh mục đã có</p>}
            <Autocomplete.Empty>
              {shown.length === 0 && (
                <span className="flex items-start gap-2.5 px-3.5 py-3 text-sm">
                  <FolderPlus className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                  <span className="min-w-0 wrap-anywhere">
                    Sẽ tạo danh mục mới: <span className="font-medium">{value.trim()}</span>
                  </span>
                </span>
              )}
            </Autocomplete.Empty>
            <Autocomplete.List className="max-h-[min(16rem,var(--available-height))] overflow-y-auto overscroll-contain p-1.5 pt-0.5 [scrollbar-width:thin] data-empty:p-0">
              {(c: string) => {
                const selected = c === value.trim()
                return (
                  <Autocomplete.Item
                    key={c}
                    value={c}
                    className={cn(
                      "flex min-h-10 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm outline-none select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground",
                      selected && "font-medium text-primary",
                    )}
                  >
                    <Tag className={cn("size-4 shrink-0", selected ? "text-primary" : "text-muted-foreground")} aria-hidden="true" />
                    <span className="min-w-0 flex-1 leading-snug wrap-anywhere">{c}</span>
                    {selected && <Check className="size-4 shrink-0 text-primary" aria-hidden="true" />}
                  </Autocomplete.Item>
                )
              }}
            </Autocomplete.List>
          </Autocomplete.Popup>
        </Autocomplete.Positioner>
      </Autocomplete.Portal>
    </Autocomplete.Root>
  )
}
