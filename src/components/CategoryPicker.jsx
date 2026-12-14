import { useState } from "react";
import { Check, CornerDownRight, Info } from "lucide-react";
import { CATEGORIES, getCategory } from "../constants/categories";

// Tappable category tiles with an ⓘ button that explains what belongs in each one.
// Works on touch screens (no hover needed) and with a keyboard.
export default function CategoryPicker({ value, onChange, disabled, idPrefix = "cat" }) {
  const [infoFor, setInfoFor] = useState(null);
  const shown = infoFor || value;
  const meta = shown ? getCategory(shown) : null;

  return (
    <div>
      <div role="radiogroup" aria-label="Incident type" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
        {CATEGORIES.map((c) => {
          const selected = value === c.value;
          const Icon = c.icon;
          return (
            <div key={c.value} className="relative">
              <button
                type="button"
                role="radio"
                aria-checked={selected}
                id={`${idPrefix}-${c.value}`}
                disabled={disabled}
                onClick={() => {
                  onChange(c.value);
                  setInfoFor(null);
                }}
                className={`w-full h-full min-h-[92px] text-left rounded-xl border-2 p-3 pr-8 transition flex flex-col gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-60 ${
                  selected ? "bg-white shadow-md" : "bg-white border-gray-200 hover:border-gray-300"
                }`}
                style={selected ? { borderColor: c.colorHex } : undefined}
              >
                <span
                  className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-white"
                  style={{ background: c.colorHex }}
                >
                  <Icon size={18} strokeWidth={2.25} aria-hidden="true" />
                </span>
                <span className="text-sm font-semibold text-gray-800 leading-tight">{c.label}</span>
              </button>
              <button
                type="button"
                aria-label={`What counts as ${c.label}?`}
                aria-expanded={infoFor === c.value}
                onClick={() => setInfoFor(infoFor === c.value ? null : c.value)}
                className={`absolute top-1.5 right-1.5 p-1 rounded-full transition ${
                  infoFor === c.value ? "text-blue-700 bg-blue-50" : "text-gray-400 hover:text-gray-700 hover:bg-gray-100"
                }`}
              >
                <Info size={16} aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>

      {/* Explanation for the tapped ⓘ, or for the selected category */}
      {meta && (
        <div
          className="mt-3 rounded-xl border p-3 sm:p-4 text-sm"
          style={{ borderColor: meta.colorHex + "55", background: meta.colorHex + "0d" }}
          aria-live="polite"
        >
          <p className="font-semibold text-gray-800 flex items-center gap-2">
            <meta.icon size={16} style={{ color: meta.colorHex }} aria-hidden="true" />
            {meta.label}
            {infoFor && infoFor !== value && (
              <button type="button" onClick={() => { onChange(meta.value); setInfoFor(null); }} className="ml-auto text-xs font-medium text-blue-700 hover:underline">
                Choose this
              </button>
            )}
          </p>
          <ul className="mt-2 space-y-1 text-gray-700">
            {meta.includes.map((x) => (
              <li key={x} className="flex gap-2">
                <Check size={16} strokeWidth={3} className="text-green-600 shrink-0" aria-hidden="true" />
                {x}
              </li>
            ))}
            {meta.excludes.map((x) => (
              <li key={x} className="flex gap-2 text-gray-500">
                <CornerDownRight size={16} className="shrink-0" aria-hidden="true" />
                {x}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
