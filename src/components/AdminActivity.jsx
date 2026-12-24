import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArchiveRestore, ArrowRightLeft, Award, BadgeCheck, Eye, EyeOff, History, Pencil, Settings, ShieldCheck, Trash2, UserRoundCheck, UserRoundX } from "lucide-react";
import { downloadCsv, tsDate } from "../lib/csv";
import { watchAdminLog } from "../lib/adminLog";
import { formatTime } from "../lib/format";
import { Message } from "./ui";
import { useShowMore } from "../lib/useShowMore";
import { ShowMoreButton } from "./FullList";
import PillSelect from "./PillSelect";
import { ExportButton } from "./StatsParts";
import { ListSkeleton } from "./Skeleton";

const ACTIONS = {
  status: { verb: "changed the status of a report", icon: BadgeCheck, tone: "bg-blue-50 text-blue-700" },
  hide: { verb: "hid a report from the public", icon: EyeOff, tone: "bg-yellow-50 text-yellow-800" },
  unhide: { verb: "made a report visible again", icon: Eye, tone: "bg-green-50 text-green-700" },
  edit: { verb: "edited a report", icon: Pencil, tone: "bg-gray-100 text-gray-700" },
  delete: { verb: "deleted a report forever", icon: Trash2, tone: "bg-red-50 text-red-700" },
  merge: { verb: "joined two reports of the same incident", icon: ArrowRightLeft, tone: "bg-indigo-50 text-indigo-700" },
  bin: { verb: "moved a report to the Bin", icon: Trash2, tone: "bg-orange-50 text-orange-700" },
  restore: { verb: "restored a report from the Bin", icon: ArchiveRestore, tone: "bg-green-50 text-green-700" },
  geocoding: { verb: "changed a setting", icon: Settings, tone: "bg-purple-50 text-purple-700" },
  news: { verb: "changed the news runner", icon: Settings, tone: "bg-indigo-50 text-indigo-700" },
  push: { verb: "changed phone notifications", icon: Settings, tone: "bg-blue-50 text-blue-700" },
  seasons: { verb: "changed the seasons", icon: Settings, tone: "bg-amber-50 text-amber-700" },
  languages: { verb: "changed the app's languages", icon: Settings, tone: "bg-teal-50 text-teal-700" },
  moderation: { verb: "changed auto-moderation", icon: Settings, tone: "bg-orange-50 text-orange-700" },
  ai: { verb: "changed the AI key", icon: Settings, tone: "bg-orange-50 text-orange-700" },
  badge: { verb: "changed a badge", icon: Award, tone: "bg-violet-50 text-violet-700" },
  moderator: { verb: "changed a moderator", icon: ShieldCheck, tone: "bg-indigo-50 text-indigo-700" },
  suspend: { verb: "suspended someone", icon: UserRoundX, tone: "bg-rose-50 text-rose-700" },
  unsuspend: { verb: "lifted a suspension", icon: UserRoundCheck, tone: "bg-green-50 text-green-700" },
  move: { verb: "moved guest reports to a member", icon: ArrowRightLeft, tone: "bg-sky-50 text-sky-700" },
};

const FILTERS = [
  { value: "all", label: "All actions" },
  { value: "status", label: "Status changes" },
  { value: "visibility", label: "Hide / unhide" },
  { value: "edit", label: "Edits" },
  { value: "bin", label: "Bin, restore, delete" },
  { value: "geocoding", label: "Settings" },
  { value: "people", label: "Badges, moderators, suspensions" },
];

const atMs = (e) => (e.at?.toMillis ? e.at.toMillis() : Date.now());

// Read-only history of every admin action (newest 200).
export default function AdminActivity() {
  const [entries, setEntries] = useState(null);
  const [error, setError] = useState(false);
  const [filter, setFilter] = useState("all");

  useEffect(
    () =>
      watchAdminLog(
        (list) => {
          setEntries([...list].sort((a, b) => atMs(b) - atMs(a)));
          setError(false);
        },
        (err) => {
          console.error("Activity log failed:", err);
          setError(true);
        }
      ),
    []
  );

  const shown = useMemo(() => {
    if (!entries) return [];
    if (filter === "all") return entries;
    if (filter === "visibility") return entries.filter((e) => e.action === "hide" || e.action === "unhide");
    if (filter === "bin") return entries.filter((e) => ["bin", "restore", "delete"].includes(e.action));
    if (filter === "geocoding") return entries.filter((e) => e.action === "geocoding" || e.action === "news" || e.action === "push");
    if (filter === "people") return entries.filter((e) => ["badge", "moderator", "suspend", "unsuspend", "move"].includes(e.action));
    return entries.filter((e) => e.action === filter);
  }, [entries, filter]);

  const page = useShowMore(shown, 30, filter);
  return (
    <section className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <p className="text-sm text-slate-600">Every admin and moderator action is recorded here automatically. Entries can't be edited or deleted.</p>
        <div className="flex flex-wrap items-center gap-2">
          <PillSelect label="Filter activity" value={filter} onChange={setFilter} active={filter !== "all"} options={FILTERS} />
          <ExportButton
            label={`Export ${shown.length}`}
            onClick={() =>
              downloadCsv("activity", shown, [
              { label: "When", value: (e) => tsDate(e.at) },
              { label: "By", value: (e) => e.adminName },
              { label: "By (user ID)", value: (e) => e.adminUid },
              { label: "Action", value: (e) => e.action },
              { label: "About", value: (e) => e.summary },
              { label: "Details", value: (e) => e.details },
              { label: "Report ID", value: (e) => e.reportId || "" },
              { label: "Person (user ID)", value: (e) => e.targetUid || "" },
            ])
            }
          />
        </div>
      </div>

      {error && <Message kind="error">Couldn't load the activity log. The latest security rules may not be published yet.</Message>}
      {!entries && !error && <ListSkeleton rows={5} text="Loading activity…" />}

      {entries && (
        <ol className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
          {page.visible.map((e) => {
            const meta = ACTIONS[e.action] || ACTIONS.edit;
            const Icon = meta.icon;
            return (
              <li key={e.id} className="flex gap-3 p-4">
                <span className={`shrink-0 h-9 w-9 rounded-full flex items-center justify-center ${meta.tone}`}>
                  <Icon size={18} aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <p className="text-sm text-gray-800">
                      <b>{e.adminName || "Admin"}</b> {meta.verb}
                    </p>
                    <time className="text-xs text-gray-500">{formatTime(e.at)}</time>
                  </div>
                  {e.details && <p className="text-sm text-gray-600 mt-0.5 break-words">{e.details}</p>}
                  {e.summary &&
                    (e.reportId && e.action !== "delete" ? (
                      <Link to={`/report/${e.reportId}`} className="text-sm text-blue-700 hover:underline break-words">
                        {e.summary}
                      </Link>
                    ) : (
                      <p className="text-sm text-gray-500 break-words">{e.summary}</p>
                    ))}
                </div>
              </li>
            );
          })}
          {shown.length === 0 && (
            <li className="p-10 text-center text-gray-500">
              <History size={40} strokeWidth={1.75} className="mx-auto mb-2 text-gray-300" aria-hidden="true" />
              {entries.length === 0 ? "No admin actions yet." : "No actions of this kind yet."}
            </li>
          )}
        </ol>
      )}
      {entries && (
        <ShowMoreButton more={page.more} onClick={page.showMore} />
      )}
    </section>
  );
}
