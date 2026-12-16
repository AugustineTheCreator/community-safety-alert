// Admin Stats tab: a chosen period's people, reports, types, areas, weekly summary and top
// reporters, each exportable as CSV. Loads everything once when opened.
// "Refresh stats and badges" reloads and also saves reporter badges.
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDownRight, ArrowRight, ArrowUpRight, ChevronDown, Download, Loader2, RefreshCw } from "lucide-react";
import { CircleMarker, MapContainer, TileLayer, Tooltip, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { AREA_LEVELS, DAY, RANGES, areaStats, inRange, reportStats, typeBreakdown, weekly } from "../lib/stats";
import { BADGES, effectiveBadge, reporterStats, saveBadges } from "../lib/reputation";
import { isBinned } from "../lib/bin";
import { buildPeople, dateText, durationText, loadAdminData, median, reviewDelays } from "../lib/adminData";
import { downloadCsv, tsDate } from "../lib/csv";
import { getCategory, getSeverity, getStatus, SEVERITIES, STATUSES } from "../constants/categories";
import { confirmCount, flagCount, overCount } from "../lib/community";
import { LAGOS } from "../lib/mapIcons";
import { useAuth } from "../auth/authContext";
import { ReportList } from "./ReportRow";
import { Message } from "./ui";

const card = "bg-white border border-slate-200 rounded-[20px] p-4";

function Tile({ label, value, hint, tone = "text-ink" }) {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl px-3.5 py-3">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={`mt-0.5 text-2xl font-bold tabular-nums ${tone}`}>{value}</p>
      {hint && <p className="text-[11px] text-slate-500 leading-snug">{hint}</p>}
    </div>
  );
}

function ExportButton({ onClick, label = "Export CSV" }) {
  return (
    <button type="button" onClick={onClick} className="h-9 px-3 rounded-xl border border-slate-300 bg-white text-[13px] font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50">
      <Download size={15} aria-hidden="true" />
      {label}
    </button>
  );
}

