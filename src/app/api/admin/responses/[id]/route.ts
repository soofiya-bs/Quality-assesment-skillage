import { getDb } from "@/lib/db";
import { deleteResponse } from "@/lib/server/admin-data";
import { adminGuard, json } from "@/lib/server/http";

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const admin = await adminGuard(req);
  if (admin instanceof Response) return admin;
  await deleteResponse(await getDb(), (await ctx.params).id);
  return json({ ok: true });
}
