"use client"

import { ChevronDown, ChevronUp, Search, XIcon } from "lucide-react"
import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref, type RefObject } from "react"

import { Button } from "@/components/ui/button"
import { api } from "@/lib/api"
import { findAll, toNeedle } from "@/lib/find"
import type { SearchHit } from "@/lib/types"
import { cn } from "@/lib/utils"

const BLOCK = "p,li,td,th,h1,h2,h3,h4,h5,h6,pre,blockquote,[data-find]"

/** Mọi chỗ có từ khóa trong phần tin nhắn (các vùng gắn data-find); tìm được cả chữ nằm vắt qua phần in đậm. */
function findRanges(root: HTMLElement, query: string): Range[] {
  const needle = toNeedle(query)
  if (!needle.text) return []
  const ranges: Range[] = []
  for (const area of root.querySelectorAll<HTMLElement>("[data-find]")) {
    let nodes: { node: Text; at: number }[] = []
    let text = ""
    let block: Element | null = null
    const flush = () => {
      const locate = (pos: number) => nodes.findLast((n) => n.at <= pos)!
      for (const [from, to] of findAll(text, needle)) {
        const a = locate(from)
        const b = locate(to - 1)
        const range = document.createRange()
        range.setStart(a.node, from - a.at)
        range.setEnd(b.node, to - b.at)
        ranges.push(range)
      }
      nodes = []
      text = ""
    }
    const walker = document.createTreeWalker(area, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) {
      const node = walker.currentNode as Text
      const parent = node.parentElement?.closest(BLOCK) ?? null
      if (parent !== block) flush()
      block = parent
      nodes.push({ node, at: text.length })
      text += node.data
    }
    flush()
  }
  return ranges
}

// Tô màu bằng CSS Custom Highlight: không sửa vào nội dung trang. Trình duyệt quá cũ thì chỉ cuộn tới, không tô màu.
function paint(ranges: Range[], current: number) {
  if (typeof Highlight === "undefined" || !CSS.highlights) return
  CSS.highlights.set("find", new Highlight(...ranges.filter((_, i) => i !== current)))
  if (ranges[current]) CSS.highlights.set("find-current", new Highlight(ranges[current]))
  else CSS.highlights.delete("find-current")
}

function reveal(range: Range, scroller: HTMLElement) {
  // Bảng rộng có thanh cuộn ngang riêng
  range.startContainer.parentElement?.scrollIntoView({ block: "nearest", inline: "nearest" })
  const box = scroller.getBoundingClientRect()
  const at = range.getBoundingClientRect()
  scroller.scrollTop += at.top + at.height / 2 - (box.top + box.height / 2)
}

export interface FindBarHandle {
  focus: () => void
}

interface Props {
  ref?: Ref<FindBarHandle>
  scrollerRef: RefObject<HTMLDivElement | null>
  activeId: number | null
  /** Đang tải tin nhắn của cuộc trò chuyện vừa mở */
  loading: boolean
  onOpenConversation: (id: number) => void
  onClose: () => void
}

