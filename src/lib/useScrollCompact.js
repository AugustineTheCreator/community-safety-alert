import { useEffect, useState } from "react";

// true while the person is scrolling down the page, false when they scroll back up
// (or are near the top). Small jitters are ignored so the tab bar doesn't flicker.
export function useScrollCompact({ threshold = 8, topZone = 48 } = {}) {
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    let lastY = window.scrollY;
    let ticking = false;
    const update = () => {
      ticking = false;
      // iPhones bounce past both ends of the page; that isn't scrolling.
      const end = document.documentElement.scrollHeight - window.innerHeight;
      const y = Math.max(0, Math.min(window.scrollY, end));
      const delta = y - lastY;
      if (y <= topZone) setCompact(false);
      else if (delta > threshold) setCompact(true);
      else if (delta < -threshold) setCompact(false);
      else return; // too small a move: keep the last position as the reference
      lastY = y;
    };
    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [threshold, topZone]);
  return compact;
}
