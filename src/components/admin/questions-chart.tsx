"use client"

import { useState } from "react"

import { formatNumber } from "@/lib/format"

interface Point {
  date: string
  count: number
}

const dayLabel = (iso: string) => {
  const [, m, d] = iso.split("-")
  return `${d}/${m}`
}

/**
 * Biểu đồ cột một chuỗi: số câu hỏi theo ngày.
 * Theo skill dataviz: một màu (chart-1, đã kiểm tra tương phản), cột mảnh bo 4px ở đầu,
 * khe 2px giữa các cột, lưới nhạt, tooltip khi rê chuột/focus, có bảng thay thế.
 */
export function QuestionsChart({ data }: { data: Point[] }) {
  const [hover, setHover] = useState<number | null>(null)
  const max = Math.max(1, ...data.map((d) => d.count))
  const niceMax = max <= 4 ? 4 : Math.ceil(max / 4) * 4
  const ticks = [0, niceMax / 2, niceMax]
  const total = data.reduce((s, d) => s + d.count, 0)

  return (
    <figure>
      <figcaption className="sr-only">
        Số câu hỏi mỗi ngày trong {data.length} ngày gần nhất, tổng cộng {total} câu hỏi.
      </figcaption>
      <div className="relative flex h-48 gap-3">
        {/* Trục tung */}
        <div className="flex flex-col justify-between pb-6 text-right text-xs text-muted-foreground tabular-nums" aria-hidden="true">
          {[...ticks].reverse().map((t) => (
            <span key={t} className="-translate-y-1/2 leading-none first:translate-y-0 last:translate-y-0">
              {formatNumber(t)}
            </span>
          ))}
        </div>
        <div className="relative flex-1">
          {/* Lưới */}
          <div className="absolute inset-x-0 top-0 bottom-6 flex flex-col justify-between" aria-hidden="true">
            {ticks.map((t) => (
              <div key={t} className="border-t border-border/70" />
            ))}
          </div>
          {/* Cột */}
          <div className="absolute inset-x-0 top-0 bottom-6 flex items-end gap-[2px]" role="list">
            {data.map((d, i) => {
              const h = (d.count / niceMax) * 100
              return (
                <div
                  key={d.date}
                  role="listitem"
                  tabIndex={0}
                  aria-label={`${dayLabel(d.date)}: ${d.count} câu hỏi`}
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                  className="group relative flex h-full flex-1 items-end justify-center outline-none"
                >
                  <div
                    className="w-full max-w-7 rounded-t-[4px] transition-opacity duration-150 group-focus-visible:ring-2 group-focus-visible:ring-ring"
                    style={{
                      height: d.count ? `max(${h}%, 3px)` : "1px",
                      background: d.count ? "var(--chart-1)" : "var(--border)",
                      opacity: hover === null || hover === i ? 1 : 0.45,
                    }}
                  />
                  {hover === i && (
                    <div className="pointer-events-none absolute bottom-full z-10 mb-2 rounded-md border bg-popover px-2.5 py-1.5 text-xs whitespace-nowrap shadow-md">
                      <span className="block text-muted-foreground">{dayLabel(d.date)}</span>
                      <span className="font-semibold tabular-nums">{formatNumber(d.count)} câu hỏi</span>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
          {/* Trục hoành */}
          <div className="absolute inset-x-0 bottom-0 flex gap-[2px] text-[11px] text-muted-foreground" aria-hidden="true">
            {data.map((d, i) => (
              <span key={d.date} className="flex-1 text-center tabular-nums">
                {i % 2 === data.length % 2 ? "" : dayLabel(d.date)}
              </span>
            ))}
          </div>
        </div>
      </div>

      <details className="mt-3 text-sm">
        <summary className="w-fit rounded text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
          Xem dạng bảng
        </summary>
        <table className="mt-2 w-full max-w-xs text-sm">
          <thead>
            <tr className="text-left text-xs text-muted-foreground">
              <th className="py-1 font-medium">Ngày</th>
              <th className="py-1 text-right font-medium">Số câu hỏi</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.date} className="border-t">
                <td className="py-1 tabular-nums">{dayLabel(d.date)}</td>
                <td className="py-1 text-right tabular-nums">{d.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  )
}
