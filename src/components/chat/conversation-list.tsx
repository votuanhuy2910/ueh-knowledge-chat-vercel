"use client"

import { MessageSquare, MoreHorizontal, Pencil, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Skeleton } from "@/components/ui/skeleton"
import { relativeTime } from "@/lib/format"
import type { Conversation } from "@/lib/types"
import { cn } from "@/lib/utils"

interface Props {
  items: Conversation[] | null
  activeId: number | null
  onSelect: (id: number) => void
  onRename: (c: Conversation) => void
  onDelete: (c: Conversation) => void
}

export function ConversationList({ items, activeId, onSelect, onRename, onDelete }: Props) {
  if (items === null) {
    return (
      <div className="space-y-2 px-1" aria-busy="true" aria-label="Đang tải lịch sử">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-11 w-full rounded-lg" />
        ))}
      </div>
    )
  }
  if (!items.length) {
    return (
      <div className="px-3 py-8 text-center text-sm text-muted-foreground">
        <MessageSquare className="mx-auto mb-2 size-5" aria-hidden="true" />
        Chưa có cuộc trò chuyện nào.
      </div>
    )
  }
  return (
    <ul className="space-y-0.5" aria-label="Lịch sử trò chuyện">
      {items.map((c) => {
        const active = c.id === activeId
        return (
          <li key={c.id} className="group relative">
            <button
              type="button"
              onClick={() => onSelect(c.id)}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-h-11 w-full flex-col justify-center rounded-lg py-1.5 pr-10 pl-3 text-left transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-ring",
                active ? "bg-accent text-accent-foreground" : "hover:bg-muted",
              )}
            >
              <span className={cn("truncate text-sm", active && "font-medium")} title={c.title}>
                {c.title}
              </span>
              <span className="text-xs text-muted-foreground">{relativeTime(c.updated_at)}</span>
            </button>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="absolute top-1/2 right-1 size-8 -translate-y-1/2 text-muted-foreground opacity-100 transition-opacity duration-200 data-popup-open:opacity-100 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
                    aria-label={`Tùy chọn cho “${c.title}”`}
                  />
                }
              >
                <MoreHorizontal aria-hidden="true" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-40">
                <DropdownMenuItem onClick={() => onRename(c)}>
                  <Pencil aria-hidden="true" /> Đổi tên
                </DropdownMenuItem>
                <DropdownMenuItem variant="destructive" onClick={() => onDelete(c)}>
                  <Trash2 aria-hidden="true" /> Xóa
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </li>
        )
      })}
    </ul>
  )
}
