import { afterAll, describe, expect, it } from "bun:test";
import { isValidPassword, isValidUsername } from "../src/utils/password";
import { hashToken, isUuid } from "../src/utils/tokens";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
process.env.NODE_ENV = "test";
if (testDatabaseUrl) process.env.DATABASE_URL = testDatabaseUrl;
else process.env.DATABASE_URL ??= "postgresql://unused:unused@127.0.0.1:5546/unused";
process.env.JWT_SECRET ??= "a".repeat(64);
process.env.ALLOWED_ORIGIN ??= "http://localhost:3000";

const { app } = await import("../src/app");
const { db, pool } = await import("../src/db");
const { authRateLimits, users } = await import("../src/db/schema");
const { inArray } = await import("drizzle-orm");
const { jwt } = await import("@elysia/jwt");
const { Elysia, t } = await import("elysia");

const allowedOrigin = process.env.ALLOWED_ORIGIN;
const testRunId = crypto.randomUUID();
const rateLimitKeys = new Set<string>();

function rememberRateLimitKey(scope: string, value: string) {
  rateLimitKeys.add(`${scope}:${hashToken(value)}`);
}

function request(path: string, options: RequestInit = {}) {
  const headers = new Headers(options.headers);
  headers.set("origin", allowedOrigin!);
  return app.handle(new Request(`http://api.test${path}`, { ...options, headers }));
}

async function signedToken(options: {
  alg?: "HS256" | "HS384";
  issuer?: string;
  audience?: string;
  expiration?: string | number;
  issuedAt?: boolean;
}) {
  const signer = new Elysia()
    .use(jwt({
      name: "jwt",
      secret: process.env.JWT_SECRET!,
      alg: options.alg ?? "HS256",
      iss: options.issuer ?? "myapp-api",
      aud: options.audience ?? "myapp-web",
      exp: options.expiration ?? "15m",
      iat: options.issuedAt,
      schema: t.Object({ sub: t.String(), jti: t.String(), iat: t.Number() }),
    }))
    .get("/token", async ({ jwt: signerJwt }) => signerJwt.sign({
      sub: "76c3cbb4-63d6-4c03-a01d-763d174aef68",
      jti: "f1d39ec8-08f3-4e5a-aaf1-0409ab4fd458",
    }));
  const response = await signer.handle(new Request("http://signer.test/token"));
  return response.text();
}

function cookiePairs(response: Response) {
  const cookies = response.headers.get("set-cookie") ?? "";
  const access = /(?:^|,\s*)access_token=([^;,]+)/.exec(cookies)?.[1];
  const refresh = /(?:^|,\s*)refresh_token=([^;,]+)/.exec(cookies)?.[1];
  if (!access || !refresh) throw new Error("Auth cookies missing from response");
  return { access, refresh, header: `access_token=${access}; refresh_token=${refresh}` };
}

async function register(username: string) {
  const clientIp = `test-register-${testRunId}`;
  rememberRateLimitKey("register-ip", clientIp);
  return request("/api/auth/register", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": clientIp },
    body: JSON.stringify({ username, password: "LongEnough-Password-2026" }),
  });
}

async function login(username: string) {
  const clientIp = `test-login-${testRunId}`;
  rememberRateLimitKey("login-ip", clientIp);
  rememberRateLimitKey("login-user", username);
  return request("/api/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": clientIp },
    body: JSON.stringify({ username, password: "LongEnough-Password-2026" }),
  });
}

