// "Your area": safety level this week, what happens most and when, and hotspots on a map.
import { Link } from "react-router-dom";
import { House, BellRing, MapPin, TrendingDown, TrendingUp, Minus } from "lucide-react";
import { Circle, MapContainer, TileLayer, Tooltip } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { useAppState } from "../state/appState";
import { DAYS, LEVELS, TIMES, WEEKS } from "../lib/areaSummary";
import { useAreaSummary } from "../lib/useAreaSummary";
import { getCategory, reportTitle } from "../constants/categories";
import { timeAgo } from "../lib/format";
import { CategoryIcon } from "../components/ui";
import PageHeader from "../components/shell/PageHeader";
import { HowLink } from "../components/Explainer";
import { tr } from "../i18n";
import { CardsSkeleton, LoadingNote } from "../components/Skeleton";

const TONE = {
  green: "bg-green-50 border-green-200 text-green-900",
  blue: "bg-blue-50 border-blue-200 text-blue-900",
  orange: "bg-orange-50 border-orange-200 text-orange-900",
  slate: "bg-slate-50 border-slate-200 text-slate-800",
};
const card = "bg-white border border-slate-200 rounded-[20px] p-4";

function Bars({ values, labels, peak, color = "#2563eb" }) {
  const max = Math.max(1, ...values);
  return (
    <div className="flex items-end gap-1.5 h-24" role="img" aria-label={labels.map((l, i) => `${l}: ${values[i]}`).join(", ")}>
      {values.map((v, i) => (
        <div key={labels[i]} className="flex-1 flex flex-col items-center gap-1 min-w-0">
          <span className="text-[10px] tabular-nums text-slate-500">{v || ""}</span>
          <div className="w-full rounded-t-md" style={{ height: `${Math.max(4, (v / max) * 64)}px`, background: i === peak ? color : "#cbd5e1" }} />
          <span className={`text-[11px] truncate ${i === peak ? "font-bold text-ink" : "text-slate-500"}`}>{labels[i]}</span>
        </div>
      ))}
    </div>
  );
}

