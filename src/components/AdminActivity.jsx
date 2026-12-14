import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { BadgeCheck, Eye, EyeOff, History, Pencil, Settings, Trash2 } from "lucide-react";
import { watchAdminLog } from "../lib/adminLog";
import { formatTime } from "../lib/format";
import { Message } from "./ui";

const ACTIONS = {
  status: { verb: "changed the status of a report", icon: BadgeCheck, tone: "bg-blue-50 text-blue-700" },
  hide: { verb: "hid a report from the public", icon: EyeOff, tone: "bg-yellow-50 text-yellow-800" },
  unhide: { verb: "made a report visible again", icon: Eye, tone: "bg-green-50 text-green-700" },
  edit: { verb: "edited a report", icon: Pencil, tone: "bg-gray-100 text-gray-700" },
  delete: { verb: "deleted a report", icon: Trash2, tone: "bg-red-50 text-red-700" },
  geocoding: { verb: "changed a setting", icon: Settings, tone: "bg-purple-50 text-purple-700" },
};

const FILTERS = [
  { value: "all", label: "All actions" },
  { value: "status", label: "Status changes" },
  { value: "visibility", label: "Hide / unhide" },
  { value: "edit", label: "Edits" },
  { value: "delete", label: "Deletions" },
  { value: "geocoding", label: "Settings" },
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
    return entries.filter((e) => e.action === filter);
  }, [entries, filter]);

  return (
    <section className="space-y-4">
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <p className="text-sm text-gray-600">
          Every admin action is recorded here automatically. Entries can't be edited or deleted.
        </p>
        <select
          aria-label="Filter activity"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="px-3 py-2.5 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          {FILTERS.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </select>
      </div>

      {error && <Message kind="error">Couldn't load the activity log. The latest security rules may not be published yet.</Message>}
      {!entries && !error && <p className="text-gray-500">Loading activity…</p>}

      {entries && (
        <ol className="bg-white rounded-2xl border border-gray-100 shadow-sm divide-y divide-gray-100">
          {shown.map((e) => {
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
    </section>
  );
}
