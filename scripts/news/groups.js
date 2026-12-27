// Groups (src/lib/groups.js), with every news run (inside pushOnce, push.js): the admins' phones are told
// when one is waiting, and whoever started it when it's live.
import { wordsIn } from "./pushWords.js";

export function planGroups({ approved = [], waiting = [], admins = new Set(), subs, base }) {
  const out = [];
  const each = (pick, make) => {
    const phones = new Set();
    for (const s of subs) {
      if (!s.token || phones.has(s.token) || !pick(s)) continue;
      phones.add(s.token);
      out.push({ token: s.token, ids: [s.id], data: make(wordsIn(s.lang)) });
    }
  };
  for (const g of approved) each((s) => s.uid === g.uid, (t) => ({ title: t("{0} is live", g.name), body: t("Open it to get the link and QR code, and invite everyone."), url: `${base}group/${g.id}?source=push`, tag: `group-${g.id}` }));
  if (waiting.length) each((s) => admins.has(s.uid), () => ({ title: "A group is waiting for approval", body: waiting.map((g) => g.name).join("; ").slice(0, 180), url: `${base}admin?kind=groups&source=push`, tag: "groups-waiting", renotify: "1" }));
  return out;
}

export const groupStore = ({ db, Timestamp }) => ({
  async getGroups(sinceMs) {
    const since = Timestamp.fromMillis(sinceMs);
    const [approved, fresh] = await Promise.all(["approvedAt", "createdAt"].map(async (f) => (await db.collection("groups").where(f, ">", since).get()).docs.map((d) => ({ id: d.id, ...d.data() }))));
    const waiting = fresh.filter((g) => g.status === "waiting");
    const admins = waiting.length ? new Set((await db.collection("admins").get()).docs.map((d) => d.id)) : new Set();
    return { approved: approved.filter((g) => g.status === "open"), waiting, admins };
  },
});
