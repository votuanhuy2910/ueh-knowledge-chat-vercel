import { requireUser } from "@/server/auth"
import { publicConversation, type ConversationRow } from "@/server/chat"
import { sql } from "@/server/db"
import { json, route } from "@/server/http"

export const GET = route(async (req) => {
  const user = await requireUser(req)
  const rows = await sql<ConversationRow>(
    "SELECT * FROM conversations WHERE user_id = $1 ORDER BY updated_at DESC, id DESC",
    [user.id],
  )
  return json(rows.map(publicConversation))
})

export const POST = route(async (req) => {
  const user = await requireUser(req)
  const [conv] = await sql<ConversationRow>("INSERT INTO conversations (user_id) VALUES ($1) RETURNING *", [user.id])
  return json(publicConversation(conv), 201)
})
