// The free AI key used by the news runner and auto-moderation (scripts/news/ai.js).
// The key itself goes to secrets/ai, which nobody can read from the app; settings/ai only says
// which provider is set, so the admin page can show it. GitHub secrets, if set, still win.
import { doc, onSnapshot, serverTimestamp, writeBatch } from "firebase/firestore";
import { db } from "../firebase";
import { addLogEntry } from "./adminLog";

export const AI_PROVIDERS = [
  { id: "gemini", label: "Google Gemini", url: "https://aistudio.google.com/apikey" },
  { id: "groq", label: "Groq", url: "https://console.groq.com/keys" },
];

export const watchAiSetting = (cb) =>
  onSnapshot(
    doc(db, "settings", "ai"),
    (snap) => cb(snap.exists() ? snap.data().provider || "" : ""),
    () => cb("")
  );

export async function saveAiKey(user, provider, key) {
  const batch = writeBatch(db);
  batch.set(doc(db, "secrets", "ai"), { provider, key: key.trim(), updatedAt: serverTimestamp() });
  batch.set(doc(db, "settings", "ai"), { provider, updatedAt: serverTimestamp() });
  addLogEntry(batch, user, { action: "ai", details: `AI key saved (${provider})` });
  await batch.commit();
}

export async function removeAiKey(user) {
  const batch = writeBatch(db);
  batch.delete(doc(db, "secrets", "ai"));
  batch.set(doc(db, "settings", "ai"), { provider: "", updatedAt: serverTimestamp() });
  addLogEntry(batch, user, { action: "ai", details: "AI key removed" });
  await batch.commit();
}
