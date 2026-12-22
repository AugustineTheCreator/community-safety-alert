// The strip behind the phone's clock and notch. Pages scroll under it, so nothing shows through
// next to the notch. On the map pages the map fills the strip instead (on a report, until the map
// has scrolled away). It has no height on phones without a notch, or on computers.
import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";

export default function StatusStrip({ dark = false }) {
  const { pathname } = useLocation();
  const map = /^\/nearby\/?$/.test(pathname) || /^\/report\//.test(pathname);
  const [past, setPast] = useState(false);
  useEffect(() => {
    if (!map) return;
    const on = () => setPast(window.scrollY > 110);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [map, pathname]);
  if (map && !past && !dark) return null;
  return <div aria-hidden="true" data-status-strip="" className={`fixed top-0 inset-x-0 z-[890] h-[env(safe-area-inset-top)] pointer-events-none lg:hidden ${dark ? "bg-slate-800" : "bg-canvas"}`} />;
}
