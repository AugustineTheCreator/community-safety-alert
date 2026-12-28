// Home: a report somebody just made close to your area. "Can you see it?"
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, Eye } from "lucide-react";
import { useAuth } from "../../auth/authContext";
import { reportTitle } from "../../constants/categories";
import { askable, closeBy } from "../../lib/askRule";
import { askedIds } from "../../lib/asked";
import { lastFix } from "../../lib/geo";
import { placeLabel, timeAgo } from "../../lib/format";
import { tr } from "../../i18n";

export default function AskNearCard({ area, reports }) {
  const { user } = useAuth();
  const [seen] = useState(askedIds);
  const [here] = useState(() => lastFix());
  const [now] = useState(() => Date.now());
  const r = useMemo(
    () => reports.find((x) => askable(x, now) && x.userId !== user?.uid && !seen.includes(x.id) && (closeBy(x, here) || closeBy(x, area))),
    [reports, now, user?.uid, seen, here, area]
  );
  if (!r) return null;
  return (
    <Link to={`/report/${r.id}?ask=1`} className="bg-blue-50 border border-blue-200 rounded-[20px] px-3.5 py-3 flex items-center gap-3 hover:bg-blue-100/60">
      <span className="h-10 w-10 shrink-0 rounded-xl bg-blue-600 text-white flex items-center justify-center">
        <Eye size={20} aria-hidden="true" />
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-bold text-blue-950">{tr("Can you confirm this?")}</span>
        <span className="block text-[13px] text-blue-900/80 truncate">
          {tr(reportTitle(r))} · {placeLabel(r)} · {timeAgo(r.createdAt)}
        </span>
      </span>
      <ChevronRight size={18} className="text-blue-700 shrink-0" aria-hidden="true" />
    </Link>
  );
}
