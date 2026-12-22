// Auto-moderation: checks people's new and edited reports soon after they're posted. It runs at
// the end of every news-runner run (every 30 minutes; run.mjs), or on its own with moderate.mjs.
//   1. The same rules the app uses while people type (src/lib/moderationRules.js): phone numbers,
//      links, insults, hate, naming suspects, spam. A report that breaks them (sent from an old
//      version of the app, say) is hidden.
//   2. With an AI key (GEMINI_API_KEY or GROQ_API_KEY, the same as the news runner), the AI reads
//      the rest against the reporting rules and says ok, review or hide.
// Clear abuse is hidden (unless admins turned automatic hiding off in Admin → Settings); anything
// doubtful goes to the Review tab with the reason. Nothing is ever deleted. Each hide is written to
// the admin activity log as "Auto-moderation", and admins can unhide it as usual.
// News reports are skipped (the news runner has its own checks).
import { checkText } from "../../src/lib/moderationRules.js";
import { aiProviders, createAi } from "./aiClient.js";

export const MOD_VERSION = 1;
export const MOD_DEFAULTS = { enabled: true, autoHide: true };
const LOOKBACK_MS = 3 * 24 * 3600e3;
const AI_BATCH = 10;
const AI_MAX_CALLS = 4;

const SYSTEM = `You moderate reports in a Nigerian community safety app. People report incidents near them (fires, crime, kidnapping, accidents, floods, medical emergencies, hazards, suspicious activity). Reports are public.
For each report, answer with JSON only: {"reports":[{"id":..., "verdict":"ok"|"review"|"hide", "reasons":["..."], "sure":0-1}]}.
- "hide": clearly breaks the rules: abuse or insults, hate against a people or faith, sexual content, threats, spam or adverts, scams, a joke or obviously fake report, personal details of a private person (names with accusations, phone numbers, addresses of individuals).
- "review": might be a problem and a human should look: names a person as a suspect, very vague, possibly false or exaggerated, not about safety at all, rumour.
- "ok": a normal report, even if short, badly written, in Pidgin, Yoruba, Hausa or Igbo, or written in panic.
Reasons: at most 3, each at most 8 words. Be generous to real reports: when unsure, choose "review", not "hide".`;

const ms = (t) => (t?.toMillis ? t.toMillis() : t instanceof Date ? t.getTime() : Number(t) || 0);
const isNews = (r) => r.reporterKind === "news";
const needsCheck = (r) => !isNews(r) && !r.binnedAt && (!r.mod || r.mod.v !== MOD_VERSION || (ms(r.editedAt) && ms(r.editedAt) > ms(r.mod.at)));

async function askAi(ai, reports) {
  const body = reports.map((r, i) => `#${i + 1} [${r.typeValue || "other"}, ${r.severity || "medium"}] ${r.locationName || r.location || ""}\n${String(r.description || "").slice(0, 600)}`).join("\n\n");
  const { data, error } = await ai.ask(SYSTEM, body, { maxOut: 1500, purpose: "moderation" });
  return error ? { error } : { answers: Array.isArray(data.reports) ? data.reports : [] };
}

