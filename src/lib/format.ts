const dateFmt = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" })
const dateTimeFmt = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
})
const numberFmt = new Intl.NumberFormat("vi-VN")

export const formatDate = (iso: string) => dateFmt.format(new Date(iso))
export const formatDateTime = (iso: string) => dateTimeFmt.format(new Date(iso))
const VN = { timeZone: "Asia/Ho_Chi_Minh" } as const
const vnTimeFmt = new Intl.DateTimeFormat("vi-VN", { ...VN, hour: "2-digit", minute: "2-digit" })
const vnDayFmt = new Intl.DateTimeFormat("vi-VN", { ...VN, day: "2-digit", month: "2-digit" })

/** "15:00 hôm nay", "15:00 ngày mai", "15:00 ngày 02/01". Luôn theo giờ Việt Nam vì cả máy chủ (UTC) cũng dùng. */
export function resetTime(at: string | Date): string {
  const t = new Date(at)
  const day = vnDayFmt.format(t)
  const label =
    day === vnDayFmt.format(Date.now())
      ? "hôm nay"
      : day === vnDayFmt.format(Date.now() + 86400_000)
        ? "ngày mai"
        : `ngày ${day}`
  return `${vnTimeFmt.format(t)} ${label}`
}
export const formatNumber = (n: number) => numberFmt.format(n)

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`
}

export function relativeTime(iso: string): string {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000
  if (diff < 60) return "Vừa xong"
  if (diff < 3600) return `${Math.floor(diff / 60)} phút trước`
  if (diff < 86400) return `${Math.floor(diff / 3600)} giờ trước`
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)} ngày trước`
  return formatDate(iso)
}

export function pageLabel(start: number | null, end: number | null): string | null {
  if (!start) return null
  return end && end !== start ? `Trang ${start}–${end}` : `Trang ${start}`
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/)
  const last = parts[parts.length - 1] ?? ""
  return (last[0] ?? "?").toUpperCase()
}

export const roleLabel = (u: { role: "admin" | "user"; is_owner: boolean }) =>
  u.is_owner ? "Quản trị cấp cao" : u.role === "admin" ? "Quản trị viên" : "Người dùng"
