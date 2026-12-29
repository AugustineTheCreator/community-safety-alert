// feed/placeNames: the street and place names enough people agree on, for everyone (src/lib/placeShared.js).
// A name counts for a spot when an admin gave it, or three different people did within 300 m of each other.
// The people themselves are never in it. Read again only when something was added, changed or removed.
import { tidy } from "../../src/lib/placeWords.js";
import { sharedName } from "../../src/lib/placeNames.js";

export const PEOPLE = 3;
const NEAR_KM = 0.3;
const MAX = 6000;
const km = (a, b) => Math.hypot(a.lat - b.lat, (a.lng - b.lng) * Math.cos((a.lat * Math.PI) / 180)) * 111.2;

// rows: [{ uid, name, lat, lng, where }], admins: Set of uids → [[name, lat, lng, where]...]
export function agreedNames(rows, admins) {
  const byName = new Map();
  for (const r of rows) {
    const name = sharedName(r.name);
    if (!name || !Number.isFinite(r.lat) || !Number.isFinite(r.lng)) continue;
    const k = tidy(name);
    if (!byName.has(k)) byName.set(k, []);
    byName.get(k).push({ ...r, name });
  }
  const out = [];
  for (const list of byName.values()) {
    const left = [...list];
    while (left.length) {
      const group = [left.shift()];
      for (let i = 0; i < group.length; i++) for (let j = left.length - 1; j >= 0; j--) if (km(group[i], left[j]) < NEAR_KM) group.push(...left.splice(j, 1));
      const admin = group.find((r) => admins.has(r.uid));
      if (!admin && new Set(group.map((r) => r.uid)).size < PEOPLE) continue;
      // Written the way the admin wrote it, else the way most people did.
      const count = (n) => group.filter((r) => r.name === n).length;
      const name = admin?.name || group.map((r) => r.name).sort((a, b) => count(b) - count(a))[0];
      const seen = new Set();
      for (const r of group) {
        const at = `${r.lat.toFixed(3)},${r.lng.toFixed(3)}`;
        if (!seen.has(at)) seen.add(at) && out.push([name, r.lat, r.lng, String(r.where || "").slice(0, 150)]);
      }
    }
  }
  return out.slice(0, MAX);
}

export async function namesOnce({ db, Timestamp, now = Date.now(), log = console.log }) {
  const all = db.collection("placeNames");
  const [old, count, last] = await Promise.all([db.doc("feed/placeNames").get(), all.count().get(), all.orderBy("at", "desc").limit(1).get()]);
  const given = count.data().count;
  const newest = last.docs[0]?.data().at?.toMillis?.() || 0;
  if (old.exists ? old.data().given === given && old.data().newest === newest : !given) return null;
  const [rows, admins] = await Promise.all([all.get(), db.collection("admins").get()]);
  const list = agreedNames(rows.docs.map((d) => d.data()), new Set(admins.docs.map((d) => d.id)));
  await db.doc("feed/placeNames").set({ version: 1, at: Timestamp.fromMillis(now), given, newest, n: new Set(list.map((x) => x[0])).size, list: JSON.stringify(list) });
  log(`Place names: ${given} given, ${list.length} spots agreed.`);
  return list;
}
