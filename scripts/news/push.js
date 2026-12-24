// Phone notifications: sent after every news-runner run (see autoclose.js), so about every
// 30 minutes. Free: Firebase Cloud Messaging through the Admin SDK the runner already uses.
//
// New High and Critical reports since the last check go to every phone whose watched areas
// include them (not the reporter's own). More than 3 for one phone in one check → one summary.
import { whatOf as whatLabel } from "../../src/lib/whatRule.js";
import { cleanSeasonSettings, rangeOn, seasonsOn, tipsOfDay } from "../../src/lib/seasonRule.js";
import { onRoad } from "../../src/lib/roadRule.js";
import { planUpdates, updatesStore } from "./updates.js";
import { stillHeld } from "../../src/lib/heldRule.js";

const HOUR = 3600 * 1000;
export const MAX_PER_PHONE = 3;
const FRESH_HOURS = 6; // never send about reports older than this
const STALE_DAYS = 90; // phones that haven't opened the app in this long are dropped
const BASE = "/community-safety-alert/";

const SHORT = {
  fire: "Fire",
  crime: "Crime or theft",
  violence: "Violence",
  kidnapping: "Kidnapping / missing",
  accident: "Road accident",
  disaster: "Flood or storm",
  medical: "Medical emergency",
  hazard: "Hazard",
  suspicious: "Suspicious activity",
  other: "Incident",
};
const SEV = { critical: "Critical", high: "High" };

