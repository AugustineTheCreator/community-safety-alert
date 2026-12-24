// Admin People tab: everyone who has used the app, with filters, CSV export, and a panel per
// person to set badges, appoint moderators, suspend, or move a guest's reports to their account.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Copy, Download, Search, ShieldCheck, UserRoundX } from "lucide-react";
import { useAuth } from "../auth/authContext";
import { buildPeople, dateText, loadAdminData } from "../lib/adminData";
import { BADGES, forgetProfile } from "../lib/reputation";
import { moveReports, setBadgeOverride, setModerator, suspend, unsuspend } from "../lib/people";
import { downloadCsv } from "../lib/csv";
import { DAY } from "../lib/stats";
import ReporterBadge from "./ReporterBadge";
import ReportRow from "./ReportRow";
import { PreviewList } from "./FullList";
import { reportFields } from "../lib/search";
import Sheet from "./shell/Sheet";
import { Message } from "./ui";
import PillSelect from "./PillSelect";
import { ListSkeleton } from "./Skeleton";

const card = "bg-white border border-slate-200 rounded-[20px]";

const GROUPS = [
  { value: "all", label: "Everyone" },
  { value: "members", label: "Members" },
  { value: "guests", label: "Guests" },
  { value: "new7", label: "Joined in the last 7 days" },
  { value: "new30", label: "Joined in the last 30 days" },
  { value: "active7", label: "Active in the last 7 days" },
  { value: "inactive30", label: "Not seen for 30+ days" },
  { value: "reporters", label: "Have reported" },
  { value: "badges", label: "Have a badge" },
  { value: "moderators", label: "Moderators" },
  { value: "suspended", label: "Suspended" },
  { value: "problem", label: "Reports marked false" },
];

const SORTS = [
  { value: "joined", label: "Newest first", fn: (a, b) => b.joined - a.joined },
  { value: "lastSeen", label: "Last active", fn: (a, b) => b.lastSeen - a.lastSeen },
  { value: "reports", label: "Most reports", fn: (a, b) => b.reports - a.reports },
  { value: "verified", label: "Most verified", fn: (a, b) => b.verified - a.verified || b.reports - a.reports },
  { value: "false", label: "Most marked false", fn: (a, b) => b.falseCount - a.falseCount || b.flags - a.flags },
  { value: "name", label: "Name A–Z", fn: (a, b) => a.label.localeCompare(b.label) },
];

const BADGE_LABEL = (b) => (BADGES[b] ? BADGES[b].label : "No badge");

const PEOPLE_COLUMNS = [
  { label: "User ID", value: (p) => p.uid },
  { label: "Name", value: (p) => p.name },
  { label: "Email", value: (p) => p.email },
  { label: "Type", value: (p) => (p.member ? "Member" : "Guest") },
  { label: "Role", value: (p) => (p.moderator ? "Moderator" : "") },
  { label: "Status", value: (p) => (p.suspended ? "Suspended" : "Active") },
  { label: "Suspension reason", value: (p) => p.suspended?.reason || "" },
  { label: "Joined", value: (p) => (p.joined ? new Date(p.joined) : "") },
  { label: "Became member", value: (p) => (p.member && p.memberSince ? new Date(p.memberSince) : "") },
  { label: "Last seen", value: (p) => (p.lastSeen ? new Date(p.lastSeen) : "") },
  { label: "Days active", value: (p) => p.days },
  { label: "Reports", value: (p) => p.reports },
  { label: "Reports in the Bin", value: (p) => p.binned },
  { label: "Verified or resolved", value: (p) => p.verified },
  { label: "Marked false", value: (p) => p.falseCount },
  { label: "Hidden", value: (p) => p.hidden },
  { label: "Confirmations received", value: (p) => p.confirms },
  { label: "Flags received", value: (p) => p.flags },
  { label: "Last report", value: (p) => (p.lastReportAt ? new Date(p.lastReportAt) : "") },
  { label: "Badge", value: (p) => BADGE_LABEL(p.badge) },
  { label: "Badge set by admin", value: (p) => (p.override ? "Yes" : "No") },
];

function Chip({ children, className }) {
  return <span className={`inline-flex items-center h-[22px] px-2 rounded-full text-[11px] font-semibold ${className}`}>{children}</span>;
}

