import { Link } from "react-router-dom";
import { getCategory, reportTitle, getSeverity } from "../constants/categories";
import { confirmCount, isOver } from "../lib/community";
import { distanceFromArea } from "../lib/area";
import { formatDistance } from "../lib/geo";
import { placeLabel, timeAgo } from "../lib/format";
import { CategoryIcon } from "./ui";
import { tr } from "../i18n";
import { stillHeld } from "../lib/heldRule";
import StillHeldPill from "./StillHeld";

const SEV_PILL = {
  critical: "bg-red-600 text-white",
  high: "bg-orange-100 text-orange-800",
  medium: "bg-amber-50 text-amber-800",
  low: "bg-slate-100 text-slate-700",
};

// size "sm" in lists, "md" next to the other badges on the report page.
export function SeverityPill({ severity, showLow = false, size = "sm" }) {
  const s = getSeverity(severity);
  if (!showLow && s.rank < 3) return null;
  const box = size === "md" ? "h-[26px] px-2.5 text-xs inline-flex items-center" : "text-[11px] px-2 py-0.5";
  return <span className={`shrink-0 font-semibold rounded-full ${box} ${SEV_PILL[s.value]}`}>{tr(s.label)}</span>;
}

// One report in a list: category tile, title, description, place · time · distance · confirmations.
// when(report): other words for the time, instead of how long ago it was reported.
export default function ReportRow({ report, area, when }) {
  const cat = getCategory(report.typeValue);
  const dist = distanceFromArea(report, area);
  const n = confirmCount(report);
  const over = isOver(report);
  const place = placeLabel(report);
  const meta = [...(when ? [when(report), place] : [place, timeAgo(report.createdAt)]), dist !== null ? formatDistance(dist).replace(" away", "") : null];
  return (
    <li>
      <Link to={`/report/${report.id}`} className={`flex gap-3 px-3.5 py-3 hover:bg-slate-50 transition ${over ? "opacity-60" : ""}`}>
        <span className="h-10 w-10 shrink-0 rounded-xl flex items-center justify-center text-white" style={{ background: cat.colorHex }}>
          <CategoryIcon typeValue={cat.value} size={20} />
        </span>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <p className="text-sm font-semibold truncate">{tr(reportTitle(report))}</p>
            {report.source?.record ? null : over ? (
              <span className="shrink-0 text-[11px] font-semibold rounded-full px-2 py-0.5 bg-slate-100 text-slate-600">{tr("Probably over")}</span>
            ) : stillHeld(report) ? (
              <StillHeldPill report={report} />
            ) : (
              <SeverityPill severity={report.severity} />
            )}
            {report.status === "verified" && <span className="shrink-0 text-[11px] font-semibold rounded-full px-2 py-0.5 bg-green-100 text-green-800">{tr("Verified")}</span>}
            {report.reporterKind === "guest" && report.status !== "verified" && <span className="shrink-0 text-[11px] font-semibold rounded-full px-2 py-0.5 bg-amber-100 text-amber-800">{tr("Unverified guest")}</span>}
            {report.reporterKind === "news" && !report.source?.record && (
              <span className="shrink-0 text-[11px] font-semibold rounded-full px-2 py-0.5 bg-indigo-100 text-indigo-800">{tr("From the news")}</span>
            )}
            {report.source?.record && <span className="shrink-0 text-[11px] font-semibold rounded-full px-2 py-0.5 bg-slate-800 text-white">{tr("On record")}</span>}
            {report.reporterKind !== "news" && report.newsLinks?.length > 0 && (
              <span className="shrink-0 text-[11px] font-semibold rounded-full px-2 py-0.5 bg-indigo-100 text-indigo-800">{tr("In the news")}</span>
            )}
          </div>
          <p className="mt-0.5 text-[13px] text-slate-700 line-clamp-2 break-words">{report.description}</p>
          <p className="mt-1 text-xs text-slate-500 truncate">
            {meta.filter(Boolean).join(" · ")}
            {n > 0 && <span className="text-green-700 font-semibold">{tr("· {0} confirmed", n)}</span>}
          </p>
        </div>
      </Link>
    </li>
  );
}

export function ReportList({ reports, area, when, className = "" }) {
  return (
    <ul className={`bg-white border border-slate-200 rounded-[20px] overflow-hidden divide-y divide-slate-100 ${className}`}>
      {reports.map((r) => (
        <ReportRow key={r.id} report={r} area={area} when={when} />
      ))}
    </ul>
  );
}
