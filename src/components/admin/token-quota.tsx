"use client"

import { RefreshCw } from "lucide-react"
import { useCallback, useEffect, useState } from "react"

import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import { api } from "@/lib/api"
import { formatNumber, relativeTime, resetTime } from "@/lib/format"
import type { AiUsage, EmbeddingQuota, ModelQuota } from "@/lib/types"

const REFRESH_MS = 30_000

function Row({
  name,
  role,
  unit,
  remaining,
  limit,
  warning,
  details,
}: {
  name: string
  role: string
  unit: string
  remaining: number
  limit: number
  warning: React.ReactNode
  details: (string | null | false)[]
}) {
  const percent = limit ? (remaining / limit) * 100 : 0
  // Thanh thể hiện phần CÒN LẠI: đầy là còn nhiều, cạn dần khi dùng
  const color =
    percent <= 10
      ? "[&_[data-slot=progress-indicator]]:bg-destructive"
      : percent <= 30
        ? "[&_[data-slot=progress-indicator]]:bg-warning"
        : "[&_[data-slot=progress-indicator]]:bg-primary"
  return (
    <li>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-sm font-medium">
          {name} <span className="font-normal text-muted-foreground">({role})</span>
        </p>
        <p className="text-sm tabular-nums">
          Còn <span className="font-semibold">{formatNumber(remaining)}</span>
          <span className="text-muted-foreground">
            {" "}
            / {formatNumber(limit)} {unit}
          </span>
        </p>
      </div>
      <Progress
        value={percent}
        aria-label={`Số ${unit} còn lại của ${name}`}
        getAriaValueText={() => `Còn ${formatNumber(remaining)} trên ${formatNumber(limit)} ${unit}`}
        className={`[&_[data-slot=progress-track]]:h-2.5 ${color}`}
      />
      {warning && <p className="mt-2 text-sm font-medium text-destructive">{warning}</p>}
      <p className="mt-2 text-xs text-muted-foreground">{details.filter(Boolean).join(" · ")}</p>
    </li>
  )
}

const ROLES = {
  primary: "mô hình chính",
  fallback: "dự phòng khi mô hình chính hết hạn mức",
  title: "đặt tên cuộc trò chuyện",
}

function ModelRow({ quota: q }: { quota: ModelQuota }) {
  const details = [
    q.answers_left !== null && `Trả lời được khoảng ${formatNumber(q.answers_left)} câu nữa`,
    q.requests && `Còn ${formatNumber(q.requests.remaining)}/${formatNumber(q.requests.limit)} lượt gọi trong ngày`,
    q.tokens_per_minute && `Tối đa ${formatNumber(q.tokens_per_minute)} token mỗi phút`,
  ].filter((d) => !!d) as string[]
  return (
    <Row
      name={q.model.replace(/^openai\//, "")}
      role={ROLES[q.role]}
      unit="token"
      remaining={q.tokens.remaining}
      limit={q.tokens.limit}
      warning={q.exhausted_until && `Groq báo đã hết hạn mức trong ngày. Dùng lại được từ khoảng ${resetTime(q.exhausted_until)}.`}
      details={[
        ...(details.length ? details : ["Chưa có câu trả lời nào được ghi nhận."]),
        q.last_used_at && `Dùng lần cuối: ${relativeTime(q.last_used_at)}`,
      ]}
    />
  )
}

function EmbeddingRow({ quota: q }: { quota: EmbeddingQuota }) {
  return (
    <Row
      name={q.model}
      role="xử lý tài liệu và tìm kiếm"
      unit="lượt"
      remaining={q.remaining}
      limit={q.limit}
      warning={
        q.exhausted_until &&
        `Đã hết lượt Gemini hôm nay, dùng lại được từ khoảng ${resetTime(q.exhausted_until)}. Trong lúc chờ, hệ thống chỉ tìm theo từ khóa nên câu trả lời có thể kém chính xác, và tài liệu mới chưa xử lý xong được.`
      }
      details={[
        `Đã dùng khoảng ${formatNumber(q.used)} lượt`,
        !q.exhausted_until && `Tính lại từ đầu lúc ${resetTime(q.reset_at)}`,
        q.last_used_at && `Dùng lần cuối: ${relativeTime(q.last_used_at)}`,
      ]}
    />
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
        <CardTitle className="font-heading">Hạn mức AI miễn phí còn lại</CardTitle>
        <CardDescription>Ước tính: Groq theo 24 giờ qua, Gemini theo ngày</CardDescription>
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
          <ul className="grid gap-x-12 gap-y-7 xl:grid-cols-2">
            {usage.models.map((q) => (
              <ModelRow key={q.model} quota={q} />
            ))}
            {usage.embedding && <EmbeddingRow quota={usage.embedding} />}
          </ul>
        ) : (
          !error && <Skeleton className="h-28 rounded-lg" />
        )}
        <p className="mt-6 border-t pt-4 text-xs text-muted-foreground">
          Chỉ tính lượng dùng từ hệ thống này. Nếu tài khoản Groq hoặc Gemini còn dùng ở nơi khác, số thực tế sẽ thấp hơn. Xem tại{" "}
          <a
            href="https://console.groq.com/settings/limits"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-primary underline-offset-2 hover:underline"
          >
            trang hạn mức của Groq
          </a>{" "}
          và{" "}
          <a
            href="https://aistudio.google.com/rate-limit"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-primary underline-offset-2 hover:underline"
          >
            của Gemini
          </a>
          .
        </p>
      </CardContent>
    </Card>
  )
}