describe("API contract", () => {
  it("serves the health endpoint without starting a listener", async () => {
    const response = await app.handle(new Request("http://api.test/api/health"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
  });

  it("rejects unsafe requests with a missing or foreign Origin", async () => {
    const missing = await app.handle(new Request("http://api.test/api/auth/logout", { method: "POST" }));
    const foreign = await app.handle(new Request("http://api.test/api/auth/logout", {
      method: "POST",
      headers: { origin: "https://attacker.invalid" },
    }));
    expect(missing.status).toBe(403);
    expect(foreign.status).toBe(403);
  });

  it("requires a valid access cookie on the current-user endpoint", async () => {
    const response = await request("/api/auth/me");
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Authentication required" });
  });

  it("clears HttpOnly auth cookies on logout even when already signed out", async () => {
    const response = await request("/api/auth/logout", { method: "POST" });
    expect(response.status).toBe(200);
    const cookies = response.headers.get("set-cookie") ?? "";
    expect(cookies).toContain("access_token=");
    expect(cookies).toContain("refresh_token=");
    expect(cookies).toContain("HttpOnly");
    expect(cookies).toContain("Max-Age=0");
  });

  it("rejects tokens with the wrong algorithm, issuer, audience, expiry, or missing claims", async () => {
    const invalidTokens = await Promise.all([
      signedToken({ alg: "HS384" }),
      signedToken({ issuer: "other-service" }),
      signedToken({ audience: "other-client" }),
      signedToken({ expiration: 0 }),
      signedToken({ issuedAt: false }),
    ]);
    for (const token of invalidTokens) {
      const response = await app.handle(new Request("http://api.test/api/auth/me", {
        headers: { cookie: `access_token=${token}` },
      }));
      expect(response.status).toBe(401);
    }
  });

  it("returns a consistent validation error for invalid credentials", async () => {
    const response = await request("/api/auth/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: "x", password: "short" }),
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Invalid request" });
  });

  it("applies the documented credential rules", () => {
    expect(isValidUsername("valid_user-1")).toBe(true);
    expect(isValidUsername("ab")).toBe(false);
    expect(isValidUsername("contains space")).toBe(false);
    expect(isValidPassword("LongEnough-Password-2026")).toBe(true);
    expect(isValidPassword("short")).toBe(false);
  });

  it("uses opaque UUIDs and stores only a fixed-size token digest", () => {
    expect(isUuid("76c3cbb4-63d6-4c03-a01d-763d174aef68")).toBe(true);
    expect(isUuid("1")).toBe(false);
    expect(hashToken("refresh-secret")).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken("refresh-secret")).not.toBe("refresh-secret");
  });
});

const integrationDescribe = testDatabaseUrl ? describe : describe.skip;

integrationDescribe("PostgreSQL auth integration", () => {
  const createdUsernames: string[] = [];

  afterAll(async () => {
    if (createdUsernames.length) await db.delete(users).where(inArray(users.username, createdUsernames));
    if (rateLimitKeys.size) await db.delete(authRateLimits).where(inArray(authRateLimits.key, [...rateLimitKeys]));
    await pool.end();
  });

  it("registers without returning a password hash and uses generic login errors", async () => {
    const username = `test_${crypto.randomUUID().replaceAll("-", "").slice(0, 16)}`;
    createdUsernames.push(username);
    const registration = await register(username);
    expect(registration.status).toBe(201);
    const body = await registration.json() as Record<string, unknown>;
    expect(body.username).toBe(username);
    expect(body).not.toHaveProperty("passwordHash");
    expect(body).not.toHaveProperty("password_hash");
    expect(body).not.toHaveProperty("accessToken");

    const invalid = await request("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": `test-invalid-${testRunId}` },
      body: JSON.stringify({ username, password: "Wrong-Password-2026" }),
    });
    rememberRateLimitKey("login-ip", `test-invalid-${testRunId}`);
    rememberRateLimitKey("login-user", username);
    expect(invalid.status).toBe(401);
    expect(await invalid.json()).toEqual({ error: "Invalid credentials" });

    const success = await login(username);
    expect(success.status).toBe(200);
    expect(await success.json()).toEqual({ id: body.id, username });
    expect(success.headers.get("set-cookie")).toContain("HttpOnly");
    expect(success.headers.get("set-cookie")).toContain("SameSite=Lax");
    const accessCookie = cookiePairs(success).access;
    const accessClaims = JSON.parse(Buffer.from(accessCookie.split(".")[1]!, "base64url").toString()) as Record<string, unknown>;
    expect(accessClaims).toMatchObject({ sub: body.id, iss: "myapp-api", aud: "myapp-web" });
    expect(typeof accessClaims.jti).toBe("string");
    expect(typeof accessClaims.iat).toBe("number");
    expect(accessClaims.exp as number - (accessClaims.iat as number)).toBe(900);
  });

  it("rotates refresh tokens and revokes a session after token reuse", async () => {
    const username = `test_${crypto.randomUUID().replaceAll("-", "").slice(0, 16)}`;
    createdUsernames.push(username);
    expect((await register(username)).status).toBe(201);
    const initial = cookiePairs(await login(username));
    const rotatedResponse = await request("/api/auth/refresh", {
      method: "POST",
      headers: { cookie: initial.header },
    });
    expect(rotatedResponse.status).toBe(200);
    const rotated = cookiePairs(rotatedResponse);
    expect(rotated.refresh).not.toBe(initial.refresh);

    const replay = await request("/api/auth/refresh", {
      method: "POST",
      headers: { cookie: initial.header },
    });
    expect(replay.status).toBe(401);
    const protectedResponse = await app.handle(new Request("http://api.test/api/auth/me", {
      headers: { cookie: rotated.header },
    }));
    expect(protectedResponse.status).toBe(401);
  });

  it("revokes the active session and expires both cookies on logout", async () => {
    const username = `test_${crypto.randomUUID().replaceAll("-", "").slice(0, 16)}`;
    createdUsernames.push(username);
    expect((await register(username)).status).toBe(201);
    const cookies = cookiePairs(await login(username));
    const logout = await request("/api/auth/logout", {
      method: "POST",
      headers: { cookie: cookies.header },
    });
    expect(logout.status).toBe(200);
    expect(logout.headers.get("set-cookie")).toContain("Max-Age=0");
    const currentUser = await app.handle(new Request("http://api.test/api/auth/me", {
      headers: { cookie: cookies.header },
    }));
    expect(currentUser.status).toBe(401);
  });

  it("keeps post update and delete operations inside the current owner's scope", async () => {
    const owner = `test_${crypto.randomUUID().replaceAll("-", "").slice(0, 16)}`;
    const other = `test_${crypto.randomUUID().replaceAll("-", "").slice(0, 16)}`;
    createdUsernames.push(owner, other);
    expect((await register(owner)).status).toBe(201);
    expect((await register(other)).status).toBe(201);
    const ownerCookie = cookiePairs(await login(owner));
    const otherCookie = cookiePairs(await login(other));
    const created = await request("/api/posts", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: ownerCookie.header },
      body: JSON.stringify({ text: "owner-only post" }),
    });
    expect(created.status).toBe(201);
    const post = await created.json() as { id: number; text: string };

    const update = await request(`/api/posts/${post.id}`, {
      method: "PUT",
      headers: { "content-type": "application/json", cookie: otherCookie.header },
      body: JSON.stringify({ text: "unauthorized edit" }),
    });
    const remove = await request(`/api/posts/${post.id}`, {
      method: "DELETE",
      headers: { cookie: otherCookie.header },
    });
    expect(update.status).toBe(404);
    expect(remove.status).toBe(404);

    const unchanged = await app.handle(new Request(`http://api.test/api/posts/${post.id}`));
    expect((await unchanged.json()).text).toBe("owner-only post");
  });

  it("rate limits repeated registration attempts from one client", async () => {
    const clientIp = `test-rate-${testRunId}`;
    rememberRateLimitKey("register-ip", clientIp);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const username = `limit_${crypto.randomUUID().replaceAll("-", "").slice(0, 16)}`;
      createdUsernames.push(username);
      const response = await request("/api/auth/register", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": clientIp },
        body: JSON.stringify({ username, password: "LongEnough-Password-2026" }),
      });
      expect(response.status).toBe(201);
    }
    const blocked = await request("/api/auth/register", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": clientIp },
      body: JSON.stringify({
        username: `limit_${crypto.randomUUID().replaceAll("-", "").slice(0, 16)}`,
        password: "LongEnough-Password-2026",
      }),
    });
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toBeTruthy();
  });
});
