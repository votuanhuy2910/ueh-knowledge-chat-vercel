"use client"

import { BookOpenCheck, Eye, EyeOff, Loader2, Quote, ShieldCheck } from "lucide-react"
import { useRouter, useSearchParams } from "next/navigation"
import { Suspense, useEffect, useState } from "react"

import { BrandName } from "@/components/brand"
import { FullScreenLoader } from "@/components/require-auth"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useAuth } from "@/lib/auth"

const FEATURES = [
  { icon: BookOpenCheck, title: "Trả lời từ tài liệu chính thức", text: "Câu trả lời chỉ dựa trên văn bản do nhà trường cung cấp." },
  { icon: Quote, title: "Luôn kèm nguồn trích dẫn", text: "Bấm vào tên tài liệu để xem đúng đoạn được trích dẫn." },
  { icon: ShieldCheck, title: "Dành riêng cho nội bộ", text: "Chỉ tài khoản được cấp mới truy cập được hệ thống." },
]

function LoginForm() {
  const { user, loading, login } = useAuth()
  const router = useRouter()
  const params = useSearchParams()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showPw, setShowPw] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const nextPath = params.get("next")
  const safeNext = nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : null

  useEffect(() => {
    if (!loading && user) router.replace(safeNext ?? (user.role === "admin" ? "/admin" : "/chat"))
  }, [user, loading, router, safeNext])

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!email.trim() || !password) {
      setError("Vui lòng nhập tên đăng nhập (hoặc email) và mật khẩu.")
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      await login(email.trim(), password)
      // Next.js giữ lại trạng thái trang khi quay về /login sau khi đăng xuất,
      // nên phải xóa mật khẩu và trả nút về bình thường ngay khi đăng nhập xong.
      setPassword("")
      setShowPw(false)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setSubmitting(false)
    }
  }

  if (loading || user) return <FullScreenLoader />

  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      {/* Cột giới thiệu */}
      <section className="relative hidden overflow-hidden bg-brand px-12 py-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="flex items-center gap-2.5">
          <span className="grid size-8 place-items-center rounded-lg bg-white/15 font-heading text-sm font-bold">U</span>
          <span className="font-heading text-[15px] font-semibold">UEH Knowledge Chat</span>
        </div>
        <div className="max-w-md">
          <h1 className="font-heading text-4xl leading-tight font-semibold tracking-tight text-balance">
            Hỏi đáp tài liệu nội bộ, có nguồn rõ ràng.
          </h1>
          <ul className="mt-10 space-y-6">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-white/10">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <span>
                  <span className="block font-medium">{title}</span>
                  <span className="block text-sm text-white/80">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-sm text-white/70">Đại học Kinh tế Thành phố Hồ Chí Minh</p>
        <div aria-hidden="true" className="absolute -right-24 -bottom-24 size-72 rounded-full border-[28px] border-brand-orange/80" />
      </section>

      {/* Form đăng nhập */}
      <section className="flex items-center justify-center px-5 py-12 sm:px-10">
        <div className="w-full max-w-sm">
          <BrandName className="mb-10 lg:hidden" />
          <h2 className="font-heading text-2xl font-semibold tracking-tight">Đăng nhập</h2>
          <p className="mt-1.5 text-sm text-muted-foreground">Dùng tài khoản UEH Admin Hub hoặc email do quản trị viên cấp.</p>

          <form onSubmit={onSubmit} className="mt-8 grid gap-5" noValidate>
            <div className="grid gap-1.5">
              <Label htmlFor="email">Tên đăng nhập hoặc email</Label>
              <Input
                id="email"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                className="h-11 bg-card text-base sm:text-sm"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={!!error}
                autoFocus
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="password">Mật khẩu</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPw ? "text" : "password"}
                  autoComplete="current-password"
                  className="h-11 bg-card pr-11 text-base sm:text-sm"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-invalid={!!error}
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-lg text-muted-foreground transition-colors duration-200 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                  aria-label={showPw ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                >
                  {showPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>

            {error && (
              <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm text-destructive">
                {error}
              </p>
            )}

            <Button type="submit" className="h-11 text-sm" disabled={submitting}>
              {submitting && <Loader2 className="animate-spin" aria-hidden="true" />}
              {submitting ? "Đang đăng nhập…" : "Đăng nhập"}
            </Button>
          </form>
          <p className="mt-8 text-xs text-muted-foreground">Quên mật khẩu? Liên hệ quản trị viên hệ thống để được cấp lại.</p>
        </div>
      </section>
    </main>
  )
}

export default function LoginPage() {
  return (
    <Suspense fallback={<FullScreenLoader />}>
      <LoginForm />
    </Suspense>
  )
}
