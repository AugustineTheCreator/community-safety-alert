// "I'm travelling": pick the road and when you'll arrive. High and Critical reports on that road
// reach you until then (lib/trip.js).
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Check, ChevronRight } from "lucide-react";
import Sheet from "./shell/Sheet";
import { ReportList } from "./ReportRow";
import { inArea } from "../lib/area";
import { ROADS, areaFromRoad } from "../lib/roadRule";
import { canTravel, startTrip, untilFor } from "../lib/trip";
import { dangerOn, isDangerous, rankRoads } from "../lib/dangerRule";
import { countText } from "../lib/dangerText";
import { HowLink } from "./Explainer";
import RoadDanger from "./RoadDanger";
import { useAlerts } from "../lib/alertsContext";
import { useVisibleReports } from "../lib/useVisibleReports";
import { pushLocal } from "../lib/push";
import { tr, trn } from "../i18n";

const WHEN = [
  { days: 0, label: "Today" },
  { days: 1, label: "Tomorrow" },
  { days: 3, label: "In 2 or 3 days" },
];
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ");

export default function TripSheet({ onClose, start = null }) {
  const { watched, setWatched } = useAlerts();
  const { reports, status } = useVisibleReports(30);
  const [q, setQ] = useState("");
  const [road, setRoad] = useState(start);
  const [now] = useState(() => Date.now());
  const [days, setDays] = useState(0);
  const words = norm(q).trim().split(" ");
  const list = ROADS.filter((r) => words.every((w) => norm(`${r.name} ${r.pairs.join(" ")} ${r.towns.join(" ")} ${r.states.join(" ")}`).includes(w)));
  const danger = useMemo(() => new Map(rankRoads(reports, now).map((x) => [x.road.id, x.d])), [reports, now]);
  const onIt = road ? reports.filter((r) => (r.createdAt?.toMillis?.() || now) > now - 7 * 864e5 && inArea(r, areaFromRoad(road))) : [];
  const full = road && !canTravel(watched, road.id);

  return (
    <Sheet labelledBy="trip-title" onClose={onClose}>
      <h2 id="trip-title" className="text-xl font-bold pr-8">{tr("I'm travelling")}</h2>
      {!road ? (
        <>
          <p className="mt-1 mb-3 text-sm text-slate-600">{tr("Which road will you use? You'll get urgent reports on it until you arrive.")} <HowLink id="trip">{tr("How this works")}</HowLink></p>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={tr("Search a road or a town on it")}
            aria-label={tr("Search a road or a town on it")}
            className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <ul className="mt-2 divide-y divide-slate-100 max-h-[50vh] overflow-y-auto">
            {list.map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => setRoad(r)} className="w-full text-left py-3 px-1 flex items-center gap-2 hover:bg-slate-50">
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-semibold">{r.name}</span>
                    <span className="block text-xs text-slate-500">{r.states.filter((s) => s !== "FCT").join(", ")}</span>
                    {danger.has(r.id) && isDangerous(danger.get(r.id)) && <span className={`block text-xs font-semibold ${danger.get(r.id).serious ? "text-red-700" : "text-amber-800"}`}>{tr("Past 30 days: {0}.", countText(danger.get(r.id)))}</span>}
                  </span>
                  <ChevronRight size={16} className="text-slate-400 shrink-0" aria-hidden="true" />
                </button>
              </li>
            ))}
            {!list.length && <li className="py-4 text-sm text-slate-500">{tr("No major road matches. Try a town on it.")}</li>}
          </ul>
        </>
      ) : (
        <>
          <div className="mt-3 rounded-2xl border border-slate-200 px-3.5 py-3 flex items-center gap-3">
            <span className="flex-1 text-[15px] font-semibold">{road.name}</span>
            <button type="button" onClick={() => setRoad(null)} className="text-[13px] font-semibold text-blue-700">{tr("Change")}</button>
          </div>
          {status === "ready" && <RoadDanger road={road} d={danger.get(road.id) || dangerOn([], road, now)} className="mt-3" />}
          <p className="mt-4 text-sm font-semibold">{tr("When will you arrive?")}</p>
          <div role="radiogroup" aria-label={tr("When will you arrive?")} className="mt-2 flex flex-wrap gap-2">
            {WHEN.map((w) => (
              <button
                key={w.days}
                type="button"
                role="radio"
                aria-checked={days === w.days}
                onClick={() => setDays(w.days)}
                className={`h-10 px-4 rounded-full border text-[13px] font-semibold ${days === w.days ? "bg-blue-600 border-blue-600 text-white" : "bg-white border-slate-300"}`}
              >
                {tr(w.label)}
              </button>
            ))}
          </div>
          <p className="mt-4 text-sm font-semibold">
            {onIt.length ? trn(onIt.length, "{0} report on this road in the past 7 days", "{0} reports on this road in the past 7 days") : tr("No reports on this road in the past 7 days")}
          </p>
          {onIt.length > 0 && <ReportList reports={onIt.slice(0, 2)} area={null} className="mt-2" />}
          {full ? (
            <p className="mt-4 text-sm text-amber-800">{tr("You're already watching 4 places. Remove one in Alerts first.")}</p>
          ) : (
            <button
              type="button"
              onClick={() => {
                setWatched(startTrip(watched, road.id, untilFor(days)));
                onClose();
              }}
              className="mt-4 w-full h-12 rounded-2xl bg-blue-600 text-white font-semibold inline-flex items-center justify-center gap-2 hover:bg-blue-700"
            >
              <Check size={18} aria-hidden="true" />
              {tr("Start my trip")}
            </button>
          )}
          {!pushLocal().on && (
            <p className="mt-3 text-xs text-slate-600">
              {tr("Phone notifications are off, so you'll only see these reports in the app. {0}", <Link to="/alerts?settings" className="font-semibold text-blue-700 underline underline-offset-2">{tr("Turn them on")}</Link>)}
            </p>
          )}
        </>
      )}
    </Sheet>
  );
}
