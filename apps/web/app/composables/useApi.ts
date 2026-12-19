import { treaty } from "@elysia/eden";
import type { App, PublicPost, PublicUser } from "@myapp/api";

class ApiError extends Error {
  constructor(message: string, readonly statusCode: number) {
    super(message);
    this.name = "ApiError";
  }
}

function apiError(error: unknown): ApiError {
  const record = typeof error === "object" && error !== null ? error : {};
  const statusCode = "status" in record && typeof record.status === "number" ? record.status : 500;
  const message = statusCode === 401
    ? "Bitte melde dich erneut an."
    : statusCode === 403
      ? "Diese Anfrage ist nicht erlaubt."
      : statusCode === 429
        ? "Zu viele Anfragen. Bitte warte kurz."
        : statusCode === 400 || statusCode === 422
          ? "Bitte überprüfe deine Eingaben."
          : "Die Anfrage ist fehlgeschlagen.";
  return new ApiError(message, statusCode);
}

function isPublicUser(value: unknown): value is PublicUser {
  return typeof value === "object" && value !== null
    && "id" in value && typeof value.id === "string"
    && "username" in value && typeof value.username === "string";
}

function isPublicPost(value: unknown): value is PublicPost {
  return typeof value === "object" && value !== null
    && "id" in value && typeof value.id === "number"
    && "text" in value && typeof value.text === "string"
    && "authorId" in value && (typeof value.authorId === "string" || value.authorId === null);
}

function createClient() {
  const config = useRuntimeConfig();
  const baseURL = import.meta.server
    ? config.apiServerBase
    : (config.public.apiBase || window.location.origin);
  const requestHeaders = import.meta.server
    ? { ...useRequestHeaders(["cookie"]), origin: useRequestURL().origin }
    : undefined;

  return treaty<App>(baseURL, {
    fetch: { credentials: "include", cache: "no-store" },
    headers: requestHeaders,
  });
}

function unwrap<T>(result: { data: T | null; error: unknown }): T {
  if (result.error) throw apiError(result.error);
  if (result.data === null) throw new ApiError("Die API hat keine Antwort geliefert.", 500);
  return result.data;
}

export function useApi() {
  const client = createClient();

  async function loadPosts(): Promise<PublicPost[]> {
    const value: unknown = unwrap(await client.api.posts.get());
    if (!Array.isArray(value) || !value.every(isPublicPost)) throw new ApiError("Ungültige API-Antwort.", 500);
    return value;
  }

  async function signIn(username: string, password: string): Promise<PublicUser> {
    const value: unknown = unwrap(await client.api.auth.login.post({ username, password }));
    if (!isPublicUser(value)) throw new ApiError("Ungültige API-Antwort.", 500);
    return value;
  }

  async function getCurrentUser(): Promise<PublicUser> {
    const value: unknown = unwrap(await client.api.users.me.get());
    if (!isPublicUser(value)) throw new ApiError("Ungültige API-Antwort.", 500);
    return value;
  }

  async function refreshSession(): Promise<void> {
    unwrap(await client.api.auth.refresh.post());
  }

  async function signOut(): Promise<void> {
    unwrap(await client.api.auth.logout.post());
  }

  async function publishPost(text: string): Promise<PublicPost> {
    let result = await client.api.posts.post({ text });
    if (result.error && apiError(result.error).statusCode === 401) {
      await refreshSession();
      result = await client.api.posts.post({ text });
    }
    const value: unknown = unwrap(result);
    if (!isPublicPost(value)) throw new ApiError("Ungültige API-Antwort.", 500);
    return value;
  }

  return { loadPosts, signIn, getCurrentUser, refreshSession, signOut, publishPost };
}

export { ApiError };
