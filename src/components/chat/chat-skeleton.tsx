"use client"

import { useSearchParams } from "next/navigation"
import { Suspense } from "react"

import { BrandName } from "@/components/brand"
import { Skeleton } from "@/components/ui/skeleton"
import { UserMenuSkeleton } from "@/components/user-menu"
import { cn } from "@/lib/utils"

const TITLES = ["w-4/5", "w-3/5", "w-11/12", "w-2/3", "w-3/4", "w-1/2"]

export function ConversationListSkeleton() {
  return (
    <div role="status" className="space-y-0.5">
      <span className="sr-only">Đang tải lịch sử</span>
      {TITLES.map((w, i) => (
        <div key={i} className="flex min-h-11 flex-col justify-center gap-1.5 px-3 py-1.5">
          <Skeleton className={cn("h-4", w)} />
          <Skeleton className="h-3 w-20" />
        </div>
      ))}
    </div>
  )
}

export function MessagesSkeleton() {
  return (
    <div role="status" className="space-y-8">
      <span className="sr-only">Đang tải tin nhắn</span>
      {[0, 1].map((i) => (
        <div key={i} className="space-y-8">
          <Skeleton className={cn("ml-auto h-11 rounded-2xl", i ? "w-2/5" : "w-1/2")} />
          <div className="space-y-3">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-11/12" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/5" />
            <Skeleton className="h-7 w-44 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  )
}

function WelcomeSkeleton() {
  return (
    <div role="status" className="flex min-h-[55dvh] flex-col justify-center">
      <span className="sr-only">Đang tải</span>
      <Skeleton className="mb-2 h-4 w-40" />
      <Skeleton className="h-9 w-4/5 max-w-md" />
      <Skeleton className="mt-3 h-5 w-full max-w-xl" />
      <Skeleton className="mt-9 mb-3 h-4 w-24" />
      <div className="grid gap-2 sm:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-14 rounded-xl" />
        ))}
      </div>
    </div>
  )
}

function Body() {
  return useSearchParams().get("c") ? <MessagesSkeleton /> : <WelcomeSkeleton />
}

/** Khung chờ của cả trang chat, hiện trong lúc kiểm tra đăng nhập. */
export function ChatSkeleton() {
  return (
    <div className="flex h-dvh overflow-hidden">
      <aside className="hidden w-72 shrink-0 border-r bg-sidebar md:block">
        <div className="flex h-full flex-col">
          <div className="px-4 pt-4 pb-3">
            <BrandName subtitle="Trợ lý tra cứu tài liệu" />
          </div>
          <div className="px-3 pb-3">
            <Skeleton className="h-10 w-full rounded-lg" />
          </div>
          <div className="min-h-0 flex-1 overflow-hidden px-2 pb-2">
            <p className="px-3 pt-1 pb-2 text-xs font-medium text-muted-foreground">Gần đây</p>
            <ConversationListSkeleton />
          </div>
          <div className="border-t p-2">
            <UserMenuSkeleton />
          </div>
        </div>
      </aside>
      <main className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-14 shrink-0 items-center border-b bg-card/80 px-3 md:px-6">
          <Skeleton className="h-5 w-52" />
        </div>
        <div className="min-h-0 flex-1 overflow-hidden">
          <div className="mx-auto w-full max-w-[60rem] px-4 py-6 md:px-6">
            {/* Lúc dựng trang chưa biết địa chỉ có ?c= hay không: để trống, tránh hiện nhầm khung */}
            <Suspense fallback={null}>
              <Body />
            </Suspense>
          </div>
        </div>
        <div className="shrink-0 px-4 pt-2 pb-4 md:px-6">
          <div className="mx-auto w-full max-w-[60rem]">
            <Skeleton className="h-[106px] w-full rounded-2xl" />
            <Skeleton className="mx-auto mt-2 h-4 w-80 max-w-full" />
          </div>
        </div>
      </main>
    </div>
  )
}
