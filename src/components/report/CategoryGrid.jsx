import { CATEGORIES, getCategory } from "../../constants/categories";
import { CategoryIcon } from "../ui";
import { tr } from "../../i18n";

// Category tiles. `columns` 2 shows the help line under each name; 3 is compact (Quick report).
export default function CategoryGrid({ value, onChange, columns = 2, disabled }) {
  return (
    <div role="radiogroup" aria-label={tr("What happened")} className={`grid gap-2 ${columns === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
      {CATEGORIES.map((c) => {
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
            <span className="h-10 w-10 shrink-0 rounded-xl flex items-center justify-center text-white" style={{ background: c.colorHex }}>
              <CategoryIcon typeValue={c.value} size={20} />
            </span>
            <span className={`font-semibold leading-tight ${columns === 3 ? "text-xs" : "text-[13px]"}`}>{tr(c.short)}</span>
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
      <p className="text-[13px] font-semibold text-blue-900">{tr("{0} includes", tr(c.short))}</p>
      <p className="text-[13px] text-blue-900/80">{tr(c.help)}</p>
    </div>
  );
}
