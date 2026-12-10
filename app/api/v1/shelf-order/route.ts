import { apiError, apiUserId, json, readJson, unauthorized } from "@/lib/api";
import { setShelfOrder } from "@/lib/shelf";
import { firstIssue, shelfOrderSchema } from "@/lib/validation";

/** Своя расстановка виртуальной полки: { bookIds } слева направо. Пустой список — вернуть порядок по дате. */
export async function PUT(req: Request) {
  const userId = await apiUserId(req);
  if (!userId) return unauthorized();
  const parsed = shelfOrderSchema.safeParse(await readJson(req));
  if (!parsed.success) return apiError(firstIssue(parsed.error));
  return json({ ok: true, ...(await setShelfOrder(userId, parsed.data.bookIds)) });
}
