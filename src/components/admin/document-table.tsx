"use client"

import { Download, ExternalLink, Eye, Folder, FolderInput, FolderOpen, Loader2, MoreHorizontal, Pencil, RefreshCw, RotateCw, Trash2 } from "lucide-react"

import { StatusBadge } from "@/components/admin/status-badge"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { formatBytes, formatDateTime, formatNumber } from "@/lib/format"
import type { DocumentItem, FolderItem } from "@/lib/types"

export interface FolderRow {
  folder: FolderItem
  total: number
  ready: number
  failed: number
  chunks: number
}

export interface DocumentActions {
  view: (d: DocumentItem) => void
  edit: (d: DocumentItem) => void
  move: (d: DocumentItem) => void
  refresh: (d: DocumentItem) => void
  reprocess: (d: DocumentItem) => void
  download: (d: DocumentItem) => void
  remove: (d: DocumentItem) => void
}

export interface FolderActions {
  open: (f: FolderItem) => void
  rename: (f: FolderItem) => void
  remove: (f: FolderItem) => void
}

interface Props {
  folders: FolderRow[]
  docs: DocumentItem[]
  /** Tên thư mục của tài liệu, hiện khi danh sách gồm nhiều thư mục (đang tìm hoặc lọc) */
  folderNameOf?: (d: DocumentItem) => string | null
  selected: ReadonlySet<number>
  onSelect: (ids: number[], on: boolean) => void
  /** Tài liệu đang tải lại từ link */
  refreshing: number | null
  onFolder: FolderActions
  onDoc: DocumentActions
}

/** Ô đánh dấu có vùng bấm rộng hơn ô nhìn thấy. */
function CheckCell({ checked, some, onChange, label }: { checked: boolean; some?: boolean; onChange: (on: boolean) => void; label: string }) {
  return (
    <label className="grid size-9 cursor-pointer place-items-center">
      <input
        type="checkbox"
        className="size-4 cursor-pointer accent-primary"
        checked={checked}
        ref={(el) => {
          if (el) el.indeterminate = !!some && !checked
        }}
        onChange={(e) => onChange(e.target.checked)}
        aria-label={label}
      />
    </label>
  )
}

function FolderStatus({ total, ready, failed }: FolderRow) {
  if (!total) return <span className="text-xs text-muted-foreground">Trống</span>
  if (failed) return <StatusBadge status="failed" label={`${failed} lỗi`} />
  if (ready < total) return <StatusBadge status="processing" label={`Xong ${ready}/${total}`} />
  return <StatusBadge status="ready" />
}

