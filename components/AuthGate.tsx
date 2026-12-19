"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { AuthProvider, useAuth } from "@/lib/firebase/auth";
import { signInMessage, signInWithGoogle } from "@/lib/firebase/auth-actions";

/**
 * Gates a page on Firebase auth. Loading → spinner; signed out → inline
 * sign-in prompt (no separate /login route needed for a single-user app);
 * signed in → children.
 */
export default function AuthGate({ children, fallback }: { children: ReactNode; fallback?: ReactNode }) {
  return <AuthProvider><SignedInGate fallback={fallback}>{children}</SignedInGate></AuthProvider>;
}

function SignedInGate({ children, fallback }: { children: ReactNode; fallback?: ReactNode }) {
  const { user, loading, signInError } = useAuth();

  if (loading) {
    if (fallback) return fallback;
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: "#0B0F14" }}>
        <div role="status" aria-label="Loading home gym" className="w-8 h-8 rounded-full border-2 border-gray-700 border-t-teal-300 animate-spin" />
      </div>
    );
  }

  if (!user) return <Login redirectError={signInError} />;

  return <>{children}</>;
}

function Login({ redirectError }: { redirectError?: string }) {
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    // A same-tab redirect may return via the browser's back/forward cache.
    function restore(event: PageTransitionEvent) {
      if (event.persisted) {
        busy.current = false;
        setPending(false);
      }
    }
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);

  async function start(sameTab: boolean) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setMessage("");
    try {
      await signInWithGoogle(sameTab);
    } catch (reason) {
      setMessage(signInMessage(reason));
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  const feedback = message ?? redirectError;
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#0b1015] px-5 text-[#edf5fa]">
      <section className="w-full max-w-sm rounded-3xl border border-[#263942] bg-[#10191f] p-7 text-center">
        <h1 className="text-3xl font-bold tracking-tight">Workouts</h1>
        <p className="mt-2 mb-6 text-sm text-[#adc1ca]">Sign in to open your home gym.</p>
        <button type="button" disabled={pending} aria-busy={pending}
          onClick={() => void start(false)}
          className="min-h-12 w-full cursor-pointer rounded-xl bg-[#78e6dc] px-4 py-3 font-semibold text-[#082321] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white disabled:cursor-wait disabled:opacity-75">
          {pending ? "Signing in…" : "Sign in with Google"}
        </button>
        <div role="status" className="mt-3 text-sm text-[#fca5a5]">{feedback}</div>
        <button type="button" disabled={pending} onClick={() => void start(true)}
          className="min-h-11 cursor-pointer text-sm font-medium text-[#a9ede6] underline underline-offset-4 disabled:opacity-50">
          Sign in without a popup
        </button>
      </section>
    </main>
  );
}
