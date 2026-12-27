// Admin → Settings → Backups: the nightly copies (scripts/nightly/backup.js), saving one to this computer, and
// asking for lost records back.
import { Bytes, collection, doc, getDoc, onSnapshot, serverTimestamp, setDoc, writeBatch } from "firebase/firestore";
import { db } from "../firebase";
import { addLogEntry } from "./adminLog";

export function watchBackups(fn) {
  const state = { copies: null, last: null, restore: null, error: false };
  const set = (x) => fn({ ...Object.assign(state, x) });
  const fail = () => set({ error: true });
  const stops = [
    onSnapshot(collection(db, "backups"), (s) => set({ copies: s.docs.map((d) => ({ day: d.id, ...d.data() })).sort((a, b) => b.day.localeCompare(a.day)) }), fail),
    onSnapshot(doc(db, "meta", "backup"), (s) => set({ last: s.exists() ? s.data() : null }), fail),
    onSnapshot(doc(db, "restores", "latest"), (s) => set({ restore: s.exists() ? s.data() : null }), fail),
  ];
  return () => stops.forEach((stop) => stop());
}

export async function downloadBackup(copy) {
  const parts = [];
  for (let n = 0; n < copy.parts; n++) {
    const d = (await getDoc(doc(db, "backups", copy.day, "parts", String(n)))).data();
    if (!d) throw new Error("A part of this copy is missing.");
    parts.push(d.data.toUint8Array ? d.data.toUint8Array() : d.data);
  }
  const url = URL.createObjectURL(new Blob(parts, { type: "application/gzip" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `safety-alert-backup-${copy.day}.json.gz`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// file: { parts, sha } when the copy is a file sent with sendFile; otherwise the nightly copy of that day.
export async function askRestore(user, day, file) {
  const batch = writeBatch(db);
  batch.set(doc(db, "restores", "latest"), { day, status: "waiting", by: user.uid, at: serverTimestamp(), ...(file ? { file } : {}) });
  addLogEntry(batch, user, { action: "geocoding", summary: "Backup", details: `Asked for lost records back from ${file ? "a file," : ""} the copy of ${day}` });
  await batch.commit();
}

// Looks inside a backup file before anything is sent. Returns { day, records, reports, people, bytes }.
export async function readBackupFile(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let x;
  try {
    x = JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).text());
  } catch {
    throw new Error("This file can't be opened. Choose the .json.gz file exactly as it was saved.");
  }
  if (x.app !== "community-safety-alert" || !x.records) throw new Error("This isn't a Safety Alert backup.");
  const paths = Object.keys(x.records);
  const day = new Date(Date.parse(x.at) + 36e5).toISOString().slice(0, 10);
  return { bytes, day, records: paths.length, reports: paths.filter((p) => /^incidents\/[^/]+$/.test(p)).length, people: x.users?.length || 0 };
}
const PART = 800e3;
export async function sendFile(bytes, onPart = () => {}) {
  const parts = Math.ceil(bytes.length / PART);
  for (let n = 0; n < parts; n++) {
    await setDoc(doc(db, "restoreFiles", String(n)), { data: Bytes.fromUint8Array(bytes.slice(n * PART, (n + 1) * PART)) });
    onPart(n + 1, parts);
  }
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return { parts, sha: [...hash].map((b) => b.toString(16).padStart(2, "0")).join("") };
}
