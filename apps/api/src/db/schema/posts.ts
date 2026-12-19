import { index, integer, pgTable, text, unique, uuid } from "drizzle-orm/pg-core";
import { users } from "./users";

export const posts = pgTable("posts", {
  id: integer("id").generatedAlwaysAsIdentity().primaryKey(),
  text: text("text").notNull(),
  // Legacy posts without an owner remain visible after the UUID migration.
  authorId: uuid("author_id").references(() => users.id, { onDelete: "set null" }),
  requestKey: text("request_key"),
}, (table) => [
  unique("posts_author_request_key").on(table.authorId, table.requestKey),
  index("posts_author_id_idx").on(table.authorId),
]);

export type Post = typeof posts.$inferSelect;
