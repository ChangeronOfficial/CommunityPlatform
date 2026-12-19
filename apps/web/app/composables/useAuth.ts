import type { PublicUser } from "@myapp/api";

export function useAuth() {
  const user = useState<PublicUser | null>("auth-user", () => null);

  function setUser(value: PublicUser | null) {
    user.value = value
  }

  return { user, setUser }
}
