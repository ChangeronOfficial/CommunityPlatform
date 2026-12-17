import { db } from ".";
import { postsTable, type Post } from "./schema";
import { asc, eq } from "drizzle-orm";

export async function getPosts(): Promise<Post[]> {
    return db.select().from(postsTable).orderBy(asc(postsTable.id)).execute();
}

export async function getPost(id: number): Promise<Post | undefined> {
    const [post] = await db
        .select()
        .from(postsTable)
        .where(eq(postsTable.id, id))
        .limit(1)
        .execute();

    return post;
}

export async function deletePost(id: number): Promise<Post | undefined> {
    const [post] = await db
        .delete(postsTable)
        .where(eq(postsTable.id, id))
        .returning();

    return post;
}

export async function addPost(text: string): Promise<Post> {
    const [post] = await db.insert(postsTable).values({ text }).returning();
    if (!post) {
        throw new Error("Post konnte nicht erstellt werden");
    }
    return post;
}

export async function updatePost(id: number, text: string): Promise<Post | undefined> {
    const [post] = await db
        .update(postsTable)
        .set({ text })
        .where(eq(postsTable.id, id))
        .returning();

    return post;
}
