import type { User } from "../../db/schema/users";

export type PublicUser = Pick<User, "id" | "username">;
