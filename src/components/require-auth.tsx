"use client"

import { Loader2 } from "lucide-react"
import { usePathname, useRouter } from "next/navigation"
import { useEffect } from "react"

import { useAuth } from "@/lib/auth"
import type { Role } from "@/lib/types"

export function FullScreenLoader({ label = "Đang tải…" }: { label?: string }) {
  return (
    <div className="flex min-h-dvh items-center justify-center" role="status" aria-live="polite">
      <Loader2 className="size-6 animate-spin text-primary" aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </div>
  )
}

/** `fallback`: khung chờ trong lúc kiểm tra đăng nhập; mặc định là vòng xoay giữa màn hình. */
export function RequireAuth({
  role,
  fallback = <FullScreenLoader />,
  children,
}: {
  role?: Role
  fallback?: React.ReactNode
  children: React.ReactNode
}) {
  const { user, loading, signedOut } = useAuth()
  const router = useRouter()
  const pathname = usePathname()

  useEffect(() => {
    if (loading) return
    if (!user) router.replace(signedOut ? "/login" : `/login?next=${encodeURIComponent(pathname)}`)
    else if (role === "admin" && user.role !== "admin") router.replace("/chat")
  }, [user, loading, signedOut, role, router, pathname])

  if (loading || !user || (role === "admin" && user.role !== "admin")) return <>{fallback}</>
  return <>{children}</>
}
