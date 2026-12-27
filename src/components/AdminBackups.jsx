// Admin → Settings: the nightly safety copies, and the email people can write to about their information.
import { useEffect, useState } from "react";
import { useAuth } from "../auth/authContext";
import { askRestore, downloadBackup, watchBackups } from "../lib/backups";
import { getContact, isEmail, saveContact } from "../lib/contact";
import { timeAgo } from "../lib/format";

const card = "bg-white rounded-2xl border border-gray-100 shadow-sm p-4 sm:p-5";
const btn = "h-10 px-3 rounded-lg border border-gray-300 bg-white text-xs font-semibold hover:bg-gray-50 disabled:opacity-50";
const day = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const size = (b) => (b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1000))} KB`);

export function AdminBackups({ onNotice }) {
  const { user } = useAuth();
  const [s, setS] = useState({ copies: null });
  const [busy, setBusy] = useState("");
  const [asking, setAsking] = useState("");
  useEffect(() => watchBackups(setS), []);
  const run = async (key, fn, text) => {
    setBusy(key);
    try {
      await fn();
      if (text) onNotice({ kind: "success", text });
    } catch (err) {
      console.error(err);
      onNotice({ kind: "error", text: "That didn't work. Check your connection, and that the latest Firestore rules are published." });
    } finally {
      setBusy("");
      setAsking("");
    }
  };
  const r = s.restore;
  return (
    <section className={card}>
      <h3 className="text-sm font-semibold text-gray-700">Backups</h3>
      <p className="text-xs text-gray-600 mt-0.5 mb-2">
        A copy of the database is made every night at about 00:20 and checked. The last 7 are kept, and Sundays for 5 weeks. Save one to your computer about once a month: that copy survives even if the whole Firebase project is lost. It holds people's names and
        numbers, so keep it private.
      </p>
      {s.last && !s.last.ok && <p className="mb-2 rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-800">The last backup failed: {s.last.error}</p>}
      {s.error ? (
        <p className="text-sm text-gray-600">Couldn't load the backups. Publish the latest Firestore rules first.</p>
      ) : !s.copies ? (
        <p className="text-sm text-gray-500">Loading…</p>
      ) : !s.copies.length ? (
        <p className="text-sm text-gray-600">No copy yet. The first one is made tonight.</p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {s.copies.map((c) => (
            <li key={c.day} className="py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex-1 min-w-[140px]">
                  <span className="block text-sm font-semibold text-gray-800">{day(c.day)}</span>
                  <span className="block text-xs text-gray-600">
                    {c.records.toLocaleString()} records, {size(c.bytes)}
                  </span>
                </span>
                <button type="button" className={btn} disabled={Boolean(busy)} onClick={() => run(`d${c.day}`, () => downloadBackup(c))}>
                  {busy === `d${c.day}` ? "Saving…" : "Save to computer"}
                </button>
                <button type="button" className={btn} disabled={Boolean(busy) || r?.status === "waiting"} onClick={() => setAsking(asking === c.day ? "" : c.day)}>
                  Put back lost records
                </button>
              </div>
              {asking === c.day && (
                <div className="mt-2 rounded-lg bg-amber-50 border border-amber-200 p-3 text-xs text-amber-950 space-y-2">
                  <p>
                    This puts back records that are in this copy but no longer in the app. Nothing that exists now is changed. Reports you deleted forever, deleted accounts and missing persons posts don't come back. It takes up to 30 minutes.
                  </p>
                  <button type="button" className={`${btn} !bg-amber-700 !border-amber-700 text-white`} disabled={Boolean(busy)} onClick={() => run("ask", () => askRestore(user, c.day), "Asked. Lost records come back within about 30 minutes.")}>
                    Yes, put them back
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {r && (
        <p className="mt-2 text-xs text-gray-600">
          {r.status === "waiting" ? `Putting back lost records from ${day(r.day)}: waiting for the next run.` : r.status === "done" ? `Last time: ${r.back} lost record${r.back === 1 ? "" : "s"} put back from ${day(r.day)}, ${timeAgo(r.doneAt)}.` : `Putting records back failed: ${r.error}`}
        </p>
      )}
    </section>
  );
}

export function ContactEmail({ onNotice }) {
  const { user } = useAuth();
  const [saved, setSaved] = useState(null);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    getContact().then((e) => {
      setSaved(e);
      setValue(e);
    });
  }, []);
  const email = value.trim();
  const ok = !email || isEmail(email);
  async function save(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await saveContact(user, email);
      setSaved(email);
      onNotice({ kind: "success", text: email ? "Contact email saved. It shows on the Privacy page." : "Contact email removed from the Privacy page." });
    } catch (err) {
      console.error(err);
      onNotice({ kind: "error", text: "Couldn't save. Publish the latest Firestore rules first." });
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className={card}>
      <h3 className="text-sm font-semibold text-gray-700">Contact email</h3>
      <p className="text-xs text-gray-600 mt-0.5 mb-2">Shown to everyone on the Privacy page, so people can ask about their information. An address made for the app is better than your own.</p>
      <form onSubmit={save} className="flex flex-wrap gap-2">
        <input
          type="email"
          value={value}
          disabled={saved === null}
          onChange={(e) => setValue(e.target.value)}
          placeholder="name@example.com"
          aria-label="Contact email"
          className="flex-1 min-w-[180px] h-10 px-3 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <button type="submit" disabled={busy || !ok || saved === null || email === saved} className="h-10 px-4 rounded-xl bg-blue-600 text-white text-sm font-semibold disabled:opacity-50">
          {busy ? "Saving…" : "Save email"}
        </button>
      </form>
    </section>
  );
}
