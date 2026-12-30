"use client"

import { RefreshCw } from "lucide-react"
import { useCallback, useEffect, useState } from "react"

import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import { api } from "@/lib/api"
import { formatDateTime, formatNumber, relativeTime } from "@/lib/format"
import type { AiUsage, ModelQuota } from "@/lib/types"

const REFRESH_MS = 30_000

function QuotaRow({ quota: q }: { quota: ModelQuota }) {
  const percent = q.tokens.limit ? (q.tokens.remaining / q.tokens.limit) * 100 : 0
  // Thanh thể hiện phần CÒN LẠI: đầy là còn nhiều, cạn dần khi dùng
  const color =
    percent <= 10
      ? "[&_[data-slot=progress-indicator]]:bg-destructive"
      : percent <= 30
        ? "[&_[data-slot=progress-indicator]]:bg-warning"
        : "[&_[data-slot=progress-indicator]]:bg-primary"
  const name = q.model.replace(/^openai\//, "")
  const details = [
    q.answers_left !== null && `Trả lời được khoảng ${formatNumber(q.answers_left)} câu nữa`,
    q.requests && `Còn ${formatNumber(q.requests.remaining)}/${formatNumber(q.requests.limit)} lượt gọi trong ngày`,
    q.tokens_per_minute && `Tối đa ${formatNumber(q.tokens_per_minute)} token mỗi phút`,
  ].filter(Boolean)

  return (
    <li className="py-4 first:pt-0 last:pb-0">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-sm font-medium">
          {name}{" "}
          <span className="font-normal text-muted-foreground">
            (
            {q.role === "primary"
              ? "mô hình chính"
              : q.role === "fallback"
                ? "dự phòng khi mô hình chính hết hạn mức"
                : "đặt tên cuộc trò chuyện"}
            )
          </span>
        </p>
        <p className="text-sm tabular-nums">
          Còn <span className="font-semibold">{formatNumber(q.tokens.remaining)}</span>
          <span className="text-muted-foreground"> / {formatNumber(q.tokens.limit)} token</span>
        </p>
      </div>
      <Progress
        value={percent}
        aria-label={`Token còn lại của ${name}`}
        getAriaValueText={() => `Còn ${formatNumber(q.tokens.remaining)} trên ${formatNumber(q.tokens.limit)} token`}
        className={`[&_[data-slot=progress-track]]:h-2.5 ${color}`}
      />
      {q.exhausted_until && (
        <p className="mt-2 text-sm font-medium text-destructive">
          Groq báo đã hết hạn mức trong ngày. Có thể dùng lại từ {formatDateTime(q.exhausted_until)}.
        </p>
      )}
      <p className="mt-2 text-xs text-muted-foreground">
        {details.length ? details.join(" · ") : "Chưa có câu trả lời nào được ghi nhận."}
        {q.last_used_at && ` · Dùng lần cuối: ${relativeTime(q.last_used_at)}`}
      </p>
    </li>
  )
}

export function TokenQuota() {
  const [usage, setUsage] = useState<AiUsage | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(
    () =>
      api<AiUsage>("/api/admin/usage")
        .then((u) => {
          setUsage(u)
          setError(null)
        })
        .catch((e) => setError((e as Error).message))
        .finally(() => setLoading(false)),
    [],
  )

  useEffect(() => {
    load()
    const timer = setInterval(() => {
      if (!document.hidden) load()
    }, REFRESH_MS)
    return () => clearInterval(timer)
  }, [load])

  return (
    <Card className="mt-6">
      <CardHeader>
        <CardTitle className="font-heading">Token AI miễn phí còn lại</CardTitle>
        <CardDescription>Ước tính theo lượng đã dùng trong 24 giờ qua</CardDescription>
        <CardAction>
          <Button variant="ghost" size="icon" className="size-10" onClick={() => {
              setLoading(true)
              load()
            }}
            disabled={loading} aria-label="Cập nhật hạn mức">
            <RefreshCw className={loading ? "animate-spin" : undefined} aria-hidden="true" />
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        {error && (
          <p role="alert" className="mb-3 text-sm text-destructive">
            {error}
          </p>
        )}
        {usage ? (
          <ul className="divide-y">
            {usage.models.map((q) => (
              <QuotaRow key={q.model} quota={q} />
            ))}
          </ul>
        ) : (
          !error && <Skeleton className="h-28 rounded-lg" />
        )}
        <p className="mt-4 border-t pt-3 text-xs text-muted-foreground">
          Chỉ tính các câu trả lời từ hệ thống này. Nếu tài khoản Groq còn dùng ở nơi khác, số thực tế sẽ thấp hơn. Xem tại{" "}
          <a
            href="https://console.groq.com/settings/limits"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-primary underline-offset-2 hover:underline"
          >
            trang hạn mức của Groq
          </a>
          .
        </p>
      </CardContent>
    </Card>
  )
}
