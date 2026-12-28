// On a new report nearby: "Can you see this?" Yes counts as a confirmation; No tells the moderators that
// somebody there saw nothing (it never marks the report false by itself).
import { useState } from "react";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { setVote } from "../../lib/community";
import { tooFar } from "../../lib/askRule";
import { rememberAsked } from "../../lib/asked";
import { formatDistance, getMyPosition } from "../../lib/geo";
import { tr } from "../../i18n";

export default function AskCard({ report, user, onSignIn, onDone }) {
  const [busy, setBusy] = useState(null);
  const [note, setNote] = useState("");
  const isGuest = !user || user.isAnonymous;

  async function answer(seen) {
    if (isGuest) return onSignIn();
    setBusy(seen ? "yes" : "no");
    setNote("");
    try {
      // Without a location the answer still counts, like "I can confirm"; clearly far away, it doesn't.
      const fix = await getMyPosition({ maxMs: 8000, allowLast: false }).catch(() => null);
      const far = fix ? tooFar(report, fix) : 0;
      if (far) {
        setNote(tr("You're about {0} from it, so we didn't count this. Thanks for looking out.", formatDistance(far, { bare: true })));
        return;
      }
      await setVote(seen ? "confirm" : "unseen", report.id, user.uid, true);
      rememberAsked(report.id);
      onDone(seen ? tr("Thank you. You've confirmed it, and that helps people nearby.") : tr("Thank you. Moderators can see that you didn't see it."));
    } catch (err) {
      console.error(err);
      setNote(tr("Couldn't save that. Check your connection and try again."));
    } finally {
      setBusy(null);
    }
  }
  const skip = () => {
    rememberAsked(report.id);
    onDone("");
  };
  const icon = (Icon, on) => (on ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Icon size={18} aria-hidden="true" />);

  return (
    <section aria-labelledby="ask-title" className="bg-blue-50 border border-blue-200 rounded-[18px] p-3.5 space-y-2.5">
      <div>
        <h2 id="ask-title" className="text-[15px] font-bold text-blue-950">
          {tr("Are you nearby? Can you see this?")}
        </h2>
        <p className="mt-0.5 text-[13px] text-blue-900/80">{tr("Only answer if you're safe. Don't go closer to check.")}</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" disabled={busy !== null} onClick={() => answer(true)} className="min-h-12 px-2 py-2 rounded-xl bg-green-600 text-white text-sm font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-60">
          {icon(Eye, busy === "yes")}
          {tr("Yes, I see it")}
        </button>
        <button type="button" disabled={busy !== null} onClick={() => answer(false)} className="min-h-12 px-2 py-2 rounded-xl border border-slate-300 bg-white text-sm font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-60">
          {icon(EyeOff, busy === "no")}
          {tr("No, I see nothing")}
        </button>
      </div>
      {note && (
        <p role="status" className="text-[13px] text-blue-950">
          {note}
        </p>
      )}
      <button type="button" disabled={busy !== null} onClick={skip} className="w-full min-h-9 text-[13px] font-semibold text-blue-800">
        {tr("I'm not there")}
      </button>
    </section>
  );
}
