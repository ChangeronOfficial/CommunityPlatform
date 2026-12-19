import { jwt } from "@elysia/jwt";
import { and, eq, gt, isNull } from "drizzle-orm";
import { Elysia, t } from "elysia";
import { env } from "../config/env";
import { db } from "../db";
import { sessions } from "../db/schema";
import { isUuid } from "../utils/tokens";

const jwtClaims = t.Object({
  sub: t.String({ format: "uuid" }),
  jti: t.String({ format: "uuid" }),
  iat: t.Number(),
});

export const authPlugin = new Elysia({ name: "myapp.auth" })
  .use(jwt({
    name: "jwt",
    secret: env.JWT_SECRET,
    alg: "HS256",
    iss: env.JWT_ISSUER,
    aud: env.JWT_AUDIENCE,
    exp: "15m",
    schema: jwtClaims,
  }))
  .macro({
    auth: {
      resolve: async ({ cookie, jwt, status }) => {
        const tokenValue: unknown = cookie.access_token?.value;
        const token = typeof tokenValue === "string" ? tokenValue : undefined;
        if (!token) return status(401, { error: "Authentication required" });

        const claims = await jwt.verify(token, {
          algorithms: ["HS256"],
          issuer: env.JWT_ISSUER,
          audience: env.JWT_AUDIENCE,
          requiredClaims: ["sub", "jti", "iat", "exp"],
        });
        if (!claims || !isUuid(claims.sub) || !isUuid(claims.jti)) {
          return status(401, { error: "Authentication required" });
        }

        const [session] = await db.select({ id: sessions.id, userId: sessions.userId })
          .from(sessions)
          .where(and(
            eq(sessions.id, claims.jti),
            eq(sessions.userId, claims.sub),
            isNull(sessions.revokedAt),
            gt(sessions.expiresAt, new Date()),
          ))
          .limit(1);

        if (!session) return status(401, { error: "Authentication required" });
        return { userId: session.userId, sessionId: session.id };
      },
    },
  });
