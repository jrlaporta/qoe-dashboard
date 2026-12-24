import { useCallback, useEffect, useState } from "react";

type User = { id: string; name: string; email: string; role: "admin" | "user" };

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const refresh = useCallback(async () => {
    setLoading(true);
    try { const response = await fetch("/api/auth/me", { credentials: "include" }); if (!response.ok) { setUser(null); return null; } const data = await response.json() as { user: User }; setUser(data.user); return data.user; }
    catch (cause) { setError(cause); setUser(null); return null; } finally { setLoading(false); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  const login = useCallback(async (username: string, password: string) => {
    setError(null);
    const response = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ username, password }) });
    const data = await response.json().catch(() => ({})) as { user?: User; error?: string };
    if (!response.ok || !data.user) { const cause = new Error(data.error || "Não foi possível entrar."); setError(cause); throw cause; }
    setUser(data.user); return data.user;
  }, []);
  const logout = useCallback(async () => { await fetch("/api/auth/logout", { method: "POST", credentials: "include" }); setUser(null); }, []);
  return { user, loading, error, isAuthenticated: Boolean(user), login, logout, refresh };
}
