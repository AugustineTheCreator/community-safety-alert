// The AI reader: asks a language model to read each likely story (headline, summary and the start of
// the article) and say what it really is. Its verdict is a "hint" for assess() in pipeline.js:
//   - not an incident (a rally "storming" a market, an opinion piece, a court ruling on an old case…)
//   - happening now, or already over (victims rescued, fire put out), or aftermath, a reaction, statistics
//   - the kind, the place, and how many people were killed, hurt, taken, rescued, released
// The rules still decide; the AI corrects them where it is sure. With no key, or when the free quota
// runs out, the runner carries on with the rules alone.
import { AI } from "./config.js";

const KINDS = ["fire", "crime", "violence", "kidnapping", "accident", "disaster", "medical", "hazard", "suspicious", "other"];
const PHASES = ["live", "outcome", "aftermath", "ongoing", "reaction", "stats"];

// The key comes from a GitHub secret (GEMINI_API_KEY / GROQ_API_KEY) or, more simply, from
// Admin → Settings → AI, saved in secrets/ai (only the runner can read it).
export function aiProvider(env = process.env, saved = null) {
  for (const [name, p] of Object.entries(AI.providers)) {
    if (env[p.env]) return { name, url: p.url, key: env[p.env], model: env.AI_MODEL || p.model };
  }
  const p = saved?.key && AI.providers[saved.provider];
  if (p) return { name: saved.provider, url: p.url, key: saved.key, model: saved.model || p.model };
  return null;
}

const SYSTEM = `You check Nigerian news stories for a community safety app that shows live incidents on a map.
For each story, decide what it really reports. Answer with JSON only: {"stories":[{"id":..., ...}, ...]}, one object per story, with these fields:
- "incident": true only if the story reports a specific safety incident that happened to people or property in Nigeria (attack, killing, kidnapping, robbery, fire, explosion, crash, flood, building collapse, disease outbreak deaths, etc.). false for politics, rallies ("storm" a place = crowds), opinion, sport, business, statistics over months or years, policies, court cases about old crimes, security forces' operations against criminals, warnings, plans or reactions without a new incident.
- "phase": one of "live" (happening now or just happened, people may still be in danger, e.g. victims still held), "outcome" (already over when reported: victims rescued, released, escaped or found; fire put out), "aftermath" (arrests, charges, court, burial, compensation for an earlier incident), "ongoing" (a long-running case, e.g. victims held for weeks), "reaction" (statements, condemnations, visits), "stats" (figures over a period).
- "kind": one of ${KINDS.join(", ")}.
- "place": the most exact Nigerian place where it happened (town, area, road or LGA), as written, or "".
- "state": the Nigerian state (or "FCT"), or "".
- "killed", "injured", "abducted", "rescued", "released": numbers of people in THIS incident (0 if not said).
- "sure": 0 to 1, how sure you are of "incident" and "phase".
- "why": at most 12 words.
A kidnapping where the victim has since been rescued, freed or found is "outcome", even if the headline only mentions the abduction. Read the article text, not only the headline.`;

function storyText(s) {
  const art = String(s.article || "").replace(/\s+/g, " ").slice(0, AI.articleChars);
  return `#${s.id}\nHeadline: ${s.title}\n${s.summary ? `Summary: ${String(s.summary).slice(0, 400)}\n` : ""}${art ? `Article: ${art}\n` : ""}`;
}

// Tolerant JSON reading: some models wrap the JSON in text or code fences.
export function parseAnswer(text) {
  if (!text) return [];
  let t = String(text).trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  const start = t.indexOf("{");
  const end = t.lastIndexOf("}");
  if (start < 0 || end < start) return [];
  try {
    const j = JSON.parse(t.slice(start, end + 1));
    return Array.isArray(j) ? j : Array.isArray(j.stories) ? j.stories : [];
  } catch {
    return [];
  }
}

const num = (v) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.min(Math.round(Number(v)), 100000) : 0);

// One answer object → the hint assess() understands, or null when the answer isn't usable.
export function toHint(a, minSure = AI.sure) {
  if (!a || typeof a !== "object") return null;
  const sure = Math.max(0, Math.min(1, Number(a.sure) || 0));
  const kind = KINDS.includes(a.kind) && a.kind !== "other" ? a.kind : null;
  const phase = PHASES.includes(a.phase) ? a.phase : null;
  const base = { sure, why: String(a.why || "").slice(0, 120), raw: { incident: Boolean(a.incident), phase, kind } };
  if (sure < minSure) return { ...base, unsure: true };
  if (a.incident === false) return { ...base, notIncident: true };
  if (a.incident !== true) return null;
  const counts = {};
  for (const k of ["killed", "injured", "abducted", "rescued", "released"]) if (num(a[k])) counts[k] = num(a[k]);
  return {
    ...base,
    incident: true,
    kind,
    phase: phase === "ongoing" ? "ongoing" : phase,
    place: String(a.place || "").slice(0, 80),
    state: String(a.state || "").replace(/\s+state$/i, "").slice(0, 40),
    counts,
  };
}

async function ask(provider, stories, fetchImpl) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), AI.timeoutMs);
  try {
    const res = await fetchImpl(provider.url, {
      method: "POST",
      signal: ctl.signal,
      headers: { "content-type": "application/json", authorization: `Bearer ${provider.key}` },
      body: JSON.stringify({
        model: provider.model,
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM },
          { role: "user", content: stories.map(storyText).join("\n") },
        ],
      }),
    });
    if (res.status === 429) return { error: "quota", answers: [] };
    if (!res.ok) return { error: `HTTP ${res.status}`, answers: [] };
    const j = await res.json();
    return { answers: parseAnswer(j?.choices?.[0]?.message?.content) };
  } catch (err) {
    return { error: err?.name === "AbortError" ? "timeout" : String(err?.message || err).slice(0, 80), answers: [] };
  } finally {
    clearTimeout(timer);
  }
}

// stories: [{ key, title, summary, article }] in priority order. Returns { hints: Map(key → hint), stats }.
export async function readWithAi(stories, { fetchImpl = fetch, env = process.env, provider = aiProvider(env) } = {}) {
  const stats = { provider: provider?.name || null, asked: 0, answered: 0, calls: 0, errors: 0, lastError: null, quota: false };
  const hints = new Map();
  if (!provider || !stories.length) return { hints, stats };
  const list = stories.slice(0, AI.maxStories);
  for (let i = 0; i < list.length && stats.calls < AI.maxCallsPerRun; i += AI.batch) {
    const batch = list.slice(i, i + AI.batch).map((s, n) => ({ ...s, id: n + 1 }));
    stats.calls += 1;
    stats.asked += batch.length;
    const { answers, error } = await ask(provider, batch, fetchImpl);
    if (error) {
      stats.errors += 1;
      stats.lastError = error;
      if (error === "quota") {
        stats.quota = true;
        break;
      }
      continue;
    }
    for (const a of answers) {
      const s = batch.find((b) => String(b.id) === String(a?.id).replace(/^#/, ""));
      if (!s) continue;
      const h = toHint(a);
      if (h) {
        hints.set(s.key, h);
        stats.answered += 1;
      }
    }
  }
  return { hints, stats };
}
