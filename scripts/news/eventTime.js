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

// …unless it goes on to say when the attack itself happened.
const THE_EVENT = /\b(?:occurr?ed|happened|struck|attacked|invaded|stormed|abducted|kidnapped|whisked|broke out|started|began|erupted|crashed|collided|collapsed|exploded|capsized|took place|incident|killed)\b/i;
const aside = (s) => NOT_THE_EVENT.test(s) && !THE_EVENT.test(s);

export function clockIn(text) {
  for (const s of String(text || "").split(/(?<=[.!?])\s+/)) {
    if (aside(s)) continue;
    const mil = /\b(?:at|about|around|by)\s+(?:about\s+|around\s+)?([01]\d|2[0-3]):?([0-5]\d)\s*(?:hours|hrs|h)\b/i.exec(s);
    if (mil) return { hour: Number(mil[1]), minute: Number(mil[2]), precision: "time" };
    const m = /\b(?:at|about|around|by|past|exactly|approximately|between|before|after|since)\s+(?:about\s+|around\s+|exactly\s+|past\s+)?(\d{1,2})(?:[:.](\d{2}))?\s*(a\.?m\b|p\.?m\b|noon|midnight|(?=(?:and|to|-|–)\s*\d{1,2}(?:[:.]\d{2})?\s*(?:a\.?m|p\.?m)))/i.exec(s);
    if (m && Number(m[1]) >= 1 && Number(m[1]) <= 12) {
      // "between 1 and 3 am": the am or pm comes after the second one.
      const half = m[3] || /\d\s*(a\.?m|p\.?m)/i.exec(s.slice(m.index))?.[1] || "am";
      const pm = /^p|noon/i.test(half);
      return { hour: (Number(m[1]) % 12) + (pm ? 12 : 0), minute: Math.min(59, Number(m[2] || 0)), precision: "time" };
    }
  }
  for (const s of String(text || "").split(/(?<=[.!?])\s+/)) {
    if (aside(s)) continue;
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

// The AI's { date, time, said }: "said" is the story's own words for when it happened. A time counts
// only when those words are really in the story and give one; otherwise the AI is guessing, often
// from the time the story was published.
const plain = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
export function fromAi(when, publishedAt, text = "") {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(when?.date || ""));
  if (!d) return null;
  const day = Date.UTC(Number(d[1]), Number(d[2]) - 1, Number(d[3])) - HOUR;
  if (day > publishedAt || day < publishedAt - 60 * DAY) return null;
  const said = plain(when.said);
  const quoted = said.length > 2 && plain(text).includes(said);
  const inWords = quoted ? clockIn(`at ${when.said}`) || clockIn(when.said) : null;
  // No words for it in the story, and the date is just the day it was published: not said.
  if (!quoted && dayStart(day) === dayStart(publishedAt)) return null;
  const t = !quoted || (!inWords && !/\d\s*(?:am|pm|a\.m|p\.m|hours|hrs)|\b\d{1,2}:\d{2}\b|night|morning|afternoon|evening|dawn|midnight|noon|early|dusk/i.test(when.said)) ? "" : String(when.time || "").trim().toLowerCase();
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

// Times saved before this was checked: after the report was already posted, or simply the moment the
// story was published. Those say nothing about when it happened.
export function badTime(r) {
  if (!r?.incidentPrecision || r.incidentPrecision === "unknown" || r.editedAt) return false;
  const posted = r.createdMs || 0;
  if (posted && r.at > posted + 10 * 60e3) return true;
  return r.incidentPrecision === "time" && Boolean(r.pubAt) && Math.abs(r.at - r.pubAt) <= 5 * 60e3;
}
