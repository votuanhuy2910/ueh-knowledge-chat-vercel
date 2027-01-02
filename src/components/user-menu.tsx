"use client"

import { ChevronsUpDown, KeyRound, LayoutDashboard, LogOut, MessagesSquare } from "lucide-react"
import { useRouter } from "next/navigation"
import { useState } from "react"

import { ChangePasswordDialog } from "@/components/change-password-dialog"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Skeleton } from "@/components/ui/skeleton"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useAuth } from "@/lib/auth"
import { initials, roleLabel } from "@/lib/format"

export function UserMenuSkeleton() {
  return (
    <div className="flex min-h-[52px] items-center gap-3 px-2 py-2" aria-hidden="true">
      <Skeleton className="size-8 shrink-0 rounded-full" />
      <div className="flex-1 space-y-1.5">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-3 w-20" />
      </div>
    </div>
  )
}

export function UserMenu({ context }: { context: "chat" | "admin" }) {
  const { user, logout } = useAuth()
  const router = useRouter()
  const [pwOpen, setPwOpen] = useState(false)
  if (!user) return <UserMenuSkeleton />

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          className="flex w-full min-h-11 items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors duration-200 hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
          aria-label="Mở menu tài khoản"
        >
          <Avatar className="size-8">
            <AvatarFallback className="bg-secondary text-sm font-semibold text-secondary-foreground">
              {initials(user.full_name)}
            </AvatarFallback>
          </Avatar>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{user.full_name}</span>
            <span className="block truncate text-xs text-muted-foreground">
              {roleLabel(user)}
            </span>
          </span>
          <ChevronsUpDown className="size-4 text-muted-foreground" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="start" className="w-60">
          <DropdownMenuGroup>
            <DropdownMenuLabel className="truncate font-normal text-muted-foreground">{user.from_hub ? "Tài khoản Admin Hub" : user.email}</DropdownMenuLabel>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          {user.role === "admin" && context === "chat" && (
            <DropdownMenuItem onClick={() => router.push("/admin")}>
              <LayoutDashboard aria-hidden="true" /> Trang quản trị
            </DropdownMenuItem>
          )}
          {context === "admin" && (
            <DropdownMenuItem onClick={() => router.push("/chat")}>
              <MessagesSquare aria-hidden="true" /> Mở trang Chat
            </DropdownMenuItem>
          )}
          {!user.from_hub && (
            <DropdownMenuItem onClick={() => setPwOpen(true)}>
              <KeyRound aria-hidden="true" /> Đổi mật khẩu
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onClick={() => {
              logout()
              router.replace("/login")
            }}
          >
            <LogOut aria-hidden="true" /> Đăng xuất
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ChangePasswordDialog open={pwOpen} onOpenChange={setPwOpen} />
    </>
  )
}
