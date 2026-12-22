// When did it happen? Reads a clock time or part of the day from a story, and turns the AI's answer
// ("2026-12-21", "06:30" or "night") into a moment. All times are Nigerian (UTC+1).
const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;
const dayStart = (t) => Math.floor((t + HOUR) / DAY) * DAY - HOUR;
// Where a part of the day is put when no clock time is given.
const PART_HOUR = { early: 2, night: 21, morning: 9, afternoon: 14, evening: 19 };
const RANK = { time: 3, part: 2, day: 1, unknown: 0 };

// A sentence about a statement, meeting, curfew or deadline isn't about when it happened.
const NOT_THE_EVENT = /\b(?:statement|briefing|press|told|curfew|deadline|meeting|visited|scheduled|will (?:be|hold)|until|open(?:s|ed)? (?:at|from)|call(?:ed)? on)\b/i;

export function clockIn(text) {
  for (const s of String(text || "").split(/(?<=[.!?])\s+/)) {
    if (NOT_THE_EVENT.test(s)) continue;
    const m = /\b(?:at|about|around|by|past|exactly|approximately)\s+(?:about\s+|around\s+|exactly\s+|past\s+)?(\d{1,2})(?:[:.](\d{2}))?\s*(a\.?m\b|p\.?m\b|noon|midnight)/i.exec(s);
    if (m && Number(m[1]) >= 1 && Number(m[1]) <= 12) {
      const pm = /^p|noon/i.test(m[3]);
      return { hour: (Number(m[1]) % 12) + (pm ? 12 : 0), minute: Math.min(59, Number(m[2] || 0)), precision: "time" };
    }
  }
  for (const s of String(text || "").split(/(?<=[.!?])\s+/)) {
    if (NOT_THE_EVENT.test(s)) continue;
    const p = /\b(?:early hours|midnight|overnight|before dawn|wee hours)\b/i.test(s) ? "early" : /\b(?:(?:on|in the|last|(?:sun|mon|tues|wednes|thurs|fri|satur)day|yesterday|this) (night|morning|afternoon|evening))\b/i.exec(s)?.[1]?.toLowerCase() || (/\bat night\b/i.test(s) ? "night" : null);
    if (p) return { hour: PART_HOUR[p], minute: 0, precision: "part" };
  }
  return null;
}

// at: the day the rules worked out (with the story's own time); saidDay: the story names the day.
export function withClock(at, text, saidDay, publishedAt) {
  const c = clockIn(text);
  if (!c) return { at, precision: saidDay ? "day" : "unknown" };
  let t = dayStart(at) + c.hour * HOUR + c.minute * 60e3;
  // "at 11 pm", published at 9 am with no day named: the night before.
  if (t > publishedAt + 10 * 60e3) t = saidDay ? Math.min(t, publishedAt) : t - DAY;
  return { at: t, precision: c.precision };
}

// The AI's { date, time }. Only used when it makes sense next to the story's own time.
export function fromAi(when, publishedAt) {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(when?.date || ""));
  if (!d) return null;
  const day = Date.UTC(Number(d[1]), Number(d[2]) - 1, Number(d[3])) - HOUR;
  if (day > publishedAt || day < publishedAt - 60 * DAY) return null;
  const t = String(when.time || "").trim().toLowerCase();
  const c = /^(\d{1,2}):(\d{2})$/.exec(t);
  if (c && Number(c[1]) < 24 && Number(c[2]) < 60) {
    const at = day + Number(c[1]) * HOUR + Number(c[2]) * 60e3;
    if (at <= publishedAt + 10 * 60e3) return { at, precision: "time" };
  }
  if (t in PART_HOUR) return { at: Math.min(day + PART_HOUR[t] * HOUR, publishedAt), precision: "part" };
  // Only the day: keep the story's own time of day, as the rules do.
  return { at: Math.min(day + ((publishedAt + HOUR) % DAY), publishedAt), precision: "day" };
}
export const better = (a, b) => (RANK[a?.precision] || 0) > (RANK[b?.precision] || 0);