export default function AreaPage() {
  const { area, openAreaPicker } = useAppState();
  const { summary: s, status } = useAreaSummary(area);

  if (!area)
    return (
      <div className="max-w-lg md:max-w-2xl lg:max-w-page mx-auto px-4 lg:px-8 pt-[calc(20px+env(safe-area-inset-top))] lg:pt-8 pb-nav space-y-4">
        <PageHeader title={tr("Your area")} subtitle={tr("How safe it's been lately")} />
        <div className={`${card} text-center space-y-3`}>
          <MapPin size={32} className="mx-auto text-blue-600" aria-hidden="true" />
          <p className="text-sm text-slate-600">{tr("Choose your area to see how it's been this week.")}</p>
          <button type="button" onClick={openAreaPicker} className="h-11 px-5 rounded-xl bg-blue-600 text-white font-semibold">
            {tr("Choose your area")}
          </button>
        </div>
      </div>
    );

  const level = s ? LEVELS[s.level] : null;
  const TrendIcon = s?.level === "busy" ? TrendingUp : s?.level === "calm" || s?.level === "quiet" ? TrendingDown : Minus;
  const typeMax = Math.max(1, ...(s?.types || []).map((t) => t.count));

  return (
    <div className="max-w-lg md:max-w-2xl lg:max-w-page mx-auto px-4 lg:px-8 pt-[calc(20px+env(safe-area-inset-top))] lg:pt-8 pb-nav space-y-3.5">
      <PageHeader title={tr("Your area")} subtitle={tr("{0} · last {1} weeks", tr(area.label), WEEKS)} />
      {status === "loading" && (
        <>
          <LoadingNote />
          <CardsSkeleton cards={4} />
        </>
      )}
      {s && status !== "loading" && (
        <div className="space-y-3.5 xl:space-y-0 xl:columns-2 xl:gap-6 xl:[&>*]:break-inside-avoid xl:[&>*]:mb-5">
          <section className={`border rounded-[20px] p-4 ${TONE[level.tone]}`} aria-label={tr("Safety level this week")}>
            <p className="text-xs font-semibold uppercase tracking-wide opacity-70">{tr("This week")}</p>
            <div className="mt-1 flex items-center gap-2">
              <TrendIcon size={24} aria-hidden="true" />
              <p className="text-2xl font-bold">{tr(level.label)}</p>
            </div>
            <p className="mt-1 text-sm opacity-90">
              {tr(level.text)} <HowLink id="level">{tr("How is this worked out?")}</HowLink>
            </p>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="bg-white/70 rounded-xl py-2">
                <p className="text-xl font-bold tabular-nums">{s.week}</p>
                <p className="text-[11px] opacity-80">{tr("reports")}</p>
              </div>
              <div className="bg-white/70 rounded-xl py-2">
                <p className="text-xl font-bold tabular-nums">{s.weekUrgent}</p>
                <p className="text-[11px] opacity-80">{tr("urgent")}</p>
              </div>
              <div className="bg-white/70 rounded-xl py-2">
                <p className="text-xl font-bold tabular-nums">{s.usual ?? "–"}</p>
                <p className="text-[11px] opacity-80">{tr("a usual week")}</p>
              </div>
            </div>
            {s.latestUrgent && (
              <Link to={`/report/${s.latestUrgent.id}`} className="mt-3 block text-[13px] font-semibold underline underline-offset-2">
                {tr("Latest urgent: {0} · {1}", tr(reportTitle(s.latestUrgent)), timeAgo(s.latestUrgent.createdAt))}
              </Link>
            )}
          </section>
          {s.total === 0 ? (
            <div className={`${card} text-sm text-slate-600 text-center`}>{tr("No reports in {0} in the last {1} weeks.", tr(area.label), WEEKS)}</div>
          ) : (
            <div className="contents">
              <section className={`${card} max-xl:!mt-3.5 xl:mb-5 xl:break-inside-avoid`} aria-labelledby="most-title">
                <h2 id="most-title" className="text-[15px] font-bold mb-2.5">
                  {tr("What happens most")}
                </h2>
                <ul className="space-y-2">
                  {s.types.slice(0, 5).map((t) => {
                    const cat = getCategory(t.value);
                    return (
                      <li key={t.value} className="flex items-center gap-2.5">
                        <span className="h-8 w-8 shrink-0 rounded-lg flex items-center justify-center text-white" style={{ background: cat.colorHex }}>
                          <CategoryIcon typeValue={cat.value} size={16} />
                        </span>
                        <span className="w-32 shrink-0 text-[13px] font-semibold truncate">{tr(cat.short)}</span>
                        <span className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                          <span className="block h-full rounded-full" style={{ width: `${(t.count / typeMax) * 100}%`, background: cat.colorHex }} />
                        </span>
                        <span className="w-6 text-right text-[13px] tabular-nums text-slate-600">{t.count}</span>
                      </li>
                    );
                  })}
                </ul>
              </section>
              <section className={`${card} max-xl:!mt-3.5 xl:mb-5 xl:break-inside-avoid`} aria-labelledby="when-title">
                <h2 id="when-title" className="text-[15px] font-bold">
                  {tr("When it happens")}
                </h2>
                <p className="text-xs text-slate-500 mb-3">
                  {s.peakDay >= 0 && s.peakTime >= 0
                    ? tr(
                        "Most reports come on {0}, and in the {1} ({2}).",
                        ["Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays", "Sundays"][s.peakDay],
                        TIMES[s.peakTime].label.toLowerCase(),
                        tr(TIMES[s.peakTime].hours),
                      )
                    : tr("Not enough reports yet to see a pattern.")}
                </p>
                <Bars values={s.byDay} labels={DAYS.map((d) => tr(d))} peak={s.peakDay} />
                <div className="mt-4">
                  <Bars values={s.byTime} labels={TIMES.map((t) => t.label)} peak={s.peakTime} color="#7c3aed" />
                </div>
              </section>
              <section className={`${card} max-xl:!mt-3.5 xl:mb-5 xl:break-inside-avoid`} aria-labelledby="spots-title">
                <h2 id="spots-title" className="text-[15px] font-bold">
                  {tr("Hotspots")}
                </h2>
                <p className="text-xs text-slate-500 mb-3">{tr("Places with more than one report in the last {0} weeks.", WEEKS)}</p>
                {s.hotspots.length === 0 ? (
                  <p className="text-sm text-slate-600">{tr("No hotspots: reports here are spread out.")}</p>
                ) : (
                  <>
                    <div className="h-56 rounded-2xl overflow-hidden border border-slate-200 mb-3">
                      <MapContainer
                        bounds={s.hotspots.map((h) => [h.lat, h.lng]).concat([[area.lat, area.lng]])}
                        boundsOptions={{ padding: [30, 30], maxZoom: 15 }}
                        scrollWheelZoom={false}
                        className="h-full w-full"
                      >
                        <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                        {s.hotspots.map((h, i) => (
                          <Circle key={i} center={[h.lat, h.lng]} radius={120 + h.count * 40} pathOptions={{ color: h.urgent ? "#dc2626" : "#ea580c", fillOpacity: 0.3, weight: 2 }}>
                            <Tooltip>{tr("{0}: {1} reports", h.name, h.count)}</Tooltip>
                          </Circle>
                        ))}
                      </MapContainer>
                    </div>
                    <ol className="space-y-2">
                      {s.hotspots.map((h, i) => (
                        <li key={i} className="flex items-center gap-2.5 text-[13px]">
                          <span className="h-6 w-6 shrink-0 rounded-full bg-orange-100 text-orange-800 font-bold text-xs flex items-center justify-center">{i + 1}</span>
                          <span className="flex-1 min-w-0">
                            <span className="block truncate font-semibold">{h.name}</span>
                            <span className="block text-xs text-slate-500">
                              {tr("{0} reports{1} · mostly {2}", h.count, h.urgent ? tr(" · {0} urgent", h.urgent) : "", getCategory(h.topType).short.toLowerCase())}
                            </span>
                          </span>
                        </li>
                      ))}
                    </ol>
                  </>
                )}
              </section>
            </div>
          )}
          <Link to="/place" className={`${card} flex items-center gap-3`}>
            <span className="h-10 w-10 shrink-0 rounded-xl bg-green-50 text-green-700 flex items-center justify-center">
              <House size={20} aria-hidden="true" />
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-semibold">{tr("Check a place")}</span>
              <span className="block text-xs text-slate-500">{tr("Thinking of moving? See the past year.")}</span>
            </span>
          </Link>
          <Link to="/alerts?settings" className={`${card} flex items-center gap-3`}>
            <span className="h-10 w-10 shrink-0 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
              <BellRing size={20} aria-hidden="true" />
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-semibold">{tr("Get a daily summary")}</span>
              <span className="block text-xs text-slate-500">{tr("A notification at 7 pm with the day's reports in the areas you watch. Turn it on in Alerts.")}</span>
            </span>
          </Link>
          <button type="button" onClick={openAreaPicker} className="w-full text-sm font-semibold text-blue-700 py-1">
            {tr("Change area")}
          </button>
        </div>
      )}
    </div>
  );
}
