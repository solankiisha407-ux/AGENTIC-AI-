"use client";

import { reloadTo } from "@/lib/navigate";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Avatar } from "./characters";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: "admin" | "user";
}

interface AuthState {
  /** False until the server has said who is signed in. */
  ready: boolean;
  /** False when the site has no accounts database: everyone can use it without signing in. */
  enabled: boolean;
  user: AuthUser | null;
  /** Whether an admin email has been configured on the server. */
  adminConfigured: boolean;
  signOut(): Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<Omit<AuthState, "signOut">>({ ready: false, enabled: false, user: null, adminConfigured: false });

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((response) => response.json() as Promise<{ enabled: boolean; user: AuthUser | null; adminConfigured: boolean }>)
      .then((data) => {
        if (!cancelled) setState({ ready: true, enabled: data.enabled, user: data.user, adminConfigured: data.adminConfigured });
      })
      .catch(() => {
        // If the check itself fails, do not lock people out of a site that may have no accounts at all.
        if (!cancelled) setState({ ready: true, enabled: false, user: null, adminConfigured: false });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const signOut = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    // A full page load, so that saved chats switch to the next person's.
    reloadTo("/login");
  }, []);

  const value = useMemo<AuthState>(() => ({ ...state, signOut }), [state, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside <AuthProvider>.");
  return value;
}

/**
 * Keeps signed-out visitors on the sign-in page when accounts are switched on.
 * This only decides what to show; the server checks the session again on every request.
 */
export function AuthGate({ children }: { children: React.ReactNode }) {
  const { ready, enabled, user } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const onLogin = pathname === "/login";
  const mustSignIn = ready && enabled && !user && !onLogin;
  const alreadyIn = ready && onLogin && (!enabled || user !== null);

  useEffect(() => {
    if (mustSignIn) router.replace("/login");
    else if (alreadyIn) router.replace("/");
  }, [mustSignIn, alreadyIn, router]);

  // The page is always rendered, so the framework can prepare it; it is only kept out of
  // sight (and out of reach) until the check has finished and the person is in the right place.
  const waiting = !ready || mustSignIn || alreadyIn;
  return (
    <>
      {waiting ? (
        <div className="grid min-h-screen place-items-center" role="status" aria-label="Loading">
          <Avatar who="newus" pose="portrait" lively className="h-28 w-24" />
        </div>
      ) : null}
      <div hidden={waiting}>{children}</div>
    </>
  );
}
