import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useBackToClose } from "../../lib/useBackToClose";
import { tr } from "../../i18n";

const CLOSE_MS = 220;
// The page colour (#F4F6FA) seen through the dimmed backdrop, so the phone's status bar
// darkens together with the page.
const DIMMED_THEME = "#8D929C";

// Bottom panel that slides up over a dimmed page; on desktop, a window in the middle of the page
// area (beside the sidebar), lined up with what opened it. Closes on the backdrop, Escape, ✕ or the
// phone's back gesture, sliding back down. Rendered into <body>, so the dimmed backdrop
// always covers the whole screen, whatever page opens it.
export default function Sheet({ title, onClose, children, labelledBy }) {
  const panel = useRef(null);
  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);

  const close = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      onClose();
      return;
    }
    setClosing(true);
    setTimeout(onClose, CLOSE_MS);
  }, [onClose]);

  useBackToClose(close);

  useEffect(() => {
    const onKey = (e) => {
      // With one sheet open over another, only the top one closes.
      if (e.key === "Escape" && [...document.querySelectorAll('[role="dialog"]')].pop() === panel.current) close();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [close]);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const meta = document.querySelector('meta[name="theme-color"]');
    const prevTheme = meta?.getAttribute("content");
    meta?.setAttribute("content", DIMMED_THEME);
    panel.current?.focus();
    return () => {
      document.body.style.overflow = prev;
      if (meta && prevTheme) meta.setAttribute("content", prevTheme);
    };
  }, []);

  return createPortal(
    <div className="fixed inset-0 z-[1000] flex items-end justify-center lg:items-center lg:p-6 lg:pl-[288px]" role="presentation">
      <div className={`absolute inset-0 bg-slate-900/45 ${closing ? "anim-fade-out" : "anim-fade"}`} onClick={close} />
      <section
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={labelledBy ? undefined : title}
        aria-labelledby={labelledBy}
        className={`relative w-full max-w-lg sheet-max overflow-y-auto overscroll-contain bg-white rounded-t-[28px] px-5 pt-2.5 pb-[calc(24px+env(safe-area-inset-bottom))] outline-none lg:max-w-xl lg:max-h-[86vh] lg:rounded-[24px] lg:p-6 lg:shadow-2xl ${
          closing ? "anim-sink sheet-out" : "anim-rise sheet-in"
        }`}
      >
        <span aria-hidden="true" className="block w-10 h-[5px] rounded-full bg-slate-300 mx-auto mb-3 lg:hidden" />
        <button type="button" onClick={close} aria-label={tr("Close")} className="absolute right-3 top-3 h-9 w-9 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100">
          <X size={20} aria-hidden="true" />
        </button>
        {children}
      </section>
    </div>,
    document.body,
  );
}
