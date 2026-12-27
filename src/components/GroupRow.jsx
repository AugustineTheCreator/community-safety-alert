import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { kindLabel } from "../lib/groups";
import { groupIcon } from "../lib/groupIcons";
import { tr, trn } from "../i18n";

const STATE = { waiting: ["Waiting for approval", "text-amber-700"], refused: ["Not approved", "text-rose-700"] };

// One group in a list.
export default function GroupRow({ g }) {
  const Icon = groupIcon(g.kind);
  const [text, tone] = STATE[g.status] || [];
  return (
    <Link to={`/group/${g.id}`} className="flex items-center gap-3 px-3.5 py-3 hover:bg-slate-50">
      <span className="h-11 w-11 shrink-0 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
        <Icon size={21} aria-hidden="true" />
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-[15px] font-semibold truncate">{g.name}</span>
        <span className={`block text-[13px] truncate ${tone || "text-slate-600"}`}>{text ? tr(text) : `${tr(kindLabel(g.kind))} · ${trn(g.members || 0, "{0} person joined", "{0} people joined")}`}</span>
      </span>
      <ChevronRight size={18} className="text-slate-400" aria-hidden="true" />
    </Link>
  );
}
