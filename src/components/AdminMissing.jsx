// Admin → Review: missing persons waiting for approval. Nothing shows when none are waiting.
import { useEffect, useState } from "react";
import { useAuth } from "../auth/authContext";
import { approveMissing, getPhoto, getPrivate, refuseMissing, watchWaiting } from "../lib/missing";
import { nameAge } from "../lib/missingRule";
import { seenText } from "../lib/missingText";
import { photoUrl } from "../lib/photo";
import { prettyPhone } from "../lib/myPeople";
import { timeAgo } from "../lib/format";
import { Message } from "./ui";

function Waiting({ m, onNotice }) {
  const { user } = useAuth();
  const [more, setMore] = useState({ photo: "", who: null });
  const [refusing, setRefusing] = useState(false);
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let off = false;
    Promise.all([m.hasPhoto ? getPhoto(m.id).catch(() => null) : null, getPrivate(m.id).catch(() => null)]).then(([p, who]) => !off && setMore({ photo: photoUrl(p), who }));
    return () => {
      off = true;
    };
  }, [m.id, m.hasPhoto]);
  const act = async (fn, ok) => {
    setBusy(true);
    try {
      await fn();
      onNotice({ kind: "success", text: ok });
    } catch (err) {
      console.error(err);
      setBusy(false);
      onNotice({ kind: "error", text: "That didn't save. Check your connection and admin access." });
    }
  };
  const btn = "h-11 px-4 rounded-xl text-sm font-semibold disabled:opacity-60";
  return (
    <article className="bg-white border border-red-200 rounded-[20px] p-4 space-y-3">
      <div className="sm:flex gap-4 space-y-3 sm:space-y-0">
        {more.photo ? <img src={more.photo} alt={`Photo of ${m.name}`} className="w-full sm:w-44 max-h-72 object-contain rounded-xl bg-slate-100" /> : <p className="sm:w-44 text-sm text-slate-500">{m.hasPhoto ? "Loading the photo…" : "No photo"}</p>}
        <div className="flex-1 min-w-0 space-y-1.5 text-sm">
          <h3 className="text-lg font-bold">{nameAge(m)}</h3>
          <p>{seenText(m)}</p>
          <p className="whitespace-pre-wrap break-words">{m.text}</p>
          <p className="text-slate-600">
            Posted {timeAgo(m.createdAt)} by: <b>{more.who?.relation || "…"}</b>
            {more.who?.phone && (
              <>
                {" · "}
                <a href={`tel:+${more.who.phone}`} className="font-semibold text-blue-700">
                  {prettyPhone(more.who.phone)}
                </a>
              </>
            )}
            {m.phone ? " (will be shown to everyone)" : " (not shown)"}
          </p>
          <p className="text-slate-600">Police: {m.police || "not given"}</p>
        </div>
      </div>
      <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-[13px] text-amber-900">
        <b>Before you approve:</b> call the number. Could this be someone hiding from the person who posted, like a wife, an ex or a child running from harm? Is it a debt or a quarrel? If you're not sure, ask for the police station, or don't approve.
      </div>
      {refusing ? (
        <div className="space-y-2">
          <input aria-label="Why not?" autoFocus maxLength={200} value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Why not? (they will see this)" className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm" />
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={() => act(() => refuseMissing(user, m, why), "Not approved. The photo was deleted.")} className={`${btn} bg-rose-600 text-white`}>
              Don't approve
            </button>
            <button type="button" onClick={() => setRefusing(false)} className={`${btn} border border-slate-300`}>
              Back
            </button>
          </div>
        </div>
      ) : (
        <div className="flex gap-2">
          <button type="button" disabled={busy} onClick={() => act(() => approveMissing(user, m), "Approved. People nearby are told with the next run.")} className={`${btn} bg-green-600 text-white`}>
            Approve
          </button>
          <button type="button" onClick={() => setRefusing(true)} className={`${btn} border border-slate-300`}>
            Don't approve…
          </button>
        </div>
      )}
    </article>
  );
}

export default function AdminMissing() {
  const [list, setList] = useState([]);
  const [notice, setNotice] = useState(null);
  useEffect(() => watchWaiting(setList, () => setList([])), []);
  if (!list.length && !notice) return null;
  return (
    <section aria-labelledby="am-title" className="space-y-3 mb-5">
      {list.length > 0 && (
        <h2 id="am-title" className="text-base font-bold">
          Missing persons waiting ({list.length})
        </h2>
      )}
      {notice && (
        <Message kind={notice.kind} onClose={() => setNotice(null)}>
          {notice.text}
        </Message>
      )}
      {list.map((m) => (
        <Waiting key={m.id} m={m} onNotice={setNotice} />
      ))}
    </section>
  );
}
