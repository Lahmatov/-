import { apiError, apiUserId, entryJSON, json, readJson, unauthorized } from "@/lib/api";
import { setNote } from "@/lib/shelf";
import { firstIssue, noteSchema } from "@/lib/validation";

/** Личная заметка о книге: { note }. null или пустая строка стирает заметку. Видна только владельцу. */
export async function PUT(req: Request, { params }: { params: Promise<{ bookId: string }> }) {
  const userId = await apiUserId(req);
  if (!userId) return unauthorized();
  const parsed = noteSchema.safeParse(await readJson(req));
  if (!parsed.success) return apiError(firstIssue(parsed.error));
  const result = await setNote(userId, (await params).bookId, parsed.data.note);
  if ("error" in result) return apiError(result.error ?? "Ошибка", 404);
  return json({ entry: entryJSON(result.entry) });
}
