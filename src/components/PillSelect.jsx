import { ChevronDown } from "lucide-react";
import { tr } from "../i18n";

// A filter chip that opens the phone's own picker.
export default function PillSelect({ label, value, onChange, options, active = false, glass = false }) {
  return (
    <label
      className={`relative shrink-0 h-9 pl-3.5 pr-8 rounded-full border text-[13px] font-semibold flex items-center ${
        active ? "bg-blue-600 border-blue-600 text-white" : glass ? "glass text-ink" : "bg-white border-slate-200 text-ink"
      }`}
    >
      <span className="sr-only">{tr(label)}</span>
      <span aria-hidden="true">{tr(options.find((o) => o.value === value)?.label)}</span>
      <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 opacity-70" aria-hidden="true" />
      <select value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 opacity-0 cursor-pointer" aria-label={label}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {tr(o.label)}
          </option>
        ))}
      </select>
    </label>
  );
}