function PersonChips({ p }) {
  return (
    <span className="flex flex-wrap gap-1">
      <Chip className={p.member ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-800"}>{p.member ? "Member" : "Guest"}</Chip>
      {p.isMe && <Chip className="bg-slate-900 text-white">You · Admin</Chip>}
      {p.moderator && <Chip className="bg-indigo-100 text-indigo-800">Moderator</Chip>}
      {p.suspended && <Chip className="bg-rose-600 text-white">Suspended</Chip>}
      {p.badge !== "none" && <Chip className={BADGES[p.badge].className}>{BADGES[p.badge].short}</Chip>}
    </span>
  );
}

function Fact({ label, value, tone = "" }) {
  return (
    <div className="rounded-xl bg-slate-50 px-3 py-2">
      <p className="text-[11px] text-slate-500">{label}</p>
      <p className={`text-sm font-semibold tabular-nums ${tone}`}>{value}</p>
    </div>
  );
}

// Full-width on phones, natural width from small tablets up.
const fieldClass =
  "block w-full h-12 px-3 rounded-xl border border-slate-300 bg-white text-[15px] focus:outline-none focus:ring-2 focus:ring-blue-500";
const buttonClass =
  "w-full sm:w-auto h-12 sm:h-11 px-5 rounded-xl text-[15px] sm:text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50";

function ActionCard({ title, hint, children }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
      <div className="space-y-1">
        <h3 className="text-[15px] font-bold">{title}</h3>
        {hint && <p className="text-xs text-slate-600 leading-relaxed">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

function PersonPanel({ person: p, members, onClose, onChanged }) {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const [badgeChoice, setBadgeChoice] = useState(p.override || "auto");
  const [badgeReason, setBadgeReason] = useState(p.profile?.overrideReason || "");
  const [suspendReason, setSuspendReason] = useState("");
  const [moveTo, setMoveTo] = useState("");

  const run = async (fn, ok) => {
    setBusy(true);
    setNotice(null);
    try {
      await fn();
      forgetProfile(p.uid);
      setNotice({ kind: "success", text: ok });
      await onChanged();
    } catch (err) {
      console.error(err);
      setNotice({ kind: "error", text: err.code === "permission-denied" ? "Not allowed. The latest Firestore rules may not be published yet." : "Couldn't save that. Try again." });
    } finally {
      setBusy(false);
    }
  };

  const autoText = p.autoBadge !== "none" ? BADGE_LABEL(p.autoBadge) : "no badge";
  const moveTargets = members.filter((m) => m.uid !== p.uid);

  return (
    <Sheet labelledBy="person-title" onClose={onClose}>
      <div className="space-y-4">
        <div className="pr-8">
          <h2 id="person-title" className="text-xl font-bold break-words">{p.label}</h2>
          {p.email && <p className="text-sm text-slate-600 break-all">{p.email}</p>}
          <button
            type="button"
            onClick={() => navigator.clipboard?.writeText(p.uid)}
            className="mt-1 inline-flex items-center gap-1 text-[11px] text-slate-500 font-mono break-all text-left"
            title="Copy user ID"
          >
            <Copy size={12} aria-hidden="true" /> {p.uid}
          </button>
          <div className="mt-2">
            <PersonChips p={p} />
          </div>
        </div>

        {notice && <Message kind={notice.kind} onClose={() => setNotice(null)}>{notice.text}</Message>}
        {p.suspended && (
          <Message kind="error">
            Suspended {p.suspended.byName ? `by ${p.suspended.byName}` : ""}: {p.suspended.reason}
          </Message>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <Fact label="Joined" value={dateText(p.joined)} />
          <Fact label="Last seen" value={dateText(p.lastSeen)} />
          <Fact label="Days active" value={p.days || "–"} />
          <Fact label="Last report" value={dateText(p.lastReportAt)} />
          <Fact label="Reports" value={p.binned ? `${p.reports} (${p.binned} in Bin)` : p.reports} />
          <Fact label="Verified" value={p.verified} tone="text-green-700" />
          <Fact label="Marked false" value={p.falseCount} tone={p.falseCount ? "text-rose-700" : ""} />
          <Fact label="Confirms · flags" value={`${p.confirms} · ${p.flags}`} />
        </div>

        <ActionCard title="Badge">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-slate-600">
            <span>Showing now:</span>
            {p.badge !== "none" ? <ReporterBadge badge={p.badge} /> : <b className="text-slate-800">No badge</b>}
            <span className="text-slate-500">{p.override ? "set by an admin" : "automatic"}</span>
          </div>
          <div role="radiogroup" aria-label="Badge" className="grid gap-2">
            {[
              { value: "auto", title: "Automatic", hint: `The rules decide. Right now they give ${autoText}.` },
              { value: "trusted", title: BADGES.trusted.label, hint: "Keeps this badge whatever the rules say." },
              { value: "top", title: BADGES.top.label, hint: "Keeps this badge whatever the rules say." },
              { value: "none", title: "No badge", hint: "Hides any badge, even one the rules would give." },
            ].map((o) => {
              const on = badgeChoice === o.value;
              return (
                <button
                  key={o.value}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setBadgeChoice(o.value)}
                  className={`w-full text-left rounded-xl border px-3.5 py-3 flex items-start gap-3 transition ${
                    on ? "border-blue-600 bg-blue-50 ring-1 ring-blue-600" : "border-slate-200 bg-white hover:bg-slate-50"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 h-[18px] w-[18px] shrink-0 rounded-full border-2 flex items-center justify-center ${on ? "border-blue-600" : "border-slate-300"}`}
                  >
                    {on && <span className="h-2 w-2 rounded-full bg-blue-600" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-slate-900">{o.title}</span>
                    <span className="block text-xs text-slate-600 mt-0.5">{o.hint}</span>
                  </span>
                </button>
              );
            })}
          </div>
          {badgeChoice !== "auto" && (
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-700">Reason (optional, shown in Activity)</span>
              <input
                value={badgeReason}
                maxLength={300}
                onChange={(e) => setBadgeReason(e.target.value)}
                placeholder="e.g. Very reliable in Ikeja"
                aria-label="Reason for the badge change"
                className={fieldClass}
              />
            </label>
          )}
          <button
            type="button"
            disabled={busy || (badgeChoice === (p.override || "auto") && badgeReason === (p.profile?.overrideReason || ""))}
            onClick={() =>
              run(
                () =>
                  setBadgeOverride(user, p, {
                    override: badgeChoice === "auto" ? null : badgeChoice,
                    reason: badgeChoice === "auto" ? "" : badgeReason,
                    current: p.profile,
                    auto: p.auto,
                  }),
                "Badge saved."
              )
            }
            className={`${buttonClass} bg-blue-600 text-white`}
          >
            Save badge
          </button>
        </ActionCard>

        {p.member && !p.isMe && (
          <ActionCard
            title="Moderator"
            hint="Moderators can verify, mark false, hide and add moderator updates. They can't edit, delete or see this page."
          >
            <button
              type="button"
              disabled={busy}
              onClick={() => run(() => setModerator(user, p, !p.moderator), p.moderator ? "No longer a moderator." : "Now a moderator. They see the Moderator dashboard next time they open the app.")}
              className={`${buttonClass} ${p.moderator ? "border border-slate-300 bg-white text-slate-800" : "bg-indigo-600 text-white"}`}
            >
              <ShieldCheck size={17} aria-hidden="true" />
              {p.moderator ? "Remove as moderator" : "Make moderator"}
            </button>
          </ActionCard>
        )}

        {!p.isMe && (
          <ActionCard
            title="Suspension"
            hint={p.suspended ? null : "They can still read the app and call for help, but can't report, confirm, flag or post updates."}
          >
            {p.suspended ? (
              <button type="button" disabled={busy} onClick={() => run(() => unsuspend(user, p), "Suspension lifted.")} className={`${buttonClass} border border-slate-300 bg-white text-slate-800`}>
                Lift suspension
              </button>
            ) : (
              <>
                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700">Reason (required)</span>
                  <textarea
                    value={suspendReason}
                    maxLength={300}
                    rows={3}
                    onChange={(e) => setSuspendReason(e.target.value)}
                    placeholder="e.g. 3 false reports in a week"
                    aria-label="Reason for suspending"
                    className="block w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-[15px] focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </label>
                <button
                  type="button"
                  disabled={busy || suspendReason.trim().length < 3}
                  onClick={() => run(() => suspend(user, p, suspendReason), "Suspended.")}
                  className={`${buttonClass} bg-rose-700 text-white`}
                >
                  <UserRoundX size={17} aria-hidden="true" />
                  Suspend
                </button>
              </>
            )}
          </ActionCard>
        )}

        {p.guestReports.length > 0 && (
          <ActionCard
            title="Move guest reports to a member"
            hint={`For someone who signed up on another phone or with a Google account they already had, so their ID changed. Their ${p.guestReports.length} guest report${p.guestReports.length === 1 ? "" : "s"} will count as the member's.`}
          >
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-700">Member</span>
              <select aria-label="Member to move reports to" value={moveTo} onChange={(e) => setMoveTo(e.target.value)} className={fieldClass}>
                <option value="">Choose the member…</option>
                {moveTargets.map((m) => (
                  <option key={m.uid} value={m.uid}>
                    {m.label}
                    {m.email && m.email !== m.label ? ` (${m.email})` : ""}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              disabled={busy || !moveTo}
              onClick={() => {
                const to = moveTargets.find((m) => m.uid === moveTo);
                run(() => moveReports(user, p, to, p.guestReports), `Moved to ${to.label}.`);
              }}
              className={`${buttonClass} bg-blue-600 text-white`}
            >
              Move reports
            </button>
          </ActionCard>
        )}

        <section className="space-y-2">
          <h3 className="text-[15px] font-bold">Reports ({p.reports})</h3>
          {p.reports === 0 ? (
            <p className="text-sm text-slate-600">No reports.</p>
          ) : (
            <div className="bg-white border border-slate-200 rounded-[20px] overflow-hidden">
              <PreviewList
                title={`${p.label}'s reports`}
                items={p.reportList}
                preview={5}
                searchFields={reportFields}
                listClass="divide-y divide-slate-100"
                pageWrapClass="bg-white border border-slate-200 rounded-[20px] overflow-hidden"
                layer="z-[1050]"
                renderItem={(r) => <ReportRow key={r.id} report={r} area={null} />}
              />
            </div>
          )}
        </section>
      </div>
    </Sheet>
  );
}

export default function AdminPeople({ initialUid = null }) {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [q, setQ] = useState("");
  const [group, setGroup] = useState("all");
  const [sort, setSort] = useState("joined");
  const [openUid, setOpenUid] = useState(initialUid);
  const [limit, setLimit] = useState(50);

  const load = useCallback(async () => {
    try {
      setData(await loadAdminData());
      setError(false);
    } catch (err) {
      console.error("People load failed:", err);
      setError(true);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const people = useMemo(() => (data ? buildPeople(data, user?.uid) : []), [data, user?.uid]);
  const now = data?.at.getTime() || 0;
  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    const inGroup = {
      all: () => true,
      members: (p) => p.member,
      guests: (p) => !p.member,
      new7: (p) => now - p.joined < 7 * DAY,
      new30: (p) => now - p.joined < 30 * DAY,
      active7: (p) => p.lastSeen && now - p.lastSeen < 7 * DAY,
      inactive30: (p) => !p.lastSeen || now - p.lastSeen >= 30 * DAY,
      reporters: (p) => p.reports > 0,
      badges: (p) => p.badge !== "none",
      moderators: (p) => p.moderator,
      suspended: (p) => p.suspended,
      problem: (p) => p.falseCount > 0,
    }[group];
    return people
      .filter(inGroup)
      .filter((p) => !term || [p.name, p.email, p.uid].some((x) => x && x.toLowerCase().includes(term)))
      .sort(SORTS.find((s) => s.value === sort).fn);
  }, [people, q, group, sort, now]);

  if (error) return <Message kind="error">Couldn't load people. The latest Firestore rules may not be published yet.</Message>;
  if (!data) return <ListSkeleton rows={5} text="Loading people…" />;

  const count = (fn) => people.filter(fn).length;
  const open = people.find((p) => p.uid === openUid);
  const members = people.filter((p) => p.member).sort((a, b) => a.label.localeCompare(b.label));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
        {[
          ["Everyone", people.length, "all"],
          ["Members", count((p) => p.member), "members"],
          ["Guests", count((p) => !p.member), "guests"],
          ["Moderators", count((p) => p.moderator), "moderators"],
          ["With a badge", count((p) => p.badge !== "none"), "badges"],
          ["Suspended", count((p) => p.suspended), "suspended"],
        ].map(([label, n, g]) => (
          <button
            key={g}
            type="button"
            onClick={() => setGroup(g)}
            aria-pressed={group === g}
            className={`text-left rounded-2xl border px-3 py-2.5 ${group === g ? "border-blue-600 bg-blue-50" : "border-slate-200 bg-white"}`}
          >
            <p className="text-[11px] text-slate-500">{label}</p>
            <p className="text-xl font-bold tabular-nums">{n}</p>
          </button>
        ))}
      </div>

      <div className={`${card} p-3 flex flex-col lg:flex-row lg:items-center gap-2`}>
        <label className="relative flex-1">
          <span className="sr-only">Search people</span>
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email or user ID" className="w-full h-11 rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-[15px] focus:outline-none focus:ring-2 focus:ring-blue-500" />
        </label>
        <div className="flex gap-2 overflow-x-auto">
          <PillSelect label="Show" value={group} onChange={setGroup} active={group !== "all"} options={GROUPS} />
          <PillSelect label="Sort" value={sort} onChange={setSort} options={SORTS} />
        </div>
        <button
          type="button"
          onClick={() => downloadCsv("people", shown, PEOPLE_COLUMNS)}
          className="h-9 px-3.5 rounded-full border border-slate-200 bg-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-slate-50"
        >
          <Download size={15} aria-hidden="true" />
          Export {shown.length}
        </button>
      </div>
      <p className="text-xs text-slate-500">
        Names and emails appear once a member opens the app after this update. Guests are anonymous. Admins are set in the Firebase console, so only you show as one here.
      </p>

      <div className={`${card} overflow-x-auto`}>
        <table className="w-full text-[13px]">
          <thead className="text-left text-xs text-slate-500">
            <tr className="border-b border-slate-100">
              <th className="px-3.5 py-2.5 font-medium">Person</th>
              <th className="hidden md:table-cell px-2 py-2.5 font-medium">Joined</th>
              <th className="hidden md:table-cell px-2 py-2.5 font-medium">Last seen</th>
              <th className="hidden lg:table-cell px-2 py-2.5 font-medium text-right">Days</th>
              <th className="px-2 py-2.5 font-medium text-right">Reports</th>
              <th className="px-2 py-2.5 font-medium text-right">Verified</th>
              <th className="px-3.5 py-2.5 font-medium text-right">False</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {shown.slice(0, limit).map((p) => (
              <tr key={p.uid} onClick={() => setOpenUid(p.uid)} className={`cursor-pointer hover:bg-slate-50 ${p.suspended ? "bg-rose-50/60" : ""}`}>
                <td className="px-3.5 py-2.5">
                  <button type="button" onClick={() => setOpenUid(p.uid)} className="text-left">
                    <span className="block font-semibold break-words">{p.label}</span>
                    {p.email && p.email !== p.label && <span className="block text-[11px] text-slate-500 break-all">{p.email}</span>}
                  </button>
                  <div className="mt-1">
                    <PersonChips p={p} />
                  </div>
                </td>
                <td className="hidden md:table-cell px-2 py-2.5 whitespace-nowrap">{dateText(p.joined)}</td>
                <td className="hidden md:table-cell px-2 py-2.5 whitespace-nowrap">{dateText(p.lastSeen)}</td>
                <td className="hidden lg:table-cell px-2 py-2.5 text-right tabular-nums">{p.days || "–"}</td>
                <td className="px-2 py-2.5 text-right tabular-nums">{p.reports}</td>
                <td className="px-2 py-2.5 text-right tabular-nums text-green-700 font-semibold">{p.verified}</td>
                <td className={`px-3.5 py-2.5 text-right tabular-nums ${p.falseCount ? "text-rose-700 font-semibold" : ""}`}>{p.falseCount}</td>
              </tr>
            ))}
            {shown.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3.5 py-8 text-center text-slate-500">
                  Nobody matches.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {shown.length > limit && (
        <button type="button" onClick={() => setLimit((l) => l + 50)} className="w-full h-11 rounded-xl border border-slate-300 bg-white text-sm font-semibold">
          Show more ({shown.length - limit} left)
        </button>
      )}

      {open && <PersonPanel key={open.uid} person={open} members={members} onClose={() => setOpenUid(null)} onChanged={load} />}
    </div>
  );
}
