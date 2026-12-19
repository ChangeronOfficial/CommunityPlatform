import { and, eq, gt, isNull } from "drizzle-orm";
import { Elysia, t } from "elysia";
import { env } from "../../config/env";
import { db } from "../../db";
import { refreshTokens, sessions, users } from "../../db/schema";
import { authPlugin } from "../../plugins/auth";
import { hashPassword, isValidPassword, isValidUsername, verifyPassword } from "../../utils/password";
import { ACCESS_TOKEN_SECONDS, createRefreshToken, hashToken, REFRESH_TOKEN_SECONDS } from "../../utils/tokens";
import { clientAddress, consumeAuthLimit } from "./rate-limit";

const errorSchema = t.Object({ error: t.String() });
const userResponse = t.Object({ id: t.String({ format: "uuid" }), username: t.String() });
const credentialsSchema = t.Object({
  username: t.String({ minLength: 3, maxLength: 32, pattern: "^[A-Za-z0-9_-]+$" }),
  password: t.String({ minLength: 12, maxLength: 128 }),
});
const refreshResponse = t.Object({ ok: t.Boolean() });
const dummyPasswordHash = await hashPassword(crypto.randomUUID());

const cookieOptions = {
  httpOnly: true,
  secure: env.isProduction,
  sameSite: "lax" as const,
  path: "/",
};

function validCredentials(body: { username: string; password: string }) {
  const username = body.username.trim().toLowerCase();
  if (!isValidUsername(username) || !isValidPassword(body.password)) return null;
  return { username, password: body.password };
}

async function signAccessToken(jwt: { sign: (payload: { sub: string; jti: string }) => Promise<string> }, userId: string, sessionId: string) {
  return jwt.sign({ sub: userId, jti: sessionId });
}