// store: { getSettings, getState, saveState, recentReports(sinceMs), editedReports(sinceMs), apply(id, patch, logEntry) }
export async function moderateOnce({ store, fetchImpl = fetch, env = process.env, now = Date.now(), dry = false, log = console.log, aiWait }) {
  const settings = { ...MOD_DEFAULTS, ...((await store.getSettings()) || {}) };
  const stats = { checked: 0, ok: 0, review: 0, hidden: 0, unhidden: 0, ai: 0, aiErrors: 0, lastError: null };
  if (!settings.enabled) {
    log("Auto-moderation is off (Admin → Settings).");
    await store.saveState({ lastRunAt: new Date(now), off: true, stats });
    return stats;
  }
  const state = (await store.getState()) || {};
  const since = Math.max(now - LOOKBACK_MS, ms(state.cursor) - 10 * 60e3 || 0);
  const byId = new Map();
  for (const r of [...(await store.recentReports(since)), ...(await store.editedReports(since))]) byId.set(r.id, r);
  const todo = [...byId.values()].filter(needsCheck).slice(0, 200);

  const results = new Map(); // id → { verdict, reasons, by }
  const forAi = [];
  for (const r of todo) {
    const { block, warn } = checkText(`${r.description || ""}`);
    if (block.length) results.set(r.id, { verdict: "hide", reasons: block.map((b) => b.code), by: "rules" });
    else if (warn.length) results.set(r.id, { verdict: "review", reasons: warn.map((w) => w.code), by: "rules", soft: true });
    if (!block.length) forAi.push(r);
  }

  const providers = aiProviders(env, store.getAiKeys ? await store.getAiKeys().catch(() => []) : []);
  // The day's free allowance is shared with the news runner, which always leaves some for this.
  const ai = providers.length && forAi.length ? createAi({ providers, usage: store.getAiUsage ? await store.getAiUsage().catch(() => null) : null, fetchImpl, log, ...(aiWait ? { wait: aiWait } : {}) }) : null;
  if (ai) {
    for (let i = 0, calls = 0; i < forAi.length && calls < AI_MAX_CALLS; i += AI_BATCH, calls++) {
      const batch = forAi.slice(i, i + AI_BATCH);
      const { answers, error } = await askAi(ai, batch);
      if (error) {
        stats.aiErrors += 1;
        stats.lastError = error;
        if (error === "quota") break;
        continue;
      }
      for (const a of answers) {
        const r = batch[Number(String(a?.id).replace(/^#/, "")) - 1];
        if (!r || !["ok", "review", "hide"].includes(a.verdict)) continue;
        stats.ai += 1;
        const sure = Math.max(0, Math.min(1, Number(a.sure) || 0));
        const reasons = (Array.isArray(a.reasons) ? a.reasons : []).map((x) => String(x).slice(0, 60)).slice(0, 3);
        // The AI hides only when it's very sure; otherwise its doubts go to Review.
        const verdict = a.verdict === "hide" && sure < 0.85 ? "review" : a.verdict === "review" && sure < 0.5 ? "ok" : a.verdict;
        const prev = results.get(r.id);
        if (verdict === "ok" && prev?.soft) continue; // keep the rules' "review" for capitals, rude words…
        if (verdict !== "ok" || !prev) results.set(r.id, { verdict, reasons: reasons.length ? reasons : prev?.reasons || [], by: "ai", sure });
      }
    }
  }

  if (ai && !dry && store.saveAiUsage) await store.saveAiUsage(ai.usage());

  for (const r of todo) {
    const res = results.get(r.id) || { verdict: "ok", reasons: [], by: providers.length ? "ai" : "rules" };
    let verdict = res.verdict;
    if (verdict === "hide" && !settings.autoHide) verdict = "review";
    stats.checked += 1;
    const mod = { v: MOD_VERSION, at: new Date(now), verdict, reasons: res.reasons, by: res.by, ...(res.sure != null ? { sure: res.sure } : {}) };
    const patch = { mod };
    let logEntry = null;
    if (verdict === "hide" && !r.hidden) {
      patch.hidden = true;
      patch.hiddenBy = "auto";
      stats.hidden += 1;
      logEntry = { action: "hide", reportId: r.id, summary: `${r.typeValue || "report"}: ${String(r.description || "").slice(0, 120)}`, details: `Auto-moderation hid it: ${res.reasons.join(", ") || "breaks the reporting rules"}` };
    } else if (verdict !== "hide" && r.hidden && r.hiddenBy === "auto") {
      // They fixed the report after it was hidden automatically: show it again.
      patch.hidden = false;
      patch.hiddenBy = null;
      stats.unhidden += 1;
      logEntry = { action: "unhide", reportId: r.id, summary: `${r.typeValue || "report"}: ${String(r.description || "").slice(0, 120)}`, details: "Auto-moderation showed it again after it was edited" };
    } else stats[verdict === "hide" ? "hidden" : verdict] += 1;
    if (!dry) await store.apply(r.id, patch, logEntry);
  }
  const cursor = Math.max(ms(state.cursor) || 0, ...todo.map((r) => Math.max(ms(r.createdAt), ms(r.editedAt))));
  if (!dry) await store.saveState({ lastRunAt: new Date(now), cursor: cursor ? new Date(cursor) : state.cursor || null, stats, provider: providers.map((p) => p.name).join(" + ") || null });
  log(`Auto-moderation: ${JSON.stringify(stats)}`);
  return stats;
}

// The keys admins saved in Admin → Settings: one document each ("ai" is the first, older place).
export async function savedAiKeys(db) {
  const docs = await db.getAll(...["ai-groq", "ai-gemini", "ai-cloudflare", "ai-openrouter", "ai"].map((id) => db.doc(`secrets/${id}`)));
  return docs.filter((d) => d.exists).map((d) => d.data());
}

export function firestoreModStore({ db, Timestamp }) {
  const list = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  return {
    async getSettings() {
      return (await db.doc("settings/moderation").get()).data();
    },
    async getState() {
      return (await db.doc("meta/moderation").get()).data();
    },
    getAiKeys: () => savedAiKeys(db),
    async getAiUsage() {
      return (await db.doc("meta/aiUsage").get()).data() || null;
    },
    async saveAiUsage(u) {
      await db.doc("meta/aiUsage").set(u);
    },
    async saveState(s) {
      await db.doc("meta/moderation").set(s, { merge: true });
    },
    async recentReports(sinceMs) {
      return list(await db.collection("incidents").where("createdAt", ">=", Timestamp.fromMillis(sinceMs)).orderBy("createdAt").limit(400).get());
    },
    async editedReports(sinceMs) {
      return list(await db.collection("incidents").where("editedAt", ">=", Timestamp.fromMillis(sinceMs)).limit(200).get());
    },
    async apply(id, patch, logEntry) {
      const batch = db.batch();
      batch.update(db.doc(`incidents/${id}`), patch);
      if (logEntry) batch.set(db.collection("adminLog").doc(), { ...logEntry, adminUid: "auto-moderation", adminName: "Auto-moderation", at: new Date() });
      await batch.commit();
    },
  };
}

export function memoryModStore(reports = [], settings = null) {
  const s = { reports: new Map(reports.map((r) => [r.id, { ...r }])), state: null, log: [], settings };
  return {
    s,
    getSettings: async () => s.settings,
    getState: async () => s.state,
    saveState: async (st) => void (s.state = { ...(s.state || {}), ...st }),
    recentReports: async (since) => [...s.reports.values()].filter((r) => ms(r.createdAt) >= since),
    editedReports: async (since) => [...s.reports.values()].filter((r) => ms(r.editedAt) >= since),
    apply: async (id, patch, entry) => {
      s.reports.set(id, { ...s.reports.get(id), ...patch });
      if (entry) s.log.push(entry);
    },
  };
}
