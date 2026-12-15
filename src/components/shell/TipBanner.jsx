import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { X } from "lucide-react";
import { useAuth } from "../../auth/authContext";
import { markTipShown, nextTip } from "../../lib/tips";

// A tip that drops in from the top a few seconds after Home opens, at most once per visit,
// and closes itself after 8 seconds. Turned off from the account page.
export default function TipBanner() {
  const { isGuest, ready } = useAuth();
  const [tip, setTip] = useState(null);

  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => {
      const next = nextTip({ isGuest });
      if (next) {
        markTipShown(next.id);
        setTip(next);
      }
    }, 2500);
    return () => clearTimeout(t);
  }, [ready, isGuest]);

  useEffect(() => {
    if (!tip) return;
    const t = setTimeout(() => setTip(null), 8000);
    return () => clearTimeout(t);
  }, [tip]);

  if (!tip) return null;
  const Icon = tip.icon;
  return (
    <div className="fixed-layer fixed top-0 inset-x-0 z-[950] px-3 pt-[calc(10px+env(safe-area-inset-top))] pointer-events-none">
      <section
        role="status"
        aria-label={tip.kicker}
        className="glass anim-drop pointer-events-auto max-w-lg mx-auto rounded-[22px] shadow-[0_12px_32px_rgba(15,23,42,0.16)] p-3.5 flex gap-3"
      >
        <span className="h-10 w-10 shrink-0 rounded-xl flex items-center justify-center" style={{ background: tip.bg, color: tip.color }}>
          <Icon size={20} aria-hidden="true" />
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{tip.kicker}</p>
          <p className="text-sm font-bold leading-snug">{tip.title}</p>
          {tip.body && <p className="mt-0.5 text-[13px] text-slate-600 leading-snug">{tip.body}</p>}
          <div className="mt-2 flex gap-4 text-[13px] font-semibold">
            <Link to={tip.to} onClick={() => setTip(null)} className="text-blue-700">
              {tip.cta}
            </Link>
            <button type="button" onClick={() => setTip(null)} className="text-slate-500">
              Not now
            </button>
          </div>
        </div>
        <button type="button" onClick={() => setTip(null)} aria-label="Close tip" className="h-8 w-8 -mr-1 -mt-1 flex items-center justify-center text-slate-400">
          <X size={16} aria-hidden="true" />
        </button>
      </section>
    </div>
  );
}
