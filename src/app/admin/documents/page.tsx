"use client"

import { AlertTriangle, ChevronRight, FileText, FolderInput, FolderOpen, FolderPlus, Loader2, Search, Trash2, X } from "lucide-react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"

import { CategoryInput } from "@/components/admin/category-input"
import { type DocumentActions, DocumentTable, type FolderActions, type FolderRow } from "@/components/admin/document-table"
import { DeleteFolderDialog, FolderNameDialog, MoveDialog } from "@/components/admin/folder-dialogs"
import type { FolderChoice } from "@/components/admin/folder-select"
import { LinkPanel } from "@/components/admin/link-panel"
import { PageHeader } from "@/components/admin/page-header"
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
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { api, downloadDocument } from "@/lib/api"
import { formatNumber, pageLabel, resetTime } from "@/lib/format"
import type { ChunkItem, DocStatus, DocumentItem, FolderItem } from "@/lib/types"

type Filter = "all" | DocStatus

const fetchAll = () => Promise.all([api<DocumentItem[]>("/api/admin/documents"), api<FolderItem[]>("/api/admin/folders")])
const byName = (a: string, b: string) => a.localeCompare(b, "vi", { numeric: true })
const matches = (d: DocumentItem, q: string) => [d.title, d.filename, d.category ?? "", d.source_url ?? ""].some((s) => s.toLowerCase().includes(q))

