"use client";

import { type ReactNode } from "react";
import { AuthProvider, useAuth } from "@/lib/firebase/auth";
import { signInWithGoogle } from "@/lib/firebase/auth-actions";

/**
 * Gates a page on Firebase auth. Loading → spinner; signed out → inline
 * sign-in prompt (no separate /login route needed for a single-user app);
 * signed in → children.
 */
export default function AuthGate({ children, fallback }: { children: ReactNode; fallback?: ReactNode }) {
  return <AuthProvider><SignedInGate fallback={fallback}>{children}</SignedInGate></AuthProvider>;
}

function SignedInGate({ children, fallback }: { children: ReactNode; fallback?: ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) {
    if (fallback) return fallback;
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: "#0B0F14" }}>
        <div role="status" aria-label="Loading home gym" className="w-8 h-8 rounded-full border-2 border-gray-700 border-t-teal-300 animate-spin" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-6" style={{ background: "#0B0F14" }}>
        <div className="text-2xl font-bold text-gray-100">Home gym</div>
        <button
          onClick={() => void signInWithGoogle()}
          className="suite-ui-button suite-ui-button--primary px-5 py-3"
        >
          Sign in with Google
        </button>
      </div>
    );
  }

  return <>{children}</>;
}
