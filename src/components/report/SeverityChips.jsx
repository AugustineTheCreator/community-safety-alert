import { SEVERITIES, getSeverity } from "../../constants/categories";
import { tr } from "../../i18n";

const ON = {
  low: "bg-slate-700 text-white border-slate-700",
  medium: "bg-amber-500 text-white border-amber-500",
  high: "bg-orange-600 text-white border-orange-600",
  critical: "bg-red-600 text-white border-red-600",
};

export default function SeverityChips({ value, onChange, disabled }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 mb-2">
        <p className="text-sm font-semibold">{tr("How serious?")}</p>
        <p className="text-xs text-slate-500 text-right">{tr(getSeverity(value).hint)}</p>
      </div>
      <div role="radiogroup" aria-label={tr("How serious")} className="grid grid-cols-4 gap-1.5">
        {SEVERITIES.map((s) => (
          <button
            key={s.value}
            type="button"
            role="radio"
            aria-checked={value === s.value}
            disabled={disabled}
            onClick={() => onChange(s.value)}
            className={`h-10 rounded-xl border text-[13px] font-semibold transition ${value === s.value ? ON[s.value] : "bg-white border-slate-200 text-slate-700 hover:border-slate-300"}`}
          >
            {tr(s.label)}
          </button>
        ))}
      </div>
    </div>
  );
}
