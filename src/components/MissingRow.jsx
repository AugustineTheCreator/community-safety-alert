import { Link } from "react-router-dom";
import { ShieldCheck, UserRound } from "lucide-react";
import { nameAge } from "../lib/missingRule";
import { photoUrl } from "../lib/photo";
import { seenText } from "../lib/missingText";
import { tr } from "../i18n";

// One missing person in a list.
export default function MissingRow({ m, badge = null }) {
  const pic = photoUrl(m.thumb);
  const found = m.status === "found";
  return (
    <Link to={`/missing/${m.id}`} className="flex items-center gap-3 px-3.5 py-3 hover:bg-slate-50">
      <span className={`h-14 w-14 shrink-0 rounded-xl overflow-hidden flex items-center justify-center ${found ? "bg-green-50 text-green-700" : "bg-slate-100 text-slate-500"}`}>
        {pic ? <img src={pic} alt="" className="h-full w-full object-cover" /> : found ? <ShieldCheck size={26} aria-hidden="true" /> : <UserRound size={26} aria-hidden="true" />}
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-[15px] font-semibold truncate">{found ? tr("{0} has been found", m.name) : nameAge(m)}</span>
        {!found && <span className="block text-[13px] text-slate-600 truncate">{seenText(m)}</span>}
        {badge}
      </span>
    </Link>
  );
}
