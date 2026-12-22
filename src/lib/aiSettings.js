// The free AI keys used by the news runner and auto-moderation (scripts/news/ai.js): Groq, Gemini or
// both. Each key goes to its own place (secrets/ai-groq, secrets/ai-gemini), which nobody can read
// from the app; settings/ai only says which are set. The first version kept one key in secrets/ai:
// it still works, and is replaced when a new key for the same company is saved.
// GitHub secrets, if set, still win.
import { doc, onSnapshot, serverTimestamp, writeBatch } from "firebase/firestore";
import { db } from "../firebase";
import { addLogEntry } from "./adminLog";

export const AI_PROVIDERS = [
  { id: "groq", label: "Groq", url: "https://console.groq.com/keys" },
  { id: "gemini", label: "Google Gemini", url: "https://aistudio.google.com/apikey" },
];

const which = (d) => ({ gemini: Boolean(d?.providers ? d.providers.gemini : d?.provider === "gemini"), groq: Boolean(d?.providers ? d.providers.groq : d?.provider === "groq"), old: d?.provider || "" });

// { gemini: bool, groq: bool }
export const watchAiSetting = (cb) =>
  onSnapshot(
    doc(db, "settings", "ai"),
    (snap) => cb(which(snap.exists() ? snap.data() : null)),
    () => cb(which(null))
  );

// current: what watchAiSetting gave.
function setKeys(batch, current, provider, on) {
  const providers = { gemini: current.gemini, groq: current.groq, [provider]: on };
  // The old single place, once its key is replaced or removed.
  const old = current.old === provider ? "" : current.old;
  if (current.old === provider) batch.delete(doc(db, "secrets", "ai"));
  batch.set(doc(db, "settings", "ai"), { provider: old, providers, updatedAt: serverTimestamp() });
}

export async function saveAiKey(user, current, provider, key) {
  const batch = writeBatch(db);
  batch.set(doc(db, "secrets", `ai-${provider}`), { provider, key: key.trim(), updatedAt: serverTimestamp() });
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
