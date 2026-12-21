// True on wide screens (1024 px and up), where the app uses the desktop layout: a sidebar
// instead of the bottom tab bar, and pages that spread into columns.
import { useEffect, useState } from "react";

const QUERY = "(min-width: 1024px)";
const matches = () => (typeof window !== "undefined" && window.matchMedia ? window.matchMedia(QUERY).matches : false);

export function useIsDesktop() {
  const [desktop, setDesktop] = useState(matches);
  useEffect(() => {
    const mq = window.matchMedia?.(QUERY);
    if (!mq) return;
    const on = () => setDesktop(mq.matches);
    on();
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  return desktop;
}
