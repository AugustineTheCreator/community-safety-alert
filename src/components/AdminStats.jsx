// Admin Stats tab: users, reports, areas and top reporters.
// Loads everything once when opened. "Refresh stats" reloads and also updates reporter badges.
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDownRight, ArrowRight, ArrowUpRight, Loader2, RefreshCw } from "lucide-react";
import { collection, getDocs } from "firebase/firestore";
import { CircleMarker, MapContainer, TileLayer, Tooltip, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { db } from "../firebase";
import { AREA_LEVELS, DAY, areaStats, reportStats, userStats } from "../lib/stats";
import { BADGES, reporterStats, saveBadges } from "../lib/reputation";
import { LAGOS } from "../lib/mapIcons";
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
function DayBars({ data, color, label }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  const total = data.reduce((n, d) => n + d.count, 0);
  return (
    <div className={card}>
      <div className="flex items-baseline justify-between mb-3">
        <p className="text-sm font-semibold">{label}</p>
        <p className="text-xs text-slate-500">{total} in 30 days</p>
      </div>
      <div className="flex items-end gap-[3px] h-28" role="img" aria-label={`${label}: ${total} in the last 30 days`}>
        {data.map((d) => (
          <div key={d.t} className="flex-1 h-full flex items-end" title={`${d.label}: ${d.count}`}>
            <div className="w-full rounded-t-[3px]" style={{ height: `${d.count ? Math.max(4, (d.count / max) * 100) : 0}%`, background: color }} />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] text-slate-500">
        <span>{data[0]?.label}</span>
        <span>Today</span>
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

const AREA_PERIODS = [
  { value: 30, label: "Last 30 days" },
  { value: 90, label: "Last 3 months" },
  { value: 365, label: "Last 12 months" },
  { value: 0, label: "All time" },
];

const selectClass = "h-10 px-3 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500";

export default function AdminStats() {
  const [data, setData] = useState(null); // { reports, visits, profiles, at }
  const [status, setStatus] = useState("loading");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const [areaDays, setAreaDays] = useState(90);
  const [level, setLevel] = useState("hood");

  const load = useCallback(async () => {
    const [inc, vis, prof] = await Promise.all([
      getDocs(collection(db, "incidents")),
      getDocs(collection(db, "visits")),
      getDocs(collection(db, "profiles")),
    ]);
    const next = {
      reports: inc.docs.map((d) => ({ id: d.id, ...d.data() })),
      visits: vis.docs.map((d) => ({ id: d.id, ...d.data() })),
      profiles: Object.fromEntries(prof.docs.map((d) => [d.id, d.data()])),
      at: new Date(),
    };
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
      const rows = reporterStats(fresh.reports);
      const n = await saveBadges(rows, fresh.profiles);
      setNotice({ kind: "success", text: n ? `Stats refreshed. Badges updated for ${n} reporter${n === 1 ? "" : "s"}.` : "Stats refreshed. Badges were already up to date." });
      await load(); // pick up the saved badges
      setStatus("ready");
    } catch (err) {
      console.error("Refresh failed:", err);
      setNotice({ kind: "error", text: err.code === "permission-denied" ? "Couldn't save badges: the new Firestore rules may not be published yet." : "Couldn't refresh. Check your connection and try again." });
    } finally {
      setBusy(false);
    }
  };

  const now = data?.at?.getTime() || 0;
  const users = useMemo(() => (data ? userStats(data.visits, now) : null), [data, now]);
  const reps = useMemo(() => (data ? reportStats(data.reports, now) : null), [data, now]);
  const reporters = useMemo(() => (data ? reporterStats(data.reports, now) : []), [data, now]);
  const areas = useMemo(() => {
    if (!data) return null;
    const inWindow = areaDays ? data.reports.filter((r) => (r.createdAt?.toMillis?.() || 0) >= now - areaDays * DAY) : data.reports;
    return areaStats(inWindow, level, now);
  }, [data, areaDays, level, now]);

  if (status === "loading") return <p className="text-slate-500">Loading stats…</p>;
  if (status === "error")
    return <Message kind="error">Couldn't load stats. If this is the first time, the new Firestore rules may not be published yet.</Message>;

  const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : "–");
  const savedBadge = (uid) => data.profiles[uid]?.badge || "none";

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] text-slate-600">
          Updated {data.at.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}. Visitor numbers start from when this feature went live.
        </p>
        <button
          type="button"
          onClick={refresh}
          disabled={busy}
          className="h-10 px-4 rounded-xl bg-blue-600 text-white text-sm font-semibold inline-flex items-center gap-2 hover:bg-blue-700 disabled:opacity-60"
        >
          {busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <RefreshCw size={16} aria-hidden="true" />}
          Refresh stats and badges
        </button>
      </div>
      {notice && <Message kind={notice.kind} onClose={() => setNotice(null)}>{notice.text}</Message>}

      <Section title="People" subtitle="Everyone who opened the app, guests included">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <Tile label="All users" value={users.total} hint={`${users.members} members · ${users.guests} guests`} />
          <Tile label="New this week" value={users.newWeek} hint={`${users.newMonth} in 30 days`} tone="text-blue-700" />
          <Tile label="Active today" value={users.activeDay} hint="Opened the app in the last 24 hours" />
          <Tile label="Active this week" value={users.activeWeek} hint={`${users.activeMonth} in 30 days`} />
          <Tile label="Returning" value={users.returning} hint={`${pct(users.returning, users.total)} came back on another day`} tone="text-green-700" />
          <Tile label="Guests who signed up" value={users.converted} hint="Started as a guest, then made an account" />
          <Tile label="Reporters" value={reporters.length} hint="Members who sent at least one report" />
          <Tile label="Trusted or top" value={reporters.filter((r) => r.badge !== "none").length} hint="Reporters with a badge" tone="text-violet-700" />
        </div>
        <DayBars data={users.newPerDay} color="#2563eb" label="New users per day" />
      </Section>

      <Section title="Reports" subtitle="All time, including hidden ones">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <Tile label="All reports" value={reps.total} hint={`${reps.week} this week · ${reps.month} in 30 days`} />
          <Tile label="Verified by moderators" value={pct(reps.accurate, reps.total)} hint={`${reps.accurate} verified or resolved`} tone="text-green-700" />
          <Tile label="Marked false" value={reps.falseCount} hint={pct(reps.falseCount, reps.total) + " of reports"} tone="text-rose-700" />
          <Tile label="Waiting for review" value={reps.waiting} tone="text-amber-700" />
          <Tile label="Confirmed by people" value={reps.confirmed} hint="At least one person said it's real" />
          <Tile label="From guests" value={reps.guest} hint="Quick reports, unverified" />
        </div>
        <DayBars data={reps.perDay} color="#dc2626" label="Reports per day" />
        <div className="grid gap-3 lg:grid-cols-3">
          <Bars title="What gets reported" rows={reps.byCategory.map((c) => ({ label: c.short, count: c.count, color: c.colorHex }))} />
          <Bars title="Time of day" rows={reps.byTime} color="#0f172a" />
          <Bars title="By month (seasons)" rows={reps.byMonth} color="#7c3aed" />
        </div>
      </Section>

      <Section
        title="Areas"
        subtitle="Where reports come from. Arrows compare the last 30 days with the 30 days before."
        action={
          <div className="flex gap-2">
            <select aria-label="Area level" value={level} onChange={(e) => setLevel(e.target.value)} className={selectClass}>
              {AREA_LEVELS.map((l) => (
                <option key={l.value} value={l.value}>
                  {l.label}
                </option>
              ))}
            </select>
            <select aria-label="Area period" value={areaDays} onChange={(e) => setAreaDays(Number(e.target.value))} className={selectClass}>
              {AREA_PERIODS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
        }
      >
        {areas.rows.length === 0 ? (
          <p className={`${card} text-sm text-slate-600`}>No reports with an area in this period.</p>
        ) : (
          <>
            <AreaMap rows={areas.rows} />
            <div className={`${card} p-0 overflow-x-auto`}>
              <table className="w-full text-[13px]">
                <thead className="text-left text-xs text-slate-500">
                  <tr className="border-b border-slate-100">
                    <th className="px-3.5 py-2.5 font-medium">Area</th>
                    <th className="px-2 py-2.5 font-medium text-right">Reports</th>
                    <th className="px-2 py-2.5 font-medium text-right">Verified</th>
                    <th className="hidden sm:table-cell px-2 py-2.5 font-medium text-right">Urgent</th>
                    <th className="px-2 py-2.5 font-medium">Trend</th>
                    <th className="px-3.5 py-2.5 font-medium">Mostly</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {areas.rows.slice(0, 30).map((a) => {
                    const T = TREND[a.trend];
                    return (
                      <tr key={a.key}>
                        <td className="px-3.5 py-2.5">
                          <p className="font-semibold">{a.name}</p>
                          {a.state && level !== "state" && <p className="text-[11px] text-slate-500">{a.state}</p>}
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
                        <td className="px-3.5 py-2.5 whitespace-nowrap">
                          {a.topCategory && (
                            <span className="inline-flex items-center gap-1.5">
                              <span className="h-2 w-2 rounded-full" style={{ background: a.topCategory.colorHex }} />
                              {a.topCategory.short}
                              <span className="text-slate-500">{Math.round(a.topShare * 100)}%</span>
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {areas.untagged > 0 && (
              <p className="text-xs text-slate-500">
                {areas.untagged} older report{areas.untagged === 1 ? " doesn't" : "s don't"} have this level saved. New reports save state, LGA and neighbourhood.
              </p>
            )}
          </>
        )}
      </Section>

      <Section title="Top reporters" subtitle="Members only, ranked by reports moderators verified. Only admins see this list.">
        {reporters.length === 0 ? (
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
                {reporters.slice(0, 25).map((r, i) => {
                  const shown = BADGES[savedBadge(r.uid)];
                  const next = BADGES[r.badge];
                  const stale = r.badge !== savedBadge(r.uid);
                  return (
                    <tr key={r.uid} className={r.falseCount > 0 ? "bg-rose-50/50" : ""}>
                      <td className="px-3.5 py-2.5 tabular-nums text-slate-500">{i + 1}</td>
                      <td className="px-2 py-2.5">
                        <p className="font-semibold">{r.name}</p>
                        <p className="text-[11px] text-slate-500">
                          {shown ? <span className={`inline-block rounded-full px-1.5 font-semibold ${shown.className}`}>{shown.short}</span> : "No badge"}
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
          Badges change only when you press Refresh.
        </p>
      </Section>
    </div>
  );
}