function Section({ title, subtitle, children, action }) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold">{title}</h2>
          {subtitle && <p className="text-[13px] text-slate-600">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

// Columns for a day-by-day count (last 30 days).
function DayBars({ data, color, label, span = "30 days" }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  const total = data.reduce((n, d) => n + d.count, 0);
  return (
    <div className={card}>
      <div className="flex items-baseline justify-between mb-3">
        <p className="text-sm font-semibold">{label}</p>
        <p className="text-xs text-slate-500">{total} in {span}</p>
      </div>
      <div className="flex items-end gap-[3px] h-28" role="img" aria-label={`${label}: ${total} in ${span}`}>
        {data.map((d) => (
          <div key={d.t} className="flex-1 h-full flex items-end" title={`${d.label}: ${d.count}`}>
            <div className="w-full rounded-t-[3px]" style={{ height: `${d.count ? Math.max(4, (d.count / max) * 100) : 0}%`, background: color }} />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] text-slate-500">
        <span>{data[0]?.label}</span>
        <span>{data[data.length - 1]?.label === "This week" ? "This week" : "Today"}</span>
      </div>
    </div>
  );
}

// Horizontal bars: [{ label, count, color?, hint? }]
function Bars({ title, rows, color = "#2563eb" }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <div className={card}>
      <p className="text-sm font-semibold mb-3">{title}</p>
      <ul className="space-y-2">
        {rows.map((r) => (
          <li key={r.label} className="flex items-center gap-2 text-[13px]">
            <span className="w-28 shrink-0 truncate">
              {r.label}
              {r.hint && <span className="block text-[11px] text-slate-500">{r.hint}</span>}
            </span>
            <div className="flex-1 h-2.5 bg-slate-100 rounded-full overflow-hidden">
              <div className="h-full rounded-full" style={{ width: `${(r.count / max) * 100}%`, background: r.color || color }} />
            </div>
            <span className="w-8 text-right tabular-nums text-slate-700">{r.count}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function FitAreas({ points }) {
  const map = useMap();
  const key = points.map((p) => p.join(",")).join("|");
  useEffect(() => {
    if (points.length === 1) map.setView(points[0], 13);
    else if (points.length > 1) map.fitBounds(points, { padding: [30, 30] });
    const t = setTimeout(() => map.invalidateSize(), 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map]);
  return null;
}

function AreaMap({ rows }) {
  const placed = rows.filter((r) => r.center).slice(0, 60);
  const max = Math.max(1, ...placed.map((r) => r.total));
  return (
    <div className="h-72 rounded-[20px] overflow-hidden border border-slate-200 bg-slate-100">
      <MapContainer center={LAGOS} zoom={10} scrollWheelZoom={false} className="h-full w-full">
        <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <FitAreas points={placed.map((r) => [r.center.lat, r.center.lng])} />
        {placed.map((r) => (
          <CircleMarker
            key={r.key}
            center={[r.center.lat, r.center.lng]}
            radius={8 + 22 * Math.sqrt(r.total / max)}
            pathOptions={{ color: "#b91c1c", weight: 1, fillColor: "#ef4444", fillOpacity: 0.35 }}
          >
            <Tooltip>
              {r.name}: {r.total} report{r.total === 1 ? "" : "s"}
            </Tooltip>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  );
}

const TREND = {
  up: { icon: ArrowUpRight, className: "text-red-700", label: "More than the 30 days before" },
  down: { icon: ArrowDownRight, className: "text-green-700", label: "Fewer than the 30 days before" },
  same: { icon: ArrowRight, className: "text-slate-500", label: "Same as the 30 days before" },
};

const selectClass = "h-10 px-3 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500";
const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : "–");
const ms = (ts) => (ts?.toMillis ? ts.toMillis() : 0);

const REPORT_COLUMNS = (delays) => [
  { label: "Report ID", value: (r) => r.id },
  { label: "Created", value: (r) => tsDate(r.createdAt) },
  { label: "Type", value: (r) => getCategory(r.typeValue).label },
  { label: "Severity", value: (r) => getSeverity(r.severity).label },
  { label: "Status", value: (r) => getStatus(r.status).label },
  { label: "Hidden", value: (r) => (r.hidden ? "Yes" : "No") },
  { label: "Description", value: (r) => r.description },
  { label: "Place", value: (r) => r.locationName },
  { label: "Address", value: (r) => r.location },
  { label: "Neighbourhood", value: (r) => r.area?.hood || "" },
  { label: "LGA / city", value: (r) => r.area?.lga || "" },
  { label: "State", value: (r) => r.area?.state || "" },
  { label: "Latitude", value: (r) => r.coords?.lat ?? "" },
  { label: "Longitude", value: (r) => r.coords?.lng ?? "" },
  { label: "Reporter type", value: (r) => (r.reporterKind === "guest" ? "Guest" : r.reporterKind === "member" ? "Member" : "Older report") },
  { label: "Reporter ID", value: (r) => r.userId || "" },
  { label: "Reporter name", value: (r) => r.reporterName || "" },
  { label: "Name hidden", value: (r) => (r.hideName ? "Yes" : "No") },
  { label: "Quick report", value: (r) => (r.quick ? "Yes" : "No") },
  { label: "Confirmations", value: (r) => confirmCount(r) },
  { label: "Said it's over", value: (r) => overCount(r) },
  { label: "Flagged false", value: (r) => flagCount(r) },
  { label: "Ended by reporter", value: (r) => tsDate(r.endedAt) || "" },
  { label: "Minutes to first review", value: (r) => (delays[r.id] !== undefined ? Math.round(delays[r.id] / 60000) : "") },
];

export default function AdminStats() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [status, setStatus] = useState("loading");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const [range, setRange] = useState(30);
  const [level, setLevel] = useState("hood");
  const [withBin, setWithBin] = useState(false);
  const [openArea, setOpenArea] = useState(null);

  const load = useCallback(async () => {
    const next = await loadAdminData();
    setData(next);
    return next;
  }, []);

  useEffect(() => {
    load()
      .then(() => setStatus("ready"))
      .catch((err) => {
        console.error("Stats load failed:", err);
        setStatus("error");
      });
  }, [load]);

  const refresh = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const fresh = await load();
      const n = await saveBadges(reporterStats(fresh.reports.filter((r) => !isBinned(r))), fresh.profiles);
      setNotice({ kind: "success", text: n ? `Stats refreshed. Badges updated for ${n} reporter${n === 1 ? "" : "s"}.` : "Stats refreshed. Badges were already up to date." });
      await load();
      setStatus("ready");
    } catch (err) {
      console.error("Refresh failed:", err);
      setNotice({ kind: "error", text: err.code === "permission-denied" ? "Couldn't save badges: the new Firestore rules may not be published yet." : "Couldn't refresh. Check your connection and try again." });
    } finally {
      setBusy(false);
    }
  };

  const now = data?.at?.getTime() || 0;
  const v = useMemo(() => {
    if (!data) return null;
    const people = buildPeople(data, user?.uid);
    const delays = reviewDelays(data);
    // Reports in the Bin are left out unless the admin chooses to include them.
    const pool = withBin ? data.reports : data.reports.filter((r) => !isBinned(r));
    const reports = pool.filter((r) => inRange(ms(r.createdAt), range, now));
    const days = range || Math.max(1, Math.ceil((now - Math.min(now, ...pool.map((r) => ms(r.createdAt) || now))) / DAY));
    const newPeople = people.filter((p) => inRange(p.joined, range, now));
    const reporters = reporterStats(data.reports.filter((r) => !isBinned(r)), now).map((r) => ({ ...r, shown: effectiveBadge(r.badge, data.profiles[r.uid]) }));
    const reviewTimes = reports.map((r) => delays[r.id]).filter((x) => x !== undefined);
    return {
      people,
      delays,
      reports,
      days,
      rs: reportStats(reports, now),
      newPeople,
      newMembers: people.filter((p) => p.member && inRange(p.memberSince, range, now)).length,
      active: people.filter((p) => p.lastSeen && inRange(p.lastSeen, range, now)).length,
      returning: people.filter((p) => p.days >= 2).length,
      converted: people.filter((p) => p.member && p.memberSince && p.firstSeen && p.memberSince - p.firstSeen > 60000).length,
      reviewMedian: median(reviewTimes),
      reviewed: reviewTimes.length,
      types: typeBreakdown(reports, delays),
      weeks: weekly(pool, people, 12, now),
      reporters,
      areas: areaStats(reports, level, now),
      perDayUsers: (() => {
        const all = reportStats([], now).perDay.map((d) => ({ ...d }));
        for (const p of people) {
          const i = all.findIndex((d) => p.joined >= d.t && p.joined < d.t + DAY);
          if (i >= 0) all[i].count += 1;
        }
        return all;
      })(),
      binned: data.reports.filter(isBinned).length,
    };
  }, [data, range, level, now, user?.uid, withBin]);

  if (status === "loading") return <p className="text-slate-500">Loading stats…</p>;
  if (status === "error")
    return <Message kind="error">Couldn't load stats. If this is the first time, the new Firestore rules may not be published yet.</Message>;

  const rangeLabel = RANGES.find((r) => r.value === range).label.toLowerCase();
  const { rs } = v;
  const weekCols = [
    { label: "Week starting", value: (w) => new Date(w.from).toLocaleDateString("en-CA") },
    { label: "New users", value: (w) => w.newUsers },
    { label: "New members", value: (w) => w.newMembers },
    { label: "Last seen that week", value: (w) => w.active },
    { label: "Reports", value: (w) => w.reports },
    { label: "Verified or resolved", value: (w) => w.accurate },
    { label: "Marked false", value: (w) => w.falseCount },
    { label: "From guests", value: (w) => w.guest },
  ];

  return (
    <div className="space-y-7">
      <div className={`${card} flex flex-wrap items-center justify-between gap-3`}>
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="stats-range" className="text-sm font-semibold">
            Period
          </label>
          <select id="stats-range" value={range} onChange={(e) => setRange(Number(e.target.value))} className={selectClass}>
            {RANGES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
          {v.binned > 0 && (
            <label className="inline-flex items-center gap-1.5 text-[13px] text-slate-700">
              <input type="checkbox" checked={withBin} onChange={(e) => setWithBin(e.target.checked)} className="h-4 w-4 rounded" />
              Include {v.binned} in the Bin
            </label>
          )}
          <span className="hidden sm:inline text-[12px] text-slate-500">Updated {data.at.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <ExportButton onClick={() => downloadCsv("reports", v.reports, REPORT_COLUMNS(v.delays))} label={`Export ${v.reports.length} reports`} />
          <button
            type="button"
            onClick={refresh}
            disabled={busy}
            className="h-9 px-3 rounded-xl bg-blue-600 text-white text-[13px] font-semibold inline-flex items-center gap-1.5 hover:bg-blue-700 disabled:opacity-60"
          >
            {busy ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <RefreshCw size={15} aria-hidden="true" />}
            Refresh stats and badges
          </button>
        </div>
      </div>
      {notice && <Message kind={notice.kind} onClose={() => setNotice(null)}>{notice.text}</Message>}

      <Section title="At a glance" subtitle={`For the ${rangeLabel}. Visitor numbers start from 15 Dec 2026.`}>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <Tile label="New users" value={v.newPeople.length} hint={`${v.newMembers} became members`} tone="text-blue-700" />
          <Tile label="Active users" value={v.active} hint="Opened the app in this period" />
          <Tile label="Reports" value={rs.total} hint={`${(rs.total / v.days).toFixed(1)} a day on average`} />
          <Tile label="Median time to review" value={durationText(v.reviewMedian)} hint={`${v.reviewed} of ${rs.total} reports reviewed`} />
          <Tile label="Verified by moderators" value={pct(rs.accurate, rs.total)} hint={`${rs.accurate} verified or resolved`} tone="text-green-700" />
          <Tile label="Marked false" value={rs.falseCount} hint={`${pct(rs.falseCount, rs.total)} of reports`} tone="text-rose-700" />
          <Tile label="Waiting for review" value={rs.waiting} tone="text-amber-700" />
          <Tile label="Confirmed by people" value={pct(rs.confirmed, rs.total)} hint={`${rs.confirmed} had at least one confirmation`} />
        </div>
      </Section>

      <Section title="People" subtitle="All time. Open the People tab for the full list, actions and export.">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <Tile label="All users" value={v.people.length} hint={`${v.people.filter((p) => p.member).length} members · ${v.people.filter((p) => !p.member).length} guests`} />
          <Tile label="Returning" value={v.returning} hint={`${pct(v.returning, v.people.length)} came back on another day`} tone="text-green-700" />
          <Tile label="Guests who signed up" value={v.converted} hint="Started as a guest, then made an account" />
          <Tile label="Reporters" value={v.reporters.length} hint={`${v.reporters.filter((r) => r.shown !== "none").length} with a badge`} tone="text-violet-700" />
          <Tile label="Moderators" value={v.people.filter((p) => p.moderator).length} />
          <Tile label="Suspended" value={v.people.filter((p) => p.suspended).length} tone="text-rose-700" />
        </div>
        <DayBars data={v.perDayUsers} color="#2563eb" label="New users per day" />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold">Newest people ({rangeLabel})</p>
          <ExportButton
            onClick={() =>
              downloadCsv("new-people", v.newPeople, [
                { label: "User ID", value: (p) => p.uid },
                { label: "Name", value: (p) => p.name },
                { label: "Email", value: (p) => p.email },
                { label: "Type", value: (p) => (p.member ? "Member" : "Guest") },
                { label: "Joined", value: (p) => (p.joined ? new Date(p.joined) : "") },
                { label: "Last seen", value: (p) => (p.lastSeen ? new Date(p.lastSeen) : "") },
                { label: "Reports", value: (p) => p.reports },
              ])
            }
          />
        </div>
        <ul className={`${card} p-0 divide-y divide-slate-100`}>
          {[...v.newPeople].sort((a, b) => b.joined - a.joined).slice(0, 10).map((p) => (
            <li key={p.uid} className="px-3.5 py-2.5 flex items-center gap-3 text-[13px]">
              <span className="flex-1 min-w-0">
                <span className="block font-semibold truncate">{p.label}</span>
                <span className="block text-[11px] text-slate-500 truncate">{p.email || (p.member ? "Member" : "Guest")}</span>
              </span>
              <span className="text-slate-600 whitespace-nowrap">{dateText(p.joined)}</span>
              <span className="w-16 text-right text-slate-600 tabular-nums">{p.reports} rep.</span>
            </li>
          ))}
          {v.newPeople.length === 0 && <li className="px-3.5 py-4 text-sm text-slate-500">Nobody new in this period.</li>}
        </ul>
      </Section>

      <Section title="Weekly summary" subtitle="The last 12 weeks, Monday to Sunday" action={<ExportButton onClick={() => downloadCsv("weekly-summary", v.weeks, weekCols)} />}>
        <div className={`${card} p-0 overflow-x-auto`}>
          <table className="w-full text-[13px]">
            <thead className="text-left text-xs text-slate-500">
              <tr className="border-b border-slate-100">
                <th className="px-3.5 py-2.5 font-medium">Week of</th>
                <th className="px-2 py-2.5 font-medium text-right">New users</th>
                <th className="hidden sm:table-cell px-2 py-2.5 font-medium text-right">New members</th>
                <th className="px-2 py-2.5 font-medium text-right">Reports</th>
                <th className="px-2 py-2.5 font-medium text-right">Verified</th>
                <th className="px-3.5 py-2.5 font-medium text-right">False</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {v.weeks.map((w) => (
                <tr key={w.from}>
                  <td className="px-3.5 py-2 whitespace-nowrap">{new Date(w.from).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{w.newUsers}</td>
                  <td className="hidden sm:table-cell px-2 py-2 text-right tabular-nums">{w.newMembers}</td>
                  <td className="px-2 py-2 text-right tabular-nums font-semibold">{w.reports}</td>
                  <td className="px-2 py-2 text-right tabular-nums text-green-700">{w.accurate}</td>
                  <td className={`px-3.5 py-2 text-right tabular-nums ${w.falseCount ? "text-rose-700 font-semibold" : ""}`}>{w.falseCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="Reports" subtitle={`The ${rangeLabel}, including hidden ones`}>
        {range !== 0 && range <= 30 && <DayBars data={rs.perDay} color="#dc2626" label="Reports per day" />}
        <div className="grid gap-3 lg:grid-cols-3">
          <Bars title="Severity" rows={SEVERITIES.map((s) => ({ label: s.label, count: v.reports.filter((r) => getSeverity(r.severity).value === s.value).length, color: { low: "#94a3b8", medium: "#f59e0b", high: "#ea580c", critical: "#dc2626" }[s.value] }))} color="#ea580c" />
          <Bars title="Status" rows={STATUSES.map((s) => ({ label: s.label, count: v.reports.filter((r) => getStatus(r.status).value === s.value).length }))} color="#0f766e" />
          <Bars
            title="Who reported"
            rows={[
              { label: "Members", count: v.reports.filter((r) => r.reporterKind === "member").length },
              { label: "Guests", count: v.reports.filter((r) => r.reporterKind === "guest").length },
              { label: "Older reports", count: v.reports.filter((r) => !r.reporterKind).length },
              { label: "Name hidden", count: v.reports.filter((r) => r.reporterKind === "member" && r.hideName).length },
            ]}
            color="#2563eb"
          />
          <Bars title="Time of day" rows={rs.byTime} color="#0f172a" />
          <Bars title="By month (seasons)" rows={rs.byMonth} color="#7c3aed" />
          <Bars title="Day of week" rows={["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((label, i) => ({ label, count: v.reports.filter((r) => (new Date(ms(r.createdAt)).getDay() + 6) % 7 === i).length }))} color="#0891b2" />
        </div>
      </Section>

      <Section
        title="By type"
        subtitle="How often each kind of incident is reported, how trustworthy and urgent it is, and how fast it gets reviewed"
        action={
          <ExportButton
            onClick={() =>
              downloadCsv("report-types", v.types, [
                { label: "Type", value: (t) => t.label },
                { label: "Reports", value: (t) => t.count },
                { label: "Verified or resolved", value: (t) => t.accurate },
                { label: "Marked false", value: (t) => t.falseCount },
                { label: "High or critical", value: (t) => t.urgent },
                { label: "Confirmed by people", value: (t) => t.confirmed },
                { label: "Median minutes to review", value: (t) => (t.medianReview === null ? "" : Math.round(t.medianReview / 60000)) },
              ])
            }
          />
        }
      >
        <div className={`${card} p-0 overflow-x-auto`}>
          <table className="w-full text-[13px]">
            <thead className="text-left text-xs text-slate-500">
              <tr className="border-b border-slate-100">
                <th className="px-3.5 py-2.5 font-medium">Type</th>
                <th className="px-2 py-2.5 font-medium text-right">Reports</th>
                <th className="px-2 py-2.5 font-medium text-right">Verified</th>
                <th className="px-2 py-2.5 font-medium text-right">False</th>
                <th className="hidden sm:table-cell px-2 py-2.5 font-medium text-right">Urgent</th>
                <th className="hidden md:table-cell px-2 py-2.5 font-medium text-right">Confirmed</th>
                <th className="hidden md:table-cell px-3.5 py-2.5 font-medium text-right">Review time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {v.types.map((t) => (
                <tr key={t.value} className={t.count ? "" : "text-slate-400"}>
                  <td className="px-3.5 py-2 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full" style={{ background: t.colorHex }} />
                      {t.short}
                    </span>
                  </td>
                  <td className="px-2 py-2 text-right tabular-nums font-semibold">{t.count}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{t.count ? pct(t.accurate, t.count) : "–"}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{t.count ? pct(t.falseCount, t.count) : "–"}</td>
                  <td className="hidden sm:table-cell px-2 py-2 text-right tabular-nums">{t.urgent}</td>
                  <td className="hidden md:table-cell px-2 py-2 text-right tabular-nums">{t.confirmed}</td>
                  <td className="hidden md:table-cell px-3.5 py-2 text-right tabular-nums">{durationText(t.medianReview)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section
        title="Areas"
        subtitle={`Where reports come from (${rangeLabel}). Tap an area to see its reports. Arrows compare the last 30 days with the 30 days before.`}
        action={
          <div className="flex flex-wrap gap-2">
            <select aria-label="Area level" value={level} onChange={(e) => setLevel(e.target.value)} className={selectClass}>
              {AREA_LEVELS.map((l) => (
                <option key={l.value} value={l.value}>
                  {l.label}
                </option>
              ))}
            </select>
            <ExportButton
              onClick={() =>
                downloadCsv(`areas-${level}`, v.areas.rows, [
                  { label: "Area", value: (a) => a.name },
                  { label: "State", value: (a) => a.state },
                  { label: "Reports", value: (a) => a.total },
                  { label: "Verified or resolved", value: (a) => a.accurate },
                  { label: "High or critical", value: (a) => a.urgent },
                  { label: "Last 30 days", value: (a) => a.recent },
                  { label: "30 days before", value: (a) => a.before },
                  { label: "Most common type", value: (a) => a.topCategory?.label || "" },
                  { label: "Share of most common type", value: (a) => `${Math.round(a.topShare * 100)}%` },
                  { label: "Centre latitude", value: (a) => a.center?.lat.toFixed(5) ?? "" },
                  { label: "Centre longitude", value: (a) => a.center?.lng.toFixed(5) ?? "" },
                ])
              }
            />
          </div>
        }
      >
        {v.areas.rows.length === 0 ? (
          <p className={`${card} text-sm text-slate-600`}>No reports with an area in this period.</p>
        ) : (
          <>
            <AreaMap rows={v.areas.rows} />
            <div className={`${card} p-0 overflow-x-auto`}>
              <table className="w-full text-[13px]">
                <thead className="text-left text-xs text-slate-500">
                  <tr className="border-b border-slate-100">
                    <th className="px-3.5 py-2.5 font-medium">Area</th>
                    <th className="px-2 py-2.5 font-medium text-right">Reports</th>
                    <th className="px-2 py-2.5 font-medium text-right">Verified</th>
                    <th className="hidden sm:table-cell px-2 py-2.5 font-medium text-right">Urgent</th>
                    <th className="px-2 py-2.5 font-medium">Trend</th>
                    <th className="hidden sm:table-cell px-3.5 py-2.5 font-medium">Mostly</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {v.areas.rows.slice(0, 40).map((a) => {
                    const T = TREND[a.trend];
                    const isOpen = openArea === a.key;
                    return (
                      <Fragment key={a.key}>
                        <tr className="cursor-pointer hover:bg-slate-50" onClick={() => setOpenArea(isOpen ? null : a.key)}>
                          <td className="px-3.5 py-2.5">
                            <button type="button" aria-expanded={isOpen} className="flex items-center gap-1 text-left font-semibold">
                              <ChevronDown size={14} className={`shrink-0 transition ${isOpen ? "" : "-rotate-90"}`} aria-hidden="true" />
                              {a.name}
                            </button>
                            {a.state && level !== "state" && <p className="pl-5 text-[11px] text-slate-500">{a.state}</p>}
                          </td>
                          <td className="px-2 py-2.5 text-right tabular-nums font-semibold">{a.total}</td>
                          <td className="px-2 py-2.5 text-right tabular-nums">{a.accurate}</td>
                          <td className="hidden sm:table-cell px-2 py-2.5 text-right tabular-nums">{a.urgent}</td>
                          <td className="px-2 py-2.5">
                            <span className={`inline-flex items-center gap-0.5 ${T.className}`} title={T.label}>
                              <T.icon size={15} aria-hidden="true" />
                              <span className="tabular-nums">{a.recent}</span>
                              <span className="sr-only">{T.label}</span>
                            </span>
                          </td>
                          <td className="hidden sm:table-cell px-3.5 py-2.5 whitespace-nowrap">
                            {a.topCategory && (
                              <span className="inline-flex items-center gap-1.5">
                                <span className="h-2 w-2 rounded-full" style={{ background: a.topCategory.colorHex }} />
                                {a.topCategory.short}
                                <span className="text-slate-500">{Math.round(a.topShare * 100)}%</span>
                              </span>
                            )}
                          </td>
                        </tr>
                        {isOpen && (
                          <tr>
                            <td colSpan={6} className="px-3 pb-3 bg-slate-50">
                              <ReportList
                                className="mt-1"
                                area={null}
                                reports={v.reports
                                  .filter((r) => a.ids.has(r.id))
                                  .sort((x, y) => ms(y.createdAt) - ms(x.createdAt))
                                  .slice(0, 25)}
                              />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {v.areas.untagged > 0 && (
              <p className="text-xs text-slate-500">
                {v.areas.untagged} older report{v.areas.untagged === 1 ? " doesn't" : "s don't"} have this level saved. New reports save state, LGA and neighbourhood.
              </p>
            )}
          </>
        )}
      </Section>

      <Section
        title="Top reporters"
        subtitle="Members only, all time, ranked by reports moderators verified. Only admins see this list."
        action={
          <ExportButton
            onClick={() =>
              downloadCsv("reporters", v.reporters, [
                { label: "User ID", value: (r) => r.uid },
                { label: "Name", value: (r) => r.name },
                { label: "Reports", value: (r) => r.reports },
                { label: "Verified or resolved", value: (r) => r.verified },
                { label: "Verified this month", value: (r) => r.monthVerified },
                { label: "Confirmations received", value: (r) => r.confirms },
                { label: "Marked false", value: (r) => r.falseCount },
                { label: "Flags received", value: (r) => r.flags },
                { label: "Badge shown", value: (r) => BADGES[r.shown]?.label || "No badge" },
                { label: "Set by admin", value: (r) => (data.profiles[r.uid]?.override ? "Yes" : "No") },
                { label: "Last report", value: (r) => (r.lastAt ? new Date(r.lastAt) : "") },
              ])
            }
          />
        }
      >
        {v.reporters.length === 0 ? (
          <p className={`${card} text-sm text-slate-600`}>No member reports yet.</p>
        ) : (
          <div className={`${card} p-0 overflow-x-auto`}>
            <table className="w-full text-[13px]">
              <thead className="text-left text-xs text-slate-500">
                <tr className="border-b border-slate-100">
                  <th className="px-3.5 py-2.5 font-medium">#</th>
                  <th className="px-2 py-2.5 font-medium">Reporter</th>
                  <th className="px-2 py-2.5 font-medium text-right">Reports</th>
                  <th className="px-2 py-2.5 font-medium text-right">Verified</th>
                  <th className="hidden sm:table-cell px-2 py-2.5 font-medium text-right">Confirmations</th>
                  <th className="px-3.5 sm:px-2 py-2.5 font-medium text-right">False</th>
                  <th className="hidden sm:table-cell px-3.5 py-2.5 font-medium text-right">Flags</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {v.reporters.slice(0, 25).map((r, i) => {
                  const saved = data.profiles[r.uid]?.badge || "none";
                  const shown = BADGES[saved];
                  const next = BADGES[r.shown];
                  const stale = r.shown !== saved;
                  return (
                    <tr key={r.uid} className={r.falseCount > 0 ? "bg-rose-50/50" : ""}>
                      <td className="px-3.5 py-2.5 tabular-nums text-slate-500">{i + 1}</td>
                      <td className="px-2 py-2.5">
                        <p className="font-semibold">{r.name}</p>
                        <p className="text-[11px] text-slate-500">
                          {shown ? <span className={`inline-block rounded-full px-1.5 font-semibold ${shown.className}`}>{shown.short}</span> : "No badge"}
                          {data.profiles[r.uid]?.override && <span className="ml-1.5">· set by admin</span>}
                          {stale && <span className="ml-1.5 text-amber-700">→ {next ? next.short : "no badge"} after Refresh</span>}
                        </p>
                      </td>
                      <td className="px-2 py-2.5 text-right tabular-nums">{r.reports}</td>
                      <td className="px-2 py-2.5 text-right tabular-nums font-semibold text-green-700">{r.verified}</td>
                      <td className="hidden sm:table-cell px-2 py-2.5 text-right tabular-nums">{r.confirms}</td>
                      <td className={`px-3.5 sm:px-2 py-2.5 text-right tabular-nums ${r.falseCount ? "font-semibold text-rose-700" : ""}`}>{r.falseCount}</td>
                      <td className="hidden sm:table-cell px-3.5 py-2.5 text-right tabular-nums">{r.flags}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-xs text-slate-500">
          <b>Top reporter this month</b>: most reports verified this month (at least 2). <b>Trusted reporter</b>: 5+ reports, 3+ verified, none marked false.
          Automatic badges change when you press Refresh; to give or remove one by hand, open the person in the People tab.
        </p>
      </Section>
    </div>
  );
}
