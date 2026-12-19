import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "../../db";
import { authRateLimits } from "../../db/schema";

const WINDOW_MS = 15 * 60 * 1000;

function privacySafeKey(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export async function consumeAuthLimit(scope: string, value: string, limit: number) {
  const now = new Date();
  const cutoff = new Date(now.getTime() - WINDOW_MS);
  const key = `${scope}:${privacySafeKey(value)}`;
  const [row] = await db.insert(authRateLimits)
    .values({ key, count: 1, windowStartedAt: now })
    .onConflictDoUpdate({
      target: authRateLimits.key,
      set: {
        count: sql`CASE WHEN ${authRateLimits.windowStartedAt} <= ${cutoff} THEN 1 ELSE ${authRateLimits.count} + 1 END`,
        windowStartedAt: sql`CASE WHEN ${authRateLimits.windowStartedAt} <= ${cutoff} THEN ${now} ELSE ${authRateLimits.windowStartedAt} END`,
      },
    })
    .returning({ count: authRateLimits.count, windowStartedAt: authRateLimits.windowStartedAt });
  if (!row) throw new Error("Rate limit counter could not be updated");

  return {
    allowed: row.count <= limit,
    retryAfterSeconds: Math.max(1, Math.ceil((row.windowStartedAt.getTime() + WINDOW_MS - now.getTime()) / 1000)),
  };
}

export function clientAddress(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",", 1)[0]?.trim() || "unknown";
}