export const authRoutes = new Elysia({ prefix: "/api/auth", detail: { tags: ["Auth"] } })
  .use(authPlugin)
  .post("/register", async ({ body, request, set }) => {
    const input = validCredentials(body);
    const ipLimit = await consumeAuthLimit("register-ip", clientAddress(request), 5);
    if (!ipLimit.allowed) {
      set.status = 429;
      set.headers["Retry-After"] = String(ipLimit.retryAfterSeconds);
      return { error: "Too many requests" };
    }
    if (!input) {
      set.status = 400;
      return { error: "Invalid registration details" };
    }

    const passwordHash = await hashPassword(input.password);
    const [user] = await db.insert(users).values({ username: input.username, passwordHash })
      .onConflictDoNothing({ target: users.username })
      .returning({ id: users.id, username: users.username });
    if (!user) {
      set.status = 409;
      return { error: "Account could not be created" };
    }
    set.status = 201;
    return user;
  }, {
    body: credentialsSchema,
    response: { 201: userResponse, 400: errorSchema, 409: errorSchema, 429: errorSchema },
    detail: { summary: "Konto registrieren", description: "Erstellt ein Konto mit einem Argon2id-Passworthash." },
  })
  .post("/login", async ({ body, cookie, jwt, request, set }) => {
    const input = validCredentials(body);
    const address = clientAddress(request);
    const ipLimit = await consumeAuthLimit("login-ip", address, 10);
    const userLimit = await consumeAuthLimit("login-user", input?.username ?? body.username.trim().toLowerCase(), 10);
    const blocked = [ipLimit, userLimit].filter((result) => !result.allowed).sort((a, b) => b.retryAfterSeconds - a.retryAfterSeconds)[0];
    if (blocked) {
      set.status = 429;
      set.headers["Retry-After"] = String(blocked.retryAfterSeconds);
      return { error: "Too many requests" };
    }

    const username = input?.username ?? body.username.trim().toLowerCase();
    const [user] = await db.select().from(users).where(eq(users.username, username)).limit(1);
    const matches = await verifyPassword(body.password, user?.passwordHash ?? dummyPasswordHash);
    if (!user || !matches) {
      set.status = 401;
      return { error: "Invalid credentials" };
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + REFRESH_TOKEN_SECONDS * 1000);
    const refreshToken = createRefreshToken();
    const session = await db.transaction(async (tx) => {
      const [created] = await tx.insert(sessions).values({ userId: user.id, expiresAt }).returning({ id: sessions.id });
      if (!created) throw new Error("Session could not be created");
      await tx.insert(refreshTokens).values({
        tokenHash: hashToken(refreshToken), sessionId: created.id, expiresAt,
      });
      return created;
    });
    const accessToken = await signAccessToken(jwt, user.id, session.id);
    cookie.access_token!.set({ ...cookieOptions, value: accessToken, maxAge: ACCESS_TOKEN_SECONDS });
    cookie.refresh_token!.set({ ...cookieOptions, value: refreshToken, maxAge: REFRESH_TOKEN_SECONDS });
    set.headers["Cache-Control"] = "no-store";
    return { id: user.id, username: user.username };
  }, {
    body: credentialsSchema,
    response: { 200: userResponse, 400: errorSchema, 401: errorSchema, 429: errorSchema },
    detail: { summary: "Anmelden", description: "Erstellt eine Sitzung und setzt HttpOnly Access- und Refresh-Cookies." },
  })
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
    detail: { summary: "Aktuelles Benutzerkonto abrufen", security: [{ cookieAuth: [] }] },
  })
  .post("/refresh", async ({ cookie, jwt, set }) => {
    const refreshTokenValue: unknown = cookie.refresh_token?.value;
    const token = typeof refreshTokenValue === "string" ? refreshTokenValue : undefined;
    if (!token) {
      set.status = 401;
      return { error: "Authentication required" };
    }

    const tokenHash = hashToken(token);
    const result = await db.transaction(async (tx) => {
      const [stored] = await tx.select().from(refreshTokens)
        .where(eq(refreshTokens.tokenHash, tokenHash)).for("update").limit(1);
      if (!stored) return null;

      const [session] = await tx.select().from(sessions)
        .where(and(eq(sessions.id, stored.sessionId), isNull(sessions.revokedAt), gt(sessions.expiresAt, new Date())))
        .for("update").limit(1);
      if (!session) return null;

      if (stored.usedAt) {
        await tx.update(sessions).set({ revokedAt: new Date() }).where(eq(sessions.id, session.id));
        return null;
      }
      if (stored.expiresAt.getTime() <= Date.now()) return null;

      const [claimed] = await tx.update(refreshTokens).set({ usedAt: new Date() })
        .where(and(eq(refreshTokens.tokenHash, tokenHash), isNull(refreshTokens.usedAt)))
        .returning({ tokenHash: refreshTokens.tokenHash });
      if (!claimed) {
        await tx.update(sessions).set({ revokedAt: new Date() }).where(eq(sessions.id, session.id));
        return null;
      }

      const nextRefreshToken = createRefreshToken();
      const refreshExpiresAt = new Date(Date.now() + REFRESH_TOKEN_SECONDS * 1000);
      await tx.update(sessions).set({ expiresAt: refreshExpiresAt }).where(eq(sessions.id, session.id));
      await tx.insert(refreshTokens).values({
        tokenHash: hashToken(nextRefreshToken), sessionId: session.id, expiresAt: refreshExpiresAt,
      });
      return { session, refreshToken: nextRefreshToken };
    });

    if (!result) {
      cookie.access_token!.set({ ...cookieOptions, value: "", maxAge: 0 });
      cookie.refresh_token!.set({ ...cookieOptions, value: "", maxAge: 0 });
      set.status = 401;
      return { error: "Authentication required" };
    }

    const accessToken = await signAccessToken(jwt, result.session.userId, result.session.id);
    cookie.access_token!.set({ ...cookieOptions, value: accessToken, maxAge: ACCESS_TOKEN_SECONDS });
    cookie.refresh_token!.set({ ...cookieOptions, value: result.refreshToken, maxAge: REFRESH_TOKEN_SECONDS });
    set.headers["Cache-Control"] = "no-store";
    return { ok: true };
  }, {
    response: { 200: refreshResponse, 401: errorSchema },
    detail: { summary: "Sitzung erneuern", description: "Rotiert das Refresh-Token. Wiederverwendung widerruft die Sitzung." },
  })
  .post("/logout", async ({ cookie, set }) => {
    const refreshTokenValue: unknown = cookie.refresh_token?.value;
    const token = typeof refreshTokenValue === "string" ? refreshTokenValue : undefined;
    if (token) {
      const [stored] = await db.select({ sessionId: refreshTokens.sessionId })
        .from(refreshTokens).where(eq(refreshTokens.tokenHash, hashToken(token))).limit(1);
      if (stored) await db.update(sessions).set({ revokedAt: new Date() })
        .where(and(eq(sessions.id, stored.sessionId), isNull(sessions.revokedAt)));
    }
    cookie.access_token!.set({ ...cookieOptions, value: "", maxAge: 0 });
    cookie.refresh_token!.set({ ...cookieOptions, value: "", maxAge: 0 });
    set.headers["Cache-Control"] = "no-store";
    return { ok: true };
  }, {
    response: { 200: refreshResponse },
    detail: { summary: "Abmelden", description: "Widerruft die Sitzung und löscht beide Auth-Cookies." },
  });
