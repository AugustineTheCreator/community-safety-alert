// All reports on the platform: search, filters, list or map.
import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { List, Map as MapIcon, Search, SearchX } from "lucide-react";
import { CATEGORIES, getSeverity } from "../constants/categories";
import { STATES } from "../constants/places";
import { areaFromState, inArea } from "../lib/area";
import { confirmCount, isOver } from "../lib/community";
import { useVisibleReports } from "../lib/useVisibleReports";
import { searchReports } from "../lib/search";
import { useAppState } from "../state/appState";
import PageHeader from "../components/shell/PageHeader";
import PillSelect from "../components/PillSelect";
import ReportsMap from "../components/ReportsMap";
import { ReportList } from "../components/ReportRow";
import { Message } from "../components/ui";
import { tr, trn } from "../i18n";
import { useIsDesktop } from "../lib/useIsDesktop";
import { ListSkeleton } from "../components/Skeleton";

const TIMES = [
  { value: "7", label: "7 days" },
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
  { value: "all", label: "All time" },
];
const SORTS = [
  { value: "newest", label: "Newest" },
  { value: "urgent", label: "Most urgent" },
  { value: "confirmed", label: "Most confirmed" },
];
const TYPES = [{ value: "all", label: "All types" }, ...CATEGORIES.map((c) => ({ value: c.value, label: c.short }))];
const PAGE = 30;

export default function AllReportsPage() {
  const { area } = useAppState();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  // Opened from the search button: search everything, from all time.
  const fromSearch = params.has("search");
  const [where, setWhere] = useState("all");
  const [type, setType] = useState("all");
  const [time, setTime] = useState(fromSearch ? "all" : "30");
  const [sort, setSort] = useState("newest");
  const [q, setQ] = useState(params.get("q") || "");
  const [view, setView] = useState("list");
  const [shown, setShown] = useState(PAGE);
  const { reports, status } = useVisibleReports(time === "all" ? null : Number(time));
  // Desktop shows the list and the map side by side.
  const desktop = useIsDesktop();
  const showList = desktop || view === "list";
  const showMap = desktop || view === "map";

  const AREAS = [{ value: "all", label: "All areas" }, ...(area ? [{ value: "mine", label: area.label }] : []), ...STATES.map((s) => ({ value: `state:${s.name}`, label: s.name }))];
  const chosenArea = where === "mine" ? area : where.startsWith("state:") ? areaFromState(STATES.find((s) => `state:${s.name}` === where)) : null;

  const list = useMemo(() => {
    const searching = q.trim().length > 0;
    const out = searchReports(
      reports.filter((r) => !chosenArea || inArea(r, chosenArea)).filter((r) => type === "all" || r.typeValue === type),
      q,
    );
    // Searching: best matches first, unless another order was chosen.
    if (searching && sort === "newest") return out;
    if (sort === "urgent") out.sort((a, b) => getSeverity(b.severity).rank - getSeverity(a.severity).rank);
    if (sort === "confirmed") out.sort((a, b) => confirmCount(b) - confirmCount(a));
    // Active reports first; over ones keep their order below.
    return [...out.filter((r) => !isOver(r)), ...out.filter(isOver)];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reports, where, type, q, sort, area]);

  const scope = chosenArea ? `in ${chosenArea.label}` : "across Nigeria";

  return (
    <div className="max-w-2xl lg:max-w-page mx-auto px-4 lg:px-8 pt-[calc(20px+env(safe-area-inset-top))] lg:pt-8 pb-nav space-y-3">
      <PageHeader title={tr("All reports")} subtitle={tr("Everything reported on the platform")} back={desktop ? null : -1} />
      <div className="relative">
        <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        <input
          type="search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setShown(PAGE);
          }}
          placeholder={tr("Search reports, places, news…")}
          autoFocus={fromSearch}
          aria-label={tr("Search reports")}
          className="w-full h-12 rounded-2xl border border-slate-200 bg-white pl-10 pr-3 text-[15px] focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4">
        <PillSelect label={tr("Area")} value={where} onChange={setWhere} options={AREAS} active={where !== "all"} />
        <PillSelect label={tr("Type")} value={type} onChange={setType} options={TYPES} active={type !== "all"} />
        <PillSelect label={tr("Time")} value={time} onChange={setTime} options={TIMES} />
        <PillSelect label={tr("Sort")} value={sort} onChange={setSort} options={SORTS} />
      </div>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-slate-700">{status === "ready" ? trn(list.length, "{0} report {1}", "{0} reports {1}", scope) : tr("Loading…")}</p>
        <div role="tablist" aria-label={tr("View")} className="flex bg-slate-200 rounded-full p-[3px] lg:hidden">
          {[
            ["list", "List", List],
            ["map", "Map", MapIcon],
          ].map(([v, label, Icon]) => (
            <button
              key={v}
              role="tab"
              aria-selected={view === v}
              type="button"
              onClick={() => setView(v)}
              className={`h-8 px-3.5 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5 ${view === v ? "bg-white text-ink shadow-sm" : "text-slate-600"}`}
            >
              <Icon size={15} aria-hidden="true" />
              {tr(label)}
            </button>
          ))}
        </div>
      </div>
      {status === "error" && <Message kind="error">{tr("Reports can't be loaded right now. Check your connection.")}</Message>}
      {status === "loading" && <ListSkeleton rows={7} note={false} />}
      {status === "ready" && list.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-[20px] p-6 text-center text-slate-600">
          <SearchX size={36} className="mx-auto mb-2 text-slate-300" aria-hidden="true" />
          <p className="text-sm">{tr("No reports match. Try another area, type or a longer time.")}</p>
          {q.trim() && time !== "all" && (
            <button type="button" onClick={() => setTime("all")} className="mt-2 text-sm font-semibold text-blue-700">
              {tr("Search all time")}
            </button>
          )}
        </div>
      )}
      <div className="lg:grid lg:grid-cols-2 lg:gap-6 lg:items-start space-y-3 lg:space-y-0">
      {status === "ready" && list.length > 0 && showList && (
        <div className="space-y-3">
          <ReportList reports={list.slice(0, shown)} area={null} />
          {list.length > shown && (
            <button type="button" onClick={() => setShown((n) => n + PAGE)} className="w-full h-12 rounded-2xl border border-slate-300 bg-white font-semibold">
              {tr("Show more ({0} left)", list.length - shown)}
            </button>
          )}
        </div>
      )}
      {status === "ready" && showMap && (list.length > 0 || !desktop) && (
        <div className="h-[62vh] min-h-[360px] rounded-[20px] overflow-hidden border border-slate-200 lg:sticky lg:top-6 lg:h-[calc(100vh-48px)] lg:col-start-2">
          <ReportsMap reports={list} center={chosenArea} radiusKm={chosenArea?.radiusKm} onSelect={(r) => navigate(`/report/${r.id}`)} />
        </div>
      )}
      </div>
    </div>
  );
}
