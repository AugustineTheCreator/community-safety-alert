// Makes the phone's back gesture (or the browser Back button) close a sheet or pop-up
// instead of leaving the page. While the pop-up is open it adds one entry to the browser
// history; Back removes that entry and closes the pop-up. Closing it any other way
// (✕, backdrop, Escape, Save) removes the entry too, so history stays clean.
import { useEffect, useRef } from "react";

export function useBackToClose(onClose, enabled = true) {
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!enabled) return;
    const id = Math.random().toString(36).slice(2);
    window.history.pushState({ ...(window.history.state || {}), csaPopup: id }, "");
    let popped = false;
    const onPop = () => {
      // A pop-up opened on top of this one went back to *our* entry: that isn't for us.
      if (window.history.state?.csaPopup === id) return;
      popped = true;
      closeRef.current?.();
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      if (popped) return;
      // Closed some other way: drop our history entry, unless the app has already moved on
      // (e.g. a link inside the pop-up opened another page). Deferred so a quick
      // close-and-reopen doesn't remove the new pop-up's entry.
      setTimeout(() => {
        if (window.history.state?.csaPopup === id) window.history.back();
      }, 0);
    };
  }, [enabled]);
}
