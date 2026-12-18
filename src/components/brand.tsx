import { cn } from "@/lib/utils"

/** Biểu tượng ứng dụng: khung hội thoại kèm trang sách (SVG, không dùng emoji). */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-8", className)}>
      <rect width="32" height="32" rx="8" fill="var(--brand)" />
      <path
        d="M8 10.5c0-1.4 1.1-2.5 2.5-2.5h11c1.4 0 2.5 1.1 2.5 2.5v8c0 1.4-1.1 2.5-2.5 2.5H15l-4.2 3.3c-.5.4-1.3 0-1.3-.6V21h-.5C9 21 8 19.9 8 18.5v-8Z"
        fill="#fff"
      />
      <path d="M12 12.5h8M12 16h5" stroke="var(--brand)" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="24" cy="8" r="3" fill="var(--brand-orange)" stroke="var(--brand)" strokeWidth="1.5" />
    </svg>
  )
}

export function BrandName({ className, subtitle }: { className?: string; subtitle?: string }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <BrandMark />
      <div className="leading-tight">
        <p className="font-heading text-[15px] font-semibold tracking-tight">UEH Knowledge Chat</p>
        {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
      </div>
    </div>
  )
}
