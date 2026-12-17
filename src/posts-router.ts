import express from "express";
import { and, eq } from "drizzle-orm";
import { db } from "./db/index.ts";
import { postsTable } from "./db/schema.ts";
import { ownedPost } from "./access.ts";
import { requireLogin } from "./auth.ts";

export const posts = express.Router();
const visible = { id: postsTable.id, text: postsTable.text, authorId: postsTable.authorId };

function postText(value: unknown) {
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text.length >= 1 && text.length <= 280 ? text : null;
}
posts.get("/", async (_req, res) => {
  res.json(await db.select(visible).from(postsTable).orderBy(postsTable.id));
});

posts.use(requireLogin);

posts.post("/", async (req, res) => {
  const text = postText(req.body?.text);
  if (!text) { res.status(400).json({ error: "Invalid post text" }); return; }
  const authorId = res.locals.userId;
  const requestKey = req.get("Idempotency-Key") ?? null;
  if (requestKey !== null && (requestKey.length === 0 || requestKey.length > 128)) {
    res.status(400).json({ error: "Invalid request key" }); return;
  }
  const [created] = await db.insert(postsTable).values({ text, authorId, requestKey })
    .onConflictDoNothing().returning(visible);
  if (created) { res.status(201).json(created); return; }
  if (requestKey !== null) {
    const [saved] = await db.select(visible).from(postsTable)
      .where(and(eq(postsTable.authorId, authorId), eq(postsTable.requestKey, requestKey)));
    if (saved?.text === text) { res.status(201).json(saved); return; }
  }
  res.status(409).json({ error: "Request key already used" });
});

posts.param("id", (_req, res, next, value: string) => {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) {
    res.status(400).json({ error: "Invalid ID" }); return;
  }
  res.locals.postId = id;
  next();
});

posts.put("/:id", async (req, res) => {
  const text = postText(req.body?.text);
  if (!text) { res.status(400).json({ error: "Invalid post text" }); return; }
  const [updated] = await db.update(postsTable).set({ text })
    .where(ownedPost(res.locals.postId, res.locals.userId)).returning(visible);
  if (!updated) { res.status(404).json({ error: "Post not found" }); return; }
  res.json(updated);
});

posts.delete("/:id", async (_req, res) => {
  const [deleted] = await db.delete(postsTable)
    .where(ownedPost(res.locals.postId, res.locals.userId)).returning({ id: postsTable.id });
  if (!deleted) { res.status(404).json({ error: "Post not found" }); return; }
  res.status(204).end();
});
