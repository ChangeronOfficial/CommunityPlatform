import type { Post } from "../../db/schema/posts";

export type PublicPost = Pick<Post, "id" | "text" | "authorId">;
