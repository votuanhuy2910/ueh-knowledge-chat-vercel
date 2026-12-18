import { publicUser, requireUser } from "@/server/auth"
import { json, route } from "@/server/http"

export const GET = route(async (req) => json(publicUser(await requireUser(req))))
