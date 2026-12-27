// Home, during a trip: what's been reported on the road, and one tap to say you've arrived.
import { useState } from "react";
import { Car, HeartHandshake } from "lucide-react";
import { useAlerts } from "../../lib/alertsContext";
import { useVisibleReports } from "../../lib/useVisibleReports";
import { inArea } from "../../lib/area";
import { isOver } from "../../lib/community";
import { endTrip, tripOf } from "../../lib/trip";
import { dangerOn, isDangerous } from "../../lib/dangerRule";
import { roadById } from "../../lib/roadRule";
import RoadDanger from "../RoadDanger";
import { ReportList } from "../ReportRow";
import ImSafeSheet from "../ImSafeSheet";
import { tr, trn } from "../../i18n";

const DAY = 864e5;
export default function TripCard() {
  const { watched, setWatched } = useAlerts();
  const [sheet, setSheet] = useState(null); // "leaving" | "arrived"
  const [now] = useState(() => Date.now());
  const trip = tripOf(watched);
  const { reports, status } = useVisibleReports(trip ? 30 : 7);
  const road = trip ? roadById(trip.road) : null;
  const danger = road && status === "ready" ? dangerOn(reports, road, now) : null;
  const onIt = trip ? reports.filter((r) => inArea(r, trip) && !isOver(r) && now - (r.createdAt?.toMillis?.() || now) < DAY) : [];
  const message = sheet === "arrived" ? tr("I've arrived safely.") : trip ? tr("I'm travelling on the {0}. I'll message you when I arrive.", trip.name) : "";
  return (
    <>
      {trip && (
        <section aria-label={tr("Your trip")} className="bg-white border border-slate-200 rounded-[20px] p-3.5 space-y-3">
          <div className="flex items-center gap-3">
            <span className="relative h-10 w-10 shrink-0 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center overflow-hidden">
              <Car size={20} className="float-slow -mt-1" aria-hidden="true" />
              <svg className="road-move absolute left-0 bottom-1.5" width="72" height="2" aria-hidden="true">
                <path d="M0 1 H72" stroke="currentColor" strokeWidth="2" strokeDasharray="7 5" opacity=".5" />
              </svg>
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-xs text-slate-500">{tr("Your trip")}</p>
              <p className="text-sm font-semibold leading-snug">{trip.name}</p>
              <p className="text-xs text-slate-600">{onIt.length ? trn(onIt.length, "{0} report on this road today", "{0} reports on this road today") : tr("No reports on this road today")}</p>
            </div>
          </div>
          {onIt.length > 0 && <ReportList reports={onIt.slice(0, 2)} area={null} />}
          {danger && isDangerous(danger) && <RoadDanger road={road} d={danger} link />}
          <div className="grid grid-cols-2 gap-2 lg:flex">
            <button
              type="button"
              onClick={() => {
                setSheet("arrived");
                setWatched(endTrip(watched));
              }}
              className="h-11 lg:px-5 rounded-xl bg-green-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-green-700"
            >
              <HeartHandshake size={16} aria-hidden="true" />
              {tr("I've arrived")}
            </button>
            <button type="button" onClick={() => setSheet("leaving")} className="h-11 lg:px-5 rounded-xl border border-slate-300 bg-white text-sm font-semibold hover:bg-slate-50">
              {tr("Tell my people")}
            </button>
          </div>
        </section>
      )}
      {sheet && <ImSafeSheet key={sheet} message={message} heading={sheet === "arrived" ? tr("You've arrived. Tell your people") : tr("Tell your people you're travelling")} onClose={() => setSheet(null)} />}
    </>
  );
}
