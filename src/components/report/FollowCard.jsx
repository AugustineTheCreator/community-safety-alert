// "Get updates" on the report page: a notification when something changes.
import { useState } from "react";
import { Link } from "react-router-dom";
import { Bell, BellRing } from "lucide-react";
import { useAlerts } from "../../lib/alertsContext";
import { setFollow } from "../../lib/follow";
import { pushStatus } from "../../lib/push";
import { inArea } from "../../lib/area";
import { getSeverity } from "../../constants/categories";
import { tr } from "../../i18n";

export default function FollowCard({ report, user, mine, confirmed, onError }) {
  const { follows, watched } = useAlerts();
  const [busy, setBusy] = useState(false);
  if (!user) return null;
  const push = pushStatus() === "on";
  // They'd be told without asking: it's theirs, they confirmed it, or their phone got the first alert.
  const already = mine || confirmed || (push && getSeverity(report.severity).rank >= 3 && watched.some((a) => inArea(report, a)));
  const on = follows[report.id] ?? already;
  async function toggle() {
    setBusy(true);
    try {
      await setFollow(user.uid, report.id, !on);
    } catch (err) {
      console.error(err);
      onError(tr("Couldn't save that. Check your connection and try again."));
    } finally {
      setBusy(false);
    }
  }
  const Icon = on ? BellRing : Bell;
  return (
    <div className="bg-white border border-slate-200 rounded-[18px] px-3.5 py-3 flex items-center gap-3">
      <span className={`h-10 w-10 shrink-0 rounded-xl flex items-center justify-center ${on ? "bg-blue-100 text-blue-700" : "bg-slate-100 text-slate-600"}`}>
        <Icon size={20} aria-hidden="true" />
      </span>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold">{on ? tr("You're getting updates") : tr("Get updates on this")}</p>
        <p className="text-xs text-slate-500">
          {on && !push ? (
            <>
              {tr("They show in Alerts.")}{" "}
              <Link to="/alerts?settings" className="font-semibold text-blue-700">
                {tr("Turn on notifications")}
              </Link>
            </>
          ) : (
            tr("We tell you only when something changes, or if it turns out false.")
          )}
        </p>
      </div>
      <button type="button" disabled={busy} aria-pressed={on} onClick={toggle} className={`h-10 px-4 shrink-0 rounded-xl text-sm font-semibold disabled:opacity-60 ${on ? "border border-slate-300 bg-white text-slate-700" : "bg-blue-600 text-white"}`}>
        {on ? tr("Stop updates") : tr("Follow")}
      </button>
    </div>
  );
}
