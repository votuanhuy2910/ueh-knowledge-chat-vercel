"use client"

import { Loader2 } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { api } from "@/lib/api"

export function ChangePasswordDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [current, setCurrent] = useState("")
  const [next, setNext] = useState("")
  const [confirm, setConfirm] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  function reset() {
    setCurrent("")
    setNext("")
    setConfirm("")
    setError(null)
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (next.length < 8) return setError("Mật khẩu mới cần ít nhất 8 ký tự.")
    if (next !== confirm) return setError("Mật khẩu nhập lại không khớp.")
    setSaving(true)
    setError(null)
    try {
      await api("/api/auth/change-password", { method: "POST", json: { current_password: current, new_password: next } })
      toast.success("Đã đổi mật khẩu.")
      reset()
      onOpenChange(false)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) reset()
        onOpenChange(o)
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Đổi mật khẩu</DialogTitle>
          <DialogDescription>Mật khẩu mới cần ít nhất 8 ký tự.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4" noValidate>
          <div className="grid gap-1.5">
            <Label htmlFor="pw-current">Mật khẩu hiện tại</Label>
            <Input id="pw-current" type="password" autoComplete="current-password" className="h-10" value={current} onChange={(e) => setCurrent(e.target.value)} required />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="pw-new">Mật khẩu mới</Label>
            <Input id="pw-new" type="password" autoComplete="new-password" className="h-10" value={next} onChange={(e) => setNext(e.target.value)} required />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="pw-confirm">Nhập lại mật khẩu mới</Label>
            <Input id="pw-confirm" type="password" autoComplete="new-password" className="h-10" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="submit" className="h-10 px-4" disabled={saving || !current || !next}>
              {saving && <Loader2 className="animate-spin" aria-hidden="true" />}
              Lưu mật khẩu
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
