import { useEffect, useState } from "react";
import { Loader2, LocateFixed } from "lucide-react";
import { LAGOS_AREAS, STATES } from "../constants/places";
import { areaFromGps, areaFromLagosArea, areaFromLga, areaFromState } from "../lib/area";
import { LOCATION_ROUGH, getMyPosition } from "../lib/geo";
import { Message } from "./ui";
import { tr } from "../i18n";

const selectClass = "w-full px-3 py-3 border border-gray-300 rounded-lg bg-white text-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500";

// All 774 LGAs, loaded only when the picker opens (src/constants/lgas.json).
let lgaList = null;
function useLgas() {
  const [list, setList] = useState(lgaList);
  useEffect(() => {
    if (lgaList) return;
    import("../constants/lgas.json").then((m) => {
      lgaList = m.default;
      setList(lgaList);
    });
  }, []);
  return list || [];
}

// Choose "my area": current location, or a state and, optionally, an LGA (or a Lagos neighbourhood).
export default function AreaPicker({ onChoose, submitLabel = "Save my area" }) {
  const [stateName, setStateName] = useState("");
  const [lagosArea, setLagosArea] = useState("");
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");
  const lgas = useLgas();
  const stateLgas = lgas.filter((l) => l[1] === stateName);

  async function useLocation() {
    setLocating(true);
    setError("");
    try {
      onChoose(areaFromGps(await getMyPosition()));
    } catch (e) {
      setError(e.message === LOCATION_ROUGH ? `${tr(LOCATION_ROUGH)} ${tr("Pick your state and area below instead.")}` : e.message ? tr(e.message) : tr("Couldn't get your location. Pick your state instead."));
    } finally {
      setLocating(false);
    }
  }

  function savePlace(e) {
    e.preventDefault();
    const state = STATES.find((s) => s.name === stateName);
    if (!state) return;
    if (lagosArea.startsWith("lga:")) {
      const l = stateLgas.find((x) => `lga:${x[0]}` === lagosArea);
      if (l) return onChoose(areaFromLga(l));
    }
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
        {locating ? tr("Finding you…") : tr("Use my current location")}
      </button>
      <p className="text-xs text-gray-500 -mt-2 text-center">{tr("Your exact location stays on this device. We only save roughly where it is (about 1 km).")}</p>
      <div className="flex items-center gap-3 text-xs uppercase tracking-wide text-gray-400">
        {tr("{0}or choose a place{1}", <span className="h-px flex-1 bg-gray-200" />, <span className="h-px flex-1 bg-gray-200" />)}
      </div>
      <form onSubmit={savePlace} className="space-y-3">
        <select
          aria-label={tr("State")}
          value={stateName}
          onChange={(e) => {
            setStateName(e.target.value);
            setLagosArea("");
          }}
          className={selectClass}
        >
          <option value="">{tr("Select your state…")}</option>
          {STATES.map((s) => (
            <option key={s.name} value={s.name}>
              {s.name}
            </option>
          ))}
        </select>
        {stateName && (
          <select aria-label={tr("Area in {0}", stateName)} value={lagosArea} onChange={(e) => setLagosArea(e.target.value)} className={selectClass}>
            <option value="">{tr("All of {0}", stateName === "Abuja (FCT)" ? tr("the FCT") : tr("{0} State", stateName))}</option>
            {stateName === "Lagos" && (
              <optgroup label={tr("Neighbourhoods")}>
                {LAGOS_AREAS.map((a) => (
                  <option key={a.name} value={a.name}>
                    {a.name}
                  </option>
                ))}
              </optgroup>
            )}
            {stateLgas.length > 0 && (
              <optgroup label={tr("Local government areas")}>
                {stateLgas.map((l) => (
                  <option key={l[0]} value={`lga:${l[0]}`}>
                    {l[0]}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        )}
        <button type="submit" disabled={!stateName} className="w-full px-4 py-3 rounded-xl border border-gray-300 bg-white font-semibold text-gray-800 hover:bg-gray-50 disabled:opacity-50">
          {submitLabel}
        </button>
      </form>
      {error && (
        <Message kind="error" onClose={() => setError("")}>
          {tr(error)}
        </Message>
      )}
    </div>
  );
}
