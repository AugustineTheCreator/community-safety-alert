import { TriangleAlert } from "lucide-react";
import { SEVERITIES } from "../constants/categories";

const selectedStyles = {
  low: "border-gray-500 bg-gray-50",
  medium: "border-yellow-500 bg-yellow-50",
  high: "border-orange-500 bg-orange-50",
  critical: "border-red-600 bg-red-50",
};

// Four tappable options: Low / Medium / High / Critical, each with a one-line hint.
export default function SeverityPicker({ value, onChange, disabled }) {
  return (
    <div role="radiogroup" aria-label="Severity" className="grid grid-cols-2 sm:grid-cols-4 gap-2">
      {SEVERITIES.map((s) => {
        const selected = value === s.value;
        return (
          <button
            key={s.value}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => onChange(s.value)}
            className={`text-left rounded-xl border-2 p-3 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-60 ${
              selected ? selectedStyles[s.value] : "bg-white border-gray-200 hover:border-gray-300"
            }`}
          >
            <span className={`block text-sm font-bold ${s.value === "critical" ? "text-red-700" : "text-gray-800"}`}>
              {s.rank >= 3 && <TriangleAlert size={15} strokeWidth={2.5} className="inline -mt-0.5 mr-1" aria-hidden="true" />}
              {s.label}
            </span>
            <span className="block text-xs text-gray-600 mt-0.5 leading-snug">{s.hint}</span>
          </button>
        );
      })}
    </div>
  );
}
