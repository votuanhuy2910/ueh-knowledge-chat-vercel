import { CircleAlert, CircleCheck, Loader2 } from "lucide-react"

import type { DocStatus } from "@/lib/types"
import { cn } from "@/lib/utils"

const MAP: Record<DocStatus, { label: string; icon: React.ElementType; className: string }> = {
  ready: { label: "Sẵn sàng", icon: CircleCheck, className: "bg-success/10 text-success" },
  processing: { label: "Đang xử lý", icon: Loader2, className: "bg-secondary text-secondary-foreground" },
  failed: { label: "Lỗi", icon: CircleAlert, className: "bg-destructive/10 text-destructive" },
}

/** Trạng thái luôn có biểu tượng + chữ, không chỉ dựa vào màu. */
export function StatusBadge({ status, label: text }: { status: DocStatus; label?: string }) {
  const { label, icon: Icon, className } = MAP[status]
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap", className)}>
      <Icon className={cn("size-3.5", status === "processing" && "animate-spin")} aria-hidden="true" />
      {text ?? label}
    </span>
  )
}
