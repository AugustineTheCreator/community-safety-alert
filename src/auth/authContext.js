import { createContext, useContext } from "react";
import { tr } from "../i18n";

export const AuthContext = createContext(null);

// Access the signed-in user, admin flag and sign-in actions from any component.
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

// Human-readable messages for common Firebase Auth error codes.
export function authErrorMessage(err) {
  const code = err?.code || "";
  const map = {
    "auth/invalid-email": "That email address doesn't look right.",
    "auth/missing-password": "Please enter your password.",
    "auth/weak-password": "Use a password with at least 6 characters.",
    "auth/email-already-in-use": "An account with this email already exists. Sign in instead.",
    "auth/credential-already-in-use": "An account with this email already exists. Sign in instead.",
    "auth/invalid-credential": "Email or password is incorrect.",
    "auth/wrong-password": "Email or password is incorrect.",
    "auth/user-not-found": "Email or password is incorrect.",
    "auth/too-many-requests": "Too many attempts. Please wait a few minutes and try again.",
    "auth/popup-closed-by-user": "The sign-in window was closed before finishing.",
    "auth/popup-blocked": "Your browser blocked the sign-in window. Allow pop-ups for this site and try again.",
    "auth/network-request-failed": "Network error. Check your connection and try again.",
    "auth/operation-not-allowed": "This sign-in method isn't enabled yet.",
    "auth/admin-restricted-operation": "Guest access isn't enabled yet.",
    "auth/unauthorized-domain": "This website isn't authorized for sign-in yet.",
  };
  return tr(map[code] || "Something went wrong. Please try again.");
}
