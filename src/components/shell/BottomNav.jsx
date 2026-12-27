import { Bell, House, MapPin, Plus, Shield } from "lucide-react";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../../auth/authContext";
import { useAppState } from "../../state/appState";
import { useUnreadAlerts } from "../../lib/useAlerts";
import { useScrollCompact } from "../../lib/useScrollCompact";
import { useTyping } from "../../lib/useTyping";
import { tr } from "../../i18n";

const TABS = [
  { to: "/", label: "Home", icon: House, end: true },
  { to: "/nearby", label: "Nearby", icon: MapPin },
  { to: "/alerts", label: "Alerts", icon: Bell, badge: true },
  { to: "/safety", label: "Safety", icon: Shield },
];

// Floating frosted capsule with the red report button attached on the right.
// It shrinks to 85% while the page scrolls down and grows back when scrolling up.
export default function BottomNav() {
  const { isGuest } = useAuth();
  const { openSignIn } = useAppState();
  const navigate = useNavigate();
  const unread = useUnreadAlerts();
  const compact = useScrollCompact(); // shrinks a little while scrolling down

  const typing = useTyping();

  const report = () => (isGuest ? openSignIn("report", "/new") : navigate("/new"));

  if (typing) return null;
  return (
    <nav aria-label={tr("Main")} className="fixed-layer fixed left-0 right-0 bottom-safe z-[900] px-4 pointer-events-none lg:hidden">
      <div data-compact={compact ? "true" : "false"} className={`nav-capsule max-w-lg mx-auto flex items-center gap-2.5 pointer-events-auto ${compact ? "is-compact" : ""}`}>
        <div className="glass glass-fixed flex-1 min-w-0 h-16 rounded-full shadow-[0_10px_30px_rgba(15,23,42,0.12)] flex items-center justify-around px-1.5">
          {TABS.map(({ to, label, icon: Icon, end, badge }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) => `relative flex flex-col items-center gap-0.5 min-w-[48px] min-[360px]:min-w-[56px] text-[11px] ${isActive ? "font-semibold text-blue-700" : "font-medium text-slate-600"}`}
            >
              {({ isActive }) => (
                <>
                  <span className={`flex rounded-full py-1 ${isActive ? "bg-blue-100 px-4" : ""}`}>
                    <Icon size={22} strokeWidth={2} className={badge && unread > 0 ? "ring-now" : ""} aria-hidden="true" />
                  </span>
                  {tr(label)}
                  {badge && unread > 0 && (
                    <span
                      className="absolute -top-0.5 right-2.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[11px] font-bold flex items-center justify-center"
                      aria-label={tr("{0} new", unread)}
                    >
                      {unread > 9 ? "9+" : unread}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          ))}
        </div>
        <button
          type="button"
          onClick={report}
          aria-label={tr("Report an incident")}
          className="halo h-16 w-16 shrink-0 rounded-full bg-red-600 text-white flex items-center justify-center shadow-[0_10px_24px_rgba(220,38,38,0.35)] hover:bg-red-700 active:scale-95 transition"
        >
          <Plus size={28} strokeWidth={2.5} aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}
