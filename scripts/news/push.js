// Phone notifications: sent after every news-runner run (see autoclose.js), so about every
// 30 minutes. Free: Firebase Cloud Messaging through the Admin SDK the runner already uses.
// What they say and who gets them: pushPlans.js.
import { BASE, HOUR, SEV, SHORT, dailyDue, lagosDay, lagosDayStart, ms, planDaily, planPushes, planSeason, planWeekly, seasonDue, sortQuiet, weeklyDue } from "./pushPlans.js";
import { planUpdates, updatesStore } from "./updates.js";
import { missingStore, planMissing } from "./missing.js";
import { groupStore, planGroups } from "./groups.js";

export * from "./pushPlans.js";

const STALE_DAYS = 90; // phones that haven't opened the app in this long are dropped
const GONE = new Set(["messaging/registration-token-not-registered", "messaging/invalid-registration-token", "messaging/invalid-argument"]);

// The real sender, using the Firestore/Messaging app the runner already started.
export async function firestorePusher() {
  const { getApps } = await import("firebase-admin/app");
  if (!getApps().length) return null; // tests and dry runs
  const { getFirestore, Timestamp, FieldValue } = await import("firebase-admin/firestore");
  const { getMessaging } = await import("firebase-admin/messaging");
  const db = getFirestore();
  return {
    ...updatesStore({ db, Timestamp, FieldValue }),
    ...missingStore({ db, Timestamp }),
    ...groupStore({ db, Timestamp }),
    async getPushState() {
      return (await db.doc("meta/push").get()).data() || null;
    },
    async getVapidKey() {
      return (await db.doc("settings/push").get()).data()?.vapidKey || "";
    },
    async getSeasons() {
      return (await db.doc("settings/seasons").get()).data() || null;
    },
    async getToday(sinceMs) {
      const snap = await db.collection("incidents").where("createdAt", ">=", Timestamp.fromMillis(sinceMs)).get();
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    },
    async getSubs() {
      const snap = await db.collection("pushSubs").get();
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    },
    async send(messages) {
      const results = [];
      for (let i = 0; i < messages.length; i += 500) {
        const chunk = messages.slice(i, i + 500);
        const res = await getMessaging().sendEach(
          chunk.map((m) => ({ token: m.token, data: m.data, webpush: { headers: { Urgency: "high", TTL: String(6 * 3600) } } }))
        );
        res.responses.forEach((r, j) => results.push({ ok: r.success, code: r.error?.code || null, m: chunk[j] }));
      }
      return results;
    },
    async removeSubs(ids) {
      for (let i = 0; i < ids.length; i += 400) {
        const b = db.batch();
        for (const id of ids.slice(i, i + 400)) b.delete(db.doc(`pushSubs/${id}`));
        await b.commit();
      }
    },
    async savePushState(s) {
      await db.doc("meta/push").set({ ...s, at: Timestamp.now() });
    },
  };
}

async function collectUpdates({ p, subs, lastAt, messages }) {
  // A little overlap; what was already told is remembered.
  const changed = await p.getChanged(lastAt - 3 * 60e3);
  if (!changed.length) return null;
  const ids = changed.map((r) => r.id);
  const [sent, follows] = await Promise.all([p.getSent(ids), p.getFollows(ids)]);
  // Joined into another report: its people hear about that one from now on.
  const moved = changed.filter((r) => r.mergedInto && sent.get(r.id)?.to?.length).map((r) => ({ id: r.mergedInto, to: sent.get(r.id).to, seen: [] }));
  const confirmers = new Map();
  for (const r of changed) if (Number(r.confirmCount) > 0) confirmers.set(r.id, await p.getConfirmers(r.id));
  const plan = planUpdates({ changed, sent, subs, follows, confirmers, sinceMs: lastAt - 3 * 60e3, skip: new Set(messages.flatMap((m) => m.reports || [])), short: SHORT, base: BASE });
  return { ...plan, moved };
}

