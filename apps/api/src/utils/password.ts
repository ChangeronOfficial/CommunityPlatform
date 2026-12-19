import { password } from "bun";

export const passwordPolicy = Object.freeze({ minLength: 12, maxLength: 128 });

export function isValidUsername(username: string): boolean {
  return /^[a-z0-9_-]{3,32}$/.test(username.trim().toLowerCase());
}

export function isValidPassword(value: string): boolean {
  return value.length >= passwordPolicy.minLength && value.length <= passwordPolicy.maxLength;
}

export async function hashPassword(value: string): Promise<string> {
  return password.hash(value, "argon2id");
}

export async function verifyPassword(value: string, hash: string): Promise<boolean> {
  return password.verify(value, hash);
}
