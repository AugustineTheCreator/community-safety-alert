// The news runner's switch (settings/news) and its run log (meta/newsRunner, runnerRuns),
// for the admin News tab. The runner itself lives in scripts/news and runs on GitHub Actions.
import { collection, doc, getDocs, limit, onSnapshot, orderBy, query, serverTimestamp, where, writeBatch } from "firebase/firestore";
import { db } from "../firebase";
import { addLogEntry } from "./adminLog";

export const NEWS_MODES = [
  { value: "publish", label: "Publish", hint: "Stories that pass the checks go straight into the app." },
  { value: "log", label: "Log only", hint: "Stories are checked and logged here, nothing is published." },
  { value: "off", label: "Off", hint: "The runner only notes that it ran." },
];
export const DEFAULT_NEWS_MODE = "publish";
const label = (m) => NEWS_MODES.find((x) => x.value === m)?.label || m;

const settingsRef = () => doc(db, "settings", "news");

// Limits the admin can tweak (the runner ignores values outside these ranges).
export const PUBLISH_SCORE = { min: 30, max: 95, default: 50 };
export const MAX_AGE = { min: 6, max: 168, default: 72 };

function readSettings(d) {
  const m = d?.mode;
  const score = Number(d?.publishScore);
  const age = Number(d?.maxAgeHours);
  return {
    mode: NEWS_MODES.some((x) => x.value === m) ? m : DEFAULT_NEWS_MODE,
    publishScore: score >= PUBLISH_SCORE.min && score <= PUBLISH_SCORE.max ? score : PUBLISH_SCORE.default,
    maxAgeHours: age >= MAX_AGE.min && age <= MAX_AGE.max ? age : MAX_AGE.default,
  };
}

export function watchNewsSettings(callback) {
  return onSnapshot(
    settingsRef(),
    (snap) => callback(readSettings(snap.exists() ? snap.data() : null)),
    () => callback(readSettings(null))
  );
}

export const watchNewsMode = (callback) => watchNewsSettings((s) => callback(s.mode));

export async function saveNewsSettings(user, next, before) {
  const data = readSettings(next);
  const notes = [];
  if (data.mode !== before.mode) notes.push(`${label(before.mode)} → ${label(data.mode)}`);
  if (data.publishScore !== before.publishScore) notes.push(`publish score ${before.publishScore} → ${data.publishScore}`);
  if (data.maxAgeHours !== before.maxAgeHours) notes.push(`oldest story ${before.maxAgeHours}h → ${data.maxAgeHours}h`);
  const batch = writeBatch(db);
  batch.set(settingsRef(), { ...data, updatedAt: serverTimestamp() });
  addLogEntry(batch, user, { action: "news", summary: "News runner", details: `News runner: ${notes.join(" · ") || "no change"}` });
  await batch.commit();
}

export function watchRunnerState(callback, onError) {
  return onSnapshot(doc(db, "meta", "newsRunner"), (snap) => callback(snap.exists() ? snap.data() : null), onError);
}

export async function loadRuns(n = 24) {
  const snap = await getDocs(query(collection(db, "runnerRuns"), orderBy("at", "desc"), limit(n)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export function watchNewsReports(callback, onError) {
  return onSnapshot(
    query(collection(db, "incidents"), where("reporterKind", "==", "news")),
    (snap) => callback(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    onError
  );
}