const ms = (t) => (t?.toMillis ? t.toMillis() : t instanceof Date ? t.getTime() : typeof t === "number" ? t : 0);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const nameIn = (name, text) => new RegExp(`(?<![\\p{L}\\d])${esc(name.trim())}(?![\\p{L}\\d])`, "iu").test(text);
function km(a, b) {
  const R = 6371;
  const r = (d) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// Same test as the app's "in this area" (src/lib/area.js).
export function inWatchedArea(report, a) {
  if (a.kind === "road") return onRoad(report, a);
  const c = report.coords;
  if (c && Number.isFinite(c.lat) && Number.isFinite(c.lng) && Number.isFinite(a.lat) && km(a, c) <= (a.radiusKm || 5)) return true;
  const text = `${report.location || ""} ${report.locationName || ""}`;
  return (a.keys || []).some((k) => typeof k === "string" && k.trim() && nameIn(k, text));
}

const areaName = (a) => (a.kind === "road" ? a.label : a.name) || "your area";
const cut = (s, n) => {
  const t = String(s || "").replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

export function messageFor(r, areaName, road = false) {
  const kind = whatLabel(r) || SHORT[r.typeValue] || "Incident";
  return {
    title: `${SEV[r.severity] || "Urgent"}: ${kind} ${road ? "on the" : "near"} ${areaName}`,
    body: cut(`${r.description || ""}${r.locationName ? ` · ${r.locationName}` : ""}`, 180),
    url: `${BASE}report/${r.id}?source=push`,
    tag: `r-${r.id}`,
  };
}

// reports: open reports; subs: pushSubs docs. Returns [{ token, ids: [sub ids], data }].
export function planPushes({ reports, subs, lastAt, now }) {
  const fresh = reports.filter((r) => {
    // Posted from a headline alone: waits until it's confirmed, and counts as new from then.
    if (r.source?.early) return false;
    const t = Math.max(r.createdMs || ms(r.createdAt), ms(r.source?.confirmedAt));
    return t > lastAt && t > now - FRESH_HOURS * HOUR && SEV[r.severity] && !r.hidden && !r.binnedAt && r.status !== "false" && r.status !== "resolved" && !stillHeld(r, now) && (!ms(r.incidentAt) || ms(r.incidentAt) > now - 24 * HOUR);
  });
  // One phone can have entries from more than one account: send once, to the newest entry.
  const byToken = new Map();
  for (const s of subs) {
    if (!s.token || !Array.isArray(s.areas) || !s.areas.length) continue;
    const prev = byToken.get(s.token);
    if (!prev || ms(s.updatedAt) > ms(prev.sub.updatedAt)) byToken.set(s.token, { sub: s, ids: [...(prev?.ids || []), s.id] });
    else prev.ids.push(s.id);
  }
  const out = [];
  for (const [token, { sub, ids }] of byToken) {
    const hits = [];
    for (const r of fresh) {
      if (r.userId && r.userId === sub.uid) continue;
      const area = sub.areas.find((a) => inWatchedArea(r, a));
      if (area) hits.push({ r, area });
    }
    if (!hits.length) continue;
    hits.sort((a, b) => (b.r.severity === "critical") - (a.r.severity === "critical") || (b.r.createdMs || 0) - (a.r.createdMs || 0));
    if (hits.length <= MAX_PER_PHONE) {
      for (const h of hits) out.push({ token, ids, reports: [h.r.id], data: messageFor(h.r, areaName(h.area), h.area.kind === "road") });
    } else {
      const names = [...new Set(hits.map((h) => areaName(h.area)))];
      out.push({
        token,
        ids,
        reports: hits.map((h) => h.r.id),
        data: {
          title: `${hits.length} urgent reports near ${names.slice(0, 2).join(" and ")}`,
          body: cut(`Latest: ${messageFor(hits[0].r, "").title.replace(/ near $/, "")} · ${hits[0].r.locationName || hits[0].r.description || ""}`, 180),
          url: `${BASE}alerts?source=push`,
          tag: "summary",
        },
      });
    }
  }
  return out;
}

// ---- The 7 pm daily summary ----
export const DAILY_HOUR = 19; // Lagos time
const lagosDay = (t) => new Date(t + HOUR).toISOString().slice(0, 10);
export function lagosDayStart(t) {
  const d = new Date(t + HOUR);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - HOUR;
}
// Due once a day, from 7 pm until 11 pm (the runner may be a little late).
export function dailyDue(state, now) {
  const h = new Date(now + HOUR).getUTCHours();
  return h >= DAILY_HOUR && h < 23 && state.dailyDay !== lagosDay(now);
}

// today: the day's reports so far (any severity). One message per phone with "daily" on.
export function planDaily({ today, subs }) {
  const byToken = new Map();
  for (const s of subs) {
    if (!s.daily || !s.token || !Array.isArray(s.areas) || !s.areas.length) continue;
    const prev = byToken.get(s.token);
    if (!prev || ms(s.updatedAt) > ms(prev.sub.updatedAt)) byToken.set(s.token, { sub: s, ids: [...(prev?.ids || []), s.id] });
    else prev.ids.push(s.id);
  }
  const live = today.filter((r) => !r.hidden && !r.binnedAt && r.status !== "false");
  const out = [];
  for (const [token, { sub, ids }] of byToken) {
    const name = sub.areas.length === 1 ? areaName(sub.areas[0]) : "the areas you watch";
    const hits = live.filter((r) => sub.areas.some((a) => inWatchedArea(r, a)));
    const urgent = hits.filter((r) => SEV[r.severity]);
    let data;
    if (!hits.length) {
      data = { title: `All quiet near ${name} today`, body: "No reports today. Stay safe.", url: `${BASE}area?source=daily`, tag: "daily" };
    } else {
      const top = (urgent[0] || hits[0]);
      const kinds = {};
      for (const r of hits) kinds[r.typeValue] = (kinds[r.typeValue] || 0) + 1;
      const mix = Object.entries(kinds)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([k, n]) => `${n} ${(SHORT[k] || "incident").toLowerCase()}`)
        .join(", ");
      data = {
        title: `Today near ${name}: ${hits.length} report${hits.length === 1 ? "" : "s"}${urgent.length ? `, ${urgent.length} urgent` : ""}`,
        body: cut(`${mix}. Latest: ${whatLabel(top) || SHORT[top.typeValue] || "Incident"}${top.locationName ? ` at ${top.locationName}` : ""}.`, 180),
        url: `${BASE}area?source=daily`,
        tag: "daily",
      };
    }
    out.push({ token, ids, data });
  }
  return out;
}

// ---- One reminder when a big festive season starts ----
// Once per season for each phone with notifications on, between 9 am and 8 pm.
export function seasonDue(state, now, settings) {
  const h = new Date(now + HOUR).getUTCHours();
  if (h < 9 || h >= 20) return null;
  const day = lagosDay(now);
  const clean = cleanSeasonSettings(settings);
  const { main } = seasonsOn(day, clean);
  if (!main?.push) return null;
  const key = `${main.id}:${rangeOn(main, day, clean).from.slice(0, 7)}`;
  return (state.seasons || []).includes(key) ? null : { season: main, key, day };
}
export function planSeason({ due, subs }) {
  const tips = tipsOfDay(due.season, due.day);
  const byToken = new Map();
  for (const s of subs) if (s.token) byToken.set(s.token, [...(byToken.get(s.token) || []), s.id]);
  const data = { title: due.season.title, body: cut(tips.map((t) => `${t.title}. ${t.text}`).join(" "), 180), url: `${BASE}safety?source=season#season`, tag: "season" };
  return [...byToken].map(([token, ids]) => ({ token, ids, data }));
}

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

export async function pushOnce({ open, pusher, now = Date.now(), log = console.log }) {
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
  if (updates) messages.push(...updates.messages);
  const daily = dailyDue(state, now);
  if (daily && p.getToday) messages.push(...planDaily({ today: await p.getToday(lagosDayStart(now)), subs: live }));
  const due = p.getSeasons ? seasonDue(state, now, await p.getSeasons()) : null;
  if (due) messages.push(...planSeason({ due, subs: live }));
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
  await p.savePushState({ lastAt: now, dailyDay: daily ? lagosDay(now) : state.dailyDay || null, seasons: [...(state.seasons || []), ...(due ? [due.key] : [])].slice(-30), sent, failed, phones: new Set(live.filter((s) => !gone.includes(s.id)).map((s) => s.token)).size, ...(otherError ? { error: otherError } : {}) });
  log(`Push: ${live.length} phones, ${messages.length} to send, ${sent} sent, ${failed} failed, ${gone.length + stale.length} removed`);
  return { sent, failed, messages };
}
