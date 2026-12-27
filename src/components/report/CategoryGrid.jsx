import { Link } from "react-router-dom";
import { UserRoundSearch } from "lucide-react";
import { CATEGORIES, getCategory } from "../../constants/categories";
import { CategoryIcon } from "../ui";
import { tr } from "../../i18n";

// A missing person isn't a report: it has its own form, with a photo, and an admin checks it first.
export const MISSING = "missing";
export function MissingNext({ text = "" }) {
  return (
    <div className="rounded-2xl bg-red-50 border border-red-200 p-4 space-y-3">
      <div className="space-y-1">
        <p className="text-sm font-semibold text-red-900">{tr("Is someone missing?")}</p>
        <p className="text-[13px] text-red-900/90">{tr("There's a form for that. You add a photo and where they were last seen. We check it quickly, then tell people nearby.")}</p>
        <p className="text-[13px] text-red-900/90">{tr("Did you see someone being taken by force? Choose Kidnapping, so people are told at once.")}</p>
      </div>
      <Link to="/missing/new" state={{ text }} className="w-full h-12 rounded-2xl bg-red-600 text-white text-[15px] font-semibold flex items-center justify-center gap-2">
        <UserRoundSearch size={18} aria-hidden="true" />
        {tr("Post a missing person")}
      </Link>
    </div>
  );
}

const TILES = CATEGORIES.flatMap((c) => {
  const tile = { value: c.value, name: c.tile || c.short, color: c.colorHex };
  return c.value === "kidnapping" ? [tile, { value: MISSING, name: "Missing person", color: "#b91c1c" }] : [tile];
});

// Category tiles. `columns` 2 is the full report; 3 is compact (Quick report).
export default function CategoryGrid({ value, onChange, columns = 2, disabled }) {
  return (
    <div role="radiogroup" aria-label={tr("What happened")} className={`grid gap-2 ${columns === 3 ? "grid-cols-3 md:grid-cols-4" : "grid-cols-2 md:grid-cols-3"}`}>
      {TILES.map((c) => {
        const selected = value === c.value;
        return (
          <button
            key={c.value}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => onChange(c.value)}
            className={`rounded-2xl border bg-white text-left transition flex ${
              columns === 3 ? "flex-col items-center text-center gap-1.5 px-1.5 py-3" : "items-center gap-2.5 p-2.5"
            } ${selected ? "border-blue-600 ring-2 ring-blue-600" : "border-slate-200 hover:border-slate-300"}`}
          >
            <span className="h-10 w-10 shrink-0 rounded-xl flex items-center justify-center text-white" style={{ background: c.color }}>
              {c.value === MISSING ? <UserRoundSearch size={20} aria-hidden="true" /> : <CategoryIcon typeValue={c.value} size={20} />}
            </span>
            <span className={`font-semibold leading-tight ${columns === 3 ? "text-xs" : "text-[13px]"}`}>{tr(c.name)}</span>
          </button>
        );
      })}
    </div>
  );
}

export function CategoryHelp({ value }) {
  if (!value) return null;
  const c = getCategory(value);
  return (
    <div className="rounded-2xl bg-blue-50 border border-blue-100 px-3.5 py-2.5">
      <p className="text-[13px] font-semibold text-blue-900">{tr("{0} includes", tr(c.tile || c.short))}</p>
      <p className="text-[13px] text-blue-900/80">{tr(c.help)}</p>
    </div>
  );
}
