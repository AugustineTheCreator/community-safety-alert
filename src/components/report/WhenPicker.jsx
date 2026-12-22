// "When did it happen?": now (the usual case), or a date and time up to a week back.
// value: { mode: "now" | "earlier", at: ms or null }
import { MAX_DAYS_AGO, fromInput, timeProblem, toInput } from "../../lib/happened";
import { tr } from "../../i18n";

export default function WhenPicker({ value, onChange }) {
  const earlier = value.mode === "earlier";
  const problem = earlier && value.at ? timeProblem(value.at) : null;
  return (
    <fieldset>
      <legend className="block text-sm font-semibold mb-1.5">{tr("When did it happen?")}</legend>
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={tr("When did it happen?")}>
        {[
          ["now", "Happening now"],
          ["earlier", "Earlier"],
        ].map(([mode, label]) => (
          <button
            key={mode}
            type="button"
            role="radio"
            aria-checked={value.mode === mode}
            onClick={() => onChange({ mode, at: mode === "earlier" ? value.at || Date.now() - 3600e3 : null })}
            className={`h-11 rounded-xl border text-sm font-semibold ${value.mode === mode ? "border-blue-600 bg-blue-50 text-blue-800" : "border-slate-300 bg-white"}`}
          >
            {tr(label)}
          </button>
        ))}
      </div>
      {earlier && (
        <div className="mt-2">
          <input
            type="datetime-local"
            aria-label={tr("Date and time it happened")}
            value={value.at ? toInput(value.at) : ""}
            min={toInput(Date.now() - MAX_DAYS_AGO * 24 * 3600e3)}
            max={toInput(Date.now())}
            onChange={(e) => onChange({ mode: "earlier", at: fromInput(e.target.value) })}
            className="w-full h-[50px] rounded-2xl border border-slate-300 bg-white px-3.5 text-[15px] focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <p className={`mt-1 text-xs ${problem ? "text-amber-800" : "text-slate-500"}`}>{tr(problem || "About the right time is fine.")}</p>
        </div>
      )}
    </fieldset>
  );
}
