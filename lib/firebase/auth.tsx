"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { getRedirectResult, onAuthStateChanged, type User } from "firebase/auth";
import { signInMessage } from "./auth-actions";
import { auth } from "./client";
import { error as logError, log, warn } from "@/lib/log";

type AuthState = {
  user: User | null;
  loading: boolean;
  signInError?: string;
};

const Ctx = createContext<AuthState>({ user: null, loading: true });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ user: null, loading: true });

  useEffect(() => {
    log("auth", "AuthProvider mounted — subscribing to Firebase auth state");
    const stuckTimer = setTimeout(() => {
      warn("auth", "no auth-state event after 8000ms — Firebase Auth may be stuck");
    }, 8000);

    let cancelled = false;
    const client = auth();
    void getRedirectResult(client).catch(reason => {
      if (!cancelled) setState(prev => ({ ...prev, signInError: signInMessage(reason) }));
    });
    const unsub = onAuthStateChanged(
      client,
      (user) => {
        clearTimeout(stuckTimer);
        log("auth", user ? "signed in" : "signed out", {
          uid: user?.uid,
          email: user?.email,
        });
        if (!cancelled) setState(prev => ({ user, loading: false, signInError: user ? undefined : prev.signInError }));
      },
      (e) => {
        clearTimeout(stuckTimer);
        logError("auth", "auth-state subscription failed", e);
        if (!cancelled) setState({ user: null, loading: false, signInError: signInMessage(e) });
      },
    );
    return () => {
      cancelled = true;
      clearTimeout(stuckTimer);
      unsub();
    };
  }, []);

  return <Ctx.Provider value={state}>{children}</Ctx.Provider>;
}

export function useAuth() {
  return useContext(Ctx);
}
