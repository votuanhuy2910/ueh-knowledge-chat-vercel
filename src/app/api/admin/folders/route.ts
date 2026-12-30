import { requireAdmin } from "@/server/auth"
import { sql } from "@/server/db"
import { assertNameFree, FOLDER_COLUMNS, folderName, type FolderOut } from "@/server/folders"
import { HttpError, json, readJson, route } from "@/server/http"

export const GET = route(async (req) => {
  await requireAdmin(req)
  return json(await sql<FolderOut>(`SELECT ${FOLDER_COLUMNS} FROM folders ORDER BY name`))
})

export const POST = route(async (req) => {
  await requireAdmin(req)
  const name = folderName(await readJson(req))
  await assertNameFree(name)
  const [folder] = await sql<FolderOut>(
    `INSERT INTO folders (name) VALUES ($1) ON CONFLICT DO NOTHING RETURNING ${FOLDER_COLUMNS}`,
    [name],
  )
  if (!folder) throw new HttpError(409, `Đã có thư mục tên “${name}”.`)
  return json(folder, 201)
})
