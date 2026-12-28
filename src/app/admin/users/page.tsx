"use client"

import { Check, Copy, KeyRound, Loader2, Lock, LockOpen, MoreHorizontal, Pencil, Search, Trash2, UserPlus, Users, WandSparkles } from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"

import { PageHeader } from "@/components/admin/page-header"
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
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { api } from "@/lib/api"
import { useAuth } from "@/lib/auth"
import { formatDate, roleLabel } from "@/lib/format"
import type { Role, User } from "@/lib/types"
import { cn } from "@/lib/utils"

/** Tên để đăng nhập: tài khoản từ Hub dùng tên đăng nhập của Hub, còn lại dùng email */
const loginOf = (u: User) => (u.from_hub ? u.email.replace(/@hub$/, "") : u.email)

type FormMode = { kind: "create" } | { kind: "edit"; user: User } | { kind: "password"; user: User }
type Issued = { user: User; password: string; isNew: boolean }

// Bỏ các ký tự dễ nhầm (0/O, 1/l/I) để người dùng gõ lại không sai.
const PW_SETS = ["ABCDEFGHJKLMNPQRSTUVWXYZ", "abcdefghijkmnpqrstuvwxyz", "23456789", "@#$%&*!?"]

function generatePassword(length = 12): string {
  const all = PW_SETS.join("")
  const pick = (set: string) => set[crypto.getRandomValues(new Uint32Array(1))[0] % set.length]
  const chars = [...PW_SETS.map(pick), ...Array.from({ length: length - PW_SETS.length }, () => pick(all))]
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1)
    ;[chars[i], chars[j]] = [chars[j], chars[i]]
  }
  return chars.join("")
}

const selectClass =
  "h-10 w-full rounded-lg border border-input bg-transparent px-3 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"

