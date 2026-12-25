// The app's ready-made lists of reports. Opening the app used to read every report of the week from
// the database, one read each. Now each run packs them into three documents that the app reads instead:
//   feed/week    the last 8 days, and older kidnappings with people still held
//   feed/older   8 to 31 days          feed/oldest   31 to 92 days (written only when they changed)
// The app adds reports made since (live), and what admins changed since: they note it in feed/changes
// (src/lib/feedChanges.js). Only public reports go in: the same ones anyone could already read.
import { createHash } from "node:crypto";
import { pack } from "./reportCache.js";

const DAY = 864e5;
export const PARTS = [["week", 8], ["older", 31], ["oldest", 92]];
const MAX_BYTES = 950e3; // a document can hold 1 MB
const VERSION = 1;

const made = (d) => d.createdAt?.toMillis?.() || 0;

// reports: [{ id, data }]. Returns { week: { from, data, hash, n }, … }.
export function buildFeed(reports, now) {
  const open = reports.filter((r) => r.data.hidden === false && made(r.data));
  const out = {};
  let to = Infinity;
  for (const [name, days] of PARTS) {
    let from = now - days * DAY;
    let list = open.filter((r) => made(r.data) >= from && made(r.data) < to).sort((a, b) => made(b.data) - made(a.data));
    const held = name === "week" ? open.filter((r) => r.data.stillHeld === true && made(r.data) < from) : [];
    const packed = () => pack({ reports: list.map((r) => ({ ...r.data, id: r.id })), held: held.map((r) => ({ ...r.data, id: r.id })) });
    let data = packed();
    // Too big: the oldest go, and "from" says how far back it reaches.
    while (data.length > MAX_BYTES && list.length > 10) {
      list = list.slice(0, Math.floor(list.length * 0.85));
      from = made(list.at(-1).data);
      data = packed();
    }
    const hash = createHash("sha1").update(JSON.stringify(list.map((r) => r.id))).update(data).digest("hex").slice(0, 16);
    out[name] = { from, data, hash, n: list.length };
    to = now - days * DAY;
  }
  return out;
}

export async function feedOnce({ db, FieldValue, Timestamp, cache, now = Date.now(), log = console.log }) {
  await cache.since(now - 92 * DAY); // also when the runner itself is switched off
  const at = await cache.refresh();
  const feed = buildFeed(cache.current(), now);
  const state = (await db.doc("meta/feed").get()).data() || {};
  const b = db.batch();
  const hashes = {};
  for (const [name] of PARTS) {
    const p = feed[name];
    hashes[name] = p.hash;
    // The older ones move their edge a little every run: only written again when a report changed.
    if (name !== "week" && state.version === VERSION && state.hashes?.[name] === p.hash) continue;
    b.set(db.doc(`feed/${name}`), { version: VERSION, at: Timestamp.fromMillis(at), from: Timestamp.fromMillis(p.from), n: p.n, data: p.data });
  }
  b.set(db.doc("meta/feed"), { version: VERSION, hashes, at });
  await b.commit();
  // Changes already in the lists aren't needed any more.
  const ids = (await db.doc("feed/changes").get()).data()?.ids || {};
  const old = Object.keys(ids).filter((id) => (ids[id]?.t?.toMillis?.() || 0) < at - 10 * 60e3);
  if (old.length) await db.doc("feed/changes").update(Object.fromEntries(old.map((id) => [`ids.${id}`, FieldValue.delete()])));
  log(`Ready-made lists: ${PARTS.map(([n]) => `${feed[n].n} (${Math.round(feed[n].data.length / 1024)} KB)`).join(", ")}.`);
  return feed;
}
