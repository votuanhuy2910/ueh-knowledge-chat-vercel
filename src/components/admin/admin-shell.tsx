"use client"

import { FileText, LayoutDashboard, Menu, MessagesSquare, Users } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useState } from "react"

import { AdminPageSkeleton } from "@/components/admin/page-skeletons"
import { BrandName } from "@/components/brand"
import { RequireAuth } from "@/components/require-auth"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet"
import { UserMenu } from "@/components/user-menu"
import { cn } from "@/lib/utils"

const NAV = [
  { href: "/admin", label: "Tổng quan", icon: LayoutDashboard },
  { href: "/admin/documents", label: "Tài liệu", icon: FileText },
  { href: "/admin/users", label: "Người dùng", icon: Users },
]

function Nav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname()
  return (
    <div className="flex h-full flex-col">
      <div className="px-4 pt-4 pb-5">
        <BrandName subtitle="Trang quản trị" />
      </div>
      <nav className="flex-1 space-y-0.5 px-2" aria-label="Điều hướng quản trị">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = href === "/admin" ? pathname === "/admin" : pathname.startsWith(href)
          return (
            <Link
              key={href}
              href={href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-ring",
                active ? "bg-accent font-medium text-accent-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <Icon className={cn("size-[18px]", active && "text-primary")} aria-hidden="true" />
              {label}
            </Link>
          )
        })}
        <div className="my-3 border-t" />
        <Link
          href="/chat"
          className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm text-muted-foreground transition-colors duration-200 hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <MessagesSquare className="size-[18px]" aria-hidden="true" />
          Mở trang Chat
        </Link>
      </nav>
      <div className="border-t p-2">
        <UserMenu context="admin" />
      </div>
    </div>
  )
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const pathname = usePathname()
  // Khung trang và menu hiện ngay; chỉ phần nội dung chờ kiểm tra đăng nhập
  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 border-r bg-sidebar lg:block">
        <Nav />
      </aside>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-[85%] max-w-xs p-0" showCloseButton={false}>
          <SheetTitle className="sr-only">Menu quản trị</SheetTitle>
          <Nav onNavigate={() => setOpen(false)} />
        </SheetContent>
      </Sheet>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b bg-card/90 px-3 backdrop-blur lg:hidden">
          <Button variant="ghost" size="icon" className="size-10" onClick={() => setOpen(true)} aria-label="Mở menu">
            <Menu aria-hidden="true" />
          </Button>
          <BrandName />
        </header>
        <main className="mx-auto w-full max-w-[100rem] flex-1 px-4 py-6 md:px-8 md:py-8 2xl:px-12 2xl:py-10">
          <RequireAuth role="admin" fallback={<AdminPageSkeleton pathname={pathname} />}>
            {children}
          </RequireAuth>
        </main>
      </div>
    </div>
  )
}
