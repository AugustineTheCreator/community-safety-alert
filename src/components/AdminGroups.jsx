// Admin → Review: groups waiting for approval. Nothing shows when none are waiting.
import { useEffect, useState } from "react";
import { useAuth } from "../auth/authContext";
import { decideGroup, getGroupPrivate, kindLabel, watchWaitingGroups } from "../lib/groups";
import { prettyPhone } from "../lib/myPeople";
import { timeAgo } from "../lib/format";
import { Message } from "./ui";

const btn = "h-11 px-4 rounded-xl text-sm font-semibold disabled:opacity-60";
function Waiting({ g, onNotice }) {
  const { user } = useAuth();
  const [who, setWho] = useState(null);
  const [why, setWhy] = useState(null); // text once "Don't approve" is tapped
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let off = false;
    getGroupPrivate(g.id)
      .then((w) => !off && setWho(w))
      .catch(() => {});
    return () => {
      off = true;
    };
  }, [g.id]);
  const decide = async (ok) => {
    setBusy(true);
    try {
      await decideGroup(user, g, ok, why || "");
      onNotice({ kind: "success", text: ok ? `${g.name} is live. They'll be notified.` : "Not approved." });
    } catch (err) {
      console.error(err);
      setBusy(false);
      onNotice({ kind: "error", text: "That didn't save. Check your connection and admin access." });
    }
  };
  return (
    <article className="bg-white border border-blue-200 rounded-[20px] p-4 space-y-3 text-sm">
      <div className="space-y-1">
        <h3 className="text-lg font-bold">{g.name}</h3>
        <p>
          {kindLabel(g.kind)} · {g.place} · {g.radiusKm} km around
        </p>
        <p className="text-slate-600">
          Asked {timeAgo(g.createdAt)} by: <b>{who?.role || "…"}</b>
          {who?.phone && (
            <>
              {" · "}
              <a href={`tel:+${who.phone}`} className="font-semibold text-blue-700">
                {prettyPhone(who.phone)}
              </a>
            </>
          )}
        </p>
      </div>
      <p className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-[13px] text-amber-900">
        <b>Before you approve:</b> does the place exist, and does this person really belong there? A quick call, or a call to the school or church itself, settles it.
      </p>
      {why !== null && <input aria-label="Why not?" autoFocus maxLength={200} value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Why not? (they will see this)" className="w-full h-11 rounded-xl border border-slate-300 px-3" />}
      <div className="flex gap-2">
        {why === null ? (
          <>
            <button type="button" disabled={busy} onClick={() => decide(true)} className={`${btn} bg-green-600 text-white`}>
              Approve
            </button>
            <button type="button" onClick={() => setWhy("")} className={`${btn} border border-slate-300`}>
              Don't approve…
            </button>
          </>
        ) : (
          <>
            <button type="button" disabled={busy} onClick={() => decide(false)} className={`${btn} bg-rose-600 text-white`}>
              Don't approve
            </button>
            <button type="button" onClick={() => setWhy(null)} className={`${btn} border border-slate-300`}>
              Back
            </button>
          </>
        )}
      </div>
    </article>
  );
}

export default function AdminGroups() {
  const [list, setList] = useState([]);
  const [notice, setNotice] = useState(null);
  useEffect(() => watchWaitingGroups(setList, () => setList([])), []);
  if (!list.length && !notice) return null;
  return (
    <section aria-label="Groups waiting" className="space-y-3 mb-5">
      {list.length > 0 && <h2 className="text-base font-bold">Groups waiting ({list.length})</h2>}
      {notice && (
        <Message kind={notice.kind} onClose={() => setNotice(null)}>
          {notice.text}
        </Message>
      )}
      {list.map((g) => (
        <Waiting key={g.id} g={g} onNotice={setNotice} />
      ))}
    </section>
  );
}
