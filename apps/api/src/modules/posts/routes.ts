import { and, eq } from "drizzle-orm";
import { Elysia, t } from "elysia";
import { db } from "../../db";
import { posts } from "../../db/schema";
import { authPlugin } from "../../plugins/auth";

const postSchema = t.Object({
  id: t.Number(),
  text: t.String(),
  authorId: t.Union([t.String({ format: "uuid" }), t.Null()]),
});
const postInput = t.Object({ text: t.String({ minLength: 1, maxLength: 280 }) });
const errorSchema = t.Object({ error: t.String() });
const visiblePost = { id: posts.id, text: posts.text, authorId: posts.authorId };

function cleanText(value: string): string | null {
  const text = value.trim();
  return text.length >= 1 && text.length <= 280 ? text : null;
}

export const postsRoutes = new Elysia({ prefix: "/api/posts", detail: { tags: ["Posts"] } })
  .use(authPlugin)
  .get("/", async () => db.select(visiblePost).from(posts).orderBy(posts.id), {
    response: t.Array(postSchema),
    detail: { summary: "Beiträge auflisten" },
  })
  .get("/:id", async ({ params, set }) => {
    const [post] = await db.select(visiblePost).from(posts).where(eq(posts.id, params.id)).limit(1);
    if (!post) {
      set.status = 404;
      return { error: "Post not found" };
    }
    return post;
  }, {
    params: t.Object({ id: t.Numeric({ minimum: 1, maximum: 2147483647 }) }),
    response: { 200: postSchema, 404: errorSchema },
    detail: { summary: "Beitrag abrufen" },
  })
  .post("/", async ({ body, headers, userId, set }) => {
    const text = cleanText(body.text);
    if (!text) {
      set.status = 400;
      return { error: "Invalid post text" };
    }
    const requestKey = headers["idempotency-key"] ?? null;
    if (requestKey !== null && (requestKey.length < 1 || requestKey.length > 128)) {
      set.status = 400;
      return { error: "Invalid request key" };
    }

    const [created] = await db.insert(posts).values({ text, authorId: userId, requestKey })
      .onConflictDoNothing().returning(visiblePost);
    if (created) {
      set.status = 201;
      return created;
    }
    if (requestKey) {
      const [saved] = await db.select(visiblePost).from(posts)
        .where(and(eq(posts.authorId, userId), eq(posts.requestKey, requestKey))).limit(1);
      if (saved?.text === text) {
        set.status = 201;
        return saved;
      }
    }
    set.status = 409;
    return { error: "Request key already used" };
  }, {
    auth: true,
    body: postInput,
    response: { 201: postSchema, 400: errorSchema, 401: errorSchema, 409: errorSchema },
    detail: { summary: "Beitrag erstellen", security: [{ cookieAuth: [] }] },
  })
  .put("/:id", async ({ body, params, userId, set }) => {
    const text = cleanText(body.text);
    if (!text) {
      set.status = 400;
      return { error: "Invalid post text" };
    }
    const [updated] = await db.update(posts).set({ text })
      .where(and(eq(posts.id, params.id), eq(posts.authorId, userId)))
      .returning(visiblePost);
    if (!updated) {
      set.status = 404;
      return { error: "Post not found" };
    }
    return updated;
  }, {
    auth: true,
    params: t.Object({ id: t.Numeric({ minimum: 1, maximum: 2147483647 }) }),
    body: postInput,
    response: { 200: postSchema, 400: errorSchema, 401: errorSchema, 404: errorSchema },
    detail: { summary: "Eigenen Beitrag bearbeiten", security: [{ cookieAuth: [] }] },
  })
  .delete("/:id", async ({ params, userId, set }) => {
    const [deleted] = await db.delete(posts)
      .where(and(eq(posts.id, params.id), eq(posts.authorId, userId)))
      .returning({ id: posts.id });
    if (!deleted) {
      set.status = 404;
      return { error: "Post not found" };
    }
    set.status = 204;
  }, {
    auth: true,
    params: t.Object({ id: t.Numeric({ minimum: 1, maximum: 2147483647 }) }),
    response: { 204: t.Void(), 401: errorSchema, 404: errorSchema },
    detail: { summary: "Eigenen Beitrag löschen", security: [{ cookieAuth: [] }] },
  });
