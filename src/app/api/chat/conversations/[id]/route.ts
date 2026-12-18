import { requireUser } from "@/server/auth"
import { ownConversation, publicConversation, type ConversationRow } from "@/server/chat"
import { sql } from "@/server/db"
import { intParam, json, noContent, readJson, route, str } from "@/server/http"

type Ctx = { params: Promise<{ id: string }> }

export const PATCH = route<Ctx>(async (req, { params }) => {
  const user = await requireUser(req)
  const id = intParam((await params).id)
  await ownConversation(id, user.id)
  const title = str(await readJson(req), "title", { min: 1, max: 255, label: "Tên cuộc trò chuyện" })!.trim()
  const [conv] = await sql<ConversationRow>("UPDATE conversations SET title = $2 WHERE id = $1 RETURNING *", [id, title])
  return json(publicConversation(conv))
})

export const DELETE = route<Ctx>(async (req, { params }) => {
  const user = await requireUser(req)
  const id = intParam((await params).id)
  await ownConversation(id, user.id)
  await sql("DELETE FROM conversations WHERE id = $1", [id])
  return noContent()
})
