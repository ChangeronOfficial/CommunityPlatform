import { eq } from "drizzle-orm";
import { Elysia, t } from "elysia";
import { db } from "../../db";
import { users } from "../../db/schema";
import { authPlugin } from "../../plugins/auth";

const userResponse = t.Object({ id: t.String({ format: "uuid" }), username: t.String() });
const errorSchema = t.Object({ error: t.String() });

export const usersRoutes = new Elysia({ prefix: "/api/users", detail: { tags: ["Users"] } })
  .use(authPlugin)
  .get("/me", async ({ userId, set }) => {
    const [user] = await db.select({ id: users.id, username: users.username })
      .from(users).where(eq(users.id, userId)).limit(1);
    if (!user) {
      set.status = 401;
      return { error: "Authentication required" };
    }
    return user;
  }, {
    auth: true,
    response: { 200: userResponse, 401: errorSchema },
    detail: { summary: "Eigenes Benutzerprofil abrufen", security: [{ cookieAuth: [] }] },
  });
