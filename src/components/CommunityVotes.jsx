import { useEffect, useState } from "react";
import { CircleCheckBig, Flag, Loader2, UserCheck, Users } from "lucide-react";
import { useAuth } from "../auth/authContext";
import { confirmCount, setVote, watchMyVote } from "../lib/community";
import { Message } from "./ui";

function confirmedLabel(n) {
  if (n === 0) return "No one has confirmed this yet";
  return n === 1 ? "1 person confirmed this" : `${n} people confirmed this`;
}

// "I can confirm this" / "This seems false" panel on a report's page.
export default function CommunityVotes({ report }) {
  const { user } = useAuth();
  const uid = user?.uid;
  const [confirmed, setConfirmed] = useState(false);
  const [flagged, setFlagged] = useState(false);
  const [busy, setBusy] = useState(null); // "confirm" | "flag" | null
  const [error, setError] = useState("");

  const isOwner = !!uid && report.userId === uid;
  const canVote = !!uid && !isOwner && report.hidden !== true;

  useEffect(() => {
    if (!uid || isOwner) return undefined;
    const stopC = watchMyVote("confirm", report.id, uid, setConfirmed);
    const stopF = watchMyVote("flag", report.id, uid, setFlagged);
    return () => {
      stopC();
      stopF();
    };
  }, [report.id, uid, isOwner]);

  async function vote(type, on) {
    setBusy(type);
    setError("");
    try {
      await setVote(type, report.id, uid, on);
    } catch (e) {
      console.error(e);
      setError("That didn't go through. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  }

  const n = confirmCount(report);

  return (
    <section className="rounded-xl border border-gray-200 bg-gray-50 p-4 space-y-3" aria-label="Community confirmation">
      <p className="inline-flex items-center gap-2 font-semibold text-gray-800">
        <Users size={18} className="text-blue-600" aria-hidden="true" />
        <span aria-live="polite">{confirmedLabel(n)}</span>
      </p>

      {isOwner && <p className="text-sm text-gray-600">This is your report, so you can't confirm it yourself.</p>}

      {canVote && (
        <>
          {confirmed ? (
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-green-700">
                <CircleCheckBig size={18} aria-hidden="true" />
                You confirmed this
              </span>
              <button
                type="button"
                onClick={() => vote("confirm", false)}
                disabled={!!busy}
                className="text-sm text-gray-500 underline hover:text-gray-700 disabled:opacity-50"
              >
                {busy === "confirm" ? "Undoing…" : "Undo"}
              </button>
            </div>
          ) : (
            !flagged && (
              <div>
                <button
                  type="button"
                  onClick={() => vote("confirm", true)}
                  disabled={!!busy}
                  className="w-full sm:w-auto px-4 py-2.5 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-60 inline-flex items-center justify-center gap-2"
                >
                  {busy === "confirm" ? (
                    <Loader2 size={18} className="animate-spin" aria-hidden="true" />
                  ) : (
                    <UserCheck size={18} aria-hidden="true" />
                  )}
                  I can confirm this
                </button>
                <p className="text-xs text-gray-500 mt-1.5">Only confirm if you saw it yourself or know it's true.</p>
              </div>
            )
          )}

          {flagged ? (
            <div className="flex flex-wrap items-center gap-3 text-sm text-gray-700">
              <span className="inline-flex items-center gap-1.5">
                <Flag size={16} className="text-red-600" aria-hidden="true" />
                You flagged this as possibly false. Moderators will take a look.
              </span>
              <button
                type="button"
                onClick={() => vote("flag", false)}
                disabled={!!busy}
                className="text-gray-500 underline hover:text-gray-700 disabled:opacity-50"
              >
                {busy === "flag" ? "Undoing…" : "Undo"}
              </button>
            </div>
          ) : (
            !confirmed && (
              <button
                type="button"
                onClick={() => vote("flag", true)}
                disabled={!!busy}
                className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-red-700 disabled:opacity-50"
              >
                <Flag size={15} aria-hidden="true" />
                {busy === "flag" ? "Sending…" : "This seems false"}
              </button>
            )
          )}
        </>
      )}

      {error && <Message kind="error" onClose={() => setError("")}>{error}</Message>}
    </section>
  );
}
