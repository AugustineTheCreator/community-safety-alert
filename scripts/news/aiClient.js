// Talks to the AI within its free limits. Shared by the news reader (ai.js) and auto-moderation
// (moderate.js):
//   - counts today's requests and tokens for each model (kept between runs in meta/aiUsage) and
//     spreads them over the day, so the evening isn't left without any
//   - waits when a minute's tokens are used up, instead of giving up
//   - moves to the second model when the first has run out or fails
import { AI } from "./config.js";

const DAY = 24 * 3600e3;
const utcDay = (ms) => new Date(ms).toISOString().slice(0, 10);
// About 3.3 characters a token for this kind of text (on the safe side).
export const tokensOf = (text) => Math.ceil(String(text || "").length / 3.3);

// The key comes from a GitHub secret (GEMINI_API_KEY / GROQ_API_KEY) or, more simply, from
// Admin → Settings → AI reader, saved in secrets/ai (only the runner can read it).
export function aiProvider(env = process.env, saved = null) {
  const make = (name, key, model) => {
    const p = AI.providers[name];
    return { name, url: p.url, key, models: model ? [model] : p.models, limits: p.limits, extra: p.extra || {} };
  };
  for (const [name, p] of Object.entries(AI.providers)) if (env[p.env]) return make(name, env[p.env], env.AI_MODEL);
  if (saved?.key && AI.providers[saved.provider]) return make(saved.provider, saved.key, saved.model);
  return null;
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

// usage: { day, provider, models: { [model]: { req, tokens, until } } } from the last run.
export function createAi({ provider, usage = null, fetchImpl = fetch, clock = Date.now, wait = waitFor, maxWaitMs = 150e3, log = () => {} }) {
  const stats = { provider: provider?.name || null, calls: 0, errors: 0, lastError: null, quota: false, waited: 0 };
  const today = utcDay(clock());
  const u = usage?.day === today && usage.provider === provider?.name ? structuredClone(usage) : { day: today, provider: provider?.name || null, models: {} };
  const of = (m) => (u.models[m] ||= { req: 0, tokens: 0, until: 0 });
  const recent = {}; // model → [{ at, tokens }] in the last minute
  const limits = provider?.limits;

  const open = (m, need) => {
    const x = of(m);
    return x.until <= clock() && x.req < limits.rpd && x.tokens + need <= limits.tpd;
  };
  const totals = () => {
    const sum = { req: 0, tokens: 0 };
    for (const m of provider.models) {
      const x = of(m);
      sum.req += x.until > clock() ? limits.rpd : x.req;
      sum.tokens += x.until > clock() ? limits.tpd : x.tokens;
    }
    return sum;
  };

  // May the news reader use another request now? Moderation always may, while anything is left.
  // The allowance grows through the day, with a sixth of it available from the start.
  function can(purpose = "news", need = 6000) {
    if (!provider || !provider.models.some((m) => open(m, need))) return false;
    if (purpose !== "news") return true;
    const n = provider.models.length;
    const part = Math.min(1, (clock() % DAY) / DAY + 1 / 6) * (1 - AI.reserve);
    const t = totals();
    return t.req < limits.rpd * n * part && t.tokens + need <= limits.tpd * n * part;
  }

  // Wait until this model's last minute has room for `need` tokens.
  async function pace(model, need) {
    const list = (recent[model] ||= []);
    for (;;) {
      const now = clock();
      while (list.length && now - list[0].at >= 60e3) list.shift();
      const used = list.reduce((n, x) => n + x.tokens, 0);
      if (!list.length || used + need <= limits.tpm) return true;
      const ms = 60e3 - (now - list[0].at) + 500;
      if (stats.waited + ms > maxWaitMs) return false;
      stats.waited += ms;
      await wait(ms);
    }
  }

  async function send(model, system, user, maxOut) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), AI.timeoutMs);
    try {
      const res = await fetchImpl(provider.url, {
        method: "POST",
        signal: ctl.signal,
        headers: { "content-type": "application/json", authorization: `Bearer ${provider.key}` },
        body: JSON.stringify({
          model,
          temperature: 0,
          max_completion_tokens: maxOut,
          response_format: { type: "json_object" },
          ...provider.extra,
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
        }),
      });
      if (res.status === 429) return { status: 429, retryMs: (Number(res.headers?.get?.("retry-after")) || 60) * 1000 };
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
  async function ask(system, user, { maxOut = AI.maxOutput } = {}) {
    if (!provider) return { error: "no key" };
    const need = tokensOf(system) + tokensOf(user) + maxOut;
    let error = "quota";
    for (const model of provider.models) {
      for (let tries = 0; tries < 2 && open(model, need); tries += 1) {
        if (!(await pace(model, Math.min(need, limits.tpm)))) break;
        const x = of(model);
        x.req += 1;
        stats.calls += 1;
        const r = await send(model, system, user, maxOut);
        const tokens = r.tokens || (r.data || r.error ? need - maxOut : 0);
        x.tokens += tokens;
        recent[model].push({ at: clock(), tokens });
        if (r.data) return { data: r.data, model };
        if (r.status === 429) {
          // A short wait means the minute is full; a long one means the day is.
          if (r.retryMs <= 90e3 && stats.waited + r.retryMs <= maxWaitMs && tries === 0) {
            stats.waited += r.retryMs;
            await wait(r.retryMs + 500);
            continue;
          }
          x.until = clock() + r.retryMs;
          log(`AI: ${model} is out for ${Math.round(r.retryMs / 60e3)} min`);
          break;
        }
        error = r.error || "unreadable answer";
        break; // try the other model
      }
    }
    stats.errors += 1;
    stats.lastError = error;
    if (error === "quota") stats.quota = true;
    return { error };
  }

  const summary = () => {
    if (!provider) return null;
    const n = provider.models.length;
    const t = totals();
    return { ...u, used: t.req, tokens: t.tokens, limit: limits.rpd * n, tokenLimit: limits.tpd * n, updatedAt: new Date(clock()) };
  };
  return { provider, stats, can, ask, usage: summary };
}
