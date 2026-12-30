import { requireAdmin } from "@/server/auth"
import { sql, transaction } from "@/server/db"
import { assertNameFree, FOLDER_COLUMNS, folderName, type FolderOut } from "@/server/folders"
import { HttpError, intParam, json, readJson, route } from "@/server/http"
import { deleteFiles } from "@/server/storage"

type Ctx = { params: Promise<{ id: string }> }

export const PATCH = route<Ctx>(async (req, { params }) => {
  await requireAdmin(req)
  const id = intParam((await params).id)
  const name = folderName(await readJson(req))
  await assertNameFree(name, id)
  const [folder] = await sql<FolderOut>(`UPDATE folders SET name = $2 WHERE id = $1 RETURNING ${FOLDER_COLUMNS}`, [id, name])
  if (!folder) throw new HttpError(404, "Không tìm thấy thư mục.")
  return json(folder)
})

/** Xóa thư mục. Mặc định tài liệu bên trong được đưa ra ngoài; `?documents=delete` thì xóa luôn các tài liệu đó. */
export const DELETE = route<Ctx>(async (req, { params }) => {
  await requireAdmin(req)
  const id = intParam((await params).id)
  const withDocuments = new URL(req.url).searchParams.get("documents") === "delete"
  const keys = await transaction(async (q) => {
    const removed = withDocuments
      ? await q<{ storage_key: string }>("DELETE FROM documents WHERE folder_id = $1 RETURNING storage_key", [id])
      : []
    const [folder] = await q("DELETE FROM folders WHERE id = $1 RETURNING id", [id])
    if (!folder) throw new HttpError(404, "Không tìm thấy thư mục.")
    return removed.map((d) => d.storage_key)
  })
  await deleteFiles(keys)
  return json({ deleted: keys.length })
})
