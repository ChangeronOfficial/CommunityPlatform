# Community Platform

Bun workspace mit Nuxt-Web-App und Elysia-REST-API. Die API läuft standardmässig auf Port `3001`; Nuxt läuft auf Port `3000`.

## Entwicklung

1. Abhängigkeiten installieren: `bun install`.
2. `apps/api/.env.example` nach `apps/api/.env` kopieren und `DATABASE_URL` sowie `JWT_SECRET` setzen. `JWT_SECRET` lässt sich mit `openssl rand -hex 32` erzeugen.
3. PostgreSQL starten und die Migrationen ausführen: `bun run --filter @myapp/api db:migrate`.
4. Beide Apps starten: `bun run dev`.

Die API-Dokumentation ist in `development` unter `/api/docs` verfügbar; das OpenAPI-Dokument liegt unter `/api/docs/json`. Mutierende Requests müssen den konfigurierten `ALLOWED_ORIGIN` senden.

## API und Datenbank

- API-Paket: `@myapp/api`; der Eden-Typ wird als `App` aus `src/app.ts` exportiert und kann mit `import type { App } from "@myapp/api"` genutzt werden.
- Health-Check: `GET /api/health`.
- Konten: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `POST /api/auth/refresh`. Das Benutzerprofil ist zusätzlich unter `GET /api/users/me` erreichbar.
- Beiträge: `GET /api/posts`, `GET /api/posts/:id`, `POST /api/posts`, `PUT /api/posts/:id`, `DELETE /api/posts/:id`.
- Access-JWTs sind 15 Minuten gültig. Refresh-Tokens sind zufällige 256-Bit-Werte; in der Datenbank liegt nur ihr SHA-256-Hash. Wiederverwendung eines rotierten Tokens widerruft die Sitzung.
- Passwörter werden mit `Bun.password` und Argon2id gehasht. Auth-Cookies sind HttpOnly, SameSite=Lax und in Produktion Secure.

Drizzle-Skripte: `db:generate`, `db:migrate`, `db:studio`. `bun run test` führt die API-Tests aus; die PostgreSQL-Integrationstests benötigen eine isolierte Testdatenbank mit angewendeten Migrationen, angegeben über `TEST_DATABASE_URL`.

## Pakete

- `apps/api`: Elysia, Drizzle, PostgreSQL, JWT- und OpenAPI-Plugins.
- `apps/web`: Nuxt und Eden Treaty, typisiert direkt mit `App` aus `@myapp/api`.
