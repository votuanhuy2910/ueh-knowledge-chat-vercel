import { sql } from "./db"
import { HttpError } from "./http"

export interface ConversationRow {
  id: number
  user_id: number
  title: string
  created_at: Date
  updated_at: Date
}

export async function ownConversation(id: number, userId: number): Promise<ConversationRow> {
  const [conv] = await sql<ConversationRow>("SELECT * FROM conversations WHERE id = $1", [id])
  if (!conv || conv.user_id !== userId) throw new HttpError(404, "Không tìm thấy cuộc trò chuyện.")
  return conv
}

export const publicConversation = ({ id, title, created_at, updated_at }: ConversationRow) => ({ id, title, created_at, updated_at })
