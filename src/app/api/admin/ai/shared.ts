import { isLevelId, type LevelId } from "@/lib/form/types";
import { AiError } from "@/lib/ai/openai";
import { fail } from "@/lib/server/http";

export function parseView(body: { level?: unknown; batch?: unknown }): { level: LevelId | "all"; batchId?: number } | null {
  const level = body.level === "all" ? "all" : isLevelId(body.level) ? body.level : null;
  if (!level) return null;
  const n = Number(body.batch);
  return { level, batchId: Number.isInteger(n) && n > 0 ? n : undefined };
}

export function aiFail(e: unknown) {
  if (e instanceof AiError) return fail(e.message, e.status);
  console.error("AI route error", e);
  return fail("Something went wrong with the AI. Please try again.", 500);
}
