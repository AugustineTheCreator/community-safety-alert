import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { X } from "lucide-react";
import { useAuth } from "../../auth/authContext";
import { markTipShown, nextTip } from "../../lib/tips";
import NoteSpot from "./NoteSpot";
import { justUpdated } from "../../lib/autoUpdate";
import { tr } from "../../i18n";

// A tip that drops in from the top a few seconds after Home opens, at most once per visit,
// and closes itself after 8 seconds. A bar along the bottom shrinks to show the time left;
// it pauses while the tip is touched or hovered. Turned off from the account page.
// Rendered into <body>, so showing or hiding it never moves the page underneath; on desktop it
// appears in an empty part of the page (NoteSpot.jsx).
const SHOW_MS = 8000;
const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export default function TipBanner() {
  const { isGuest, ready } = useAuth();
  const [tip, setTip] = useState(null);
  const [leaving, setLeaving] = useState(false);
  const [held, setHeld] = useState(false);

  const close = () => {
    if (reducedMotion()) setTip(null);
    else setLeaving(true);
  };

  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => {
      const next = nextTip({ isGuest });
      if (next) {
        markTipShown(next.id);
        setLeaving(false);
        setTip(next);
      }
      // Right after an update, let the "latest version" note finish first.
    }, justUpdated ? 6000 : 2500);
    return () => clearTimeout(t);
  }, [ready, isGuest]);

  // Reduced motion: no countdown animation, so a plain timer closes it.
  useEffect(() => {
    if (!tip || !reducedMotion() || held) return;
    const t = setTimeout(() => setTip(null), SHOW_MS);
    return () => clearTimeout(t);
  }, [tip, held]);

  if (!tip) return null;
  const Icon = tip.icon;
  return (
    <NoteSpot height={132}>
      <section
        role="status"
        aria-label={tr(tip.kicker)}
        onAnimationEnd={(e) => ["csa-lift", "csa-note-out"].includes(e.animationName) && setTip(null)}
        onPointerEnter={() => setHeld(true)}
        onPointerLeave={() => setHeld(false)}
        onFocus={() => setHeld(true)}
        onBlur={() => setHeld(false)}
        className={`glass ${leaving ? "anim-lift" : "anim-drop"} note-corner pointer-events-auto relative overflow-hidden w-full max-w-lg rounded-[22px] shadow-[0_12px_32px_rgba(15,23,42,0.16)] p-3.5 pb-4 flex gap-3`}
      >
        <span className="h-10 w-10 shrink-0 rounded-xl flex items-center justify-center" style={{ background: tip.bg, color: tip.color }}>
          <Icon size={20} aria-hidden="true" />
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{tr(tip.kicker)}</p>
          <p className="text-sm font-bold leading-snug">{tr(tip.title)}</p>
          {tip.body && <p className="mt-0.5 text-[13px] text-slate-600 leading-snug">{tr(tip.body)}</p>}
          <div className="mt-2 flex gap-4 text-[13px] font-semibold">
            <Link to={tip.to} onClick={() => close()} className="text-blue-700">
              {tr(tip.cta)}
            </Link>
            <button type="button" onClick={() => close()} className="text-slate-500">
              {tr("Not now")}
            </button>
          </div>
        </div>
        <button type="button" onClick={() => close()} aria-label={tr("Close tip")} className="h-8 w-8 -mr-1 -mt-1 flex items-center justify-center text-slate-400">
          <X size={16} aria-hidden="true" />
        </button>
        {/* Time left: shrinks over 8 seconds, then the tip closes. */}
        <span aria-hidden="true" className="absolute left-0 right-0 bottom-0 h-[3px] bg-slate-200/70">
          <span
            className="tip-countdown block h-full bg-blue-600 origin-left"
            style={{ animationDuration: `${SHOW_MS}ms`, animationPlayState: held || leaving ? "paused" : "running" }}
            onAnimationEnd={(e) => {
              e.stopPropagation();
              close();
            }}
          />
        </span>
      </section>
    </NoteSpot>
  );
}
