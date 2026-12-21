// Stats tab, usage sections: registered accounts, active users, retention, the sign-up
// funnel, devices, where users are, how visits start and sharing. Built from the daily
// activity records, the nightly totals (daily/{day}) and the accounts snapshot.
import { useMemo } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, TriangleAlert } from "lucide-react";
import { activeTrend, addDays, dayOf, daysBetween, retentionCohorts, sumMaps, summarizeDay } from "../lib/dailyStats";
import { downloadCsv } from "../lib/csv";
import { dateText } from "../lib/adminData";
import { Bars, card, DayBars, ExportButton, Section, Tile } from "./StatsParts";
import { LANGUAGES } from "../i18n";

const ms = (ts) => (ts?.toMillis ? ts.toMillis() : 0);
const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : "–");
const DAY = 24 * 3600 * 1000;

const LABELS = {
  device: { phone: "Phone", tablet: "Tablet", computer: "Computer" },
  os: { android: "Android", ios: "iPhone / iPad", windows: "Windows", mac: "Mac", linux: "Linux / Chromebook", other: "Other" },
  source: { direct: "Typed or bookmarked", share: "A shared report link", invite: "An invite link", app: "The installed app", shortcut: "App shortcut (Report)" },
  method: { google: "Google", email: "Email and password", guest: "Guest (not signed up)" },
  channel: { phone: "Phone's share menu", whatsapp: "WhatsApp", telegram: "Telegram", x: "X", facebook: "Facebook", sms: "Text message", email: "Email", copy: "Copied link", image: "Picture" },
};
const LANGUAGE_LABELS = Object.fromEntries(LANGUAGES.map((l) => [l.code, l.beta ? `${l.name} (Beta)` : l.name]));
const rowsOf = (map, labels = {}, limit = 12) =>
  Object.entries(map)
    .filter(([k]) => k !== "unknown")
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([k, count]) => ({ label: labels[k] || k, count }));

