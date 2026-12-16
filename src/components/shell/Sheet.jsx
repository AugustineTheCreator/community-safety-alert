import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { useBackToClose } from "../../lib/useBackToClose";

// Bottom panel that slides up over a dimmed page. Closes on the backdrop, Escape, ✕ or the
// phone's back gesture.
export default function Sheet({ title, onClose, children, labelledBy }) {
  const panel = useRef(null);
  useBackToClose(onClose);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[1000] flex items-end justify-center" role="presentation">
      <div className="absolute inset-0 bg-slate-900/45 anim-fade" onClick={onClose} />
      <section
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={labelledBy ? undefined : title}
        aria-labelledby={labelledBy}
        className="relative w-full max-w-lg max-h-[92vh] overflow-y-auto bg-white rounded-t-[28px] px-5 pt-2.5 pb-[calc(24px+env(safe-area-inset-bottom))] anim-rise outline-none"
      >
        <span aria-hidden="true" className="block w-10 h-[5px] rounded-full bg-slate-300 mx-auto mb-3" />
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-3 top-3 h-9 w-9 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100"
        >
          <X size={20} aria-hidden="true" />
        </button>
        {children}
      </section>
    </div>
  );
}
