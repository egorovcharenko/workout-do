import {
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  signOut as fbSignOut,
} from "firebase/auth";
import { auth } from "./client";
import { error, log, warn } from "@/lib/log";

/** Popup failures that mean "the browser wouldn't let the popup run". */
const REDIRECT_FALLBACK_CODES = new Set([
  "auth/popup-blocked",
  "auth/operation-not-supported-in-this-environment",
]);

export function signInMessage(reason: unknown) {
  switch ((reason as { code?: string })?.code) {
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
      return "Sign-in was canceled. Try again or continue in this tab.";
    case "auth/network-request-failed":
      return "Couldn’t reach Google. Check your connection and try again.";
    case "auth/web-storage-unsupported":
      return "Allow site storage in your browser, then try again.";
    case "auth/unauthorized-domain":
      return "Google sign-in isn’t enabled for this domain.";
    default:
      return "Sign-in didn’t finish. Please try again.";
  }
}

export async function signInWithGoogle(sameTab = false) {
  const provider = new GoogleAuthProvider();
  const client = auth();
  if (sameTab) return signInWithRedirect(client, provider);
  try {
    await signInWithPopup(client, provider);
  } catch (e: unknown) {
    const code = (e as { code?: string })?.code;
    if (!REDIRECT_FALLBACK_CODES.has(code || "")) throw e;
    warn("auth", "Popup unavailable, continuing in this tab", code);
    await signInWithRedirect(client, provider);
  }
}

export async function signOut() {
  log("auth", "signOut: starting…");
  try {
    await fbSignOut(auth());
    log("auth", "signOut: complete");
  } catch (e) {
    error("auth", "signOut: failed", e);
    throw e;
  }
}
