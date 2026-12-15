import { useEffect, useState } from "react";
import { loadProfile } from "./reputation";

// The saved badge for a reporter: "top", "trusted" or null.
export function useReporterBadge(uid, enabled = true) {
  const [state, setState] = useState({ uid: null, badge: null });
  useEffect(() => {
    if (!uid || !enabled) return;
    let cancelled = false;
    loadProfile(uid).then((p) => !cancelled && setState({ uid, badge: p?.badge && p.badge !== "none" ? p.badge : null }));
    return () => {
      cancelled = true;
    };
  }, [uid, enabled]);
  return enabled && state.uid === uid ? state.badge : null;
}
