// The second check. A story the first look couldn't settle (the AI wasn't sure, only the headline could
// be read, no date, no place, or no AI was free) isn't left for an admin. The runner:
//   1. looks for the same incident at other outlets, and opens their stories
//   2. asks an AI again, another company's model when there is one, with everything it found
//   3. adds up how sure that makes it (proof, 0 to 100)
// Sure enough → it's posted. Two AIs say no, or it turns out old → dropped. In between → checked again
// on the next runs, as more outlets pick it up; never confirmed → dropped. Nobody has to press anything.
import { AI, SETTLE } from "./config.js";
import { details } from "./match.js";
import { exactIn } from "./numbers.js";
import { storyText, systemPrompt, toHint, ground, allowed } from "./ai.js";
import { tokensOf } from "./aiClient.js";
import { isKnownOutlet, nigerianOutlet } from "./evidence.js";

const HOUR = 3600e3;
const DAY = 24 * HOUR;

const EXTRA = `This is a SECOND CHECK. Each story below was doubtful the first time, so judge carefully and only from the text given.
Under a story, "Other outlets" lists what others published lately (A, B…) and "Older" lists earlier headlines with their dates.
Add to each answer "confirmedBy": the letters of the other outlets that report the very same incident (same place, day and victims), or []. Something similar elsewhere does not count.
Use what those outlets say to fill in "place", "state", "date" and the numbers when the story itself leaves them out.
If an "Older" headline is clearly about this same incident, the story is old: give the old date and use "aftermath".`;

// ---- Other outlets ----

