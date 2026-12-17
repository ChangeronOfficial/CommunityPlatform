import { randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";

if (existsSync(".env.auth")) {
  console.log("Keeping the existing .env.auth file.");
} else {
  writeFileSync(".env.auth", "JWT_SECRET=" + randomBytes(32).toString("hex") + "\n", { flag: "wx", mode: 0o600 });
  console.log("Created .env.auth for both API services.");
}
