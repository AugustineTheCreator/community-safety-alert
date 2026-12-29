// Street and place names people gave with "Wrong street or name? Correct it".
//   placeNames/{uid}_{spot}  what one person called one spot; only they and the admins can read it
//   feed/placeNames          the names enough people agree on, for everyone (scripts/nightly/names.js, every night)
// On the person's own phone their name is used right away.
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { auth, db } from "../firebase";
import { sharedName } from "./placeNames";

const MINE = "csa.placeNames.v1";
const SHARED = "csa.placeNames.shared.v1";
const KEEP_MS = 12 * 3600e3;
const load = (key, empty) => {
  try {
    return JSON.parse(localStorage.getItem(key)) || empty;
  } catch {
    return empty;
  }
};
const store = (key, x) => {
  try {
    localStorage.setItem(key, JSON.stringify(x));
  } catch {
    /* no storage */
  }
};
const spot = (v) => Math.round(v * 1000); // about 110 m: correcting the same spot again replaces the name

let asked = null;
async function shared() {
  const kept = load(SHARED, null);
  if (kept && Date.now() - kept.at < KEEP_MS) return kept.list;
  asked ||= getDoc(doc(db, "feed", "placeNames"))
    .then((d) => {
      const list = JSON.parse(d.data()?.list || "[]");
      store(SHARED, { at: Date.now(), list });
      return list;
    })
    .catch(() => {
      asked = null;
      return kept?.list || [];
    });
  // Never keeps anyone waiting: without an answer in time, the map's own names are used.
  return Promise.race([asked, new Promise((r) => setTimeout(() => r(kept?.list || []), 1500))]);
}

// [[name, lat, lng, where]...], this person's own first.
export const peopleNames = async () => [...load(MINE, []), ...(await shared())];

// where: "Benin City, Oredo, Edo". Kept on this phone; sent only for people with an account.
export async function giveName(typed, { lat, lng }, where = "") {
  const name = sharedName(typed);
  if (!name) return;
  const at = [Math.round(lat * 1e4) / 1e4, Math.round(lng * 1e4) / 1e4];
  store(MINE, [[name, ...at, where], ...load(MINE, []).filter((x) => spot(x[1]) !== spot(at[0]) || spot(x[2]) !== spot(at[1]))].slice(0, 50));
  const user = auth.currentUser;
  if (!user || user.isAnonymous) return;
  await setDoc(doc(db, "placeNames", `${user.uid}_${spot(at[0])}_${spot(at[1])}`), { uid: user.uid, name, lat: at[0], lng: at[1], where: where.slice(0, 150), at: serverTimestamp() }).catch((err) => console.warn("[places] couldn't share the name:", err?.code || err));
}
