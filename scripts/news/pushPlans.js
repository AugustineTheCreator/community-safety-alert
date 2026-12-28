// Phone notifications: what to say, and to which phones (push.js sends them). Nothing here reads or
// writes the database.
//
// New High and Critical reports since the last check go to every phone whose watched areas
// include them (not the reporter's own). More than 3 for one phone in one check → one summary.
import { whatOf as whatLabel } from "../../src/lib/whatRule.js";
import { cleanSeasonSettings, rangeOn, seasonsOn, tipsOfDay } from "../../src/lib/seasonRule.js";
import { onRoad } from "../../src/lib/roadRule.js";
import { breaksQuiet, inQuiet, quietStart } from "../../src/lib/quietRule.js";
import { WEEK_HOUR, weekNumbers } from "../../src/lib/weekRule.js";
import { wordsIn } from "./pushWords.js";
import { askable, closeBy } from "../../src/lib/askRule.js";
import { stillHeld } from "../../src/lib/heldRule.js";

export const HOUR = 3600 * 1000;
export const MAX_PER_PHONE = 3;
const FRESH_HOURS = 6; // never send about reports older than this
export const BASE = "/community-safety-alert/";

export const SHORT = {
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
export const SEV = { critical: "Critical", high: "High" };

export const ms = (t) => (t?.toMillis ? t.toMillis() : t instanceof Date ? t.getTime() : typeof t === "number" ? t : 0);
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

const areaName = (a, t) => (a.kind === "road" ? a.label : a.name && t(a.name)) || t("your area");
// "Fire 3, Road accident 1"
const mixOf = (kinds, t) => kinds.map(([k, n]) => `${t(SHORT[k] || "Incident")} ${n}`).join(", ");
const cut = (s, n) => {
  const t = String(s || "").replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

const kindOf = (r, t) => t(whatLabel(r) || SHORT[r.typeValue] || "Incident");
// ask: this phone watches a place right by it, and somebody (not the news) reported it.
export function messageFor(r, name, road = false, t = wordsIn("en"), ask = false) {
  const what = `${r.description || ""}${r.locationName ? ` · ${r.locationName}` : ""}`;
  return {
    title: t(road ? "{0}: {1} on the {2}" : "{0}: {1} near {2}", t(SEV[r.severity] || "Urgent"), kindOf(r, t), name),
    body: ask ? `${cut(what, 130)}\n${t("Can you see it? Tap to answer.")}` : cut(what, 180),
    url: `${BASE}report/${r.id}?source=push${ask ? "&ask=1" : ""}`,
    tag: `r-${r.id}`,
  };
}

// Several urgent reports in one message.
function manyMessage(token, ids, hits, t, afterQuiet = false) {
  const names = [...new Set(hits.map((h) => areaName(h.area, t)))].slice(0, 2).join(", ");
  const { r } = hits[0];
  const latest = `${t(SEV[r.severity] || "Urgent")}: ${kindOf(r, t)} · ${r.locationName || r.description || ""}`;
  const one = hits.length === 1;
  return {
    token,
    ids,
    reports: hits.map((h) => h.r.id),
    data: {
      title: t(`{0} urgent report${one ? "" : "s"} near {1}${afterQuiet ? " during your quiet hours" : ""}`, hits.length, names),
      body: cut(one ? latest : t("Latest: {0}", latest), 180),
      url: one ? `${BASE}report/${r.id}?source=push` : `${BASE}alerts?source=push`,
      tag: "summary",
    },
  };
}

// One phone can have entries from more than one account: the newest one counts.
function byPhone(subs) {
  const out = new Map(); // token → { sub, ids }
  for (const s of subs) {
    if (!s.token) continue;
    const prev = out.get(s.token);
    if (!prev || ms(s.updatedAt) > ms(prev.sub.updatedAt)) out.set(s.token, { sub: s, ids: [...(prev?.ids || []), s.id] });
    else prev.ids.push(s.id);
  }
  return out;
}

// reports: open reports; subs: pushSubs docs. Returns [{ token, ids: [sub ids], data }].
export function planPushes({ reports, subs, lastAt, now }) {
  const newSince = (since, hours) => reports.filter((r) => {
    // Posted from a headline alone: waits until it's confirmed, and counts as new from then.
    if (r.source?.early) return false;
    const t = Math.max(r.createdMs || ms(r.createdAt), ms(r.source?.confirmedAt));
    return t > since && t > now - hours * HOUR && SEV[r.severity] && !r.hidden && !r.binnedAt && r.status !== "false" && r.status !== "resolved" && !stillHeld(r, now) && (!ms(r.incidentAt) || ms(r.incidentAt) > now - 24 * HOUR);
  });
  const fresh = newSince(lastAt, FRESH_HOURS);
  const byToken = byPhone(subs.filter((s) => Array.isArray(s.areas) && s.areas.length));
  const out = [];
  for (const [token, { sub, ids }] of byToken) {
    const hits = [];
    const t = wordsIn(sub.lang);
    const quiet = inQuiet(sub.quiet, now);
    // Quiet hours just ended: what was held back, in one message.
    if (!quiet && inQuiet(sub.quiet, lastAt)) {
      const held = newSince(quietStart(sub.quiet, lastAt), 24)
        .filter((r) => !fresh.includes(r) && !breaksQuiet(r) && !(r.userId && r.userId === sub.uid))
        .map((r) => ({ r, area: sub.areas.find((a) => inWatchedArea(r, a)) }))
        .filter((h) => h.area);
      if (held.length) out.push(manyMessage(token, ids, held, t, true));
    }
    for (const r of fresh) {
      if (r.userId && r.userId === sub.uid) continue;
      if (quiet && !breaksQuiet(r)) continue;
      const area = sub.areas.find((a) => inWatchedArea(r, a));
      if (area) hits.push({ r, area });
    }
    if (!hits.length) continue;
    hits.sort((a, b) => (b.r.severity === "critical") - (a.r.severity === "critical") || (b.r.createdMs || 0) - (a.r.createdMs || 0));
    if (hits.length <= MAX_PER_PHONE) {
      for (const h of hits) out.push({ token, ids, reports: [h.r.id], data: messageFor(h.r, areaName(h.area, t), h.area.kind === "road", t, askable(h.r, now) && sub.areas.some((a) => closeBy(h.r, a))) });
    } else {
      out.push(manyMessage(token, ids, hits, t));
    }
  }
  return out;
}

// ---- The 7 pm daily summary ----
export const DAILY_HOUR = 19; // Lagos time
export const lagosDay = (t) => new Date(t + HOUR).toISOString().slice(0, 10);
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
    const t = wordsIn(sub.lang);
    const name = sub.areas.length === 1 ? areaName(sub.areas[0], t) : t("the areas you watch");
    const hits = live.filter((r) => sub.areas.some((a) => inWatchedArea(r, a)));
    const urgent = hits.filter((r) => SEV[r.severity]);
    let data;
    if (!hits.length) {
      data = { title: t("All quiet near {0} today", name), body: t("No reports today. Stay safe."), url: `${BASE}area?source=daily`, tag: "daily" };
    } else {
      const top = (urgent[0] || hits[0]);
      const kinds = {};
      for (const r of hits) kinds[r.typeValue] = (kinds[r.typeValue] || 0) + 1;
      const mix = mixOf(Object.entries(kinds).sort((a, b) => b[1] - a[1]).slice(0, 3), t);
      data = {
        title: `${t(hits.length === 1 ? "Today near {0}: {1} report" : "Today near {0}: {1} reports", name, hits.length)}${urgent.length ? t(", {0} urgent", urgent.length) : ""}`,
        body: cut(`${mix}. ${t("Latest: {0}", `${kindOf(top, t)}${top.locationName ? ` · ${top.locationName}` : ""}`)}`, 180),
        url: `${BASE}area?source=daily`,
        tag: "daily",
      };
    }
    out.push({ token, ids, data });
  }
  return out;
}

