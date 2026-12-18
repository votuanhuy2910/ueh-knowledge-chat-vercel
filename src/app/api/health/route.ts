import { connection } from "next/server"

import { sql } from "@/server/db"

export async function GET() {
  await connection() // luôn chạy lúc có request, không prerender khi build
  try {
    await sql("SELECT 1")
    return Response.json({ status: "ok" })
  } catch (e) {
    return Response.json({ status: "error", detail: (e as Error).message }, { status: 503 })
  }
}
