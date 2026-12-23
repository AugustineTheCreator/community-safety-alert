// Talks to the AI within its free limits. Shared by the news reader (ai.js) and auto-moderation
// (moderate.js):
//   - counts today's requests and tokens for each model (kept between runs in meta/aiUsage) and
//     spreads them over the day, so the evening isn't left without any
//   - waits when a minute's tokens are used up, instead of giving up
//   - moves to another model, or the other company's, when one has run out, is busy or fails
import { AI } from "./config.js";

const DAY = 24 * 3600e3;
const utcDay = (ms) => new Date(ms).toISOString().slice(0, 10);
// About 3.3 characters a token for this kind of text (on the safe side).
export const tokensOf = (text) => Math.ceil(String(text || "").length / 3.3);

// The keys come from GitHub secrets (GEMINI_API_KEY, GROQ_API_KEY) or, more simply, from
// Admin → Settings → AI reader, saved where only the runner can read them. saved:
// [{ provider, key, account? }]. All of them are used. Returns a list, empty without a key.
export function aiProviders(env = process.env, saved = []) {
  const out = [];
  for (const [name, p] of Object.entries(AI.providers)) {
    const key = env[p.env] || (saved || []).find((s) => s?.provider === name && s.key)?.key;
    if (!key) continue;
    const account = p.url.includes("{account}") ? env.CLOUDFLARE_ACCOUNT_ID || (saved || []).find((s) => s?.provider === name)?.account : null;
    if (p.url.includes("{account}") && !/^[0-9a-f]{32}$/i.test(account || "")) continue;
    out.push({ name, url: p.url.replace("{account}", account), key, models: env[p.env] && env.AI_MODEL ? [env.AI_MODEL] : p.models, limits: p.limits, extra: p.extra || {}, private: p.private === true, maxField: p.maxField || "max_completion_tokens" });
  }
  return out;
}

// Tolerant JSON reading: some models wrap the JSON in text or code fences.
export function parseJson(text) {
  const t = String(text || "");
  const start = t.indexOf("{");
  const end = t.lastIndexOf("}");
  if (start < 0 || end < start) return null;
  try {
    return JSON.parse(t.slice(start, end + 1));
  } catch {
    return null;
  }
}

const waitFor = (ms) => new Promise((r) => setTimeout(r, ms));

