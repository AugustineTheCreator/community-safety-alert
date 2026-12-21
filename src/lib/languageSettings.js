// The languages switch (settings/languages), set by admins in Admin → Settings:
//   { enabled: true|false, off: ["ig", …], updatedAt }
// enabled = false shows the app in English only and hides the language picker; "off" hides single
// languages. Kept on the phone too, so the first screen uses it before the network answers.
import { doc, onSnapshot, serverTimestamp, writeBatch } from "firebase/firestore";
import { db } from "../firebase";
import { addLogEntry } from "./adminLog";
import { readJson, writeJson } from "./storage";
import { LANGUAGES, setAvailability } from "../i18n";

const ref = () => doc(db, "settings", "languages");
const CACHE = "csa.langSettings.v1";
export const DEFAULT_LANGUAGE_SETTINGS = { enabled: true, off: [] };

const clean = (d) => ({
  enabled: d?.enabled !== false,
  off: Array.isArray(d?.off) ? d.off.filter((c) => LANGUAGES.some((l) => l.code === c && c !== "en")) : [],
});

export const cachedLanguageSettings = () => clean(readJson(CACHE, DEFAULT_LANGUAGE_SETTINGS));

// Applies the cached switch straight away, then follows the live one.
export function followLanguageSettings(onChange) {
  setAvailability(cachedLanguageSettings());
  return onSnapshot(
    ref(),
    (snap) => {
      const s = clean(snap.exists() ? snap.data() : DEFAULT_LANGUAGE_SETTINGS);
      writeJson(CACHE, s);
      setAvailability(s);
      onChange?.(s);
    },
    () => {
      /* offline or not published yet: keep the cached switch */
    },
  );
}

export const watchLanguageSettings = (cb) =>
  onSnapshot(
    ref(),
    (snap) => cb(clean(snap.exists() ? snap.data() : DEFAULT_LANGUAGE_SETTINGS)),
    () => cb(DEFAULT_LANGUAGE_SETTINGS),
  );

export async function saveLanguageSettings(user, next, previous) {
  const s = clean(next);
  const batch = writeBatch(db);
  batch.set(ref(), { enabled: s.enabled, off: s.off, updatedAt: serverTimestamp() });
  const names = (codes) =>
    LANGUAGES.filter((l) => !codes.includes(l.code))
      .map((l) => l.name)
      .join(", ");
  let details = !s.enabled ? "Languages turned off (English only)" : previous && !previous.enabled ? "Languages turned on" : "";
  if (s.enabled) details = `${details ? `${details}. ` : ""}Available: ${names(s.off)}`;
  addLogEntry(batch, user, { action: "languages", details });
  await batch.commit();
}
