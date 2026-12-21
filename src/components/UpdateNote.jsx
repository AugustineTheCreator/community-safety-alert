// A small note that drops in from the top when the app updates itself: "Getting the latest
// version…" just before the page reloads, then "You're on the latest version" after it, which
// goes away by itself.
import { useEffect, useState } from "react";
import { CircleCheck, Loader2 } from "lucide-react";
import NoteSpot from "./shell/NoteSpot";
import { justUpdated } from "../lib/autoUpdate";
import { tr } from "../i18n";

const SHOW_MS = 4000;
const LEAVE_MS = 280;

export default function UpdateNote({ updating }) {
  const [done, setDone] = useState(justUpdated); // true → "leaving" → false
  useEffect(() => {
    if (!justUpdated) return;
    const a = setTimeout(() => setDone("leaving"), SHOW_MS);
    const b = setTimeout(() => setDone(false), SHOW_MS + LEAVE_MS);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, []);

  if (!updating && !done) return null;
  return (
    <NoteSpot width={280} height={56} z={1100}>
      <div role="status" className={`glass ${!updating && done === "leaving" ? "anim-lift" : "anim-drop"} note-corner rounded-full shadow-[0_10px_28px_rgba(15,23,42,0.18)] pl-2.5 pr-4 py-2 flex items-center gap-2.5`}>
        {updating ? (
          <>
            <span className="h-7 w-7 shrink-0 rounded-full bg-blue-50 text-blue-700 flex items-center justify-center">
              <Loader2 size={16} className="animate-spin" aria-hidden="true" />
            </span>
            <span className="text-[13px] font-semibold">{tr("Getting the latest version…")}</span>
          </>
        ) : (
          <>
            <span className="h-7 w-7 shrink-0 rounded-full bg-green-100 text-green-700 flex items-center justify-center">
              <CircleCheck size={17} aria-hidden="true" />
            </span>
            <span className="leading-tight">
              <span className="block text-[13px] font-semibold">{tr("You're on the latest version")}</span>
              <span className="block text-xs text-slate-500">{tr("Everything looks good.")}</span>
            </span>
          </>
        )}
      </div>
    </NoteSpot>
  );
}
