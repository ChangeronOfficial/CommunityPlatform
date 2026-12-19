ALTER TABLE "users" ADD COLUMN "uuid_id" uuid DEFAULT gen_random_uuid();
--> statement-breakpoint
UPDATE "users" SET "uuid_id" = gen_random_uuid() WHERE "uuid_id" IS NULL;
--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "uuid_id" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "created_at" timestamptz NOT NULL DEFAULT now();
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "updated_at" timestamptz NOT NULL DEFAULT now();
--> statement-breakpoint
ALTER TABLE "posts" DROP CONSTRAINT "posts_author_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "posts" DROP CONSTRAINT "posts_author_request_key";
--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN "author_uuid" uuid;
--> statement-breakpoint
UPDATE "posts" AS p SET "author_uuid" = u."uuid_id"
FROM "users" AS u WHERE p."author_id" = u."id";
--> statement-breakpoint
ALTER TABLE "posts" DROP COLUMN "author_id";
--> statement-breakpoint
ALTER TABLE "posts" RENAME COLUMN "author_uuid" TO "author_id";
--> statement-breakpoint
ALTER TABLE "users" DROP CONSTRAINT "users_pkey";
--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "id";
--> statement-breakpoint
ALTER TABLE "users" RENAME COLUMN "uuid_id" TO "id";
--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_pkey" PRIMARY KEY ("id");
--> statement-breakpoint
ALTER TABLE "posts" ADD CONSTRAINT "posts_author_id_users_id_fk"
  FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION;
--> statement-breakpoint
ALTER TABLE "posts" ADD CONSTRAINT "posts_author_request_key" UNIQUE ("author_id", "request_key");
--> statement-breakpoint
CREATE INDEX "posts_author_id_idx" ON "posts" ("author_id");
--> statement-breakpoint
CREATE TABLE "sessions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "expires_at" timestamptz NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "revoked_at" timestamptz
);
--> statement-breakpoint
CREATE INDEX "sessions_user_id_idx" ON "sessions" ("user_id");
--> statement-breakpoint
CREATE TABLE "refresh_tokens" (
  "token_hash" text PRIMARY KEY NOT NULL,
  "session_id" uuid NOT NULL REFERENCES "sessions"("id") ON DELETE CASCADE,
  "expires_at" timestamptz NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "used_at" timestamptz
);
--> statement-breakpoint
CREATE INDEX "refresh_tokens_session_id_idx" ON "refresh_tokens" ("session_id");
--> statement-breakpoint
CREATE TABLE "auth_rate_limits" (
  "key" text PRIMARY KEY NOT NULL,
  "count" integer NOT NULL,
  "window_started_at" timestamptz NOT NULL
);