// ---- The Sunday summary ----
export function weeklyDue(state, now) {
  const d = new Date(now + HOUR);
  return d.getUTCDay() === 0 && d.getUTCHours() >= WEEK_HOUR && d.getUTCHours() < 22 && state.weekDay !== lagosDay(now);
}
// recent: reports of the last two weeks, any severity. One message per phone with "weekly" on.
export function planWeekly({ recent, subs, now }) {
  const out = [];
  for (const [token, { sub, ids }] of byPhone(subs.filter((s) => Array.isArray(s.areas) && s.areas.length))) {
    if (!sub.weekly) continue;
    const t = wordsIn(sub.lang);
    const name = sub.areas.length === 1 ? areaName(sub.areas[0], t) : t("the areas you watch");
    const n = weekNumbers(recent.filter((r) => sub.areas.some((a) => inWatchedArea(r, a))), now);
    const d = n.total - n.before;
    const than = d === 0 ? t("The same as last week.") : t(d > 0 ? "{0} more than last week." : "{0} fewer than last week.", Math.abs(d));
    const mix = mixOf(n.kinds.map((k) => [k.value, k.count]), t);
    out.push({
      token,
      ids,
      data: {
        title: n.total ? `${t(n.total === 1 ? "Your week near {0}: {1} report" : "Your week near {0}: {1} reports", name, n.total)}${n.urgent ? t(", {0} urgent", n.urgent) : ""}` : t("A quiet week near {0}", name),
        body: cut(n.total ? `${mix}. ${than}` : `${t("No reports this week.")}${n.before ? ` ${t("Last week: {0}.", n.before)}` : ""}`, 180),
        url: `${BASE}area?source=weekly`,
        tag: "weekly",
      },
    });
  }
  return out;
}

