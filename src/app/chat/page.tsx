"use client"

import { Menu, Plus, ScrollText, Search, CalendarClock, GraduationCap, FileQuestion } from "lucide-react"
import { useRouter, useSearchParams } from "next/navigation"
import { Suspense, useCallback, useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import { BrandName } from "@/components/brand"
import { Composer, type ComposerHandle } from "@/components/chat/composer"
import { ConversationList } from "@/components/chat/conversation-list"
import { FindBar, type FindBarHandle } from "@/components/chat/find-bar"
import { MessageItem } from "@/components/chat/message-item"
import { FullScreenLoader, RequireAuth } from "@/components/require-auth"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { UserMenu } from "@/components/user-menu"
import { api, askStream } from "@/lib/api"
import { useAuth } from "@/lib/auth"
import type { ChatMessage, Conversation } from "@/lib/types"
import { cn } from "@/lib/utils"

const SUGGESTIONS = [
  { icon: GraduationCap, text: "Điều kiện để được xét tốt nghiệp là gì?" },
  { icon: CalendarClock, text: "Thời hạn nộp học phí học kỳ này là khi nào?" },
  { icon: ScrollText, text: "Quy trình xin bảo lưu kết quả học tập như thế nào?" },
  { icon: FileQuestion, text: "Tôi cần chuẩn bị hồ sơ gì để xin miễn giảm học phí?" },
]

function Sidebar({
  conversations,
  activeId,
  onNew,
  onSelect,
  onRename,
  onDelete,
}: {
  conversations: Conversation[] | null
  activeId: number | null
  onNew: () => void
  onSelect: (id: number) => void
  onRename: (c: Conversation) => void
  onDelete: (c: Conversation) => void
}) {
  return (
    <div className="flex h-full flex-col">
      <div className="px-4 pt-4 pb-3">
        <BrandName subtitle="Trợ lý tra cứu tài liệu" />
      </div>
      <div className="px-3 pb-3">
        <Button className="h-10 w-full justify-start gap-2" onClick={onNew}>
          <Plus aria-hidden="true" /> Cuộc trò chuyện mới
        </Button>
      </div>
      <nav className="min-h-0 flex-1 overflow-y-auto px-2 pb-2" aria-label="Lịch sử trò chuyện">
        <p className="px-3 pt-1 pb-2 text-xs font-medium text-muted-foreground">Gần đây</p>
        <ConversationList items={conversations} activeId={activeId} onSelect={onSelect} onRename={onRename} onDelete={onDelete} />
      </nav>
      <div className="border-t p-2">
        <UserMenu context="chat" />
      </div>
    </div>
  )
}

function ChatApp() {
  const { user } = useAuth()
  const router = useRouter()
  const params = useSearchParams()
  const activeId = params.get("c") ? Number(params.get("c")) : null

  const [conversations, setConversations] = useState<Conversation[] | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [loadingMessages, setLoadingMessages] = useState(false)
  const [busy, setBusy] = useState(false)
  const [mobileNav, setMobileNav] = useState(false)
  const [renaming, setRenaming] = useState<Conversation | null>(null)
  const [renameValue, setRenameValue] = useState("")
  const [deleting, setDeleting] = useState<Conversation | null>(null)

  const [finding, setFinding] = useState(false)

  const findBar = useRef<FindBarHandle>(null)
  const composer = useRef<ComposerHandle>(null)
  const abortRef = useRef<AbortController | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const stickToBottom = useRef(true)
  // Cuộc trò chuyện vừa tạo trong lúc gửi câu hỏi: không tải lại tin nhắn từ server
  const justCreated = useRef<number | null>(null)

  const loadConversations = useCallback(async () => {
    try {
      setConversations(await api<Conversation[]>("/api/chat/conversations"))
    } catch (e) {
      toast.error((e as Error).message)
      setConversations((c) => c ?? [])
    }
  }, [])

  useEffect(() => {
    loadConversations()
  }, [loadConversations])

  useEffect(() => {
    if (activeId === null) {
      setMessages([])
      return
    }
    if (justCreated.current === activeId) {
      justCreated.current = null
      return
    }
    let cancelled = false
    setLoadingMessages(true)
    api<ChatMessage[]>(`/api/chat/conversations/${activeId}/messages`)
      .then((m) => !cancelled && setMessages(m))
      .catch((e) => {
        if (cancelled) return
        toast.error((e as Error).message)
        router.replace("/chat")
      })
      .finally(() => !cancelled && setLoadingMessages(false))
    return () => {
      cancelled = true
    }
  }, [activeId, router])

  // Tự cuộn xuống cuối khi có nội dung mới (trừ khi người dùng đang cuộn lên đọc)
  useEffect(() => {
    if (stickToBottom.current) bottomRef.current?.scrollIntoView({ block: "end" })
  }, [messages])

  // Ctrl + F (⌘ + F trên máy Mac) mở ô tìm kiếm của trang; đang mở hộp thoại thì để trình duyệt tự xử lý
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.code !== "KeyF") return
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return
      e.preventDefault()
      setFinding(true)
      findBar.current?.focus()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  function onScroll() {
    const el = scrollRef.current
    if (!el) return
    stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120
  }

  function selectConversation(id: number) {
    if (busy) abortRef.current?.abort()
    setMobileNav(false)
    router.push(`/chat?c=${id}`)
  }

  function newConversation() {
    if (busy) abortRef.current?.abort()
    setMobileNav(false)
    router.push("/chat")
    setMessages([])
    setTimeout(() => composer.current?.focus(), 50)
  }

  const patchLast = (fn: (m: ChatMessage) => ChatMessage) =>
    setMessages((ms) => (ms.length ? [...ms.slice(0, -1), fn(ms[ms.length - 1])] : ms))

  async function send(question: string, retry = false) {
    if (busy) return
    setBusy(true)
    stickToBottom.current = true
    const now = new Date().toISOString()
    const tempId = `tmp-${Date.now()}`

    setMessages((ms) => {
      // Khi thử lại: bỏ cặp hỏi-đáp lỗi trước đó
      const base = retry ? ms.slice(0, -2) : ms
      return [
        ...base,
        { id: `${tempId}-q`, role: "user", content: question, sources: null, no_answer: false, created_at: now },
        { id: tempId, role: "assistant", content: "", sources: [], no_answer: false, created_at: now, pending: true },
      ]
    })

    let convId = activeId
    try {
      if (convId === null) {
        const conv = await api<Conversation>("/api/chat/conversations", { method: "POST" })
        convId = conv.id
        justCreated.current = conv.id
        setConversations((cs) => [conv, ...(cs ?? [])])
        router.replace(`/chat?c=${conv.id}`)
      }
    } catch (e) {
      patchLast((m) => ({ ...m, pending: false, error: (e as Error).message }))
      setBusy(false)
      return
    }

    const controller = new AbortController()
    abortRef.current = controller
    await askStream(
      convId,
      question,
      {
        onSources: (sources) => patchLast((m) => ({ ...m, sources })),
        onDelta: (text) => patchLast((m) => ({ ...m, content: m.content + text })),
        onDone: (info) => patchLast((m) => ({ ...m, id: info.message_id, no_answer: info.no_answer, pending: false })),
        onError: (message) => patchLast((m) => ({ ...m, pending: false, error: message })),
      },
      controller.signal,
    )
    patchLast((m) => ({ ...m, pending: false }))
    abortRef.current = null
    setBusy(false)
    loadConversations()
  }

  async function confirmRename() {
    if (!renaming || !renameValue.trim()) return
    try {
      const updated = await api<Conversation>(`/api/chat/conversations/${renaming.id}`, {
        method: "PATCH",
        json: { title: renameValue.trim() },
      })
      setConversations((cs) => cs?.map((c) => (c.id === updated.id ? updated : c)) ?? null)
      setRenaming(null)
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  async function confirmDelete() {
    if (!deleting) return
    try {
      await api(`/api/chat/conversations/${deleting.id}`, { method: "DELETE" })
      setConversations((cs) => cs?.filter((c) => c.id !== deleting.id) ?? null)
      if (deleting.id === activeId) router.replace("/chat")
      toast.success("Đã xóa cuộc trò chuyện.")
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setDeleting(null)
    }
  }

  const activeTitle = conversations?.find((c) => c.id === activeId)?.title
  const sidebarProps = {
    conversations,
    activeId,
    onNew: newConversation,
    onSelect: selectConversation,
    onRename: (c: Conversation) => {
      setRenaming(c)
      setRenameValue(c.title)
    },
    onDelete: setDeleting,
  }
  const lastUserQuestion = [...messages].reverse().find((m) => m.role === "user")?.content

  return (
    <div className="flex h-dvh overflow-hidden">
      {/* Sidebar máy tính */}
      <aside className="hidden w-72 shrink-0 border-r bg-sidebar md:block">
        <Sidebar {...sidebarProps} />
      </aside>

      {/* Sidebar điện thoại */}
      <Sheet open={mobileNav} onOpenChange={setMobileNav}>
        <SheetContent side="left" className="w-[85%] max-w-xs p-0" showCloseButton={false}>
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <Sidebar {...sidebarProps} />
        </SheetContent>
      </Sheet>

      <main className="relative flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-2 border-b bg-card/80 px-3 backdrop-blur md:px-6">
          <Button variant="ghost" size="icon" className="size-10 md:hidden" onClick={() => setMobileNav(true)} aria-label="Mở menu">
            <Menu aria-hidden="true" />
          </Button>
          <h1 className="min-w-0 flex-1 truncate font-heading text-[15px] font-semibold">{activeTitle ?? "Cuộc trò chuyện mới"}</h1>
          <Button
            variant="ghost"
            size="icon"
            className="size-10"
            onClick={() => setFinding((v) => !v)}
            aria-label="Tìm trong trò chuyện"
            aria-expanded={finding}
            title="Tìm trong trò chuyện (Ctrl + F)"
          >
            <Search aria-hidden="true" />
          </Button>
        </header>

        {finding && (
          <FindBar
            ref={findBar}
            scrollerRef={scrollRef}
            activeId={activeId}
            loading={loadingMessages}
            onOpenConversation={selectConversation}
            onClose={() => {
              setFinding(false)
              composer.current?.focus()
            }}
          />
        )}

        <div ref={scrollRef} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto">
          {/* Đang tìm: chừa chỗ phía trên để ô tìm kiếm không che tin nhắn đầu tiên */}
          <div className={cn("mx-auto w-full max-w-[60rem] px-4 py-6 md:px-6", finding && "pt-32")}>
            {loadingMessages ? (
              <div className="space-y-6" aria-busy="true" aria-label="Đang tải tin nhắn">
                <Skeleton className="ml-auto h-10 w-1/2 rounded-2xl" />
                <Skeleton className="h-28 w-full rounded-xl" />
              </div>
            ) : messages.length === 0 ? (
              <div className="flex min-h-[55dvh] flex-col justify-center">
                {user && <p className="mb-1 text-sm font-medium text-primary">Xin chào, {user.full_name}</p>}
                <h2 className="font-heading text-2xl font-semibold tracking-tight md:text-3xl">Bạn cần tra cứu thông tin gì?</h2>
                <p className="mt-2 max-w-xl text-muted-foreground">
                  Câu trả lời được tổng hợp từ tài liệu nội bộ của UEH và luôn kèm nguồn để bạn kiểm tra lại.
                </p>
                <p className="mt-8 mb-3 text-xs font-medium text-muted-foreground">Gợi ý câu hỏi</p>
                <ul className="grid gap-2 sm:grid-cols-2">
                  {SUGGESTIONS.map(({ icon: Icon, text }) => (
                    <li key={text}>
                      <button
                        type="button"
                        onClick={() => composer.current?.setValue(text)}
                        className="flex min-h-14 w-full items-center gap-3 rounded-xl border bg-card px-4 py-3 text-left text-sm transition-colors duration-200 hover:border-primary/40 hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
                      >
                        <Icon className="size-4 shrink-0 text-primary" aria-hidden="true" />
                        {text}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="space-y-8" aria-live="polite" aria-busy={busy}>
                {messages.map((m, i) => (
                  <div key={m.id}>
                    <MessageItem
                      message={m}
                      onRetry={
                        m.error && i === messages.length - 1 && lastUserQuestion ? () => send(lastUserQuestion, true) : undefined
                      }
                    />
                    {/* Câu hỏi trong lịch sử không có câu trả lời (lần đó bị lỗi) */}
                    {m.role === "user" && messages[i + 1]?.role !== "assistant" && !busy && (
                      <p className="mt-2 text-right text-xs text-muted-foreground">
                        Chưa nhận được câu trả lời cho câu hỏi này.{" "}
                        <button
                          type="button"
                          className="font-medium text-primary underline-offset-2 hover:underline"
                          onClick={() => send(m.content)}
                        >
                          Hỏi lại
                        </button>
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        </div>

        <div className="shrink-0 bg-gradient-to-t from-background via-background to-background/0 px-4 pt-2 pb-4 md:px-6">
          <div className="mx-auto w-full max-w-[60rem]">
            <Composer ref={composer} busy={busy} onSend={(q) => send(q)} onStop={() => abortRef.current?.abort()} />
            <p className="mt-2 text-center text-xs text-muted-foreground">
              AI có thể nhầm lẫn. Hãy kiểm tra nguồn trích dẫn với các thông tin quan trọng.
            </p>
          </div>
        </div>
      </main>

      <Dialog open={!!renaming} onOpenChange={(o) => !o && setRenaming(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Đổi tên cuộc trò chuyện</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              confirmRename()
            }}
            className="grid gap-4"
          >
            <label htmlFor="rename" className="sr-only">
              Tên mới
            </label>
            <Input id="rename" className="h-10" value={renameValue} maxLength={255} onChange={(e) => setRenameValue(e.target.value)} autoFocus />
            <DialogFooter>
              <Button type="submit" className="h-10 px-4" disabled={!renameValue.trim()}>
                Lưu
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xóa cuộc trò chuyện?</AlertDialogTitle>
            <AlertDialogDescription>
              “{deleting?.title}” và toàn bộ tin nhắn trong đó sẽ bị xóa vĩnh viễn.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={confirmDelete}>
              Xóa
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

export default function ChatPage() {
  return (
    <RequireAuth>
      <Suspense fallback={<FullScreenLoader />}>
        <ChatApp />
      </Suspense>
    </RequireAuth>
  )
}