export function DocumentTable({ folders, docs, folderNameOf, selected, onSelect, refreshing, onFolder, onDoc }: Props) {
  const picked = docs.filter((d) => selected.has(d.id)).length
  return (
    <Table className="table-fixed">
      <TableHeader>
        <TableRow>
          <TableHead className="w-12 pr-0 pl-2">
            {docs.length > 0 && (
              <CheckCell
                checked={picked === docs.length}
                some={picked > 0}
                onChange={(on) => onSelect(docs.map((d) => d.id), on)}
                label="Chọn tất cả tài liệu đang hiện"
              />
            )}
          </TableHead>
          <TableHead className="pl-1">Tài liệu</TableHead>
          <TableHead className="w-32">Trạng thái</TableHead>
          <TableHead className="hidden w-24 text-right md:table-cell">Nội dung</TableHead>
          <TableHead className="hidden w-40 lg:table-cell">Ngày tải lên</TableHead>
          <TableHead className="w-14 pr-4">
            <span className="sr-only">Thao tác</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {folders.map((row) => {
          const f = row.folder
          return (
            <TableRow key={`f${f.id}`} className="bg-accent/30 hover:bg-accent/60">
              <TableCell className="pr-0 pl-2">
                <span className="grid size-9 place-items-center">
                  <Folder className="size-5 fill-primary/15 text-primary" aria-hidden="true" />
                </span>
              </TableCell>
              <TableCell className="pl-1 whitespace-normal">
                <button
                  type="button"
                  onClick={() => onFolder.open(f)}
                  className="block w-full rounded-md py-0.5 text-left outline-none hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/50"
                  title={`Mở thư mục ${f.name}`}
                >
                  <span className="block truncate font-semibold">{f.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">Thư mục · {formatNumber(row.total)} tài liệu</span>
                </button>
              </TableCell>
              <TableCell>
                <FolderStatus {...row} />
              </TableCell>
              <TableCell className="hidden text-right text-sm text-muted-foreground tabular-nums md:table-cell">
                {row.chunks ? `${formatNumber(row.chunks)} đoạn` : "—"}
              </TableCell>
              <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">{formatDateTime(f.created_at)}</TableCell>
              <TableCell className="pr-4">
                <DropdownMenu>
                  <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="size-9" aria-label={`Thao tác với thư mục “${f.name}”`} />}>
                    <MoreHorizontal aria-hidden="true" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-44">
                    <DropdownMenuItem onClick={() => onFolder.open(f)}>
                      <FolderOpen aria-hidden="true" /> Mở thư mục
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onFolder.rename(f)}>
                      <Pencil aria-hidden="true" /> Đổi tên
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onClick={() => onFolder.remove(f)}>
                      <Trash2 aria-hidden="true" /> Xóa thư mục
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </TableCell>
            </TableRow>
          )
        })}

        {docs.map((d) => {
          const folder = folderNameOf?.(d)
          return (
            <TableRow key={d.id} data-state={selected.has(d.id) ? "selected" : undefined}>
              <TableCell className="pr-0 pl-2">
                <CheckCell checked={selected.has(d.id)} onChange={(on) => onSelect([d.id], on)} label={`Chọn “${d.title}”`} />
              </TableCell>
              <TableCell className="pl-1 whitespace-normal">
                <p className="line-clamp-2 leading-snug font-medium wrap-anywhere" title={d.title}>
                  {d.title}
                </p>
                <p className="truncate text-xs text-muted-foreground" title={d.source_url ?? d.filename}>
                  {folder && (
                    <span className="text-primary">
                      <Folder className="mr-1 inline size-3 align-[-1px]" aria-hidden="true" />
                      {folder} ·{" "}
                    </span>
                  )}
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
                  <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="size-9" aria-label={`Thao tác với “${d.title}”`} />}>
                    <MoreHorizontal aria-hidden="true" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-52">
                    <DropdownMenuItem disabled={d.status !== "ready"} onClick={() => onDoc.view(d)}>
                      <Eye aria-hidden="true" /> Xem nội dung đã trích
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onDoc.edit(d)}>
                      <Pencil aria-hidden="true" /> Sửa thông tin
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onDoc.move(d)}>
                      <FolderInput aria-hidden="true" /> Chuyển thư mục
                    </DropdownMenuItem>
                    {d.source_url && (
                      <>
                        <DropdownMenuItem disabled={d.status === "processing" || refreshing !== null} onClick={() => onDoc.refresh(d)}>
                          <RotateCw aria-hidden="true" /> Cập nhật từ link
                        </DropdownMenuItem>
                        <DropdownMenuItem render={<a href={d.source_url} target="_blank" rel="noopener noreferrer" />}>
                          <ExternalLink aria-hidden="true" /> Mở trang gốc
                        </DropdownMenuItem>
                      </>
                    )}
                    <DropdownMenuItem disabled={d.status === "processing"} onClick={() => onDoc.reprocess(d)}>
                      <RefreshCw aria-hidden="true" /> Xử lý lại
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onDoc.download(d)}>
                      <Download aria-hidden="true" /> Tải xuống
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onClick={() => onDoc.remove(d)}>
                      <Trash2 aria-hidden="true" /> Xóa
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}
