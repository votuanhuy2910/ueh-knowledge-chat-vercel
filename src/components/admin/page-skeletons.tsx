import { PageHeader } from "@/components/admin/page-header"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

/** Tiêu đề dùng chung cho trang thật và khung chờ, để chữ không đổi khi tải xong. */
export const PAGE_HEADERS = {
  overview: { title: "Tổng quan", description: "Tình trạng kho tài liệu và mức độ sử dụng hệ thống." },
  documents: { title: "Tài liệu", description: "Tài liệu ở trạng thái “Sẵn sàng” sẽ được dùng để trả lời câu hỏi." },
  users: { title: "Người dùng", description: "Cấp tài khoản và phân quyền truy cập hệ thống." },
}

const range = (n: number) => Array.from({ length: n }, (_, i) => i)
// Độ dài so le để trông giống chữ thật
const WIDTHS = ["w-3/5", "w-4/5", "w-1/2", "w-2/3", "w-3/4"]

function Loading({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <div role="status" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  )
}

export function StatTilesSkeleton() {
  return (
    <Loading label="Đang tải số liệu" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 2xl:gap-6">
      {range(4).map((i) => (
        <Card key={i} className="gap-0 py-4">
          <CardContent className="px-4">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="mt-2 h-9 w-16" />
            <Skeleton className="mt-1 h-4 w-40 max-w-full" />
          </CardContent>
        </Card>
      ))}
    </Loading>
  )
}

export function QuotaRowsSkeleton() {
  return (
    <Loading label="Đang tải hạn mức" className="grid gap-x-12 gap-y-7 xl:grid-cols-2">
      {range(4).map((i) => (
        <div key={i}>
          <div className="mb-2 flex justify-between gap-4">
            <Skeleton className="h-5 w-2/5" />
            <Skeleton className="h-5 w-1/4" />
          </div>
          <Skeleton className="h-2.5 w-full rounded-full" />
          <Skeleton className="mt-2 h-4 w-3/5" />
        </div>
      ))}
    </Loading>
  )
}

const BARS = [30, 45, 25, 60, 40, 70, 35, 55, 80, 50, 65, 40, 75, 55]

export function ChartsSkeleton() {
  return (
    <Loading label="Đang tải biểu đồ" className="mt-6 grid gap-6 lg:grid-cols-5">
      <Card className="lg:col-span-3">
        <CardHeader>
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-28" />
        </CardHeader>
        <CardContent>
          <div className="flex h-48 items-end gap-2 pb-6">
            {BARS.map((h, i) => (
              <div key={i} className="flex h-full flex-1 items-end justify-center">
                <Skeleton className="w-full max-w-7 rounded-b-none" style={{ height: `${h}%` }} />
              </div>
            ))}
          </div>
          <Skeleton className="mt-3 h-4 w-28" />
        </CardContent>
      </Card>
      <Card className="lg:col-span-2">
        <CardHeader>
          <Skeleton className="h-5 w-52 max-w-full" />
          <Skeleton className="h-4 w-44 max-w-full" />
        </CardHeader>
        <CardContent className="space-y-5">
          {range(4).map((i) => (
            <div key={i}>
              <Skeleton className={cn("h-4", WIDTHS[i])} />
              <Skeleton className="mt-1.5 h-3 w-20" />
            </div>
          ))}
        </CardContent>
      </Card>
    </Loading>
  )
}