function UserForm({
  mode,
  canGrant,
  onClose,
  onSaved,
}: {
  mode: FormMode
  /** Được chọn vai trò: chỉ Chủ Hub */
  canGrant: boolean
  onClose: () => void
  onSaved: (u: User, issuedPassword?: string) => void
}) {
  const editingUser = mode.kind === "create" ? null : mode.user
  const [email, setEmail] = useState("")
  const [fullName, setFullName] = useState(editingUser?.full_name ?? "")
  const [role, setRole] = useState<Role>(editingUser?.role ?? "user")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    if (mode.kind !== "edit" && password.length < 8) return setError("Mật khẩu cần ít nhất 8 ký tự.")
    if (mode.kind !== "password" && !fullName.trim()) return setError("Vui lòng nhập họ tên.")
    setSaving(true)
    try {
      let saved: User
      if (mode.kind === "create") {
        saved = await api<User>("/api/admin/users", { method: "POST", json: { email, full_name: fullName, password, role } })
        toast.success(`Đã tạo tài khoản cho ${saved.full_name}.`)
      } else if (mode.kind === "edit") {
        saved = await api<User>(`/api/admin/users/${mode.user.id}`, { method: "PATCH", json: { full_name: fullName, role: canGrant && !editingUser?.from_hub ? role : undefined } })
        toast.success("Đã lưu thay đổi.")
      } else {
        saved = await api<User>(`/api/admin/users/${mode.user.id}`, { method: "PATCH", json: { password } })
        toast.success(`Đã đặt lại mật khẩu cho ${saved.full_name}.`)
      }
      onSaved(saved, mode.kind === "edit" ? undefined : password)
      onClose()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  const title = mode.kind === "create" ? "Thêm người dùng" : mode.kind === "edit" ? "Sửa người dùng" : "Đặt lại mật khẩu"

  return (
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        {editingUser && <DialogDescription>{editingUser.from_hub ? `Từ Admin Hub · ${loginOf(editingUser)}` : editingUser.email}</DialogDescription>}
      </DialogHeader>
      <form onSubmit={submit} className="grid gap-4" noValidate>
        {editingUser?.from_hub && (
          <p className="rounded-lg border bg-muted/40 p-3 text-sm">
            {mode.kind === "password"
              ? "Mật khẩu mới áp dụng cho Admin Hub và mọi ứng dụng dùng chung tài khoản này. Người dùng sẽ phải đăng nhập lại."
              : "Tên mới được lưu ở Admin Hub và áp dụng cho mọi ứng dụng. Vai trò và quyền thì đổi ở Admin Hub."}
          </p>
        )}
        {mode.kind === "create" && (
          <div className="grid gap-1.5">
            <Label htmlFor="u-email">Email</Label>
            <Input id="u-email" type="email" className="h-10" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ten@ueh.edu.vn" />
          </div>
        )}
        {mode.kind !== "password" && (
          <>
            <div className="grid gap-1.5">
              <Label htmlFor="u-name">Họ và tên</Label>
              <Input id="u-name" className="h-10" value={fullName} maxLength={editingUser?.from_hub ? 80 : 255} onChange={(e) => setFullName(e.target.value)} />
            </div>
            {canGrant && !editingUser?.from_hub && (
              <div className="grid gap-1.5">
                <Label htmlFor="u-role">Vai trò</Label>
                <select id="u-role" className={selectClass} value={role} onChange={(e) => setRole(e.target.value as Role)}>
                  <option value="user">Người dùng – chỉ dùng trang Chat</option>
                  <option value="admin">Quản trị viên – quản lý tài liệu và tài khoản</option>
                </select>
              </div>
            )}
          </>
        )}
        {mode.kind !== "edit" && (
          <div className="grid gap-1.5">
            <Label htmlFor="u-pw">{mode.kind === "create" ? "Mật khẩu ban đầu" : "Mật khẩu mới"}</Label>
            <div className="flex gap-2">
              <Input
                id="u-pw"
                type="text"
                className="h-10 font-mono"
                autoComplete="new-password"
                spellCheck={false}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <Button type="button" variant="outline" className="h-10 shrink-0" onClick={() => setPassword(generatePassword())}>
                <WandSparkles aria-hidden="true" /> Tạo ngẫu nhiên
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">Ít nhất 8 ký tự. Mật khẩu sẽ hiện lại một lần sau khi lưu để bạn sao chép gửi người dùng.</p>
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button type="submit" className="h-10 px-4" disabled={saving}>
            {saving && <Loader2 className="animate-spin" aria-hidden="true" />}
            {mode.kind === "create" ? "Tạo tài khoản" : "Lưu"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}

function IssuedPasswordDialog({ issued, onClose }: { issued: Issued | null; onClose: () => void }) {
  const [copied, setCopied] = useState(false)
  const text = issued ? `${issued.user.from_hub ? "Tên đăng nhập" : "Email"}: ${loginOf(issued.user)}\nMật khẩu: ${issued.password}` : ""

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      toast.success("Đã sao chép thông tin đăng nhập.")
    } catch {
      toast.error("Trình duyệt không cho sao chép tự động. Hãy chọn và sao chép thủ công.")
    }
  }

  return (
    <Dialog
      open={!!issued}
      onOpenChange={(o) => {
        if (!o) {
          setCopied(false)
          onClose()
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Thông tin đăng nhập</DialogTitle>
          <DialogDescription>
            {issued?.isNew ? "Tài khoản đã được tạo." : "Mật khẩu đã được đặt lại."} {issued?.user.from_hub
              ? (issued.user.role === "admin" ? "Mật khẩu chỉ hiển thị lần này." : "Quản trị viên xem lại được ở mục Người dùng của Admin Hub.")
              : "Mật khẩu chỉ hiển thị lần này, hệ thống không lưu lại ở dạng đọc được."}{" "}
            Hãy gửi cho {issued?.user.full_name} qua kênh an toàn.
          </DialogDescription>
        </DialogHeader>
        <dl className="grid gap-3 rounded-lg border bg-muted/40 p-4 text-sm">
          <div className="grid gap-0.5">
            <dt className="text-xs text-muted-foreground">{issued?.user.from_hub ? "Tên đăng nhập" : "Email"}</dt>
            <dd className="font-medium break-all">{issued && loginOf(issued.user)}</dd>
          </div>
          <div className="grid gap-0.5">
            <dt className="text-xs text-muted-foreground">Mật khẩu</dt>
            <dd className="font-mono text-base font-semibold break-all select-all">{issued?.password}</dd>
          </div>
        </dl>
        <DialogFooter>
          <Button type="button" className="h-10 px-4" onClick={copy}>
            {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
            {copied ? "Đã sao chép" : "Sao chép thông tin"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default function UsersPage() {
  const { user: me } = useAuth()
  const [users, setUsers] = useState<User[] | null>(null)
  const [query, setQuery] = useState("")
  const [form, setForm] = useState<FormMode | null>(null)
  const [deleting, setDeleting] = useState<User | null>(null)
  const [issued, setIssued] = useState<Issued | null>(null)

  useEffect(() => {
    api<User[]>("/api/admin/users")
      .then(setUsers)
      .catch((e) => {
        toast.error((e as Error).message)
        setUsers([])
      })
  }, [])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (users ?? []).filter((u) => !q || u.full_name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q))
  }, [users, query])

  const upsert = (u: User) =>
    setUsers((us) => (us?.some((x) => x.id === u.id) ? us.map((x) => (x.id === u.id ? u : x)) : [u, ...(us ?? [])]))

  async function toggleActive(u: User) {
    try {
      const saved = await api<User>(`/api/admin/users/${u.id}`, { method: "PATCH", json: { is_active: !u.is_active } })
      upsert(saved)
      toast.success(saved.is_active ? `Đã mở khóa ${saved.full_name}.` : `Đã khóa ${saved.full_name}.`)
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  async function confirmDelete() {
    if (!deleting) return
    const u = deleting
    setDeleting(null)
    try {
      await api(`/api/admin/users/${u.id}`, { method: "DELETE" })
      setUsers((us) => us?.filter((x) => x.id !== u.id) ?? null)
      toast.success(`Đã xóa tài khoản ${u.full_name}.`)
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  return (
    <>
      <PageHeader
        title="Người dùng"
        description="Cấp tài khoản và phân quyền truy cập hệ thống."
        actions={
          <Button className="h-10 px-4" onClick={() => setForm({ kind: "create" })}>
            <UserPlus aria-hidden="true" /> Thêm người dùng
          </Button>
        }
      />

      <Card className="gap-0 py-0">
        <div className="border-b p-4">
          <div className="relative max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <label htmlFor="user-search" className="sr-only">
              Tìm người dùng
            </label>
            <Input id="user-search" type="search" className="h-10 pl-9" placeholder="Tìm theo tên hoặc email…" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
        </div>

        {users === null ? (
          <div className="space-y-3 p-4" aria-busy="true">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-16 text-center">
            <Users className="size-6 text-muted-foreground" aria-hidden="true" />
            <p className="mt-3 font-medium">Không tìm thấy người dùng</p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Người dùng</TableHead>
                <TableHead>Vai trò</TableHead>
                <TableHead className="hidden sm:table-cell">Trạng thái</TableHead>
                <TableHead className="hidden md:table-cell">Ngày tạo</TableHead>
                <TableHead className="w-12 pr-4">
                  <span className="sr-only">Thao tác</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((u) => {
                const isMe = u.id === me?.id
                // Tài khoản quản trị chỉ Chủ Hub quản lý được; máy chủ cũng kiểm tra như vậy
                const locked = u.role === "admin" && !isMe && !me?.is_owner
                const noEdit = locked || u.is_owner || (isMe && u.from_hub)
                return (
                  <TableRow key={u.id}>
                    <TableCell className="pl-4">
                      <p className="font-medium">
                        {u.full_name}
                        {isMe && <span className="ml-1.5 text-xs font-normal text-muted-foreground">(bạn)</span>}
                      </p>
                      <p className="text-xs text-muted-foreground">{u.from_hub ? `Từ Admin Hub · ${loginOf(u)}` : u.email}</p>
                      {!u.is_active && (
                        <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-destructive sm:hidden">
                          <Lock className="size-3" aria-hidden="true" /> Đã khóa
                        </p>
                      )}
                    </TableCell>
                    <TableCell>
                      <span
                        className={cn(
                          "inline-flex rounded-full px-2.5 py-1 text-xs font-medium",
                          u.role === "admin" ? "bg-secondary text-secondary-foreground" : "bg-muted text-muted-foreground",
                        )}
                      >
                        {roleLabel(u)}
                      </span>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">
                      {u.is_active ? (
                        <span className="inline-flex items-center gap-1.5 text-sm text-success">
                          <LockOpen className="size-3.5" aria-hidden="true" /> Hoạt động
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-sm text-destructive">
                          <Lock className="size-3.5" aria-hidden="true" /> Đã khóa
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="hidden text-sm text-muted-foreground md:table-cell">{formatDate(u.created_at)}</TableCell>
                    <TableCell className="pr-4">
                      <DropdownMenu>
                        <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="size-9" aria-label={`Thao tác với ${u.full_name}`} />}>
                          <MoreHorizontal aria-hidden="true" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48">
                          {noEdit && (
                            <p className="px-2 py-1.5 text-xs text-muted-foreground">
                              {locked ? "Chỉ Quản trị cấp cao (Chủ Hub) quản lý được tài khoản quản trị." : "Tài khoản của bạn được quản lý ở Admin Hub."}
                            </p>
                          )}
                          <DropdownMenuItem disabled={noEdit} onClick={() => setForm({ kind: "edit", user: u })}>
                            <Pencil aria-hidden="true" /> Sửa thông tin
                          </DropdownMenuItem>
                          <DropdownMenuItem disabled={noEdit} onClick={() => setForm({ kind: "password", user: u })}>
                            <KeyRound aria-hidden="true" /> Đặt lại mật khẩu
                          </DropdownMenuItem>
                          <DropdownMenuItem disabled={isMe || locked} onClick={() => toggleActive(u)}>
                            {u.is_active ? <Lock aria-hidden="true" /> : <LockOpen aria-hidden="true" />}
                            {u.is_active ? "Khóa tài khoản" : "Mở khóa"}
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem variant="destructive" disabled={isMe || locked} onClick={() => setDeleting(u)}>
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
        )}
      </Card>

      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        {form && (
          <UserForm
            key={form.kind + ("user" in form ? form.user.id : "")}
            mode={form}
            canGrant={!!me?.is_owner}
            onClose={() => setForm(null)}
            onSaved={(u, pw) => {
              upsert(u)
              if (pw) setIssued({ user: u, password: pw, isNew: form.kind === "create" })
            }}
          />
        )}
      </Dialog>

      <IssuedPasswordDialog issued={issued} onClose={() => setIssued(null)} />

      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xóa tài khoản?</AlertDialogTitle>
            <AlertDialogDescription>
              Tài khoản của {deleting?.full_name} và toàn bộ lịch sử trò chuyện sẽ bị xóa vĩnh viễn. Nếu chỉ muốn tạm ngừng truy cập, hãy dùng “Khóa tài khoản”.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={confirmDelete}>
              Xóa tài khoản
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