// recent(sinceMs): every report since then, for the summaries (from the runner's own copy, so no extra reads).
export async function pushOnce({ open, pusher, recent = null, now = Date.now(), log = console.log }) {
  const p = pusher || (await firestorePusher());
  if (!p) return null;
  if (!(await p.getVapidKey())) return null; // switched off in Admin → Settings
  const state = (await p.getPushState()) || {};
  const subs = await p.getSubs();
  const stale = subs.filter((s) => ms(s.updatedAt) && ms(s.updatedAt) < now - STALE_DAYS * 24 * HOUR).map((s) => s.id);
  const live = subs.filter((s) => !stale.includes(s.id));
  // First check ever: start from now, so nobody gets a pile of old reports.
  const lastAt = Number(state.lastAt) || now;
  const messages = planPushes({ reports: open, subs: live, lastAt, now });
  // What changed on reports people were already told about (updates.js).
  const updates = p.getChanged ? await collectUpdates({ p, subs: live, lastAt, messages }).catch((err) => (console.error("Updates failed:", err), null)) : null;
  const others = updates ? [...updates.messages] : [];
  const daily = dailyDue(state, now);
  if (daily && (recent || p.getToday) && live.some((s) => s.daily)) others.push(...planDaily({ today: await (recent || p.getToday)(lagosDayStart(now)), subs: live }));
  const weekly = weeklyDue(state, now) && Boolean(recent);
  if (weekly && live.some((s) => s.weekly)) others.push(...planWeekly({ recent: await recent(now - 14 * 24 * HOUR), subs: live, now }));
  const due = p.getSeasons ? seasonDue(state, now, await p.getSeasons()) : null;
  if (due) others.push(...planSeason({ due, subs: live }));
  // Missing persons (missing.js).
  const missing = p.getMissing ? await p.getMissing(lastAt).catch((err) => (console.error("Missing persons failed:", err), null)) : null;
  if (missing) {
    const plan = planMissing({ ...missing, subs: live, base: BASE });
    messages.push(...plan.direct);
    others.push(...plan.area);
    if (daily) await p.cleanMissing(now).catch((err) => console.error("Clearing old missing persons failed:", err));
  }
  const groups = p.getGroups ? await p.getGroups(lastAt).catch((err) => (console.error("Groups failed:", err), null)) : null;
  if (groups) others.push(...planGroups({ ...groups, subs: live, base: BASE }));
  const quiet = sortQuiet({ messages: others, waiting: state.waiting || [], subs: live, now });
  messages.push(...quiet.send);
  const results = messages.length ? await p.send(messages) : [];
  if (p.saveSent) {
    // Who was told about which report, so they can be told when it changes.
    const first = new Map();
    for (const { ok, m } of results) if (ok && m.reports) for (const id of m.reports) first.set(id, [...(first.get(id) || []), ...m.ids]);
    const records = [...[...first].map(([id, to]) => ({ id, to: [...new Set(to)], seen: [] })), ...(updates?.told || []).map(({ id, to, seen }) => ({ id, to, seen })), ...(updates?.moved || [])];
    if (records.length) await p.saveSent(records);
    const fixes = (updates?.told || []).filter((t) => t.change.kind === "correction" && SEV[t.r.severity]);
    if (fixes.length) await p.saveCorrections(fixes);
    if (daily) await p.pruneSent(now - 100 * 24 * HOUR);
  }
  const gone = [...new Set(results.filter((r) => !r.ok && GONE.has(r.code)).flatMap((r) => r.m.ids))];
  if (gone.length || stale.length) await p.removeSubs([...new Set([...gone, ...stale])]);
  const sent = results.filter((r) => r.ok).length;
  const failed = results.length - sent;
  const otherError = results.find((r) => !r.ok && !GONE.has(r.code))?.code || null;
  await p.savePushState({ lastAt: now, dailyDay: daily ? lagosDay(now) : state.dailyDay || null, weekDay: weekly ? lagosDay(now) : state.weekDay || null, waiting: quiet.wait, seasons: [...(state.seasons || []), ...(due ? [due.key] : [])].slice(-30), sent, failed, phones: new Set(live.filter((s) => !gone.includes(s.id)).map((s) => s.token)).size, ...(otherError ? { error: otherError } : {}) });
  log(`Push: ${live.length} phones, ${messages.length} to send, ${sent} sent, ${failed} failed, ${gone.length + stale.length} removed`);
  return { sent, failed, messages };
}
