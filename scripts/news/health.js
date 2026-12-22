// Watches the news runner itself and tells the admins' phones when something is wrong, once, and
// again when it's fixed. Also shown in Admin. No packages imported here: the nightly job uses it too.
//   runs fail · many sources don't answer · an AI key is refused · all free AI use is spent ·
//   nothing posted for a day and a half · notifications don't go out
//   the runner stopped (it can't tell that itself, so the nightly job checks)
const HOUR = 3600e3;
const BASE = "/community-safety-alert/";
const COMPANY = { groq: "Groq", gemini: "Google Gemini", cloudflare: "Cloudflare", openrouter: "OpenRouter" };
const ms = (t) => (t?.toMillis ? t.toMillis() : t instanceof Date ? t.getTime() : typeof t === "number" ? t : 0);

// What's wrong right now: [{ id, text, runs }] (runs: how many checks in a row before telling anyone).
export function findIssues({ error = null, state = null, usage = null, push = null, now = Date.now(), lastPostAt = 0 }) {
  const out = [];
  if (error) out.push({ id: "failed", runs: 2, text: `The news runner stopped with an error: ${String(error).slice(0, 120)}` });
  if (error || !state || state.lastMode === "off") return out;
  const feeds = state.lastFeeds || [];
  const down = feeds.filter((f) => !f.ok);
  if (down.length >= Math.max(5, feeds.length / 4)) out.push({ id: "sources", runs: 3, text: `${down.length} of ${feeds.length} news sources aren't answering: ${down.slice(0, 4).map((f) => f.name).join(", ")}${down.length > 4 ? "…" : ""}` });
  const lanes = usage?.day === new Date(now).toISOString().slice(0, 10) ? usage.lanes || [] : [];
  for (const p of new Set(lanes.map((l) => l.provider))) {
    const mine = lanes.filter((l) => l.provider === p);
    if (mine.every((l) => l.problem)) out.push({ id: `key-${p}`, runs: 1, text: `${COMPANY[p] || p} isn't accepting its AI key (${mine[0].problem}). Check it in Admin → Settings → AI reader.` });
  }
  if (lanes.length && state.lastAi?.quota && !lanes.some((l) => l.problem) && lanes.every((l) => l.out || l.req >= l.rpd * 0.8 || l.tokens >= l.tpd * 0.8)) out.push({ id: "ai-spent", runs: 3, text: "Today's free AI use is spent, so the rules work alone until 1 am. Another company's free key would help." });
  if (state.lastMode === "publish" && lastPostAt && now - lastPostAt > 36 * HOUR) out.push({ id: "silent", runs: 1, text: `No news report has been posted for ${Math.floor((now - lastPostAt) / HOUR)} hours.` });
  if (push && push.failed > 0 && !push.sent) out.push({ id: "push", runs: 3, text: `Phone notifications aren't going out${push.error ? ` (${push.error})` : ""}.` });
  return out;
}

// before: what meta/health held. Returns { issues, tell: [{ title, body }] }.
export function compareHealth(before, found, now = Date.now()) {
  const old = before?.issues || {};
  const issues = {};
  const tell = [];
  for (const f of found) {
    const was = old[f.id];
    const x = { text: f.text, since: was?.since || now, n: (was?.n || 0) + 1, told: was?.told || false };
    if (!x.told && x.n >= f.runs) {
      x.told = true;
      tell.push({ title: "App problem", body: f.text });
    }
    issues[f.id] = x;
  }
  for (const [id, was] of Object.entries(old)) if (!issues[id] && was.told) tell.push({ title: "Fixed", body: `This is working again: ${was.text}`.slice(0, 180) });
  return { issues, tell };
}

// To every phone where an admin turned notifications on. sendEach: Messaging's own.
export async function tellAdmins({ db, sendEach, tell }) {
  if (!tell.length) return 0;
  const admins = new Set((await db.collection("admins").get()).docs.map((d) => d.id));
  const tokens = [...new Set((await db.collection("pushSubs").get()).docs.map((d) => d.data()).filter((s) => admins.has(s.uid) && s.token).map((s) => s.token))];
  const messages = tokens.flatMap((token) => tell.map((t, i) => ({ token, data: { title: t.title, body: t.body, url: `${BASE}admin?tab=news&source=push`, tag: `health-${i}` }, webpush: { headers: { Urgency: "high", TTL: String(12 * 3600) } } })));
  if (!messages.length) return 0;
  return (await sendEach(messages.slice(0, 500))).successCount;
}

// After every run. error: what stopped it, if anything did.
export async function healthOnce({ db, sendEach, error = null, now = Date.now(), log = console.log }) {
  const [state, usage, push, before] = (await db.getAll(...["newsRunner", "aiUsage", "push", "health"].map((n) => db.doc(`meta/${n}`)))).map((d) => (d.exists ? d.data() : null));
  const posted = !error && (state?.lastCounts?.published || 0) + (state?.lastCounts?.recorded || 0) + (state?.lastCounts?.merged || 0) > 0;
  const lastPostAt = posted ? now : ms(before?.lastPostAt) || now;
  const found = findIssues({ error, state, usage, push, now, lastPostAt });
  // Still waiting for the nightly job to see it running again? It is: this is a run.
  const { issues, tell } = compareHealth(before, found, now);
  const reached = await tellAdmins({ db, sendEach, tell }).catch((err) => (console.error("Health alert failed:", err), 0));
  await db.doc("meta/health").set({ issues, lastPostAt, checkedAt: new Date(now), reached });
  if (found.length) log(`Health: ${found.map((f) => f.id).join(", ")}${tell.length ? `, told ${reached} phone(s)` : ""}`);
  return { issues, tell };
}

// From the nightly job: has the runner stopped?
export async function checkStopped({ db, sendEach, now = Date.now() }) {
  const [state, before] = (await db.getAll(db.doc("meta/newsRunner"), db.doc("meta/health"))).map((d) => (d.exists ? d.data() : null));
  const last = Math.max(ms(state?.lastRunAt), ms(before?.checkedAt));
  if (!last || now - last < 4 * HOUR) return false;
  const text = `The news runner hasn't run for ${Math.floor((now - last) / HOUR)} hours, so news and phone alerts have stopped. On GitHub, open Actions → News runner and check it's enabled.`;
  if (!before?.issues?.stopped) {
    await tellAdmins({ db, sendEach, tell: [{ title: "App problem", body: text.slice(0, 220) }] });
  }
  await db.doc("meta/health").set({ issues: { ...(before?.issues || {}), stopped: { text, since: last, n: 1, told: true } } }, { merge: true });
  return true;
}
