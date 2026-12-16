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

export function watchNewsMode(callback) {
  return onSnapshot(
    settingsRef(),
    (snap) => {
      const m = snap.exists() ? snap.data().mode : null;
      callback(NEWS_MODES.some((x) => x.value === m) ? m : DEFAULT_NEWS_MODE);
    },
    () => callback(DEFAULT_NEWS_MODE)
  );
}

export async function setNewsMode(user, mode, previous) {
  const batch = writeBatch(db);
  batch.set(settingsRef(), { mode, updatedAt: serverTimestamp() });
  addLogEntry(batch, user, { action: "news", summary: "News runner", details: `News runner: ${label(previous)} → ${label(mode)}` });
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
