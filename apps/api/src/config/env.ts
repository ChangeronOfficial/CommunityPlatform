const nodeEnv = process.env.NODE_ENV ?? "development";
if (nodeEnv !== "development" && nodeEnv !== "test" && nodeEnv !== "production") {
  throw new Error("NODE_ENV must be development, test, or production");
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is required");
try {
  const parsed = new URL(databaseUrl);
  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") throw new Error();
} catch {
  throw new Error("DATABASE_URL must be a valid PostgreSQL URL");
}

const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret || !/^[\da-f]{64}$/i.test(jwtSecret)) {
  throw new Error("JWT_SECRET must contain 32 random bytes encoded as 64 hexadecimal characters");
}

const allowedOrigin = process.env.ALLOWED_ORIGIN ?? "http://localhost:3000";
try {
  const parsed = new URL(allowedOrigin);
  if (parsed.origin !== allowedOrigin || !["http:", "https:"].includes(parsed.protocol)) throw new Error();
} catch {
  throw new Error("ALLOWED_ORIGIN must be a single HTTP or HTTPS origin");
}

const apiPort = Number(process.env.API_PORT ?? "3001");
if (!Number.isInteger(apiPort) || apiPort < 1 || apiPort > 65535) {
  throw new Error("API_PORT must be a valid TCP port");
}

export const env = Object.freeze({
  NODE_ENV: nodeEnv,
  DATABASE_URL: databaseUrl,
  JWT_SECRET: jwtSecret,
  JWT_ISSUER: process.env.JWT_ISSUER ?? "myapp-api",
  JWT_AUDIENCE: process.env.JWT_AUDIENCE ?? "myapp-web",
  ALLOWED_ORIGIN: allowedOrigin,
  API_PORT: apiPort,
  isProduction: nodeEnv === "production",
});
