// Deleting an account. The app leaves a request (deletions/{uid}) and the news runner does the work, usually
// within the hour (scripts/news/leave.js). Until then, signing in again and tapping "Keep my account" stops it.
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "../firebase";
import { disablePush } from "./push";

export async function leavingStatus(uid) {
  try {
    const d = await getDoc(doc(db, "deletions", uid));
    return d.exists() ? d.data().status : null;
  } catch {
    return null;
  }
}
// reports: "keep" (they stay, without a name) or "delete".
export async function askToLeave(uid, reports) {
  await setDoc(doc(db, "deletions", uid), { reports, status: "waiting", at: serverTimestamp() });
  await disablePush().catch(() => {});
}
export const keepAccount = (uid) => deleteDoc(doc(db, "deletions", uid));

// What this phone keeps about the person. The language and "seen the welcome" stay.
export function forgetOnThisPhone() {
  try {
    for (const k of Object.keys(localStorage)) if (/^csa[.:]/.test(k) && !/^csa\.(lang|welcomed)\./.test(k)) localStorage.removeItem(k);
  } catch {
    /* private mode */
  }
}
