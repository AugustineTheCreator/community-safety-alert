// Nearby: map of reports around your area, with a panel listing them.
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronUp, LocateFixed, Loader2, Search, X } from "lucide-react";
import { CATEGORIES, getSeverity } from "../constants/categories";
import { useAppState } from "../state/appState";
import { stillHeld } from "../lib/heldRule";
import { useVisibleReports } from "../lib/useVisibleReports";
import { distanceKm, getMyPosition } from "../lib/geo";
import { isOver } from "../lib/community";
import { searchPlaces } from "../lib/placeSearch";
import { LAGOS } from "../lib/mapIcons";
import ReportsMap from "../components/ReportsMap";
import ReportRow from "../components/ReportRow";
import PillSelect from "../components/PillSelect";
import { tr, trn } from "../i18n";
import { RowsSkeleton } from "../components/Skeleton";

const RADII = [1, 5, 10, 25, 50].map((km) => ({ value: String(km), label: `Within ${km} km` }));
const TIMES = [
  { value: "1", label: "Last 24 h" },
  { value: "3", label: "Last 3 days" },
  { value: "7", label: "Last 7 days" },
];
const TYPES = [{ value: "all", label: "All types" }, { value: "urgent", label: "Urgent only" }, ...CATEGORIES.map((c) => ({ value: c.value, label: c.short }))];

