"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import type { User } from "@/lib/types";

type AuthState = {
  /** undefined while loading, null when signed out. */
  user: User | null | undefined;
  setUser: (user: User | null) => void;
  reload: () => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

/**
 * Who is signed in, for client components such as the header. It asks the backend
 * (GET /api/auth/me) instead of storing anything in localStorage, because the session
 * lives only in httpOnly cookies (ACC-19). Loading it in the browser keeps the shared
 * layout static, so public pages can still be prerendered (project description §9).
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<User | null | undefined>(undefined);

  const reload = useCallback(async () => {
    try {
      setUser(await api<User>("/auth/me"));
    } catch {
      // Not signed in, session expired, or server unreachable: show the signed-out header.
      setUser(null);
    }
  }, []);

  // Initial load: state is set in the request's callbacks, and ignored if unmounted first.
  useEffect(() => {
    let active = true;
    api<User>("/auth/me").then(
      (signedIn) => active && setUser(signedIn),
      () => active && setUser(null),
    );
    return () => {
      active = false;
    };
  }, []);

  const logout = useCallback(async () => {
    try {
      await api("/auth/logout", { method: "POST" });
    } finally {
      setUser(null);
      router.push("/");
      router.refresh();
    }
  }, [router]);

  const value = useMemo(() => ({ user, setUser, reload, logout }), [user, reload, logout]);
  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth(): AuthState {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside <AuthProvider>.");
  return value;
}
