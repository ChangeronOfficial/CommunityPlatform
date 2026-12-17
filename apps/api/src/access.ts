import { password as passwordHasher } from "bun";
import { and, eq, sql } from "drizzle-orm";
import { postsTable } from "./db/schema.ts";

export async function hashForStorage(password: string): Promise<string> {
  return passwordHasher.hash(password, "argon2id")
}

export async function passwordMatches(password: string, hash: string): Promise<boolean> {
  return passwordHasher.verify(password, hash)
}

export function ownedPost(postId: number, userId: number) {
  // Task 3b: Match both the post ID and the author ID in the same query.
  // Until you implement the rule, no row matches.
  return sql`false`;
}
