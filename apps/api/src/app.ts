import { Elysia, t } from "elysia";
import { env } from "./config/env";
import { authRoutes } from "./modules/auth/routes";
import { postsRoutes } from "./modules/posts/routes";
import { usersRoutes } from "./modules/users/routes";
import { openapiPlugin } from "./plugins/openapi";

export const app = new Elysia({
  name: "myapp-api",
  serve: { maxRequestBodySize: 16 * 1024 },
})
  .use(openapiPlugin)
  .onRequest(({ request, set }) => {
    if (!["POST", "PUT", "PATCH", "DELETE"].includes(request.method)) return;
    if (request.headers.get("origin") !== env.ALLOWED_ORIGIN) {
      set.status = 403;
      return { error: "Origin not allowed" };
    }
  })
  .onError(({ code, error, set }) => {
    if (code === "NOT_FOUND") {
      set.status = 404;
      return { error: "Not found" };
    }
    if (code === "VALIDATION" || code === "PARSE") {
      set.status = 400;
      return { error: "Invalid request" };
    }
    const errorStatus = typeof error === "object" && error !== null && "status" in error
      ? error.status
      : undefined;
    const status = typeof errorStatus === "number" && errorStatus >= 400 && errorStatus < 500
      ? errorStatus
      : 500;
    set.status = status;
    return { error: status === 500 ? "Internal server error" : "Invalid request" };
  })
  .get("/api/health", () => ({ status: "ok" as const }), {
    response: t.Object({ status: t.Literal("ok") }),
    detail: { tags: ["Health"], summary: "Health-Status abrufen" },
  })
  .use(authRoutes)
  .use(usersRoutes)
  .use(postsRoutes);

export type App = typeof app;
export type { PublicPost } from "./modules/posts/types";
export type { PublicUser } from "./modules/users/types";
