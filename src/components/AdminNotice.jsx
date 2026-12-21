// "Saved", "Couldn't change…" messages in Admin. Phones: in the page, as before. Desktop: a small
// note in an empty part of the page, so it's seen wherever you've scrolled to and moves nothing.
// Good news goes away by itself; problems stay until dismissed.
import { useEffect } from "react";
import { useIsDesktop } from "../lib/useIsDesktop";
import NoteSpot from "./shell/NoteSpot";
import { Message } from "./ui";

export default function AdminNotice({ notice, onClose, className = "" }) {
  const desktop = useIsDesktop();
  useEffect(() => {
    if (!notice || !desktop || notice.kind === "error") return;
    const t = setTimeout(onClose, 6000);
    return () => clearTimeout(t);
    // Only a new message restarts the clock.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notice, desktop]);
  if (!notice) return null;
  const message = (
    <Message kind={notice.kind} onClose={onClose}>
      {notice.text}
    </Message>
  );
  if (!desktop) return <div className={className}>{message}</div>;
  return (
    <NoteSpot key={notice.text} height={80} z={990}>
      <div className="note-corner anim-drop w-[360px] rounded-xl shadow-[0_12px_32px_rgba(15,23,42,0.18)]">{message}</div>
    </NoteSpot>
  );
}
