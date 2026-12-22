// Where a page starts: new pages open at the top, and Back returns to where you were in the list.
// (Without this a page opened from halfway down a list also opened halfway down, with its title
// hidden under the phone's notch.) Pop-ups and changed filters don't move the page.
import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

const places = new Map(); // history entry → scroll position
const RESTORE_MS = 1500; // how long to wait for a list to load again

export default function ScrollManager() {
  const { key, pathname, search } = useLocation();
  // Each reporting step counts as its own page.
  const page = `${pathname}#${new URLSearchParams(search).get("step") || ""}`;
  const type = useNavigationType();
  const last = useRef({ key, page });

  useEffect(() => {
    if ("scrollRestoration" in window.history) window.history.scrollRestoration = "manual";
  }, []);

  useLayoutEffect(() => {
    const before = last.current;
    last.current = { key, page };
    let stop = false;
    if (before.page !== page) {
      const y = type === "POP" ? places.get(key) || 0 : 0;
      window.scrollTo(0, y);
      if (y > 0) {
        // The list may still be loading: keep trying until it's long enough or the person scrolls.
        const until = performance.now() + RESTORE_MS;
        const again = () => {
          if (stop || Math.abs(window.scrollY - y) < 2 || performance.now() > until) return;
          window.scrollTo(0, y);
          requestAnimationFrame(again);
        };
        requestAnimationFrame(again);
      }
    }
    const cancel = () => (stop = true);
    window.addEventListener("touchstart", cancel, { passive: true });
    window.addEventListener("wheel", cancel, { passive: true });
    return () => {
      stop = true;
      window.removeEventListener("touchstart", cancel);
      window.removeEventListener("wheel", cancel);
    };
  }, [key, page, type]);

  // Remember the position as it changes; by the time the next page shows it's too late to ask.
  useEffect(() => {
    const save = () => {
      if (last.current.key === key) places.set(key, window.scrollY);
    };
    window.addEventListener("scroll", save, { passive: true });
    return () => window.removeEventListener("scroll", save);
  }, [key]);
  return null;
}
