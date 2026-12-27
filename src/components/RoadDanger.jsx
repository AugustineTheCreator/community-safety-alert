import { Link } from "react-router-dom";
import { TriangleAlert } from "lucide-react";
import { isDangerous } from "../lib/dangerRule";
import { adviceText, countText, spotText, weekText } from "../lib/dangerText";
import { tr } from "../i18n";

// What the past 30 days say about a road. Amber when there's enough to be careful about, red when people
// were attacked. A quiet road is never called safe.
export default function RoadDanger({ road, d, link = false, className = "" }) {
  const warn = isDangerous(d);
  if (!warn)
    return (
      <p className={`text-[13px] text-slate-600 ${className}`}>
        {d.total ? tr("Past 30 days: {0}.", countText(d)) : tr("Nothing serious was reported on it in the past 30 days.")} {tr("Reports don't show everything, so stay careful.")}
      </p>
    );
  return (
    <div role="note" className={`rounded-2xl border p-3.5 flex gap-3 ${d.serious ? "bg-red-50 border-red-200 text-red-900" : "bg-amber-50 border-amber-200 text-amber-900"} ${className}`}>
      <TriangleAlert size={20} className="shrink-0 mt-0.5" aria-hidden="true" />
      <div className="min-w-0 space-y-1">
        <p className="text-xs font-semibold">{tr("Take care: past 30 days")}</p>
        <p className="text-[15px] font-bold leading-snug">{countText(d)}</p>
        <p className="text-[13px] font-semibold">
          {weekText(d)}
          {d.spot ? ` · ${spotText(d)}` : ""}
        </p>
        <p className="text-[13px]">{adviceText(d)}</p>
        {link && (
          <Link to={`/roads/${road.id}`} className="inline-block pt-0.5 text-[13px] font-semibold underline underline-offset-2">
            {tr("See what happened")}
          </Link>
        )}
      </div>
    </div>
  );
}
