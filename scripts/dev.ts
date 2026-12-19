import { resolve } from "node:path";

const root = resolve(import.meta.dir, "..");
const commands = [
  ["bun", "run", "--cwd", "apps/api", "dev"],
  ["bun", "run", "--cwd", "apps/web", "dev"],
];
const children: Bun.Subprocess[] = [];

try {
  for (const command of commands) {
    children.push(Bun.spawn(command, {
      cwd: root,
      stdin: "inherit",
      stdout: "inherit",
      stderr: "inherit",
    }));
  }
} catch (error) {
  for (const child of children) child.kill();
  throw error;
}

process.on("SIGINT", () => {
  for (const child of children) child.kill();
});
process.on("SIGTERM", () => {
  for (const child of children) child.kill();
});

const exitCode = await Promise.race(children.map((child) => child.exited));
for (const child of children) child.kill();
process.exitCode = exitCode;