/** Các dòng của bảng: tên + dòng phụ, nhãn trạng thái, các cột phụ ẩn bớt trên màn hình nhỏ như bảng thật. */
export function TableSkeleton({ label, rows = 6, checkbox = false }: { label: string; rows?: number; checkbox?: boolean }) {
  return (
    <Loading label={label}>
      <div className="flex h-10 items-center border-b px-4">
        <Skeleton className="h-4 w-24" />
      </div>
      {range(rows).map((i) => (
        <div key={i} className="flex h-[53px] items-center gap-4 border-b px-4 last:border-b-0">
          {checkbox && <Skeleton className="size-4 shrink-0 rounded" />}
          <div className="min-w-0 flex-1">
            <Skeleton className={cn("h-4", WIDTHS[i % WIDTHS.length])} />
            <Skeleton className="mt-1.5 h-3 w-32 max-w-full" />
          </div>
          <Skeleton className="h-6 w-24 shrink-0 rounded-full" />
          <Skeleton className="hidden h-4 w-16 shrink-0 md:block" />
          <Skeleton className="hidden h-4 w-32 shrink-0 lg:block" />
          <Skeleton className="size-5 shrink-0" />
        </div>
      ))}
    </Loading>
  )
}

export function ChunksSkeleton() {
  return (
    <Loading label="Đang tải nội dung" className="space-y-3">
      {range(5).map((i) => (
        <div key={i} className="rounded-lg border p-3">
          <Skeleton className="mb-3 h-3 w-1/3" />
          <div className="space-y-2">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-11/12" />
            <Skeleton className={cn("h-4", WIDTHS[i])} />
          </div>
        </div>
      ))}
    </Loading>
  )
}

const ButtonSkeleton = () => <Skeleton className="h-10 w-40 rounded-lg" />

function OverviewSkeleton() {
  return (
    <>
      <PageHeader {...PAGE_HEADERS.overview} actions={<ButtonSkeleton />} />
      <StatTilesSkeleton />
      <Card className="mt-6">
        <CardHeader>
          <Skeleton className="h-5 w-56" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </CardHeader>
        <CardContent>
          <QuotaRowsSkeleton />
          <div className="mt-6 border-t pt-4">
            <Skeleton className="h-4 w-3/5" />
          </div>
        </CardContent>
      </Card>
      <ChartsSkeleton />
    </>
  )
}

function DocumentsSkeleton() {
  return (
    <>
      <PageHeader {...PAGE_HEADERS.documents} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[360px_minmax(0,1fr)]">
        <div>
          <Skeleton className="h-8 w-full rounded-lg" />
          <div className="mt-3 rounded-3xl border bg-card p-5">
            <Skeleton className="h-6 w-36" />
            <Skeleton className="mt-2 h-4 w-44" />
            <Skeleton className="mt-4 h-[236px] w-full rounded-3xl" />
            {range(2).map((i) => (
              <div key={i} className="mt-4">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="mt-2 h-10 w-full rounded-xl" />
              </div>
            ))}
            <Skeleton className="mt-4 h-[52px] w-full rounded-full" />
          </div>
        </div>
        <Card className="min-w-0 gap-0 self-start py-0">
          <div className="flex flex-wrap items-center gap-3 border-b p-4">
            <Skeleton className="h-10 min-w-48 flex-1 rounded-lg" />
            <Skeleton className="h-8 w-96 max-w-full rounded-lg" />
          </div>
          <div className="flex items-center justify-between border-b px-4 py-2">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-9 w-32 rounded-lg" />
          </div>
          <TableSkeleton label="Đang tải danh sách tài liệu" checkbox />
        </Card>
      </div>
    </>
  )
}

function UsersSkeleton() {
  return (
    <>
      <PageHeader {...PAGE_HEADERS.users} actions={<ButtonSkeleton />} />
      <Card className="gap-0 py-0">
        <div className="border-b p-4">
          <Skeleton className="h-10 w-full max-w-sm rounded-lg" />
        </div>
        <TableSkeleton label="Đang tải danh sách người dùng" />
      </Card>
    </>
  )
}

/** Khung chờ của cả trang, hiện trong lúc kiểm tra đăng nhập. */
export function AdminPageSkeleton({ pathname }: { pathname: string }) {
  if (pathname.startsWith("/admin/documents")) return <DocumentsSkeleton />
  if (pathname.startsWith("/admin/users")) return <UsersSkeleton />
  return <OverviewSkeleton />
}
