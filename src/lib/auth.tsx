"use client"

import { createContext, Fragment, useCallback, useContext, useEffect, useMemo, useState } from "react"

import { api, clearToken, getToken, setToken } from "./api"
import type { User } from "./types"

interface AuthState {
  user: User | null
  loading: boolean
  /** true khi người dùng vừa chủ động đăng xuất (không cần quay lại trang cũ sau khi đăng nhập). */
  signedOut: boolean
  login: (email: string, password: string) => Promise<User>
  logout: () => void
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [signedOut, setSignedOut] = useState(false)

  useEffect(() => {
    const request = getToken() ? api<User>("/api/auth/me") : Promise.resolve(null)
    request
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    const onExpired = () => setUser(null)
    window.addEventListener("auth:expired", onExpired)
    return () => window.removeEventListener("auth:expired", onExpired)
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    const res = await api<{ access_token: string; user: User }>("/api/auth/login", {
      method: "POST",
      json: { email, password },
    })
    setToken(res.access_token)
    setSignedOut(false)
    setUser(res.user)
    return res.user
  }, [])

  const logout = useCallback(() => {
    clearToken()
    setSignedOut(true)
    setUser(null)
  }, [])

  const value = useMemo(() => ({ user, loading, signedOut, login, logout }), [user, loading, signedOut, login, logout])
  // Next.js giữ trạng thái các trang đã mở. Đổi key theo tài khoản để dựng lại toàn bộ
  // giao diện khi đăng nhập/đăng xuất, tránh lộ dữ liệu hay trạng thái của phiên trước.
  return (
    <AuthContext.Provider value={value}>
      <Fragment key={user ? `u${user.id}` : "anon"}>{children}</Fragment>
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error("useAuth phải nằm trong AuthProvider")
  return ctx
}
