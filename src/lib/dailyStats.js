// Day-by-day usage numbers, shared by the admin Stats tab (in the browser) and the nightly
// stats job (scripts/nightly/stats.mjs, on GitHub). Plain JavaScript, no Firebase imports.

export const DAY_MS = 24 * 3600 * 1000;

// "YYYY-MM-DD" in Nigeria (UTC+1).
export const dayOf = (ms) => new Date(ms + 3600 * 1000).toISOString().slice(0, 10);
export const dayStartMs = (day) => Date.parse(`${day}T00:00:00Z`) - 3600 * 1000;
export const addDays = (day, n) => dayOf(dayStartMs(day) + n * DAY_MS + 12 * 3600 * 1000);

export function daysBetween(from, to) {
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

const bump = (obj, key) => {
  const k = key == null || key === "" ? "unknown" : String(key);
  obj[k] = (obj[k] || 0) + 1;
};

// One day's activity records → that day's totals.
export function summarizeDay(day, records) {
  const s = {
    day,
    active: 0,
    members: 0,
    guests: 0,
    installed: 0,
    devices: {},
    os: {},
    sources: {},
    states: {},
    places: {},
    versions: {},
    languages: {},
    hours: {},
    uids: [],
  };
  const seen = new Set();
  for (const r of records) {
    if (!r.uid || seen.has(r.uid)) continue;
    seen.add(r.uid);
    s.uids.push(r.uid);
    s.active += 1;
    if (r.member) s.members += 1;
    else s.guests += 1;
    if (r.installed) s.installed += 1;
    bump(s.devices, r.device);
    bump(s.os, r.os);
    bump(s.sources, r.source);
    bump(s.states, r.state);
    if (r.place) bump(s.places, r.place);
    bump(s.versions, r.version);
    bump(s.languages, r.lang || "en");
    const at = typeof r.atMs === "number" ? r.atMs : null;
    if (at) bump(s.hours, new Date(at + 3600 * 1000).getUTCHours());
  }
  return s;
}

// Daily, weekly (7-day) and monthly (30-day) active users for each day, from the
// per-day lists of active people.
export function activeTrend(dayList, uidsByDay) {
  return dayList.map((day, i) => {
    const union = (n) => {
      const set = new Set();
      for (let j = Math.max(0, i - n + 1); j <= i; j += 1) for (const u of uidsByDay[dayList[j]] || []) set.add(u);
      return set.size;
    };
    return { day, dau: (uidsByDay[day] || []).length, wau: union(7), mau: union(30) };
  });
}

// Retention by the week people first came: how many came back the next day, within a week,
// and 8–30 days later. firstDay: { uid: "YYYY-MM-DD" }, activeDays: { uid: Set of days }.
export function retentionCohorts(firstDay, activeDays, today, weeks = 8) {
  const cohorts = new Map();
  for (const [uid, first] of Object.entries(firstDay)) {
    // Weeks start on Monday.
    const dow = (new Date(dayStartMs(first) + 3600 * 1000).getUTCDay() + 6) % 7;
    const week = addDays(first, -dow);
    if (!cohorts.has(week)) cohorts.set(week, { week, people: 0, d1: 0, w1: 0, m1: 0, d1Due: 0, w1Due: 0, m1Due: 0 });
    const c = cohorts.get(week);
    c.people += 1;
    const days = activeDays[uid] || new Set();
    const back = (from, to) => {
      for (let k = from; k <= to; k += 1) if (days.has(addDays(first, k))) return true;
      return false;
    };
    if (addDays(first, 1) <= today) {
      c.d1Due += 1;
      if (back(1, 1)) c.d1 += 1;
    }
    if (addDays(first, 7) <= today) {
      c.w1Due += 1;
      if (back(1, 7)) c.w1 += 1;
    }
    if (addDays(first, 30) <= today) {
      c.m1Due += 1;
      if (back(8, 30)) c.m1 += 1;
    }
  }
  return [...cohorts.values()].sort((a, b) => (a.week < b.week ? 1 : -1)).slice(0, weeks);
}

// Add up count maps ({ phone: 3, computer: 1 }) over several days.
export function sumMaps(list, field) {
  const out = {};
  for (const d of list) for (const [k, v] of Object.entries(d[field] || {})) out[k] = (out[k] || 0) + v;
  return out;
}
