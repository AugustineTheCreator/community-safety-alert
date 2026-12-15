import { createContext, useContext } from "react";

// App-wide UI state: the chosen area, and the shared "sign in" and "choose area" panels.
export const AppStateContext = createContext(null);

export function useAppState() {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error("useAppState must be used inside <AppStateProvider>");
  return ctx;
}

// First name for the account pill: display name, else the part of the email before "@".
export function firstName(user) {
  if (!user || user.isAnonymous) return "";
  return user.displayName?.trim().split(/\s+/)[0] || user.email?.split("@")[0] || "You";
}
