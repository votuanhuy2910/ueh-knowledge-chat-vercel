"use client"

import { useRouter } from "next/navigation"
import { useEffect } from "react"

import { FullScreenLoader } from "@/components/require-auth"
import { useAuth } from "@/lib/auth"

export default function Home() {
  const { user, loading } = useAuth()
  const router = useRouter()

  useEffect(() => {
    if (loading) return
    if (!user) router.replace("/login")
    else router.replace(user.role === "admin" ? "/admin" : "/chat")
  }, [user, loading, router])

  return <FullScreenLoader />
}
