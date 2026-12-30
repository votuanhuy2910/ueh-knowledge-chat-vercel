"use client"

import { AlertTriangle, ArrowRight, FileText, Loader2, MessageCircleQuestion, SearchX, Upload, Users } from "lucide-react"
import Link from "next/link"
import { useEffect, useState } from "react"

import { PageHeader } from "@/components/admin/page-header"
import { QuestionsChart } from "@/components/admin/questions-chart"
import { SetupNotice } from "@/components/admin/setup-notice"
import { TokenQuota } from "@/components/admin/token-quota"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { api } from "@/lib/api"
import { formatNumber, relativeTime } from "@/lib/format"
import type { Stats } from "@/lib/types"

function StatTile({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: React.ElementType
  label: string
  value: string
  hint?: React.ReactNode
}) {
  return (
    <Card className="gap-0 py-4">
      <CardContent className="px-4">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Icon className="size-4" aria-hidden="true" />
          {label}
        </div>
        <p className="mt-2 font-heading text-3xl font-semibold tracking-tight tabular-nums">{value}</p>
        {hint && <div className="mt-1 text-xs text-muted-foreground">{hint}</div>}
      </CardContent>
    </Card>
  )
}

export default function AdminOverview() {
  const [stats, setStats] = useState<Stats | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api<Stats>("/api/admin/stats")
      .then(setStats)
      .catch((e) => setError((e as Error).message))
  }, [])

  if (error) {
    return (
      <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
        {error}
      </p>
    )
  }

  const answeredRate =
    stats && stats.questions ? Math.round(((stats.questions - stats.unanswered) / stats.questions) * 100) : null

  return (
    <>
      <PageHeader
        title="Tổng quan"
        description="Tình trạng kho tài liệu và mức độ sử dụng hệ thống."
        actions={
          <Button className="h-10 px-4" nativeButton={false} render={<Link href="/admin/documents" />}>
            <Upload aria-hidden="true" /> Tải tài liệu lên
          </Button>
        }
      />

      <SetupNotice />

      {!stats ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 2xl:gap-6" aria-busy="true">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-[118px] rounded-xl" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 2xl:gap-6">
            <StatTile
              icon={FileText}
              label="Tài liệu sẵn sàng"
              value={formatNumber(stats.documents.ready)}
              hint={
                <span className="flex flex-wrap gap-x-3">
                  <span>{formatNumber(stats.chunks)} đoạn đã lập chỉ mục</span>
                  {stats.documents.processing > 0 && (
                    <span className="inline-flex items-center gap-1 text-primary">
                      <Loader2 className="size-3 animate-spin" aria-hidden="true" /> {stats.documents.processing} đang xử lý
                    </span>
                  )}
                  {stats.documents.failed > 0 && (
                    <span className="inline-flex items-center gap-1 text-destructive">
                      <AlertTriangle className="size-3" aria-hidden="true" /> {stats.documents.failed} lỗi
                    </span>
                  )}
                </span>
              }
            />
            <StatTile icon={MessageCircleQuestion} label="Câu hỏi đã nhận" value={formatNumber(stats.questions)} hint={`${formatNumber(stats.conversations)} cuộc trò chuyện`} />
            <StatTile
              icon={SearchX}
              label="Không tìm thấy câu trả lời"
              value={formatNumber(stats.unanswered)}
              hint={answeredRate !== null ? `${answeredRate}% câu hỏi có câu trả lời từ tài liệu` : "Chưa có câu hỏi nào"}
            />
            <StatTile icon={Users} label="Người dùng" value={formatNumber(stats.users)} hint={<Link href="/admin/users" className="underline-offset-2 hover:text-foreground hover:underline">Quản lý tài khoản</Link>} />
          </div>

          <TokenQuota />

          <div className="mt-6 grid gap-6 lg:grid-cols-5">
            <Card className="lg:col-span-3">
              <CardHeader>
                <CardTitle className="font-heading">Câu hỏi theo ngày</CardTitle>
                <CardDescription>14 ngày gần nhất</CardDescription>
              </CardHeader>
              <CardContent>
                <QuestionsChart data={stats.questions_per_day} />
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle className="font-heading">Câu hỏi chưa có câu trả lời</CardTitle>
                <CardDescription>Gợi ý những tài liệu nên bổ sung</CardDescription>
              </CardHeader>
              <CardContent>
                {stats.recent_unanswered.length === 0 ? (
                  <div className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
                    Chưa có câu hỏi nào bị bỏ ngỏ.
                  </div>
                ) : (
                  <ul className="divide-y">
                    {stats.recent_unanswered.map((q, i) => (
                      <li key={i} className="py-2.5">
                        <p className="line-clamp-2 text-sm">{q.question}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">{relativeTime(q.created_at)}</p>
                      </li>
                    ))}
                  </ul>
                )}
                <Link
                  href="/admin/documents"
                  className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-2 hover:underline"
                >
                  Bổ sung tài liệu <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </>
  )
}
