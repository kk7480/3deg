// Access-code session state for the web app (see api-server/src/lib/session.ts).
import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

type AuthState = { status: "loading" | "in" | "out"; workspace: string; configured: boolean };
type AuthApi = AuthState & {
  login: (code: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
};

const Ctx = createContext<AuthApi | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: "loading", workspace: "Seismo", configured: true });

  const refresh = useCallback(async () => {
    try {
      const r = await fetch("/api/auth/me", { credentials: "include" });
      const d = (await r.json()) as { authenticated: boolean; workspace: string; configured: boolean };
      setState({ status: d.authenticated ? "in" : "out", workspace: d.workspace, configured: d.configured });
    } catch {
      setState((s) => ({ ...s, status: "out" }));
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);
  // Any API call answered with 401 (code changed, cookie expired) sends the app back to the code screen.
  useEffect(() => {
    const onUnauthorized = () => setState((s) => ({ ...s, status: "out" }));
    window.addEventListener("seismo:unauthorized", onUnauthorized);
    return () => window.removeEventListener("seismo:unauthorized", onUnauthorized);
  }, []);

  const login = useCallback(async (code: string) => {
    const r = await fetch("/api/auth/login", {
      method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }),
    });
    if (!r.ok) {
      const d = (await r.json().catch(() => ({}))) as { error?: string };
      throw new Error(d.error || "Couldn’t sign in");
    }
    await refresh();
  }, [refresh]);

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST", credentials: "include" }).catch(() => undefined);
    setState((s) => ({ ...s, status: "out" }));
  }, []);

  return <Ctx.Provider value={{ ...state, login, logout, refresh }}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthApi {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth must be used inside <AuthProvider>");
  return v;
}