/** Ô tìm kiếm Ctrl + F: tìm trong cuộc trò chuyện đang mở và trong các cuộc trò chuyện khác của mình. */
export function FindBar({ ref, scrollerRef, activeId, loading, onOpenConversation, onClose }: Props) {
  const [query, setQuery] = useState("")
  const [found, setFound] = useState({ total: 0, current: 0 })
  const [others, setOthers] = useState<{ query: string; except: number | null; hits: SearchHit[]; error?: string } | null>(null)
  const [expanded, setExpanded] = useState<boolean | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const ranges = useRef<Range[]>([])
  const current = useRef(0)

  useImperativeHandle(ref, () => ({ focus: () => input.current?.select() }), [])
  useEffect(() => {
    input.current?.focus()
    return () => paint([], 0)
  }, [])

  const go = useCallback(
    (index: number) => {
      const total = ranges.current.length
      current.current = total ? (index + total) % total : 0
      paint(ranges.current, current.current)
      setFound({ total, current: current.current })
      if (total && scrollerRef.current) reveal(ranges.current[current.current], scrollerRef.current)
    },
    [scrollerRef],
  )

  // Tìm lại khi đổi từ khóa, mở cuộc trò chuyện khác, hoặc khi câu trả lời đang hiện thêm chữ
  useEffect(() => {
    const root = scrollerRef.current
    if (!root || loading) return
    ranges.current = findRanges(root, query)
    go(0)
    let frame = 0
    const observer = new MutationObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        ranges.current = findRanges(root, query)
        current.current = Math.min(current.current, Math.max(ranges.current.length - 1, 0))
        paint(ranges.current, current.current)
        setFound({ total: ranges.current.length, current: current.current })
      })
    })
    observer.observe(root, { childList: true, characterData: true, subtree: true })
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [query, activeId, loading, scrollerRef, go])

  const q = query.trim()
  useEffect(() => {
    if (q.length < 2) return
    const ctrl = new AbortController()
    const timer = setTimeout(() => {
      api<SearchHit[]>(`/api/chat/search?q=${encodeURIComponent(q)}&except=${activeId ?? 0}`, { signal: ctrl.signal })
        .then((hits) => setOthers({ query: q, except: activeId, hits }))
        .catch((e) => !ctrl.signal.aborted && setOthers({ query: q, except: activeId, hits: [], error: (e as Error).message }))
    }, 300)
    return () => {
      clearTimeout(timer)
      ctrl.abort()
    }
  }, [q, activeId])

  const result = others?.query === q && others.except === activeId ? others : null
  const showList = !!result?.hits.length && (expanded ?? (!loading && found.total === 0))

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.nativeEvent.isComposing) return
    if (e.key === "Enter" && e.target === input.current) {
      e.preventDefault()
      go(current.current + (e.shiftKey ? -1 : 1))
    } else if (e.key === "Escape") {
      e.preventDefault()
      onClose()
    }
  }

  return (
    <div
      role="search"
      aria-label="Tìm trong trò chuyện"
      onKeyDown={onKeyDown}
      className="absolute top-16 right-3 z-20 w-[calc(100%-1.5rem)] max-w-md overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-lg md:right-6"
    >
      <div className="flex items-center gap-1 p-1.5 pl-3">
        <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <input
          ref={input}
          value={query}
          maxLength={100}
          onChange={(e) => {
            setQuery(e.target.value)
            setExpanded(null)
          }}
          placeholder="Tìm trong trò chuyện"
          aria-label="Từ khóa cần tìm"
          autoComplete="off"
          spellCheck={false}
          className="h-9 min-w-0 flex-1 bg-transparent px-1.5 text-base outline-none placeholder:text-muted-foreground md:text-sm"
        />
        {q && !loading && (
          <span role="status" className="shrink-0 px-1 text-xs text-muted-foreground tabular-nums">
            {found.total ? `${found.current + 1}/${found.total}` : "0 kết quả"}
          </span>
        )}
        <Button variant="ghost" size="icon-lg" disabled={!found.total} onClick={() => go(current.current - 1)} aria-label="Chỗ trước">
          <ChevronUp aria-hidden="true" />
        </Button>
        <Button variant="ghost" size="icon-lg" disabled={!found.total} onClick={() => go(current.current + 1)} aria-label="Chỗ kế tiếp">
          <ChevronDown aria-hidden="true" />
        </Button>
        <Button variant="ghost" size="icon-lg" onClick={onClose} aria-label="Đóng tìm kiếm">
          <XIcon aria-hidden="true" />
        </Button>
      </div>

      {q.length >= 2 && (
        <div className="border-t">
          {!result || result.error || !result.hits.length ? (
            <p className="px-3 py-2.5 text-xs text-muted-foreground">
              {!result ? "Đang tìm trong các cuộc trò chuyện khác…" : (result.error ?? "Không có trong các cuộc trò chuyện khác.")}
            </p>
          ) : (
            <button
              type="button"
              aria-expanded={showList}
              onClick={() => setExpanded(!showList)}
              className="flex min-h-10 w-full items-center justify-between gap-2 px-3 text-left text-xs font-medium text-primary hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
            >
              Có trong {result.hits.length === 20 ? "từ 20" : result.hits.length} cuộc trò chuyện khác
              <ChevronDown className={cn("size-4 transition-transform duration-200", showList && "rotate-180")} aria-hidden="true" />
            </button>
          )}
          {showList && (
            <ul className="max-h-[45dvh] overflow-y-auto border-t p-1">
              {result.hits.map((h) => (
                <li key={h.conversation_id}>
                  <button
                    type="button"
                    onClick={() => {
                      setExpanded(false)
                      onOpenConversation(h.conversation_id)
                    }}
                    className="w-full rounded-lg px-2.5 py-2 text-left hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <span className="block truncate text-sm font-medium">{h.title}</span>
                    <span className="mt-0.5 line-clamp-2 text-xs break-words text-muted-foreground">
                      {h.before}
                      <mark className="rounded-sm bg-[#ffe08a] text-[#1c2b2d]">{h.match}</mark>
                      {h.after}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
