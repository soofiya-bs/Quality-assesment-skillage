import { getDb } from "@/lib/db";
import { deleteSubmission } from "@/lib/server/admin-data";
import { adminGuard, json } from "@/lib/server/http";

/** Removes a name from the completion list, so that student can submit again. */
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const admin = await adminGuard(req);
  if (admin instanceof Response) return admin;
  await deleteSubmission(await getDb(), Number((await ctx.params).id));
  return json({ ok: true });
}
