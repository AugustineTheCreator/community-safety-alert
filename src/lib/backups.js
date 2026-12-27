// Admin → Settings → Backups: the nightly copies (scripts/nightly/backup.js), saving one to this computer, and
// asking for lost records back.
import { collection, doc, getDoc, onSnapshot, serverTimestamp, writeBatch } from "firebase/firestore";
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

export async function askRestore(user, day) {
  const batch = writeBatch(db);
  batch.set(doc(db, "restores", "latest"), { day, status: "waiting", by: user.uid, at: serverTimestamp() });
  addLogEntry(batch, user, { action: "geocoding", summary: "Backup", details: `Asked for lost records back from the copy of ${day}` });
  await batch.commit();
}
