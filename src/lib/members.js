// members/{uid}: who each member is, for the admin People list (name, email, photo).
// Written by the member about themselves, at most once a day or when their name changes.
// The email must match their sign-in (checked by firestore.rules); only admins can read the list.
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "../firebase";

const KEY = "csa.member.v1";

export async function syncMember(user) {
  if (!user?.uid || user.isAnonymous) return;
  const name = (user.displayName || "").slice(0, 100);
  const email = user.email || null;
  const photoURL = user.photoURL && user.photoURL.length <= 500 ? user.photoURL : null;
  const sig = JSON.stringify([user.uid, name, email, photoURL, new Date().toLocaleDateString("en-CA")]);
  try {
    if (localStorage.getItem(KEY) === sig) return;
  } catch {
    /* ignore */
  }
  const ref = doc(db, "members", user.uid);
  try {
    const snap = await getDoc(ref);
    await setDoc(ref, {
      name,
      email,
      photoURL,
      joinedAt: snap.exists() && snap.data().joinedAt ? snap.data().joinedAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    try {
      localStorage.setItem(KEY, sig);
    } catch {
      /* ignore */
    }
  } catch (err) {
    console.warn("[members] couldn't save your member details:", err?.code || err);
  }
}