// usage: { day, models: { [model]: { req, tokens, until } } } from the last run.
export function createAi({ providers = [], usage = null, fetchImpl = fetch, clock = Date.now, wait = waitFor, maxWaitMs = 150e3, log = () => {} }) {
  // One lane per model, best first. Each has its own free allowance.
  const rank = (m) => (AI.order.indexOf(m) + 1 || 99);
  const lanes = providers.flatMap((p) => p.models.map((model) => ({ ...p, model }))).sort((a, b) => rank(a.model) - rank(b.model));
  const on = lanes.length > 0;
  const stats = { provider: providers.map((p) => p.name).join(" + ") || null, calls: 0, errors: 0, lastError: null, quota: false, waited: 0, by: {} };
  const today = utcDay(clock());
  const u = { day: today, models: usage?.day === today ? structuredClone(usage.models || {}) : {} };
  const of = (m) => (u.models[m] ||= { req: 0, tokens: 0, until: 0 });
  let spent = 0; // time spent on answers, in ms
  const recent = {}; // model → [{ at, tokens }] in the last minute

  // The news reader's share of a lane grows through the day, with a sixth of it there from the
  // start, and leaves some for auto-moderation, which may use everything that's left.
  const share = (purpose) => (purpose === "news" ? Math.min(1, (clock() % DAY) / DAY + 1 / 6) * (1 - AI.reserve) : 1);
  const open = (lane, need, purpose) => {
    const x = of(lane.model);
    const part = share(purpose);
    return need <= Math.max(lane.limits.tpm, 6000) && x.until <= clock() && x.req < lane.limits.rpd * part && x.tokens + need <= lane.limits.tpd * part;
  };
  // People's own reports go to the companies marked private when there's a choice (config.js).
  // News stories are public anyway.
  const lanesFor = (purpose) => {
    if (purpose === "news") return lanes;
    const others = lanes.filter((l) => l.private);
    return others.length ? others : lanes;
  };
  const can = (purpose = "news", need = 6000) => lanesFor(purpose).some((l) => open(l, need, purpose));

  const usedNow = (lane) => {
    const list = (recent[lane.model] ||= []);
    while (list.length && clock() - list[0].at >= 60e3) list.shift();
    return list.reduce((n, x) => n + x.tokens, 0);
  };
  const roomNow = (lane, need) => !recent[lane.model]?.length || usedNow(lane) + need <= lane.limits.tpm;

  // Another model than these first, when one is free (for a second opinion).
  const pick = (free, need, avoid) => {
    const ready = free.filter((l) => roomNow(l, Math.min(need, l.limits.tpm)));
    return ready.find((l) => !avoid.includes(l.model)) || ready[0] || free.find((l) => !avoid.includes(l.model)) || free[0];
  };
  // Tokens a minute of the model that would answer next.
  const room = ({ purpose = "news", avoid = [] } = {}) => {
    const free = lanesFor(purpose).filter((l) => open(l, 6000, purpose));
    return (free.length ? pick(free, 6000, avoid) : lanes[0])?.limits.tpm || 0;
  };

  // Wait until this model's last minute has room for `need` tokens.
  async function pace(lane, need) {
    while (!roomNow(lane, need)) {
      const first = recent[lane.model][0];
      if (!first) return true;
      const ms = 60e3 - (clock() - first.at) + 500;
      if (stats.waited + ms > maxWaitMs) return false;
      stats.waited += ms;
      await wait(ms);
    }
    return true;
  }

  async function send(lane, system, user, maxOut) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), AI.timeoutMs);
    try {
      const res = await fetchImpl(lane.url, {
        method: "POST",
        signal: ctl.signal,
        headers: { "content-type": "application/json", authorization: `Bearer ${lane.key}` },
        body: JSON.stringify({
          model: lane.model,
          temperature: 0,
          [lane.maxField || "max_completion_tokens"]: maxOut,
          response_format: { type: "json_object" },
          ...lane.extra,
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
        }),
      });
      if (res.status === 429) return { status: 429, retryMs: (Number(res.headers?.get?.("retry-after")) || 60) * 1000 };
      // Key refused, or the model is gone: leave it alone for a few hours instead of trying each time.
      if ([401, 402, 403, 404].includes(res.status)) return { error: `HTTP ${res.status}`, bad: true };
      if (!res.ok) return { error: `HTTP ${res.status}` };
      const j = await res.json();
      return { data: parseJson(j?.choices?.[0]?.message?.content), tokens: j?.usage?.total_tokens };
    } catch (err) {
      return { error: err?.name === "AbortError" ? "timeout" : String(err?.message || err).slice(0, 80) };
    } finally {
      clearTimeout(timer);
    }
  }

  // One question. Returns { data } (the parsed JSON) or { error }.
  async function ask(system, user, { maxOut = AI.maxOutput, purpose = "news", avoid = [] } = {}) {
    if (!on) return { error: "no key" };
    const need = tokensOf(system) + tokensOf(user) + maxOut;
    let error = "quota";
    const tried = new Set();
    for (;;) {
      // GitHub stops a run after 10 minutes: leave time for everything else.
      if (spent + stats.waited > AI.maxRunMs) {
        error = "slow answers, out of time for this run";
        break;
      }
      const free = lanesFor(purpose).filter((l) => !tried.has(l.model) && open(l, need, purpose));
      if (!free.length) break;
      // The best model with room this minute; if none has, wait for the best one.
      const lane = pick(free, need, avoid);
      const { model } = lane;
      if (!(await pace(lane, Math.min(need, lane.limits.tpm)))) {
        tried.add(model);
        continue;
      }
      const x = of(model);
      x.req += 1;
      stats.calls += 1;
      const t0 = Date.now();
      const r = await send(lane, system, user, maxOut);
      spent += Date.now() - t0;
      const tokens = r.tokens || (r.data || r.error ? need - maxOut : 0);
      x.tokens += tokens;
      (recent[model] ||= []).push({ at: clock(), tokens });
      if (r.data) {
        stats.by[lane.name] = (stats.by[lane.name] || 0) + 1;
        delete x.problem;
        return { data: r.data, model };
      }
      if (r.status === 429) {
        // Out for now (a short time means the minute is full, a long one the day): use another
        // model; with none left, wait if it's short.
        x.until = clock() + r.retryMs;
        log(`AI: ${model} is out for ${Math.ceil(r.retryMs / 60e3)} min`);
        const other = lanesFor(purpose).some((l) => !tried.has(l.model) && open(l, need, purpose));
        if (!other && r.retryMs <= 90e3 && stats.waited + r.retryMs <= maxWaitMs && !x.waited) {
          x.waited = true;
          stats.waited += r.retryMs;
          await wait(r.retryMs + 500);
          x.until = 0;
          continue;
        }
        if (!other) break;
        continue;
      }
      error = r.error || "unreadable answer";
      if (r.bad) {
        x.until = clock() + 6 * 3600e3;
        x.problem = r.error;
        log(`AI: ${model} (${lane.name}) refused the request: ${r.error}`);
      }
      tried.add(model);
    }
    stats.errors += 1;
    stats.lastError = error;
    if (error === "quota") stats.quota = true;
    return { error };
  }

  // For the next run and Admin → News: today's use of each model.
  const summary = () => {
    if (!on) return null;
    const models = {};
    for (const [m, x] of Object.entries(u.models)) models[m] = { req: x.req, tokens: x.tokens, until: x.until, ...(x.problem ? { problem: x.problem } : {}) };
    return {
      day: u.day,
      models,
      lanes: lanes.map((l) => ({ provider: l.name, model: l.model, req: of(l.model).req, tokens: of(l.model).tokens, rpd: l.limits.rpd, tpd: l.limits.tpd, out: of(l.model).until > clock(), ...(of(l.model).problem ? { problem: of(l.model).problem } : {}) })),
      updatedAt: new Date(clock()),
    };
  };
  return { on, stats, can, ask, room, usage: summary, tpm: on ? Math.min(...lanes.map((l) => l.limits.tpm)) : 0, maxCalls: AI.maxCallsPerRun + Math.min(6, 2 * Math.max(0, providers.length - 1)) };
}