// ---- Quiet hours: messages that aren't alerts wait until they end ----
const WAIT_HOURS = 24;
// waiting: [{ id: sub id, at, data }] from earlier runs. Returns what to send now and what still waits.
export function sortQuiet({ messages, waiting = [], subs, now }) {
  const byId = new Map(subs.map((s) => [s.id, s]));
  const phones = byPhone(subs);
  const send = [];
  const wait = [];
  for (const m of messages) {
    const sub = phones.get(m.token)?.sub;
    if (sub && inQuiet(sub.quiet, now)) wait.push({ id: sub.id, at: now, data: m.data });
    else send.push(m);
  }
  const ready = new Map();
  for (const w of waiting) {
    const sub = byId.get(w.id);
    if (!sub || w.at < now - WAIT_HOURS * HOUR) continue;
    if (inQuiet(sub.quiet, now)) wait.push(w);
    else ready.set(w.id, [...(ready.get(w.id) || []), w]);
  }
  for (const [id, list] of ready) {
    // The newest message about each thing.
    const last = [...new Map(list.map((w) => [w.data.tag, w])).values()];
    const { token, lang } = byId.get(id);
    if (last.length <= MAX_PER_PHONE) for (const w of last) send.push({ token, ids: [id], data: w.data });
    else send.push({ token, ids: [id], data: { title: wordsIn(lang)("{0} updates during your quiet hours", last.length), body: cut(last.map((w) => w.data.title).join(", "), 180), url: `${BASE}alerts?source=push`, tag: "updates" } });
  }
  return { send, wait: wait.slice(-200) };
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
  return [...byPhone(subs)].map(([token, { sub, ids }]) => {
    const t = wordsIn(sub.lang);
    return { token, ids, data: { title: t(due.season.title), body: cut(tips.map((x) => `${t(x.title)}. ${t(x.text)}`).join(" "), 180), url: `${BASE}safety?source=season#season`, tag: "season" } };
  });
}
