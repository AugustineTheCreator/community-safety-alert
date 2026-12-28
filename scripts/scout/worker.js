// The Scout: a small free helper on Cloudflare that works with the news runner (scripts/news).
// Every minute it looks for two things, and wakes the runner at once when it finds one:
//   1. an urgent report somebody just made, so phones nearby hear about it in minutes, not in half an hour
//   2. an urgent new headline in the outlets' own feeds (a few feeds a minute, each about every five)
// It also starts the runner when GitHub's own clock is late.
//
// It never posts, changes or decides anything: the runner makes every check it always makes. It reads only
// what anyone can read, and holds one key (GITHUB_KEY), which can do nothing but start this repository's
// jobs. It remembers nothing: GitHub's list of runs says when the runner last looked.
//
// Bundled by npm run build:scout → scripts/scout/dist/scout.txt, pasted into a Cloudflare Worker that has
// the secret GITHUB_KEY and the cron trigger "* * * * *".
import { FEEDS, USER_AGENT } from "../news/config.js";
import { clearHarm } from "../news/evidence.js";
import { foreignCountry } from "../news/foreign.js";
import { isTally, onlyTalk } from "../news/headline.js";

const REPO = "https://api.github.com/repos/AugustineTheCreator/community-safety-alert";
const JOB = `${REPO}/actions/workflows/news-runner.yml`;
const APP = "https://augustinethecreator.github.io/community-safety-alert/";
const MIN = 60e3;

// Each run uses some of the database's free daily reads and the AI's free allowance.
export const LIMITS = {
  // Extra runs in a day, on top of the regular one every half hour, by reason (people's reports come first).
  perDay: { news: 40, people: 70, late: 90 },
  newsGap: 8 * MIN, // a headline waits until the last run is at least this old
  lateAfter: 45 * MIN,
  feeds: 3, // read each minute
};
// Outlets whose own feed answers programs. The rest are read by the runner, through Google News.
const OPEN = ["vanguard", "premiumtimes", "channels", "pmnews", "dailypost", "dailytrust", "punch", "tribune", "arise", "tvc", "ripples", "legit", "gazette", "truthnigeria", "leadership"];
const MINE = FEEDS.filter((f) => OPEN.includes(f.id));

const plain = (s) => String(s || "").replace(/<!\[CDATA\[|\]\]>/g, "").replace(/&#8217;|&rsquo;|&#039;/g, "’").replace(/&amp;/g, "&").replace(/&#\d+;|&\w+;/g, " ").trim();
// The newest headlines in a feed, without reading the rest of it.
export function headlines(xml) {
  return String(xml).split(/<item[\s>]/, 16).slice(1).map((x) => ({
    title: plain(/<title[^>]*>([\s\S]*?)<\/title>/.exec(x)?.[1]),
    at: Date.parse(plain(/<pubDate>([\s\S]*?)<\/pubDate>/.exec(x)?.[1])) || 0,
  }));
}
const PAST = /\b(?:arrest\w*|arraign\w*|court|sentenc\w*|jail\w*|remand\w*|burial|buried|mourns?|condoles?|condemns?|anniversary|troops|army|airstrikes?|neutrali[sz]\w*)\b/i;
export const worthWaking = (title) => clearHarm(title) && !onlyTalk(title) && !isTally(title) && !PAST.test(title) && !foreignCountry({ title, text: "" });

const github = (env, url, init = {}) => fetch(url, { ...init, headers: { Authorization: `Bearer ${env.GITHUB_KEY}`, Accept: "application/vnd.github+json", "User-Agent": "safety-alert-scout", "X-GitHub-Api-Version": "2022-11-28" } });

// The newest run: { at, waiting }.
async function lastRun(env) {
  const r = await github(env, `${JOB}/runs?per_page=1&exclude_pull_requests=true`);
  if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? "GitHub refused the key" : `GitHub answered ${r.status}`);
  const run = (await r.json()).workflow_runs?.[0];
  return { at: Date.parse(run?.created_at) || 0, waiting: ["queued", "pending", "waiting", "requested"].includes(run?.status), done: run?.status === "completed" };
}
// Runs today beyond the regular ones. The regular timer may start them the same way the Scout does, so
// they can't be told apart by how they started: one every half hour is taken off instead.
async function extraToday(env, now) {
  const day = new Date(now).toISOString().slice(0, 10);
  const r = await github(env, `${JOB}/runs?created=%3E%3D${day}&per_page=1`);
  if (!r.ok) return Infinity;
  const regular = Math.floor((now - Date.parse(day)) / (30 * MIN)) + 1;
  return Math.max(0, ((await r.json()).total_count || 0) - regular);
}