export default function DocumentsPage() {
  const [docs, setDocs] = useState<DocumentItem[] | null>(null)
  const [query, setQuery] = useState("")
  const [filter, setFilter] = useState<Filter>("all")
  const [editing, setEditing] = useState<DocumentItem | null>(null)
  const [editTitle, setEditTitle] = useState("")
  const [editCategory, setEditCategory] = useState("")
  const [deleting, setDeleting] = useState<DocumentItem[] | null>(null)
  const [folders, setFolders] = useState<FolderItem[]>([])
  /** Thư mục đang mở; null là danh sách ngoài cùng */
  const [openId, setOpenId] = useState<number | null>(null)
  /** Nơi lưu tài liệu sắp thêm; mở thư mục nào thì tự chọn thư mục đó */
  const [target, setTarget] = useState<number | null>(null)
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set())
  const [naming, setNaming] = useState<{ folder: FolderItem | null; useIt?: boolean } | null>(null)
  const [moving, setMoving] = useState<DocumentItem[] | null>(null)
  const [deletingFolder, setDeletingFolder] = useState<FolderItem | null>(null)
  const [viewing, setViewing] = useState<DocumentItem | null>(null)
  const [chunks, setChunks] = useState<ChunkItem[] | null>(null)

  // Tăng sau mỗi thao tác sắp xếp/xóa: danh sách đã xin từ trước thao tác đó là bản cũ, phải lấy lại
  const version = useRef(0)
  /** Trả về true khi danh sách vừa tải vẫn còn tài liệu đang xử lý */
  const load = useCallback(async () => {
    try {
      let seen: number
      let result: Awaited<ReturnType<typeof fetchAll>>
      do {
        seen = version.current
        result = await fetchAll()
      } while (seen !== version.current)
      const [list, dirs] = result
      setDocs(list)
      setFolders(dirs)
      return list.some((d) => d.status === "processing")
    } catch (e) {
      toast.error((e as Error).message)
      setDocs((d) => d ?? [])
      return false
    }
  }, [])

  useEffect(() => {
    fetchAll()
      .then(([list, dirs]) => {
        setDocs(list)
        setFolders(dirs)
      })
      .catch((e) => {
        toast.error((e as Error).message)
        setDocs([])
      })
  }, [])

  // Vercel không có tiến trình chạy nền liên tục: khi còn tài liệu "Đang xử lý", trang này gọi máy chủ
  // xử lý tiếp từng lượt (mỗi lượt tối đa ~45 giây) rồi cập nhật danh sách.
  const hasProcessing = docs?.some((d) => d.status === "processing")
  const [waitNote, setWaitNote] = useState<string | null>(null)
  const [dailyUntil, setDailyUntil] = useState<string | null>(null)
  useEffect(() => {
    if (!hasProcessing) return
    let stopped = false
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
    ;(async () => {
      while (!stopped) {
        try {
          const res = await api<{ pending: number; waitSeconds: number | null; dailyUntil: string | null }>("/api/admin/documents/process", {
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
          setDailyUntil(res.dailyUntil)
          if (res.dailyUntil) {
            setWaitNote(null)
            await sleep((res.waitSeconds ?? 900) * 1000)
          } else if (res.waitSeconds) {
            setWaitNote(`Dịch vụ embedding miễn phí đang giới hạn tốc độ, tự tiếp tục sau khoảng ${res.waitSeconds} giây.`)
            await sleep(res.waitSeconds * 1000)
          } else {
            setWaitNote(null)
            await sleep(1500)
          }
        } catch (e) {
          if (stopped) return
          setDailyUntil(null)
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

  const sortedFolders = useMemo(() => [...folders].sort((a, b) => byName(a.name, b.name)), [folders])
  const folderById = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders])
  const openFolder = openId === null ? null : (folderById.get(openId) ?? null)
  const q = query.trim().toLowerCase()

  const view = useMemo(() => {
    const all = docs ?? []
    // Tìm kiếm thì tìm trong mọi thư mục; không thì theo thư mục đang mở
    const scope = q ? all.filter((d) => matches(d, q)) : openFolder ? all.filter((d) => d.folder_id === openFolder.id) : all
    const counts = { all: scope.length, ready: 0, processing: 0, failed: 0 }
    for (const d of scope) counts[d.status]++

    const root = !q && !openFolder && filter === "all"
    let list = filter === "all" ? scope : scope.filter((d) => d.status === filter)
    // Thư mục có thể vừa bị quản trị viên khác xóa: khi đó tài liệu được xem như ở ngoài
    if (root) list = list.filter((d) => d.folder_id === null || !folderById.has(d.folder_id))
    if (openFolder && !q) list = [...list].sort((a, b) => byName(a.filename, b.filename))

    const rows: FolderRow[] = root
      ? sortedFolders.map((folder) => {
          const inside = all.filter((d) => d.folder_id === folder.id)
          return {
            folder,
            total: inside.length,
            ready: inside.filter((d) => d.status === "ready").length,
            failed: inside.filter((d) => d.status === "failed").length,
            chunks: inside.reduce((n, d) => n + d.chunk_count, 0),
          }
        })
      : []
    return { counts, list, rows, mixed: !root && !(openFolder && !q) }
  }, [docs, q, filter, openFolder, folderById, sortedFolders])
  const { counts } = view
  const emptyFolder = !!openFolder && !q && counts.all === 0

  // Đổi phạm vi đang xem thì bỏ chọn, để không chuyển hay xóa nhầm tài liệu đang bị ẩn
  const unselect = () => setSelected(new Set())
  const picked = view.list.filter((d) => selected.has(d.id))

  function goTo(id: number | null) {
    setOpenId(id)
    setTarget(id)
    setQuery("")
    setFilter("all")
    unselect()
  }

  const select = (ids: number[], on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev)
      ids.forEach((id) => (on ? next.add(id) : next.delete(id)))
      return next
    })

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
    const list = deleting
    setDeleting(null)
    try {
      await api("/api/admin/documents/bulk", { method: "POST", json: { action: "delete", ids: list.map((d) => d.id) } })
      version.current++
      const gone = new Set(list.map((d) => d.id))
      setDocs((ds) => ds?.filter((x) => !gone.has(x.id)) ?? null)
      unselect()
      toast.success(list.length > 1 ? `Đã xóa ${list.length} tài liệu.` : `Đã xóa “${list[0].title}”.`)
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

  const choice: FolderChoice = {
    folders: sortedFolders,
    value: target !== null && folderById.has(target) ? target : null,
    onChange: setTarget,
    onCreate: () => setNaming({ folder: null, useIt: true }),
  }
  const onFolder: FolderActions = { open: (f) => goTo(f.id), rename: (folder) => setNaming({ folder }), remove: setDeletingFolder }
  const onDoc: DocumentActions = {
    view: openChunks,
    edit: (d) => {
      setEditing(d)
      setEditTitle(d.title)
      setEditCategory(d.category ?? "")
    },
    move: (d) => setMoving([d]),
    refresh: refreshLink,
    reprocess,
    download: (d) => downloadDocument(d.id, d.filename).catch((e) => toast.error((e as Error).message)),
    remove: (d) => setDeleting([d]),
  }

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
            <UploadPanel categories={categories} folder={choice} onUploaded={addDocs} onFinished={load} />
          </TabsContent>
          <TabsContent value="link" keepMounted>
            <LinkPanel categories={categories} folder={choice} onAdded={addDocs} onFinished={load} />
          </TabsContent>
        </Tabs>

        <div className="min-w-0">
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
                  placeholder="Tìm trong mọi thư mục…"
                  className="h-10 pl-9"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value)
                    unselect()
                  }}
                />
              </div>
              <Tabs value={filter} onValueChange={(v) => {
                setFilter(v as Filter)
                unselect()
              }} className="-mx-1 max-w-full overflow-x-auto overflow-y-hidden px-1">
                <TabsList className="h-10">
                  <TabsTrigger value="all" className="px-3">Tất cả ({counts.all})</TabsTrigger>
                  <TabsTrigger value="ready" className="px-3">Sẵn sàng ({counts.ready})</TabsTrigger>
                  <TabsTrigger value="processing" className="px-3">Đang xử lý ({counts.processing})</TabsTrigger>
                  <TabsTrigger value="failed" className="px-3">Lỗi ({counts.failed})</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>

            <div className="flex min-h-13 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b px-4 py-2">
              <nav aria-label="Vị trí thư mục" className="flex min-w-0 flex-1 items-center gap-1 text-sm">
                {q ? (
                  <p className="text-muted-foreground">Kết quả tìm trong tất cả thư mục</p>
                ) : openFolder ? (
                  <>
                    <Button variant="ghost" className="h-9 px-2 text-primary" onClick={() => goTo(null)}>
                      Tài liệu
                    </Button>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="flex min-w-0 items-center gap-1.5 px-1 font-semibold" aria-current="page">
                      <FolderOpen className="size-4 shrink-0 text-primary" aria-hidden="true" />
                      <span className="truncate" title={openFolder.name}>
                        {openFolder.name}
                      </span>
                    </span>
                  </>
                ) : (
                  <p className="text-muted-foreground">
                    {folders.length ? `${formatNumber(folders.length)} thư mục · ` : ""}
                    {formatNumber(docs?.length ?? 0)} tài liệu
                  </p>
                )}
              </nav>
              <Button variant="outline" className="h-9 px-3" onClick={() => setNaming({ folder: null })}>
                <FolderPlus aria-hidden="true" /> Thư mục mới
              </Button>
            </div>

            {hasProcessing && dailyUntil && (
              <div role="status" className="flex items-start gap-2.5 border-b border-warning/40 bg-warning/10 px-4 py-3 text-sm">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
                <p>
                  <span className="font-medium">Đã hết lượt Gemini hôm nay, dùng lại được từ khoảng {resetTime(dailyUntil)}.</span>{" "}
                  <span className="text-muted-foreground">
                    Các tài liệu “Đang xử lý” không bị mất. Hãy mở lại trang này sau giờ đó để hệ thống làm tiếp phần còn lại.
                  </span>
                </p>
              </div>
            )}
            {hasProcessing && !dailyUntil && (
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
            ) : view.list.length + view.rows.length === 0 ? (
              <div className="flex flex-col items-center px-6 py-16 text-center">
                <span className="grid size-12 place-items-center rounded-full bg-muted">
                  <FileText className="size-5 text-muted-foreground" aria-hidden="true" />
                </span>
                <p className="mt-3 font-medium">{docs.length === 0 ? "Chưa có tài liệu nào" : emptyFolder ? "Thư mục đang trống" : "Không có tài liệu phù hợp"}</p>
                <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                  {docs.length === 0
                    ? "Tải lên quy chế, quy định, hướng dẫn… để hệ thống bắt đầu trả lời câu hỏi."
                    : emptyFolder
                      ? "Tài liệu bạn tải lên lúc này sẽ được lưu vào đây. Bạn cũng có thể chuyển tài liệu có sẵn vào."
                      : "Thử đổi từ khóa hoặc bộ lọc trạng thái."}
                </p>
              </div>
            ) : (
              <DocumentTable
                folders={view.rows}
                docs={view.list}
                folderNameOf={view.mixed ? (d) => (d.folder_id === null ? null : (folderById.get(d.folder_id)?.name ?? null)) : undefined}
                selected={selected}
                onSelect={select}
                refreshing={refreshing}
                onFolder={onFolder}
                onDoc={onDoc}
              />
            )}
          </Card>

          {picked.length > 0 && (
            <div
              role="region"
              aria-label="Tài liệu đã chọn"
              className="sticky bottom-4 z-20 mx-auto mt-4 flex w-fit max-w-full flex-wrap items-center gap-1.5 rounded-2xl bg-popover p-2 pl-4 text-sm shadow-lg ring-1 ring-foreground/10"
            >
              <p className="mr-2 font-medium tabular-nums" role="status">
                Đã chọn {picked.length}
              </p>
              <Button className="h-9 px-3" onClick={() => setMoving(picked)}>
                <FolderInput aria-hidden="true" /> Chuyển thư mục
              </Button>
              <Button variant="destructive" className="h-9 px-3" onClick={() => setDeleting(picked)}>
                <Trash2 aria-hidden="true" /> Xóa
              </Button>
              <Button variant="ghost" size="icon" className="size-9" onClick={unselect} aria-label="Bỏ chọn" title="Bỏ chọn">
                <X aria-hidden="true" />
              </Button>
            </div>
          )}
        </div>
      </div>

      {naming && (
        <FolderNameDialog
          folder={naming.folder}
          onClose={() => setNaming(null)}
          onSaved={(f) => {
            version.current++
            setFolders((list) => [...list.filter((x) => x.id !== f.id), f])
            if (naming.useIt) setTarget(f.id)
            toast.success(naming.folder ? "Đã đổi tên thư mục." : `Đã tạo thư mục “${f.name}”.`)
            setNaming(null)
          }}
        />
      )}
      {moving && (
        <MoveDialog
          docs={moving}
          folders={sortedFolders}
          onClose={() => setMoving(null)}
          onMoved={(folderId, created) => {
            version.current++
            const ids = new Set(moving.map((d) => d.id))
            if (created) setFolders((list) => [...list, created])
            setDocs((ds) => ds?.map((d) => (ids.has(d.id) ? { ...d, folder_id: folderId } : d)) ?? null)
            unselect()
            setMoving(null)
          }}
        />
      )}
      {deletingFolder && (
        <DeleteFolderDialog
          folder={deletingFolder}
          count={(docs ?? []).filter((d) => d.folder_id === deletingFolder.id).length}
          onClose={() => setDeletingFolder(null)}
          onDeleted={() => {
            version.current++
            setFolders((list) => list.filter((f) => f.id !== deletingFolder.id))
            setDeletingFolder(null)
            void load()
          }}
        />
      )}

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
              <CategoryInput id="edit-category" value={editCategory} onChange={setEditCategory} categories={categories} />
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
            <AlertDialogTitle>{deleting && deleting.length > 1 ? `Xóa ${deleting.length} tài liệu?` : "Xóa tài liệu?"}</AlertDialogTitle>
            <AlertDialogDescription className="wrap-anywhere">
              {deleting && deleting.length > 1 ? "Các tài liệu đã chọn" : `“${deleting?.[0].title}”`} sẽ bị xóa khỏi hệ thống và không còn được dùng để trả lời câu hỏi. Không thể hoàn tác.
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
