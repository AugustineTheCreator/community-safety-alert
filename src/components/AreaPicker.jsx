import { useState } from "react";
import { Loader2, LocateFixed } from "lucide-react";
import { LAGOS_AREAS, STATES } from "../constants/places";
import { areaFromGps, areaFromLagosArea, areaFromState } from "../lib/area";
import { getMyPosition } from "../lib/geo";
import { Message } from "./ui";

const selectClass =
  "w-full px-3 py-3 border border-gray-300 rounded-lg bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500";

// Choose "my area": current location, or a state (and, for Lagos, a neighbourhood).
export default function AreaPicker({ onChoose, submitLabel = "Save my area" }) {
  const [stateName, setStateName] = useState("");
  const [lagosArea, setLagosArea] = useState("");
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");

  async function useLocation() {
    setLocating(true);
    setError("");
    try {
      onChoose(areaFromGps(await getMyPosition()));
    } catch (e) {
      setError(e.message || "Couldn't get your location. Pick your state instead.");
    } finally {
      setLocating(false);
    }
  }

  function savePlace(e) {
    e.preventDefault();
    const state = STATES.find((s) => s.name === stateName);
    if (!state) return;
    const sub = state.name === "Lagos" && LAGOS_AREAS.find((a) => a.name === lagosArea);
    onChoose(sub ? areaFromLagosArea(sub) : areaFromState(state));
  }

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={useLocation}
        disabled={locating}
        className="w-full px-4 py-3 rounded-xl bg-blue-600 text-white font-semibold hover:bg-blue-700 disabled:opacity-60 inline-flex items-center justify-center gap-2"
      >
        {locating ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <LocateFixed size={18} aria-hidden="true" />}
        {locating ? "Finding you…" : "Use my current location"}
      </button>
      <p className="text-xs text-gray-500 -mt-2 text-center">Your location is saved only on this device.</p>

      <div className="flex items-center gap-3 text-xs uppercase tracking-wide text-gray-400">
        <span className="h-px flex-1 bg-gray-200" />
        or choose a place
        <span className="h-px flex-1 bg-gray-200" />
      </div>

      <form onSubmit={savePlace} className="space-y-3">
        <select
          aria-label="State"
          value={stateName}
          onChange={(e) => {
            setStateName(e.target.value);
            setLagosArea("");
          }}
          className={selectClass}
        >
          <option value="">Select your state…</option>
          {STATES.map((s) => (
            <option key={s.name} value={s.name}>
              {s.name}
            </option>
          ))}
        </select>
        {stateName === "Lagos" && (
          <select aria-label="Area in Lagos" value={lagosArea} onChange={(e) => setLagosArea(e.target.value)} className={selectClass}>
            <option value="">All of Lagos</option>
            {LAGOS_AREAS.map((a) => (
              <option key={a.name} value={a.name}>
                {a.name}
              </option>
            ))}
          </select>
        )}
        <button
          type="submit"
          disabled={!stateName}
          className="w-full px-4 py-3 rounded-xl border border-gray-300 bg-white font-semibold text-gray-800 hover:bg-gray-50 disabled:opacity-50"
        >
          {submitLabel}
        </button>
      </form>

      {error && <Message kind="error" onClose={() => setError("")}>{error}</Message>}
    </div>
  );
}