let project = null;
// Urgent reports made by people since then, that anyone can see.
async function newReports(since) {
  if (!project) project = (await (await fetch(`${APP}preview.json`)).json()).projectId;
  const field = (f, op, value) => ({ fieldFilter: { field: { fieldPath: f }, op, value } });
  const r = await fetch(`https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents:runQuery`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: "incidents" }],
        select: { fields: ["severity", "reporterKind", "createdAt"].map((fieldPath) => ({ fieldPath })) },
        where: { compositeFilter: { op: "AND", filters: [field("hidden", "EQUAL", { booleanValue: false }), field("createdAt", "GREATER_THAN_OR_EQUAL", { timestampValue: new Date(since).toISOString() })] } },
        limit: 20,
      },
    }),
  });
  if (!r.ok) throw new Error(`the database answered ${r.status}`);
  return (await r.json())
    .map((x) => x.document?.fields)
    .filter((f) => f && f.reporterKind?.stringValue !== "news" && ["high", "critical"].includes(f.severity?.stringValue))
    .map((f) => Date.parse(f.createdAt?.timestampValue) || 0);
}

async function freshHeadline(since, now) {
  const turn = Math.floor(now / MIN) * LIMITS.feeds;
  const list = Array.from({ length: LIMITS.feeds }, (_, i) => MINE[(turn + i) % MINE.length]);
  const found = await Promise.all(
    list.map(async (f) => {
      try {
        const r = await fetch(f.url, { headers: { "User-Agent": USER_AGENT, Accept: "application/rss+xml, application/xml" }, signal: AbortSignal.timeout(15000) });
        if (!r.ok) return null;
        return headlines((await r.text()).slice(0, 600e3)).find((h) => h.at > since && h.at > now - 90 * MIN && h.at <= now + 5 * MIN && worthWaking(h.title));
      } catch {
        return null;
      }
    })
  );
  return found.find(Boolean) || null;
}

// One look. Returns what it did, in words.
export async function look(env, now = Date.now()) {
  if (!env.GITHUB_KEY) return "The key GITHUB_KEY isn't saved yet.";
  const run = await lastRun(env);
  if (run.waiting) return "A run is about to start.";
  let why = null;
  // Made after the last run began, so that run may have missed it. (Older than ten minutes: a run is due anyway.)
  const made = await newReports(Math.max(run.at, now - 10 * MIN)).catch((err) => (console.error(err.message), []));
  if (made.length) why = ["people", "an urgent report from someone"];
  else if (now - run.at > LIMITS.lateAfter) why = ["late", "GitHub's clock is late"];
  else if (run.done && now - run.at > LIMITS.newsGap) {
    const h = await freshHeadline(run.at, now);
    if (h) why = ["news", `"${h.title.slice(0, 90)}"`];
  }
  if (!why) return "Nothing urgent.";
  const n = await extraToday(env, now);
  if (n >= LIMITS.perDay[why[0]]) return `Found ${why[1]}, but today's limit is reached (${n} extra runs). The normal run picks it up.`;
  const r = await github(env, `${JOB}/dispatches`, { method: "POST", body: JSON.stringify({ ref: "main" }) });
  if (!r.ok) throw new Error(`GitHub didn't start the runner (${r.status})`);
  return `Woke the runner: ${why[1]}.`;
}

let shown = { at: 0, text: "" };
export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(look(env).then((x) => console.log(x), (err) => console.error(err.message)));
  },
  // Opening its address says whether it's set up. It wakes nothing.
  async fetch(request, env) {
    if (new URL(request.url).pathname !== "/") return new Response("Not found", { status: 404 });
    if (Date.now() - shown.at > MIN) {
      let text;
      try {
        if (!env.GITHUB_KEY) text = "Almost there: the key GITHUB_KEY isn't saved yet.";
        else {
          const [run, n] = [await lastRun(env), await extraToday(env, Date.now())];
          text = `The Scout is on. The news runner last started ${Math.max(0, Math.round((Date.now() - run.at) / MIN))} minutes ago. Extra runs today: ${n}.`;
        }
      } catch (err) {
        text = `Something is wrong: ${err.message}.`;
      }
      shown = { at: Date.now(), text };
    }
    return new Response(shown.text, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  },
};
