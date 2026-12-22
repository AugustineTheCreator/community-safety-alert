// A tapped notification asks this open copy of the app to show its page (public/push-sw.js).
// Moving inside the app is quicker than reloading, and keeps a report being written.
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";

export function useOpenFromPush() {
  const navigate = useNavigate();
  useEffect(() => {
    const sw = navigator.serviceWorker;
    if (!sw) return;
    const base = import.meta.env.BASE_URL;
    const on = (e) => {
      if (e.data?.type !== "csa.open") return;
      const url = new URL(e.data.url, window.location.href);
      if (url.origin !== window.location.origin || !url.pathname.startsWith(base)) return;
      e.ports?.[0]?.postMessage("ok");
      navigate(`/${url.pathname.slice(base.length)}${url.search}`);
    };
    sw.addEventListener("message", on);
    sw.startMessages?.();
    return () => sw.removeEventListener("message", on);
  }, [navigate]);
}
