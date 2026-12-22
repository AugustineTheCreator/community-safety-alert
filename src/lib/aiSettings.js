// The free AI keys used by the news runner and auto-moderation (scripts/news/aiClient.js), one per
// company. Each key goes to its own place (secrets/ai-groq, secrets/ai-gemini…), which nobody can read
// from the app; settings/ai only says which are set. The first version kept one key in secrets/ai:
// it still works, and is replaced when a new key for the same company is saved.
// GitHub secrets, if set, still win.
import { doc, onSnapshot, serverTimestamp, writeBatch } from "firebase/firestore";
import { db } from "../firebase";
import { addLogEntry } from "./adminLog";

export const AI_PROVIDERS = [
  { id: "groq", label: "Groq", url: "https://console.groq.com/keys" },
  { id: "gemini", label: "Google Gemini", url: "https://aistudio.google.com/apikey" },
  // needs: the account ID goes with the key.
  { id: "cloudflare", label: "Cloudflare", url: "https://dash.cloudflare.com/?to=/:account/ai/workers-ai", needs: "Account ID", hint: "Choose “Use REST API”, then “Create a Workers AI API Token”. The Account ID is on the same page." },
  { id: "openrouter", label: "OpenRouter", url: "https://openrouter.ai/settings/keys" },
];
export const ACCOUNT_ID = /^[0-9a-f]{32}$/i;

const which = (d) => ({ ...Object.fromEntries(AI_PROVIDERS.map(({ id }) => [id, Boolean(d?.providers ? d.providers[id] : d?.provider === id)])), old: d?.provider || "" });

// { groq: bool, gemini: bool, … }
export const watchAiSetting = (cb) =>
  onSnapshot(
    doc(db, "settings", "ai"),
    (snap) => cb(which(snap.exists() ? snap.data() : null)),
    () => cb(which(null))
  );

// current: what watchAiSetting gave.
function setKeys(batch, current, provider, on) {
  const providers = { ...Object.fromEntries(AI_PROVIDERS.map(({ id }) => [id, Boolean(current[id])])), [provider]: on };
  // The old single place, once its key is replaced or removed.
  const old = current.old === provider ? "" : current.old;
  if (current.old === provider) batch.delete(doc(db, "secrets", "ai"));
  batch.set(doc(db, "settings", "ai"), { provider: old, providers, updatedAt: serverTimestamp() });
}

export async function saveAiKey(user, current, provider, key, account = "") {
  const batch = writeBatch(db);
  batch.set(doc(db, "secrets", `ai-${provider}`), { provider, key: key.trim(), ...(account ? { account: account.trim().toLowerCase() } : {}), updatedAt: serverTimestamp() });
  setKeys(batch, current, provider, true);
  addLogEntry(batch, user, { action: "ai", details: `AI key saved (${provider})` });
  await batch.commit();
}

export async function removeAiKey(user, current, provider) {
  const batch = writeBatch(db);
  batch.delete(doc(db, "secrets", `ai-${provider}`));
  setKeys(batch, current, provider, false);
  addLogEntry(batch, user, { action: "ai", details: `AI key removed (${provider})` });
  await batch.commit();
}
