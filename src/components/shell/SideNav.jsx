// Desktop sidebar (1024 px and up): replaces the bottom tab bar. The app's name, the main
// sections, your area and account, and the report buttons always in view.
import { Bell, ChevronDown, House, LayoutList, MapPin, Phone, Plus, Route as RoadIcon, Shield, ShieldCheck, UserRound, Zap, UserRoundSearch, UsersRound } from "lucide-react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../../auth/authContext";
import { firstName, useAppState } from "../../state/appState";
import { useUnreadAlerts } from "../../lib/useAlerts";
import { Avatar } from "./TopPills";
import { isLagos } from "../../lib/area";
import { tr } from "../../i18n";
import { useSeason } from "../../lib/seasonSettings";
import { SeasonMini } from "./SeasonArt";

const LINKS = [
  { to: "/", label: "Home", icon: House, end: true },
  { to: "/nearby", label: "Nearby", icon: MapPin },
  { to: "/reports", label: "All reports", icon: LayoutList },
  { to: "/alerts", label: "Alerts", icon: Bell, badge: true },
  { to: "/safety", label: "Safety", icon: Shield },
  { to: "/roads", label: "Roads", icon: RoadIcon },
  { to: "/missing", label: "Missing persons", icon: UserRoundSearch },
  { to: "/groups", label: "Groups", icon: UsersRound },
];

const linkClass = ({ isActive }) =>
  `relative flex items-center gap-3 h-11 px-3 rounded-xl text-[15px] ${isActive ? "bg-blue-50 text-blue-700 font-semibold" : "text-slate-700 font-medium hover:bg-slate-100"}`;

export default function SideNav() {
  const { user, isGuest, isStaff } = useAuth();
  const { area, openAreaPicker, openSignIn } = useAppState();
  const navigate = useNavigate();
  const unread = useUnreadAlerts();
  const { season } = useSeason();
  const report = () => (isGuest ? openSignIn("report", "/new") : navigate("/new"));

  return (
    <aside aria-label={tr("Main")} className="hidden lg:flex fixed inset-y-0 left-0 z-[900] w-[264px] flex-col bg-white border-r border-slate-200 px-4 py-5 [@media(max-height:900px)]:py-3 overflow-y-auto">
      <Link to="/" className="flex items-center gap-2.5 px-2">
        <span className="relative h-10 w-10 rounded-xl bg-blue-600 text-white flex items-center justify-center">
          <Shield size={22} fill="currentColor" aria-hidden="true" />
          {season && (
            <SeasonMini look={season.id} size={24} className="absolute -right-1.5 -top-2.5 ring-2 ring-white" />
          )}
        </span>
        <span className="leading-tight">
          <span className="block text-xs text-slate-500">Community</span>
          <span className="block text-[17px] font-bold">Safety Alert</span>
        </span>
      </Link>

      <button
        type="button"
        onClick={report}
        className="mt-6 [@media(max-height:900px)]:mt-3 h-12 shrink-0 rounded-xl bg-red-600 text-white font-semibold flex items-center justify-center gap-2 shadow-[0_8px_20px_rgba(220,38,38,0.25)] hover:bg-red-700"
      >
        <Plus size={20} strokeWidth={2.5} aria-hidden="true" />
        {tr("Report an incident")}
      </button>

      <nav className="mt-5 space-y-1 [@media(max-height:900px)]:mt-3 [@media(max-height:900px)]:space-y-0 [@media(min-height:801px)_and_(max-height:900px)]:[&>a]:h-10 [@media(max-height:800px)]:[&>a]:h-9">
        {LINKS.map(({ to, label, icon: Icon, end, badge }) => (
          <NavLink key={to} to={to} end={end} className={linkClass}>
            <Icon size={20} className={badge && unread > 0 ? "ring-now" : ""} aria-hidden="true" />
            <span className="flex-1">{tr(label)}</span>
            {badge && unread > 0 && (
              <span className="min-w-[22px] h-[22px] px-1.5 rounded-full bg-red-600 text-white text-xs font-bold flex items-center justify-center" aria-label={tr("{0} new", unread)}>
                {unread > 9 ? "9+" : unread}
              </span>
            )}
          </NavLink>
        ))}
        {isStaff && (
          <NavLink to="/admin" className={linkClass}>
            <ShieldCheck size={20} aria-hidden="true" />
            <span className="flex-1">{tr("Admin")}</span>
          </NavLink>
        )}
      </nav>

      <div className="mt-6 [@media(max-height:900px)]:mt-3">
        <p className="px-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{tr("Your area")}</p>
        <button
          type="button"
          onClick={openAreaPicker}
          className="mt-1.5 w-full flex items-center gap-2 h-11 px-3 rounded-xl border border-slate-200 text-sm font-medium hover:bg-slate-50"
          aria-label={area ? tr("Your area: {0}. Change", tr(area.label)) : tr("Choose your area")}
        >
          <MapPin size={17} className="text-blue-600 shrink-0" aria-hidden="true" />
          <span className="flex-1 truncate text-left">{area ? tr(area.label) : tr("Choose your area")}</span>
          <ChevronDown size={15} className="text-slate-500 shrink-0" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-auto pt-5 space-y-3 [@media(max-height:900px)]:pt-3 [@media(max-height:900px)]:space-y-2">
        <div className="rounded-2xl bg-red-50 border border-red-100 p-3">
          <p className="text-[13px] font-semibold text-red-800">{tr("In danger right now?")}</p>
          <div className="mt-2 grid gap-1.5">
            <a href="tel:112" className="h-9 rounded-lg bg-red-600 text-white text-[13px] font-semibold flex items-center justify-center gap-1.5 hover:bg-red-700">
              <Phone size={14} aria-hidden="true" />
              {tr("Call 112")}
            </a>
            <Link to="/quick" className="h-9 rounded-lg bg-white border border-red-200 text-red-700 text-[13px] font-semibold flex items-center justify-center gap-1.5 hover:bg-red-100">
              <Zap size={14} aria-hidden="true" />
              {tr("Quick report")}
            </Link>
          </div>
          {(!area || isLagos(area)) && (
            <p className="mt-2 text-xs text-red-900">
              {tr(
                "Lagos emergency line: {0}",
                <a href="tel:767" className="font-semibold text-red-700">
                  767
                </a>,
              )}
            </p>
          )}
        </div>
        {!user || isGuest ? (
          <button type="button" onClick={() => openSignIn("account")} className="w-full h-11 rounded-xl bg-blue-600 text-white text-sm font-semibold flex items-center justify-center gap-2 hover:bg-blue-700">
            <UserRound size={17} aria-hidden="true" />
            {tr("Sign in / Sign up")}
          </button>
        ) : (
          <NavLink to="/account" className={({ isActive }) => `flex items-center gap-2.5 h-12 px-2 rounded-xl ${isActive ? "bg-blue-50" : "hover:bg-slate-100"}`}>
            <Avatar user={user} size={34} />
            <span className="min-w-0 leading-tight">
              <span className="block text-sm font-semibold truncate">{firstName(user)}</span>
              <span className="block text-xs text-slate-500">{tr("Your account")}</span>
            </span>
          </NavLink>
        )}
      </div>
    </aside>
  );
}