// Three lines (daily, 7-day and 30-day active people) over the chosen days.
function ActiveChart({ points }) {
  const W = 640;
  const H = 180;
  const max = Math.max(1, ...points.map((p) => p.mau));
  const x = (i) => (points.length < 2 ? W / 2 : (i / (points.length - 1)) * (W - 8) + 4);
  const y = (v) => H - 6 - (v / max) * (H - 18);
  const line = (key) => points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p[key]).toFixed(1)}`).join(" ");
  const series = [
    { key: "mau", label: "30-day active", color: "#93c5fd" },
    { key: "wau", label: "7-day active", color: "#3b82f6" },
    { key: "dau", label: "Active that day", color: "#1e3a8a" },
  ];
  return (
    <div className={card}>
      <div className="flex flex-wrap gap-x-4 gap-y-1 mb-2 text-[12px] text-slate-600">
        {series.map((s) => (
          <span key={s.key} className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
            {s.label}
          </span>
        ))}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-44" role="img" aria-label="Active people per day">
        {[0.25, 0.5, 0.75, 1].map((f) => (
          <line key={f} x1="0" x2={W} y1={y(max * f)} y2={y(max * f)} stroke="#e2e8f0" strokeWidth="1" />
        ))}
        {series.map((s) => (
          <path key={s.key} d={line(s.key)} fill="none" stroke={s.color} strokeWidth={s.key === "dau" ? 2.5 : 2} strokeLinejoin="round" />
        ))}
      </svg>
      <div className="mt-1 flex justify-between text-[11px] text-slate-500">
        <span>{points[0] ? dateText(Date.parse(points[0].day)) : ""}</span>
        <span>highest: {max}</span>
        <span>Today</span>
      </div>
    </div>
  );
}

export default function StatsUsage({ data, range, now, rangeLabel }) {
  const v = useMemo(() => {
    const today = dayOf(now);
    // Day totals: nightly ones, then today's (and any not yet totalled) from the raw records.
    const days = {};
    for (const d of data.daily) days[d.id || d.day] = d;
    const lastTotalled = Object.keys(days).sort().pop() || "";
    const raw = {};
    for (const r of data.activity) if (r.day > lastTotalled) (raw[r.day] ||= []).push({ ...r, atMs: ms(r.at) });
    for (const [day, list] of Object.entries(raw)) days[day] = summarizeDay(day, list);

    const first = Object.keys(days).sort()[0] || today;
    const allDays = daysBetween(first < addDays(today, -365) ? addDays(today, -365) : first, today);
    const uidsByDay = Object.fromEntries(allDays.map((d) => [d, days[d]?.uids || []]));
    const trend = activeTrend(allDays, uidsByDay);
    const shown = range ? trend.slice(-Math.max(range, 7)) : trend;
    const inRangeDays = (range ? allDays.slice(-range) : allDays).map((d) => days[d]).filter(Boolean);

    // People: first day seen, and every day they came.
    const activeDays = {};
    for (const d of allDays) for (const u of uidsByDay[d]) (activeDays[u] ||= new Set()).add(d);
    const firstDay = {};
    for (const vis of data.visits) if (vis.firstSeen) firstDay[vis.id] = dayOf(ms(vis.firstSeen));
    for (const [u, set] of Object.entries(activeDays)) {
      const f = [...set].sort()[0];
      if (!firstDay[u] || f < firstDay[u]) firstDay[u] = f;
    }
    const cohorts = retentionCohorts(firstDay, activeDays, today, 8);

    const last = trend[trend.length - 1] || { dau: 0, wau: 0, mau: 0 };
    const last30 = trend.slice(-30);
    const avgDau = last30.length ? last30.reduce((n, p) => n + p.dau, 0) / last30.length : 0;

    // Accounts.
    const acc = data.accounts.filter((a) => !a.gone);
    const registered = acc.filter((a) => a.method !== "guest");
    const within = (t, d) => t && now - t < d * DAY;
    const neverBack = registered.filter((a) => ms(a.created) && now - ms(a.created) > 2 * DAY && (!ms(a.lastActive) || ms(a.lastActive) - ms(a.created) < DAY));
    const newAccounts = registered.filter((a) => !range || within(ms(a.created), range));
    const perDayNew = Array.from({ length: 30 }, (_, i) => {
      const day = addDays(today, i - 29);
      return { t: day, label: dateText(Date.parse(day)).replace(/ \d{4}$/, ""), count: registered.filter((a) => dayOf(ms(a.created)) === day).length };
    });

    // Funnel, from the People list.
    const reporters = new Set(data.reports.filter((r) => r.userId).map((r) => r.userId));
    const verifiedReporters = new Set(data.reports.filter((r) => r.userId && (r.status === "verified" || r.status === "resolved")).map((r) => r.userId));
    const everyone = new Set([...data.visits.map((x) => x.id), ...Object.keys(activeDays)]);
    const members = new Set([...Object.keys(data.members), ...data.visits.filter((x) => x.member).map((x) => x.id), ...registered.map((a) => a.id)]);
    const funnel = [
      { label: "Opened the app", count: everyone.size },
      { label: "Made an account", count: [...everyone].filter((u) => members.has(u)).length },
      { label: "Sent a report", count: [...everyone].filter((u) => reporters.has(u)).length },
      { label: "Had a report verified", count: [...everyone].filter((u) => verifiedReporters.has(u)).length },
    ];

    // Visits by weekday (person-days in range).
    const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((label) => ({ label, count: 0 }));
    for (const d of inRangeDays) weekdays[(new Date(Date.parse(d.day) + 12 * 3600e3).getUTCDay() + 6) % 7].count += d.active || 0;
    const hours = sumMaps(inRangeDays, "hours");
    const hourRows = [
      ["Night (0–5)", 0, 5],
      ["Morning (6–11)", 6, 11],
      ["Afternoon (12–16)", 12, 16],
      ["Evening (17–20)", 17, 20],
      ["Late (21–23)", 21, 23],
    ].map(([label, a, b]) => ({ label, count: Object.entries(hours).reduce((n, [h, c]) => (Number(h) >= a && Number(h) <= b ? n + c : n), 0) }));

    // Sharing.
    const shares = data.shares.filter((s) => !range || within(ms(s.at), range));
    const byChannel = shares.reduce((o, s) => ((o[s.channel] = (o[s.channel] || 0) + 1), o), {});
    const byReport = shares.filter((s) => s.reportId).reduce((o, s) => ((o[s.reportId] = (o[s.reportId] || 0) + 1), o), {});
    const topShared = Object.entries(byReport)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([id, n]) => ({ id, n, report: data.reports.find((r) => r.id === id) }));
    const sources = sumMaps(inRangeDays, "sources");

    return {
      days,
      allDays,
      shown,
      last,
      avgDau,
      cohorts,
      acc,
      registered,
      guests: acc.length - registered.length,
      neverBack,
      newAccounts,
      perDayNew,
      verified: registered.filter((a) => a.emailVerified).length,
      active7: registered.filter((a) => within(ms(a.lastActive) || ms(a.lastSignIn), 7)).length,
      active30: registered.filter((a) => within(ms(a.lastActive) || ms(a.lastSignIn), 30)).length,
      methods: registered.reduce((o, a) => ((o[a.method] = (o[a.method] || 0) + 1), o), {}),
      funnel,
      weekdays,
      hourRows,
      devices: sumMaps(inRangeDays, "devices"),
      os: sumMaps(inRangeDays, "os"),
      states: sumMaps(inRangeDays, "states"),
      places: sumMaps(inRangeDays, "places"),
      sources,
      versions: sumMaps(inRangeDays, "versions"),
      languages: sumMaps(inRangeDays, "languages"),
      installed: inRangeDays.reduce((n, d) => n + (d.installed || 0), 0),
      personDays: inRangeDays.reduce((n, d) => n + (d.active || 0), 0),
      shares,
      byChannel,
      topShared,
    };
  }, [data, range, now]);

  const nightly = data.nightly;
  const noRecords = !data.activity.length && !data.daily.length;

  const exportDaily = () =>
    downloadCsv(
      "daily-history",
      v.allDays.map((d) => ({ day: d, ...(v.days[d] || {}), ...(v.shown.find((p) => p.day === d) || {}) })),
      [
        { label: "Day", value: (r) => r.day },
        { label: "Active people", value: (r) => r.active || 0 },
        { label: "7-day active", value: (r) => r.wau ?? "" },
        { label: "30-day active", value: (r) => r.mau ?? "" },
        { label: "Members active", value: (r) => r.members || 0 },
        { label: "Guests active", value: (r) => r.guests || 0 },
        { label: "Opened from installed app", value: (r) => r.installed || 0 },
        { label: "Phones", value: (r) => r.devices?.phone || 0 },
        { label: "Computers", value: (r) => r.devices?.computer || 0 },
        { label: "Android", value: (r) => r.os?.android || 0 },
        { label: "iPhone / iPad", value: (r) => r.os?.ios || 0 },
        { label: "From shared links", value: (r) => r.sources?.share || 0 },
        { label: "From invites", value: (r) => r.sources?.invite || 0 },
        { label: "Registered accounts (total)", value: (r) => r.accounts?.total ?? "" },
        { label: "New accounts", value: (r) => r.accounts?.new ?? "" },
        { label: "New guests", value: (r) => r.accounts?.newGuests ?? "" },
        { label: "Reports", value: (r) => r.reports?.total ?? "" },
        { label: "Urgent reports", value: (r) => r.reports?.urgent ?? "" },
        { label: "Shares", value: (r) => r.shares?.total ?? "" },
        { label: "Top state", value: (r) => Object.entries(r.states || {}).filter(([k]) => k !== "unknown").sort((a, b) => b[1] - a[1])[0]?.[0] || "" },
      ]
    );

  const exportAccounts = () =>
    downloadCsv("accounts", v.acc, [
      { label: "User ID", value: (a) => a.id },
      { label: "Name", value: (a) => data.members[a.id]?.name || "" },
      { label: "Email", value: (a) => data.members[a.id]?.email || "" },
      { label: "Sign-in method", value: (a) => LABELS.method[a.method] || a.method },
      { label: "Created", value: (a) => (ms(a.created) ? new Date(ms(a.created)) : "") },
      { label: "Last sign-in", value: (a) => (ms(a.lastSignIn) ? new Date(ms(a.lastSignIn)) : "") },
      { label: "Last active", value: (a) => (ms(a.lastActive) ? new Date(ms(a.lastActive)) : "") },
      { label: "Email verified", value: (a) => (a.emailVerified ? "Yes" : "No") },
      { label: "Disabled", value: (a) => (a.disabled ? "Yes" : "No") },
    ]);

  return (
    <>
      <div className={`${card} flex items-start gap-2.5 text-[13px]`}>
        {nightly?.ok ? (
          <CheckCircle2 size={18} className="text-green-600 shrink-0 mt-0.5" aria-hidden="true" />
        ) : (
          <TriangleAlert size={18} className="text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
        )}
        <p className="text-slate-700">
          {nightly ? (
            nightly.ok ? (
              <>Nightly stats job last ran {dateText(ms(nightly.lastRun))}: {nightly.accounts} accounts checked.</>
            ) : (
              <>The nightly stats job failed on its last run: {nightly.error}</>
            )
          ) : (
            <>Registered accounts and long-term history start once the nightly stats job is set up (one Firebase key in GitHub). Daily visits are already being recorded.</>
          )}
          {noRecords && " No daily visits recorded yet: they start with this update."}
        </p>
      </div>

      <Section
        title="Registered accounts"
        subtitle="All time, from Firebase sign-ins. Guests are visitors who haven't signed up."
        action={<ExportButton onClick={exportAccounts} label={`Export ${v.acc.length} accounts`} />}
      >
        {v.acc.length === 0 ? (
          <p className={`${card} text-sm text-slate-600`}>No account snapshot yet. It appears after the nightly job's first run.</p>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <Tile label="Registered" value={v.registered.length} hint={`${v.guests} guest accounts too`} tone="text-blue-700" />
              <Tile label={`New (${rangeLabel})`} value={v.newAccounts.length} />
              <Tile label="Active last 7 days" value={v.active7} hint={`${v.active30} in the last 30 days`} tone="text-green-700" />
              <Tile label="Email verified" value={pct(v.verified, v.registered.length)} hint={`${v.verified} of ${v.registered.length}`} />
              <Tile label="Signed up, never came back" value={v.neverBack.length} hint="No activity after their first day" tone="text-amber-700" />
            </div>
            <div className="grid gap-3 lg:grid-cols-2">
              <Bars title="Sign-in method" rows={rowsOf(v.methods, LABELS.method)} color="#2563eb" />
              <DayBars data={v.perDayNew} color="#2563eb" label="New accounts per day" />
            </div>
          </>
        )}
      </Section>

      <Section
        title="Active users"
        subtitle="People who opened the app, counted once a day. Stickiness = average daily ÷ 30-day active."
        action={<ExportButton onClick={exportDaily} label="Export daily history" />}
      >
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <Tile label="Today" value={v.last.dau} tone="text-blue-700" />
          <Tile label="Last 7 days" value={v.last.wau} />
          <Tile label="Last 30 days" value={v.last.mau} />
          <Tile label="Stickiness" value={pct(v.avgDau, v.last.mau)} hint={`${v.avgDau.toFixed(1)} a day on average`} tone="text-violet-700" />
        </div>
        {v.shown.length > 1 && <ActiveChart points={v.shown} />}
        <div className="grid gap-3 lg:grid-cols-2">
          <Bars title={`Visits by weekday (${rangeLabel})`} rows={v.weekdays} color="#0891b2" />
          <Bars title={`Time of first visit (${rangeLabel})`} rows={v.hourRows} color="#0f172a" />
        </div>
      </Section>

      <Section title="Coming back" subtitle="For people who first came in each week: how many returned. Blank until enough time has passed.">
        <div className={`${card} p-0 overflow-x-auto`}>
          <table className="w-full text-[13px]">
            <thead className="text-left text-xs text-slate-500">
              <tr className="border-b border-slate-100">
                <th className="px-3.5 py-2.5 font-medium">First came, week of</th>
                <th className="px-2 py-2.5 font-medium text-right">People</th>
                <th className="px-2 py-2.5 font-medium text-right">Next day</th>
                <th className="px-2 py-2.5 font-medium text-right">Within a week</th>
                <th className="px-3.5 py-2.5 font-medium text-right">8–30 days later</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {v.cohorts.map((c) => (
                <tr key={c.week}>
                  <td className="px-3.5 py-2 whitespace-nowrap">{dateText(Date.parse(c.week)).replace(/ \d{4}$/, "")}</td>
                  <td className="px-2 py-2 text-right tabular-nums font-semibold">{c.people}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{c.d1Due ? pct(c.d1, c.d1Due) : "–"}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{c.w1Due ? pct(c.w1, c.w1Due) : "–"}</td>
                  <td className="px-3.5 py-2 text-right tabular-nums">{c.m1Due ? pct(c.m1, c.m1Due) : "–"}</td>
                </tr>
              ))}
              {v.cohorts.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-3.5 py-4 text-slate-500">
                    Not enough visits yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="From first visit to trusted reporter" subtitle="All time. Each step shows how many people made it from the step before.">
        <div className={`${card} space-y-2.5`}>
          {v.funnel.map((f, i) => {
            const top = v.funnel[0].count || 1;
            const prev = i ? v.funnel[i - 1].count : f.count;
            return (
              <div key={f.label}>
                <div className="flex justify-between text-[13px]">
                  <span className="font-semibold">{f.label}</span>
                  <span className="tabular-nums">
                    {f.count}
                    {i > 0 && <span className="text-slate-500"> · {pct(f.count, prev)} of the step before</span>}
                  </span>
                </div>
                <div className="mt-1 h-3 rounded-full bg-slate-100 overflow-hidden">
                  <div className="h-full rounded-full bg-blue-600" style={{ width: `${(f.count / top) * 100}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </Section>

      <Section title="Devices" subtitle={`Daily visits in the ${rangeLabel}, so someone who came on 3 days counts 3 times.`}>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <Tile label="Daily visits" value={v.personDays} />
          <Tile label="From the installed app" value={pct(v.installed, v.personDays)} hint={`${v.installed} visits`} tone="text-green-700" />
        </div>
        <div className="grid gap-3 lg:grid-cols-3">
          <Bars title="Device" rows={rowsOf(v.devices, LABELS.device)} color="#2563eb" />
          <Bars title="System" rows={rowsOf(v.os, LABELS.os)} color="#7c3aed" />
          <Bars title="App version" rows={rowsOf(v.versions, {}, 6)} color="#64748b" />
        </div>
      </Section>

      <Section title="Languages" subtitle={`Daily visits in the ${rangeLabel} by the app language people used. Days before languages were added count as English.`}>
        <div className="grid gap-3 lg:grid-cols-2">
          <Bars title="Language" rows={rowsOf(v.languages, LANGUAGE_LABELS)} color="#0d9488" />
        </div>
      </Section>

      <Section title="Where users are" subtitle={`From the area each person chose in the app (never their exact location), ${rangeLabel}.`}>
        <div className="grid gap-3 lg:grid-cols-2">
          <Bars title="State" rows={rowsOf(v.states)} color="#dc2626" />
          <Bars title="Area picked from the list" rows={rowsOf(v.places)} color="#ea580c" />
        </div>
      </Section>

      <Section title="How visits start and sharing" subtitle={`${rangeLabel}. Shares count each time someone shares a report or invites people.`}>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <Tile label="Shares" value={v.shares.length} tone="text-blue-700" />
          <Tile label="Visits from shared links" value={v.sources.share || 0} hint={`${v.sources.invite || 0} from invites`} tone="text-green-700" />
        </div>
        <div className="grid gap-3 lg:grid-cols-2">
          <Bars title="How visits started" rows={rowsOf(v.sources, LABELS.source)} color="#0f766e" />
          <Bars title="Shared to" rows={rowsOf(v.byChannel, LABELS.channel)} color="#16a34a" />
        </div>
        {v.topShared.length > 0 && (
          <div className={`${card} p-0`}>
            <p className="px-3.5 pt-3 text-sm font-semibold">Most shared reports</p>
            <ul className="divide-y divide-slate-100">
              {v.topShared.map((t) => (
                <li key={t.id} className="px-3.5 py-2.5 flex items-center gap-3 text-[13px]">
                  <Link to={`/report/${t.id}`} className="flex-1 min-w-0 truncate text-blue-700">
                    {t.report?.description || "Report no longer available"}
                  </Link>
                  <span className="tabular-nums text-slate-600">{t.n} shares</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Section>
    </>
  );
}
