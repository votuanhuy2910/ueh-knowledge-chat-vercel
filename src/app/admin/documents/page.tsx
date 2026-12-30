"use client"

import { Download, ExternalLink, Eye, FileText, Loader2, MoreHorizontal, Pencil, RefreshCw, RotateCw, Search, Trash2 } from "lucide-react"
import { useCallback, useEffect, useMemo, useState } from "react"
import { toast } from "sonner"

import { LinkPanel } from "@/components/admin/link-panel"
import { PageHeader } from "@/components/admin/page-header"
import { StatusBadge } from "@/components/admin/status-badge"
import { UploadPanel } from "@/components/admin/upload-panel"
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
import { Card } from "@/components/ui/card"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { api, downloadDocument } from "@/lib/api"
import { formatBytes, formatDateTime, formatNumber, pageLabel } from "@/lib/format"
import type { ChunkItem, DocStatus, DocumentItem } from "@/lib/types"

type Filter = "all" | DocStatus

export default function DocumentsPage() {
  const [docs, setDocs] = useState<DocumentItem[] | null>(null)
  const [query, setQuery] = useState("")
  const [filter, setFilter] = useState<Filter>("all")
  const [editing, setEditing] = useState<DocumentItem | null>(null)
  const [editTitle, setEditTitle] = useState("")
  const [editCategory, setEditCategory] = useState("")
  const [deleting, setDeleting] = useState<DocumentItem | null>(null)
  const [viewing, setViewing] = useState<DocumentItem | null>(null)
  const [chunks, setChunks] = useState<ChunkItem[] | null>(null)

  /** Trả về true khi danh sách vừa tải vẫn còn tài liệu đang xử lý */
  const load = useCallback(async () => {
    try {
      const list = await api<DocumentItem[]>("/api/admin/documents")
      setDocs(list)
      return list.some((d) => d.status === "processing")
    } catch (e) {
      toast.error((e as Error).message)
      setDocs((d) => d ?? [])
      return false
    }
  }, [])

  useEffect(() => {
    api<DocumentItem[]>("/api/admin/documents")
      .then(setDocs)
      .catch((e) => {
        toast.error((e as Error).message)
        setDocs([])
      })
  }, [])

  // Vercel không có tiến trình chạy nền liên tục: khi còn tài liệu "Đang xử lý", trang này gọi máy chủ
  // xử lý tiếp từng lượt (mỗi lượt tối đa ~45 giây) rồi cập nhật danh sách.
  const hasProcessing = docs?.some((d) => d.status === "processing")
  const [waitNote, setWaitNote] = useState<string | null>(null)
  useEffect(() => {
    if (!hasProcessing) return
    let stopped = false
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
    ;(async () => {
      while (!stopped) {
        try {
          const res = await api<{ pending: number; waitSeconds: number | null }>("/api/admin/documents/process", {
            method: "POST",
          })
          if (stopped) return
          // Tài liệu có thể vừa được thêm sau khi máy chủ đếm: xem lại danh sách trước khi dừng
          const more = await load()
          if (stopped) return
          if (!res.pending && !more) {
            setWaitNote(null)
            return
          }
          if (res.waitSeconds) {
            setWaitNote(`Dịch vụ embedding miễn phí đang giới hạn tốc độ, tự tiếp tục sau khoảng ${res.waitSeconds} giây.`)
            await sleep(res.waitSeconds * 1000)
          } else {
            setWaitNote(null)
            await sleep(1500)
          }
        } catch (e) {
          if (stopped) return
          setWaitNote((e as Error).message)
          await sleep(10_000)
        }
      }
    })()
    return () => {
      stopped = true
    }
  }, [hasProcessing, load])

  const categories = useMemo(
    () => [...new Set((docs ?? []).map((d) => d.category).filter((c): c is string => !!c))].sort((a, b) => a.localeCompare(b, "vi")),
    [docs],
  )

  const counts = useMemo(() => {
    const c = { all: 0, ready: 0, processing: 0, failed: 0 }
    for (const d of docs ?? []) {
      c.all++
      c[d.status]++
    }
    return c
  }, [docs])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (docs ?? []).filter(
      (d) =>
        (filter === "all" || d.status === filter) &&
        (!q || [d.title, d.filename, d.category ?? "", d.source_url ?? ""].some((s) => s.toLowerCase().includes(q))),
    )
  }, [docs, query, filter])

  async function reprocess(d: DocumentItem) {
    try {
      const updated = await api<DocumentItem>(`/api/admin/documents/${d.id}/reprocess`, { method: "POST" })
      setDocs((ds) => ds?.map((x) => (x.id === d.id ? updated : x)) ?? null)
      toast.info(`Đang xử lý lại “${d.title}”.`)
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  const [refreshing, setRefreshing] = useState<number | null>(null)
  async function refreshLink(d: DocumentItem) {
    setRefreshing(d.id)
    try {
      const res = await api<{ changed: boolean; document: DocumentItem }>(`/api/admin/documents/${d.id}/refresh`, { method: "POST" })
      setDocs((ds) => ds?.map((x) => (x.id === d.id ? res.document : x)) ?? null)
      if (res.changed) toast.success(`Đã lấy nội dung mới của “${d.title}”, đang xử lý.`)
      else toast.info(`“${d.title}” không có gì thay đổi.`)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setRefreshing(null)
    }
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault()
    if (!editing) return
    try {
      const updated = await api<DocumentItem>(`/api/admin/documents/${editing.id}`, {
        method: "PATCH",
        json: { title: editTitle.trim(), category: editCategory.trim() },
      })
      setDocs((ds) => ds?.map((x) => (x.id === updated.id ? updated : x)) ?? null)
      setEditing(null)
      toast.success("Đã lưu thông tin tài liệu.")
    } catch (err) {
      toast.error((err as Error).message)
    }
  }

  async function confirmDelete() {
    if (!deleting) return
    const d = deleting
    setDeleting(null)
    try {
      await api(`/api/admin/documents/${d.id}`, { method: "DELETE" })
      setDocs((ds) => ds?.filter((x) => x.id !== d.id) ?? null)
      toast.success(`Đã xóa “${d.title}”.`)
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  async function openChunks(d: DocumentItem) {
    setViewing(d)
    setChunks(null)
    try {
      setChunks(await api<ChunkItem[]>(`/api/admin/documents/${d.id}/chunks`))
    } catch (e) {
      toast.error((e as Error).message)
      setChunks([])
    }
  }

  const addDocs = (added: DocumentItem[]) =>
    setDocs((ds) => [...added, ...(ds ?? []).filter((d) => !added.some((a) => a.id === d.id))])

  return (
    <>
      <PageHeader title="Tài liệu" description="Tài liệu ở trạng thái “Sẵn sàng” sẽ được dùng để trả lời câu hỏi." />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[360px_minmax(0,1fr)]">
        {/* keepMounted: đổi tab không làm mất tệp/link đang tải dở */}
        <Tabs defaultValue="file" className="gap-3">
          <TabsList className="h-11 w-full">
            <TabsTrigger value="file">Tải tệp lên</TabsTrigger>
            <TabsTrigger value="link">Thêm từ link</TabsTrigger>
          </TabsList>
          <TabsContent value="file" keepMounted>
            <UploadPanel categories={categories} onUploaded={addDocs} />
          </TabsContent>
          <TabsContent value="link" keepMounted>
            <LinkPanel categories={categories} onAdded={addDocs} onFinished={load} />
          </TabsContent>
        </Tabs>

        <Card className="min-w-0 gap-0 py-0">
          <div className="flex flex-wrap items-center gap-3 border-b p-4">
            <div className="relative min-w-48 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <label htmlFor="doc-search" className="sr-only">
                Tìm tài liệu
              </label>
              <Input
                id="doc-search"
                type="search"
                placeholder="Tìm theo tên, tệp, danh mục…"
                className="h-10 pl-9"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <Tabs value={filter} onValueChange={(v) => setFilter(v as Filter)} className="-mx-1 max-w-full overflow-x-auto px-1">
              <TabsList className="h-10">
                <TabsTrigger value="all" className="px-3">Tất cả ({counts.all})</TabsTrigger>
                <TabsTrigger value="ready" className="px-3">Sẵn sàng ({counts.ready})</TabsTrigger>
                <TabsTrigger value="processing" className="px-3">Đang xử lý ({counts.processing})</TabsTrigger>
                <TabsTrigger value="failed" className="px-3">Lỗi ({counts.failed})</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          {hasProcessing && (
            <div role="status" aria-live="polite" className="flex items-start gap-2.5 border-b bg-accent/60 px-4 py-3 text-sm">
              <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-primary motion-reduce:animate-none" aria-hidden="true" />
              <p>
                <span className="font-medium">Đang xử lý tài liệu.</span>{" "}
                <span className="text-muted-foreground">
                  {waitNote ?? "Giữ trang này mở cho tới khi xong; nếu đóng, lần mở sau hệ thống sẽ làm tiếp phần còn lại."}
                </span>
              </p>
            </div>
          )}

          {docs === null ? (
            <div className="space-y-3 p-4" aria-busy="true" aria-label="Đang tải danh sách tài liệu">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : visible.length === 0 ? (
            <div className="flex flex-col items-center px-6 py-16 text-center">
              <span className="grid size-12 place-items-center rounded-full bg-muted">
                <FileText className="size-5 text-muted-foreground" aria-hidden="true" />
              </span>
              <p className="mt-3 font-medium">{docs.length === 0 ? "Chưa có tài liệu nào" : "Không có tài liệu phù hợp"}</p>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                {docs.length === 0
                  ? "Tải lên quy chế, quy định, hướng dẫn… để hệ thống bắt đầu trả lời câu hỏi."
                  : "Thử đổi từ khóa hoặc bộ lọc trạng thái."}
              </p>
            </div>
          ) : (
            <Table className="table-fixed">
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-4">Tài liệu</TableHead>
                  <TableHead className="w-32">Trạng thái</TableHead>
                  <TableHead className="hidden w-24 text-right md:table-cell">Nội dung</TableHead>
                  <TableHead className="hidden w-40 lg:table-cell">Ngày tải lên</TableHead>
                  <TableHead className="w-14 pr-4">
                    <span className="sr-only">Thao tác</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((d) => (
                  <TableRow key={d.id}>
                    <TableCell className="pl-4 whitespace-normal">
                      <p className="truncate font-medium" title={d.title}>
                        {d.title}
                      </p>
                      <p className="truncate text-xs text-muted-foreground" title={d.source_url ?? d.filename}>
                        {d.category ? <span className="text-secondary-foreground">{d.category} · </span> : null}
                        {d.source_url ? `Link: ${d.source_url.replace(/^https?:\/\//, "")}` : `${d.filename} · ${formatBytes(d.size_bytes)}`}
                      </p>
                      {d.status === "failed" && d.error && <p className="mt-1 text-xs break-words text-destructive">{d.error}</p>}
                    </TableCell>
                    <TableCell>
                      {refreshing === d.id ? (
                        <span role="status" className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Loader2 className="size-3.5 animate-spin text-primary" aria-hidden="true" /> Đang tải link
                        </span>
                      ) : (
                        <StatusBadge status={d.status} />
                      )}
                    </TableCell>
                    <TableCell className="hidden text-right text-sm text-muted-foreground tabular-nums md:table-cell">
                      {d.status === "ready" ? (
                        <>
                          {formatNumber(d.chunk_count)} đoạn
                          {d.page_count ? <span className="block text-xs">{formatNumber(d.page_count)} trang</span> : null}
                        </>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">{formatDateTime(d.created_at)}</TableCell>
                    <TableCell className="pr-4">
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          render={<Button variant="ghost" size="icon" className="size-9" aria-label={`Thao tác với “${d.title}”`} />}
                        >
                          <MoreHorizontal aria-hidden="true" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-52">
                          <DropdownMenuItem disabled={d.status !== "ready"} onClick={() => openChunks(d)}>
                            <Eye aria-hidden="true" /> Xem nội dung đã trích
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => {
                              setEditing(d)
                              setEditTitle(d.title)
                              setEditCategory(d.category ?? "")
                            }}
                          >
                            <Pencil aria-hidden="true" /> Sửa thông tin
                          </DropdownMenuItem>
                          {d.source_url && (
                            <>
                              <DropdownMenuItem
                                disabled={d.status === "processing" || refreshing !== null}
                                onClick={() => refreshLink(d)}
                              >
                                <RotateCw aria-hidden="true" /> Cập nhật từ link
                              </DropdownMenuItem>
                              <DropdownMenuItem render={<a href={d.source_url} target="_blank" rel="noopener noreferrer" />}>
                                <ExternalLink aria-hidden="true" /> Mở trang gốc
                              </DropdownMenuItem>
                            </>
                          )}
                          <DropdownMenuItem disabled={d.status === "processing"} onClick={() => reprocess(d)}>
                            <RefreshCw aria-hidden="true" /> Xử lý lại
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => downloadDocument(d.id, d.filename).catch((e) => toast.error((e as Error).message))}
                          >
                            <Download aria-hidden="true" /> Tải xuống
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem variant="destructive" onClick={() => setDeleting(d)}>
                            <Trash2 aria-hidden="true" /> Xóa
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
      </div>

      {/* Sửa thông tin */}
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Sửa thông tin tài liệu</DialogTitle>
          </DialogHeader>
          <form onSubmit={saveEdit} className="grid gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor="edit-title">Tên hiển thị</Label>
              <Input id="edit-title" className="h-10" value={editTitle} maxLength={500} onChange={(e) => setEditTitle(e.target.value)} />
              <p className="text-xs text-muted-foreground">Tên này xuất hiện trong phần nguồn trích dẫn của câu trả lời.</p>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="edit-category">Danh mục</Label>
              <Input
                id="edit-category"
                list="edit-category-options"
                className="h-10"
                value={editCategory}
                maxLength={200}
                onChange={(e) => setEditCategory(e.target.value)}
              />
              <datalist id="edit-category-options">
                {categories.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
            <DialogFooter>
              <Button type="submit" className="h-10 px-4" disabled={!editTitle.trim()}>
                Lưu thay đổi
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Xóa */}
      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xóa tài liệu?</AlertDialogTitle>
            <AlertDialogDescription className="wrap-anywhere">
              “{deleting?.title}” sẽ bị xóa khỏi hệ thống và không còn được dùng để trả lời câu hỏi. Không thể hoàn tác.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={confirmDelete}>
              Xóa tài liệu
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Xem các đoạn đã trích */}
      <Sheet open={!!viewing} onOpenChange={(o) => !o && setViewing(null)}>
        <SheetContent className="w-full gap-0 sm:max-w-2xl">
          <SheetHeader className="border-b pr-12">
            <SheetTitle className="font-heading wrap-anywhere">{viewing?.title}</SheetTitle>
            <SheetDescription>
              {chunks ? `${formatNumber(chunks.length)} đoạn văn bản đã được trích xuất và lập chỉ mục` : "Đang tải…"}
            </SheetDescription>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto p-4">
            {chunks === null ? (
              <div className="flex justify-center py-10">
                <Loader2 className="size-5 animate-spin text-primary" aria-label="Đang tải" />
              </div>
            ) : (
              <ol className="space-y-3">
                {chunks.map((c) => (
                  <li key={c.id} className="rounded-lg border p-3">
                    <p className="mb-1.5 text-xs text-muted-foreground">
                      #{c.chunk_index + 1}
                      {[c.heading, pageLabel(c.page_start, c.page_end)].filter(Boolean).map((x) => ` · ${x}`)}
                    </p>
                    <p className="text-sm leading-relaxed whitespace-pre-wrap">{c.content}</p>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </>
  )
}
