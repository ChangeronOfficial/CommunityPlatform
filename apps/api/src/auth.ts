import { password as passwordHasher } from "bun";
import express, { type Request, type Response, type NextFunction } from "express";
import { eq } from "drizzle-orm";
import { SignJWT, jwtVerify } from "jose";
import { db } from "./db/index.ts";
import { users } from "./db/schema.ts";
import { hashForStorage, passwordMatches } from "./access.ts";

const secret = process.env.JWT_SECRET;
if (!secret || !/^[0-9a-f]{64}$/i.test(secret)) {
  throw new Error("Set JWT_SECRET to 32 random bytes in hexadecimal");
}
const key = Buffer.from(secret, "hex");
const issuer = "posts-login";
const audience = "posts-api";
const dummyHash = await passwordHasher.hash(crypto.randomUUID(), "argon2id");
export const auth = express.Router();

function credentials(body: unknown) {
  if (typeof body !== "object" || !body || !("username" in body) || !("password" in body)) return null;
  if (typeof body.username !== "string" || typeof body.password !== "string") return null;
  const username = body.username.trim().toLowerCase();
  if (!/^[a-z0-9_-]{3,32}$/.test(username) || body.password.length < 12 || body.password.length > 128) return null;
  return { username, password: body.password };
}

auth.post("/register", async (req, res) => {
  const input = credentials(req.body);
  if (!input) { res.status(400).json({ error: "Invalid registration details" }); return; }
  const passwordHash = await hashForStorage(input.password);
  const [user] = await db.insert(users).values({ username: input.username, passwordHash })
    .onConflictDoNothing({ target: users.username }).returning({ id: users.id, username: users.username });
  if (!user) { res.status(409).json({ error: "Username already taken" }); return; }
  res.status(201).json(user);
});

auth.post("/login", async (req, res) => {
  const input = credentials(req.body);
  if (!input) { res.status(401).json({ error: "Invalid credentials" }); return; }
  const [user] = await db.select().from(users).where(eq(users.username, input.username));
  const matches = await passwordMatches(input.password, user?.passwordHash ?? dummyHash);
  if (!user || !matches) { res.status(401).json({ error: "Invalid credentials" }); return; }
  const accessToken = await new SignJWT({}).setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(String(user.id)).setIssuer(issuer).setAudience(audience)
    .setIssuedAt().setExpirationTime("15m").sign(key);
  res.set("Cache-Control", "no-store").json({ accessToken });
});

export async function requireLogin(req: Request, res: Response, next: NextFunction) {
  const header = req.get("authorization") ?? "";
  const match = /^Bearer (\S+)$/i.exec(header);
  if (match) {
    try {
      const { payload } = await jwtVerify(match[1], key, {
        algorithms: ["HS256"], issuer, audience, requiredClaims: ["sub", "exp", "iat"],
      });
      const id = Number(payload.sub);
      if (Number.isSafeInteger(id) && id > 0 && id <= 2147483647) {
        res.locals.userId = id;
        next();
        return;
      }
    } catch {
      // All failed token checks receive the same response.
    }
  }
  res.set("WWW-Authenticate", "Bearer").status(401).json({ error: "Login required" });
}
