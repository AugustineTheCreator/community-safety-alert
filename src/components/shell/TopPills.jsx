import { ChevronDown, MapPin, Search } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../../auth/authContext";
import { firstName, useAppState } from "../../state/appState";
import { tr } from "../../i18n";

export function Avatar({ user, size = 32 }) {
  const name = firstName(user);
  const style = { width: size, height: size, fontSize: size * 0.44 };
  if (user?.photoURL) return <img src={user.photoURL} alt="" style={style} className="rounded-full object-cover" referrerPolicy="no-referrer" />;
  return (
    <span style={style} className="rounded-full bg-blue-700 text-white font-bold flex items-center justify-center">
      {(name[0] || "?").toUpperCase()}
    </span>
  );
}

export function AreaPill() {
  const { area, openAreaPicker } = useAppState();
  return (
    <button
      type="button"
      onClick={openAreaPicker}
      className="min-w-0 flex items-center gap-1.5 h-10 px-3.5 rounded-full border border-slate-200 bg-white text-sm font-medium"
      aria-label={area ? tr("Your area: {0}. Change", tr(area.label)) : tr("Choose your area")}
    >
      <MapPin size={16} className="text-blue-600 shrink-0" aria-hidden="true" />
      <span className="truncate">{area ? tr(area.label) : tr("Choose your area")}</span>
      <ChevronDown size={14} className="text-slate-500 shrink-0" aria-hidden="true" />
    </button>
  );
}

// Signed in: photo or initial + first name. Guest: "Sign in / Sign up".
export function AccountPill() {
  const { user, isGuest } = useAuth();
  const { openSignIn } = useAppState();
  if (!user || isGuest) {
    return (
      <button type="button" onClick={() => openSignIn("account")} className="shrink-0 h-10 px-4 rounded-full bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700">
        {tr("Sign in / Sign up")}
      </button>
    );
  }
  const name = firstName(user);
  return (
    <Link
      to="/account"
      aria-label={tr("Your account, {0}", name)}
      className="shrink-0 flex items-center gap-2 h-10 pl-1 pr-3.5 rounded-full bg-white border border-slate-200 text-sm font-semibold max-w-[45%]"
    >
      <Avatar user={user} />
      <span className="truncate">{name}</span>
    </Link>
  );
}

export default function TopPills({ onSearch }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <div className="min-w-0 flex items-center gap-2">
        <AreaPill />
        {onSearch && (
          <button
            type="button"
            onClick={onSearch}
            aria-label={tr("Search reports")}
            className="shrink-0 h-10 w-10 rounded-full border border-slate-200 bg-white flex items-center justify-center text-slate-700 hover:bg-slate-50"
          >
            <Search size={18} aria-hidden="true" />
          </button>
        )}
      </div>
      <AccountPill />
    </div>
  );
}