export default function NearbyPage() {
  const { area } = useAppState();
  const [center, setCenter] = useState(() => (area ? { lat: area.lat, lng: area.lng, label: area.label } : null));
  const [me, setMe] = useState(null);
  const [radius, setRadius] = useState(() => String([1, 5, 10, 25, 50].find((k) => k >= (area?.radiusKm || 10)) || 50));
  const [days, setDays] = useState("1");
  const [type, setType] = useState("all");
  const [expanded, setExpanded] = useState(false);
  const [selected, setSelected] = useState(null);
  const [q, setQ] = useState("");
  const [results, setResults] = useState([]);
  const [noAnswer, setNoAnswer] = useState(false);
  const [locating, setLocating] = useState(false);
  const { reports, status } = useVisibleReports(Number(days), { held: true });

  // No area chosen: start from the person's location if they allow it.
  useEffect(() => {
    if (center) return;
    getMyPosition()
      .then((p) => {
        setMe(p);
        setCenter({ ...p, label: "Your location" });
      })
      .catch(() => setCenter({ lat: LAGOS[0], lng: LAGOS[1], label: "Lagos" }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (q.trim().length < 3) {
      setResults([]);
      setNoAnswer(false);
      return;
    }
    let cancelled = false;
    const t = setTimeout(() => {
      searchPlaces(q, center)
        .then(({ results: r, failed }) => {
          if (cancelled) return;
          setResults(r);
          setNoAnswer(failed || !r.length ? (failed ? "failed" : "none") : false);
        })
        .catch(() => {
          if (cancelled) return;
          setResults([]);
          setNoAnswer("failed");
        });
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const km = Number(radius);
  const list = useMemo(() => {
    if (!center) return [];
    return reports
      .filter((r) => r.coords && distanceKm(center, r.coords) <= km)
      .filter((r) => (type === "all" ? true : type === "urgent" ? getSeverity(r.severity).rank >= 3 && !stillHeld(r) : r.typeValue === type))
      .sort((a, b) => Number(isOver(a)) - Number(isOver(b)));
  }, [reports, center, km, type]);

  const gpsArea = center ? { ...center, kind: "gps" } : null;

  async function locate() {
    setLocating(true);
    try {
      const p = await getMyPosition();
      setMe(p);
      setCenter({ ...p, label: "Your location" });
    } catch {
      /* stay where we are */
    } finally {
      setLocating(false);
    }
  }

  return (
    // Desktop: the list is a column on the left and the map fills the rest.
    <div className="fixed inset-0 lg:left-[264px]">
      <div className="absolute inset-0 z-0 lg:left-[360px] xl:left-[408px]">{center && <ReportsMap reports={list} center={center} radiusKm={km} me={me} onSelect={(r) => setSelected(r)} zoomControl={false} />}</div>
      {/* Search and filters */}
      <div className="absolute inset-x-0 top-0 z-[600] px-3 pt-[calc(12px+env(safe-area-inset-top))] pointer-events-none lg:left-[376px] xl:left-[424px] lg:px-5 lg:pt-5">
        <div className="max-w-lg mx-auto space-y-2 pointer-events-auto lg:mx-0">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search size={18} className="absolute z-10 left-3.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" aria-hidden="true" />
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={center?.label ? tr("Search a place · {0}", tr(center.label)) : tr("Search a place")}
                aria-label={tr("Search a place")}
                className="glass w-full h-12 rounded-full pl-10 pr-10 text-[15px] shadow-[0_6px_20px_rgba(15,23,42,0.12)] focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              {q && (
                <button type="button" onClick={() => setQ("")} aria-label={tr("Clear")} className="absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8 flex items-center justify-center text-slate-500">
                  <X size={16} aria-hidden="true" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={locate}
              aria-label={tr("Go to my location")}
              className="glass h-12 w-12 shrink-0 rounded-full flex items-center justify-center shadow-[0_6px_20px_rgba(15,23,42,0.12)]"
            >
              {locating ? <Loader2 size={19} className="animate-spin" aria-hidden="true" /> : <LocateFixed size={19} className="text-blue-600" aria-hidden="true" />}
            </button>
          </div>
          {noAnswer && !results.length && q.trim().length >= 3 && (
            <p role="status" className="bg-white rounded-2xl shadow-lg px-3.5 py-3 text-sm text-slate-600">
              {noAnswer === "failed" ? tr("The place search isn't answering") : tr("No places found. Try a nearby landmark, or pick on the map.")}
            </p>
          )}
          {results.length > 0 && (
            <ul className="bg-white rounded-2xl shadow-lg overflow-hidden divide-y divide-slate-100">
              {results.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setCenter({ lat: r.lat, lng: r.lng, label: r.title });
                      setQ("");
                      setResults([]);
                    }}
                    className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50"
                  >
                    <span className="block text-sm font-semibold">{tr(r.title)}</span>
                    {r.detail && <span className="block text-xs text-slate-500 truncate">{tr(r.detail)}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
            <PillSelect glass label={tr("Distance")} value={radius} onChange={setRadius} options={RADII} />
            <PillSelect glass label={tr("Time")} value={days} onChange={setDays} options={TIMES} />
            <PillSelect glass label={tr("Type")} value={type} onChange={setType} options={TYPES} active={type !== "all"} />
          </div>
        </div>
      </div>
      {/* Panel */}
      <section
        aria-label={tr("Reports near you")}
        className={`absolute inset-x-0 z-[600] bottom-0 bg-white rounded-t-[26px] shadow-[0_-10px_30px_rgba(15,23,42,0.12)] pb-[calc(100px+env(safe-area-inset-bottom))] ${
          expanded ? "max-h-[72vh]" : "max-h-[42vh]"
        } flex flex-col transition-[max-height] lg:top-0 lg:right-auto lg:max-h-none lg:rounded-none lg:pb-2 lg:w-[360px] xl:w-[408px] lg:shadow-[6px_0_24px_rgba(15,23,42,0.08)] lg:border-r lg:border-slate-200`}
      >
        <button type="button" onClick={() => setExpanded((e) => !e)} className="w-full pt-2.5 pb-1.5 px-4 shrink-0 lg:pt-5 lg:pb-3 lg:pointer-events-none" aria-expanded={expanded}>
          <span aria-hidden="true" className="block w-10 h-[5px] rounded-full bg-slate-300 mx-auto mb-2 lg:hidden" />
          <span className="flex items-center justify-between">
            <span className="text-base font-bold inline-flex items-center gap-2">
              <span className={`live-dot ${status === "loading" ? "text-blue-600" : "text-green-600"}`} aria-hidden="true" />
              {status === "loading"
                ? tr("Loading reports…")
                : trn(list.length, "{0} report {1}", "{0} reports {1}", center?.label === "Your location" || area ? tr("near you") : tr("near {0}", tr(center?.label) || ""))}
            </span>
            <ChevronUp size={18} className={`text-slate-400 transition lg:hidden ${expanded ? "rotate-180" : ""}`} aria-hidden="true" />
          </span>
        </button>
        <div className="overflow-y-auto px-1">
          {selected && list.some((r) => r.id === selected.id) && (
            <div className="mx-3 mb-2 rounded-2xl border-2 border-blue-600 overflow-hidden">
              <ul>
                <ReportRow report={selected} area={gpsArea} />
              </ul>
            </div>
          )}
          {status === "loading" && <RowsSkeleton rows={5} />}
          {status === "ready" && list.length === 0 && <p className="px-4 py-3 text-sm text-slate-600">{tr("Nothing reported here in this time. Try a wider distance or a longer time.")}</p>}
          <ul className="divide-y divide-slate-100">
            {list
              .filter((r) => r.id !== selected?.id)
              .map((r) => (
                <ReportRow key={r.id} report={r} area={gpsArea} />
              ))}
          </ul>
          <Link to="/reports" className="block text-center py-3 text-sm font-semibold text-blue-700">
            {tr("See all reports on the platform")}
          </Link>
        </div>
      </section>
    </div>
  );
}
