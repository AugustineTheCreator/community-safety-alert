// Home, Sunday noon to Monday night: how the week was in your area, to read, share, or get by
// notification every Sunday. The rest of the week Home shows the plain "This week in…" line.
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { BarChart3, BellRing, Check, Share2 } from "lucide-react";
import { useAuth } from "../../auth/authContext";
import { useAlerts } from "../../lib/alertsContext";
import { useVisibleReports } from "../../lib/useVisibleReports";
import { inArea } from "../../lib/area";
import { weekNumbers } from "../../lib/weekRule";
import { getCategory } from "../../constants/categories";
import { pushStatus, setPushOptions, weeklyOn } from "../../lib/push";
import { appUrl, logShare, shareOrCopy } from "../../lib/share";
import { CategoryIcon } from "../ui";
import { tr, trn } from "../../i18n";

function compare(n) {
  const d = n.total - n.before;
  if (!n.total && !n.before) return tr("Quiet two weeks running.");
  if (d === 0) return tr("The same as last week.");
  return d > 0 ? trn(d, "{0} more than last week.", "{0} more than last week.") : trn(-d, "{0} fewer than last week.", "{0} fewer than last week.");
}

export default function WeekCard({ area }) {
  const { user } = useAuth();
  const { watched } = useAlerts();
  const { reports, status } = useVisibleReports(14);
  const [now] = useState(() => Date.now());
  const [weekly, setWeekly] = useState(weeklyOn);
  const [note, setNote] = useState("");
  const n = useMemo(() => weekNumbers(reports.filter((r) => inArea(r, area)), now), [reports, area, now]);
  if (status !== "ready") return null;
  const place = tr(area.label.replace(/, Lagos$/, ""));
  const count = n.total ? trn(n.total, "{0} report", "{0} reports") : tr("No reports");
  const line = `${count}${n.urgent ? tr(" · {0} urgent", n.urgent) : ""}`;

  async function share() {
    const kinds = n.kinds.map((k) => `• ${tr(getCategory(k.value).short)}: ${k.count}`).join("\n");
    const text = [`📊 ${tr("This week in {0}", place)}`, `${line}. ${compare(n)}`, kinds, tr("See what's happening near you, free:")].filter(Boolean).join("\n");
    const r = await shareOrCopy(text, appUrl());
    if (r === "shared" || r === "copied") logShare(user, r === "shared" ? "phone" : "copy");
    setNote(r === "copied" ? tr("Copied. Paste it anywhere.") : r === "failed" ? tr("Couldn't share. Please try again.") : "");
  }
  async function everySunday() {
    try {
      await setPushOptions(user, watched, { weekly: true });
      setWeekly(true);
      setNote(tr("Done. You'll get it every Sunday evening."));
    } catch {
      setNote(tr("Something went wrong. Please try again."));
    }
  }
  const btn = "h-10 px-4 rounded-xl text-[13px] font-semibold inline-flex items-center justify-center gap-1.5";
  return (
    <section aria-labelledby="week-title" data-week-card className="bg-white border border-slate-200 rounded-[20px] p-4 space-y-3">
      <Link to="/area" className="flex items-start gap-3">
        <span className="h-10 w-10 shrink-0 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
          <BarChart3 size={20} aria-hidden="true" />
        </span>
        <span className="flex-1 min-w-0">
          <span id="week-title" className="block text-sm font-semibold text-slate-600">{tr("This week in {0}", place)}</span>
          <span className="block text-lg font-bold leading-snug">{line}</span>
          <span className="block text-[13px] text-slate-600">{compare(n)}</span>
        </span>
      </Link>
      {n.kinds.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {n.kinds.map((k) => (
            <li key={k.value} className="h-8 pl-1.5 pr-3 rounded-full bg-slate-100 text-[13px] font-semibold inline-flex items-center gap-1.5">
              <span className="h-5 w-5 rounded-full text-white flex items-center justify-center" style={{ background: getCategory(k.value).colorHex }}>
                <CategoryIcon typeValue={k.value} size={12} />
              </span>
              {tr(getCategory(k.value).short)} {k.count}
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={share} className={`${btn} bg-blue-600 text-white hover:bg-blue-700`}>
          <Share2 size={15} aria-hidden="true" />
          {tr("Share")}
        </button>
        {weekly && pushStatus() === "on" ? (
          <span className={`${btn} !px-1 text-green-700`}>
            <Check size={15} aria-hidden="true" />
            {tr("Sent to you every Sunday")}
          </span>
        ) : pushStatus() === "on" ? (
          <button type="button" onClick={everySunday} className={`${btn} border border-slate-300 bg-white hover:bg-slate-50`}>
            <BellRing size={15} aria-hidden="true" />
            {tr("Get this every Sunday")}
          </button>
        ) : (
          <Link to="/alerts?settings" className={`${btn} border border-slate-300 bg-white hover:bg-slate-50`}>
            <BellRing size={15} aria-hidden="true" />
            {tr("Turn on notifications")}
          </Link>
        )}
      </div>
      {note && <p role="status" className="text-xs text-slate-600">{note}</p>}
    </section>
  );
}