const words = (title) => details([title]);
const overlap = (a, b) => {
  const [x, y] = [words(a), words(b)];
  const shared = [...x].filter((w) => y.has(w)).length;
  return { shared, part: x.size ? shared / Math.min(x.size, y.size || 1) : 0 };
};
const similar = (a, b) => {
  const { shared, part } = overlap(a, b);
  return shared >= 3 || (shared >= 2 && part >= 0.4);
};
const STOP = /^(?:the|and|for|with|from|after|over|into|have|has|been|were|was|are|says?|said|that|this|their|his|her|its|others?|more|new|fresh|breaking|video|photos?|just|how|why|who|what|again|amid|as|in|at|of|on|to|by|an?|is)$/i;
export const searchWords = (title) =>
  String(title || "")
    .replace(/[’']s\b/g, "")
    .split(/[^A-Za-z0-9-]+/)
    .filter((w) => w.length > 1 && !STOP.test(w))
    .slice(0, 7)
    .join(" ");

// Who else has it? pool: every story fetched this run ({ title, outlet, outletId, host, url,
// publishedAt, article, pageDate }). search(q): Google News. open(it): reads the article.
export async function lookAround(s, { pool, search, open, now }) {
  const q = searchWords(s.title);
  const recent = q ? await search(`${q} when:3d`).catch(() => []) : [];
  // No date on the page: has the same headline been out before?
  const past = q && !s.dated ? await search(q).catch(() => null) : null;
  const at = (x) => Number(x.publishedAt) || Date.parse(x.publishedAt) || 0;
  const me = String(s.outlet).toLowerCase();
  const outlets = new Map();
  for (const x of [...pool, ...recent]) {
    const name = String(x.outlet || "").toLowerCase();
    if (!name || name === me || outlets.has(name) || !similar(s.title, x.title)) continue;
    if (!at(x) || now - at(x) > 3 * DAY || !nigerianOutlet(x, { id: x.outletId, name: x.outlet })) continue;
    outlets.set(name, x);
  }
  const score = (x) => overlap(s.title, x.title).shared + (isKnownOutlet(x.outletId) ? 1.5 : 0) + (x.article ? 1 : 0);
  const others = [...outlets.values()].sort((a, b) => score(b) - score(a)).slice(0, SETTLE.others);
  await Promise.all(others.map(async (x) => (x.article ||= await open(x).catch(() => ""))));
  // One of them turns out to be an old page too: no proof of anything new.
  const fresh = others.filter((x) => !(x.pageDate && now - x.pageDate > 4 * DAY));
  const older = (past || []).filter((x) => at(x) && now - at(x) > 4 * DAY && similar(s.title, x.title)).slice(0, 4);
  // Searched, and nobody had it before: as good as a date.
  return { others: fresh, older, looksNew: Boolean(past?.length) && !older.length };
}

// Outlets whose headline tells the same incident in so many words: three details in common, or two and
// the same number of people. Counts even when the AI doesn't say so, and when the page can't be opened.
export function agreeing(title, others) {
  const mine = exactIn(title);
  const all = details([title]);
  return others.filter((x) => {
    const theirs = exactIn(x.title);
    const shared = [...details([x.title])].filter((w) => all.has(w)).length;
    const both = Object.keys(mine).filter((k) => theirs[k]);
    if (both.some((k) => Math.max(mine[k], theirs[k]) > 1.5 * Math.min(mine[k], theirs[k]) + 1)) return false;
    return shared >= 3 || (shared >= 2 && both.some((k) => mine[k] === theirs[k]));
  });
}

// ---- Asking again ----

const cutTo = (t, n) => String(t || "").replace(/\s+/g, " ").trim().slice(0, n);
function dossier(s) {
  const day = (x) => new Date((Number(x.publishedAt) || Date.parse(x.publishedAt)) + HOUR).toUTCString().slice(5, 16);
  const others = s.others.map((x, i) => `${"ABCDE"[i]}. ${cutTo(x.outlet, 40)}, ${day(x)}: ${cutTo(x.title, 160)}${x.article ? `\n   ${cutTo(x.article, 600)}` : ""}`);
  const older = s.older.map((x) => `- ${day(x)}, ${cutTo(x.outlet, 40)}: ${cutTo(x.title, 160)}`);
  return `${storyText(s)}Other outlets: ${others.length ? `\n${others.join("\n")}` : "none found"}\n${older.length ? `Older:\n${older.join("\n")}\n` : ""}`;
}

async function askAgain(stories, { ai, tuning, corrections, now, known }) {
  const system = `${systemPrompt(tuning, corrections)}\n\n${EXTRA}`;
  const knownText = known.length ? `KNOWN\n${known.map((k, i) => `K${i + 1}: ${cutTo(k.text, 130)}`).join("\n")}\n\n` : "";
  // Stories last read by the same model go together, so the next one can be a different model.
  const queue = [...stories].sort((a, b) => String(a.votes.at(-1)?.by).localeCompare(String(b.votes.at(-1)?.by)));
  for (let call = 0; queue.length && call < SETTLE.maxCalls && ai.can("news"); call += 1) {
    const avoid = [...new Set(queue[0].votes.map((v) => v.by).filter(Boolean))];
    const room = Math.min(ai.room({ avoid }), 14000) - AI.maxOutput - tokensOf(system) - tokensOf(knownText) - 100;
    const batch = [];
    let text = "";
    while (queue.length && batch.length < 5) {
      const s = queue[0];
      s.id = batch.length + 1;
      const t = dossier(s);
      if (batch.length && tokensOf(text + t) > room) break;
      text += `${t}\n`;
      batch.push(queue.shift());
    }
    const { data, model } = await ai.ask(system, `TODAY: ${new Date(now + HOUR).toUTCString().slice(0, 16)}\n\n${knownText}STORIES\n${text}`, { avoid });
    for (const a of Array.isArray(data?.stories) ? data.stories : []) {
      const s = batch.find((b) => String(b.id) === String(a?.id).replace(/^#/, ""));
      const h = s && toHint(a, 0);
      if (!h) continue;
      const letters = [a.confirmedBy].flat().join(" ").toUpperCase();
      // Only outlets that were really on the list, and whose own headline fits.
      s.backing = s.others.filter((_, i) => new RegExp(`\\b${"ABCDE"[i]}\\b`).test(letters));
      ground(h, { ...s, summary: `${s.summary || ""} ${s.backing.map((x) => `${x.title} ${x.article || ""}`).join(" ")}` });
      const k = /^K(\d+)$/i.exec(String(a.same || "").trim());
      if (h.incident && k && known[k[1] - 1]) h.same = known[k[1] - 1].id;
      const next = allowed(h, tuning.may);
      if (h.abroad) s.abroad = h.abroad;
      // When the two disagree, the one that says what happened is kept for the next look.
      if (next.incident || !s.hint?.incident) s.hint = next;
      s.why = h.why;
      s.votes = [...s.votes, voteOf(h, model)].slice(-3);
    }
  }
}

// A reading as a vote: how likely it's an incident, 0 to 1.
export const voteOf = (h, by = null) => {
  const yes = h.abroad ? false : h.raw?.incident === true;
  const sure = Math.max(0, Math.min(1, h.sure || 0));
  return { p: Math.round((yes ? Math.max(0.5, sure) : Math.min(0.5, 1 - sure)) * 100) / 100, by: by || h.by || null };
};

// ---- How sure is that? ----

// 50 for what the AIs say, 10 when two agree, and the rest for proof outside the AI.
export function proofOf({ votes = [], known, read, dated, backing = [], older = [] }) {
  if (!votes.length) return 0;
  const mean = votes.reduce((n, v) => n + v.p, 0) / votes.length;
  const strong = backing.filter((x) => x.article || isKnownOutlet(x.outletId)).length;
  const agree = votes.length > 1 && votes.every((v) => v.p > 0.5);
  const n = mean * 50 + (agree ? 10 : 0) + (known ? 10 : 0) + (read ? 10 : 0) + (dated || backing.some((x) => x.pageDate || isKnownOutlet(x.outletId)) ? 10 : 0) + (strong ? 20 + (strong > 1 ? 10 : 0) : backing.length ? 8 : 0);
  // The same thing was in the news days ago, and nobody has it as new: most likely an old story.
  return Math.max(0, Math.min(99, Math.round(n - (older.length && !strong ? 25 : 0))));
}
export const saysNo = (votes) => votes.filter((v) => v.p <= 0.3).length > 1;

// stories: [{ key, title, summary, article, publishedAt, outlet, outletId, dated, votes, hint }].
// Returns Map(key → { hint, votes, proof, backing, article }).
export async function settle(stories, opts) {
  const out = new Map();
  const list = stories.slice(0, SETTLE.perRun);
  await Promise.all(list.map(async (s) => Object.assign(s, { backing: [] }, await lookAround(s, opts).catch(() => ({ others: [], older: [] })))));
  // Three readings are enough: after that only a new outlet is worth asking about.
  await askAgain(list.filter((s) => s.votes.length < 3 || s.others.length > (s.had || 0)), opts);
  for (const s of list) {
    if (!saysNo(s.votes)) for (const x of agreeing(s.title, s.others)) if (!s.backing.includes(x)) s.backing.push(x);
    const proof = proofOf({ votes: s.votes, known: isKnownOutlet(s.outletId), read: Boolean(s.article), dated: s.dated || s.looksNew, backing: s.backing, older: s.older });
    out.set(s.key, { hint: s.hint || null, votes: s.votes, proof, backing: s.backing, had: s.others.length, why: s.why, older: s.older || [], abroad: s.abroad || null });
  }
  return out;
}
