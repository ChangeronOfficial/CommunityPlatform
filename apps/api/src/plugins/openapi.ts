import { openapi } from "@elysia/openapi";
import { Elysia } from "elysia";
import { env } from "../config/env";

export const openapiPlugin = env.NODE_ENV === "development"
  ? openapi({
      path: "/api/docs",
      specPath: "/api/docs/json",
      provider: "swagger-ui",
      documentation: {
        info: {
          title: "MyApp REST API",
          version: "1.0.0",
          description: "Typsichere REST-API für Konten und Community-Beiträge.",
        },
        tags: [
          { name: "Health", description: "Status des API-Prozesses" },
          { name: "Auth", description: "Registrierung, Anmeldung und Sitzungen" },
          { name: "Users", description: "Authentifiziertes Benutzerkonto" },
          { name: "Posts", description: "Beiträge auflisten und verwalten" },
        ],
        components: {
          securitySchemes: {
            cookieAuth: { type: "apiKey", in: "cookie", name: "access_token" },
          },
        },
      },
    })
  : new Elysia({ name: "openapi-disabled" });
