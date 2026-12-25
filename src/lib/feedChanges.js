// The app's lists come ready-made from the news runner (scripts/news/feed.js), so a change made
// between two runs has to be noted, or lists would show the old version until the next run.
import { doc, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "../firebase";

export const CHANGED_EVENT = "csa:report-changed";

// The person's own change (an edit, a vote, "it's over"): this phone reads that report again.
export function reportChanged(id) {
  window.dispatchEvent(new CustomEvent(CHANGED_EVENT, { detail: id }));
}

// An admin's or moderator's change: everyone's app hears about it. hidden: true when it's taken off
// the lists, so nobody needs to read it. Best effort: the change itself is already saved.
export function staffChanged(ids, { hidden = false } = {}) {
  if (!ids.length) return;
  ids.forEach(reportChanged);
  setDoc(doc(db, "feed", "changes"), { ids: Object.fromEntries(ids.map((id) => [id, { t: serverTimestamp(), hidden: Boolean(hidden) }])) }, { merge: true }).catch((err) => console.warn("Couldn't tell other phones about the change:", err?.code || err));
}
