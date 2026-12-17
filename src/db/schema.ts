import { integer, pgTable, text, unique } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: integer("id").generatedAlwaysAsIdentity().primaryKey(),
  username: text("username").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
});

export const postsTable = pgTable("posts", {
  id: integer("id").generatedAlwaysAsIdentity().primaryKey(),
  text: text("text").notNull(),
  // Existing posts from block 6 have no known author.
  authorId: integer("author_id").references(() => users.id),
  requestKey: text("request_key"),
}, (table) => [unique("posts_author_request_key").on(table.authorId, table.requestKey)]);
