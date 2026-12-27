// Missing persons, with every news run (inside pushOnce, push.js):
//   - approved: phones watching an area near the last place are told
//   - found: the same phones hear it, so people stop looking
//   - someone sent information: the family's phones are told
//   - a post is waiting: the admins' phones are told
// And once a day: posts that are over are deleted with their photo, tips and private details.
import { MISSING, isNear, nameAge } from "../../src/lib/missingRule.js";
import { wordsIn } from "./pushWords.js";

const DAY = 864e5;
const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const ms = (t) => (t?.toMillis ? t.toMillis() : typeof t === "number" ? t : 0);

// subs: phones with notifications on. Returns { area: messages that can wait for quiet hours to end,
// now: messages that go at once (to the family and the admins) }.
export function planMissing({ approved = [], found = [], tipped = [], waiting = [], admins = new Set(), subs, base }) {
  const area = [];
  const direct = [];
  const each = (pick, make, into) => {
    const phones = new Set();
    for (const s of subs) {
      if (!s.token || phones.has(s.token) || !pick(s)) continue;
      phones.add(s.token);
      into.push({ token: s.token, ids: [s.id], data: make(wordsIn(s.lang), s) });
    }
  };
  const near = (m) => (s) => s.uid !== m.uid && (s.areas || []).some((a) => a.kind !== "road" && isNear(m, a, MISSING.tellKm));
  const url = (m) => `${base}missing/${m.id}?source=push`;
  for (const m of approved) each(near(m), (t) => ({ title: t("Missing: {0}", nameAge(m)), body: cut(`${t("Last seen: {0}", m.place)}. ${m.text}`, 180), url: url(m), tag: `miss-${m.id}` }), area);
  for (const m of found) each(near(m), (t) => ({ title: t("Found: {0}", m.name), body: t("They're no longer missing. Thank you for looking out."), url: url(m), tag: `miss-${m.id}` }), area);
  for (const m of tipped) each((s) => s.uid === m.uid, (t) => ({ title: t("Someone sent information about {0}", m.name), body: t("Open the page to read it. Never pay anyone who says they've found them."), url: url(m), tag: `tip-${m.id}`, renotify: "1" }), direct);
  for (const m of approved) each((s) => s.uid === m.uid, (t) => ({ title: t("Your post about {0} is live", m.name), body: t("People nearby are being told. Share it too, so more people see it."), url: url(m), tag: `mine-${m.id}` }), direct);
  if (waiting.length) each((s) => admins.has(s.uid), () => ({ title: "A missing person post is waiting", body: cut(waiting.map(nameAge).join("; "), 180), url: `${base}admin?kind=missing&source=push`, tag: "missing-waiting", renotify: "1" }), direct);
  return { area, direct };
}

export const missingStore = ({ db, Timestamp }) => ({
  // Four small lookups; an empty one costs a single read.
  async getMissing(sinceMs) {
    const since = Timestamp.fromMillis(sinceMs);
    const list = async (field) => (await db.collection("missing").where(field, ">", since).get()).docs.map((d) => ({ id: d.id, ...d.data() }));
    const [approved, found, tipped, fresh] = await Promise.all(["approvedAt", "foundAt", "tipAt", "createdAt"].map(list));
    const waiting = fresh.filter((m) => m.status === "waiting");
    const admins = waiting.length ? new Set((await db.collection("admins").get()).docs.map((d) => d.id)) : new Set();
    return { approved: approved.filter((m) => m.status === "open"), found: found.filter((m) => m.status === "found" && m.public), tipped: tipped.filter((m) => m.status === "open"), waiting, admins };
  },
  async cleanMissing(now) {
    const all = (await db.collection("missing").get()).docs.map((d) => ({ id: d.id, ref: d.ref, ...d.data() }));
    const over = all.filter((m) => isOver(m, now));
    for (const m of over) {
      await db.doc(`missingPhotos/${m.id}`).delete();
      await db.recursiveDelete(m.ref);
    }
    // Taken down by the family: the tips and private details left behind.
    const left = [...new Set((await db.collectionGroup("tips").get()).docs.map((d) => d.ref.parent.parent.id))].filter((id) => !all.some((m) => m.id === id));
    for (const id of left) await db.recursiveDelete(db.doc(`missing/${id}`));
    return over.length + left.length;
  },
});
export function isOver(m, now) {
  if (m.status === "found") return now - ms(m.foundAt) > MISSING.foundDays * DAY;
  if (m.status === "open") return now - Math.max(ms(m.approvedAt), ms(m.renewedAt)) > MISSING.endDays * DAY;
  return now - ms(m.updatedAt || m.createdAt) > MISSING.waitingDays * DAY;
}
