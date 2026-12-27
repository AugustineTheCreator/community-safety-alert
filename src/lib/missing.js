// Missing persons. A member posts one, an admin approves it, then everyone sees it.
//   missing/{id}               what everyone may see once it's approved, with a small picture
//   missing/{id}/private/post  who posted it: how they know the person, and their phone number
//   missing/{id}/tips/{uid}    what people know, for the family and admins only
//   missingPhotos/{id}         the photo, opened only on the person's page
// Found: the photo is deleted at once, everything else after a week (scripts/news/missing.js).
import { Bytes, collection, deleteDoc, doc, getDoc, getDocs, increment, onSnapshot, query, serverTimestamp, Timestamp, where, writeBatch } from "firebase/firestore";
import { db } from "../firebase";
import { addLogEntry } from "./adminLog";

export const LIMITS = { name: 60, text: 600, police: 120, relation: 60, tip: 500 };
const KEEP = 5 * 60e3;
const ms = (t) => (t?.toMillis ? t.toMillis() : 0);
const withId = (d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) });
export const missingUrl = (id) => `${window.location.origin}${import.meta.env.BASE_URL}?m=${encodeURIComponent(id)}`;

let cache = null; // { at, list }
export const forgetMissing = () => (cache = null);
// Everyone still missing (and those found this week), newest first. Kept five minutes.
export async function listMissing() {
  if (cache && Date.now() - cache.at < KEEP) return cache.list;
  const snap = await getDocs(query(collection(db, "missing"), where("public", "==", true)));
  const list = snap.docs.map(withId).sort((a, b) => (a.status === "found") - (b.status === "found") || ms(b.approvedAt) - ms(a.approvedAt));
  cache = { at: Date.now(), list };
  return list;
}
export const watchMissing = (id, next, fail) => onSnapshot(doc(db, "missing", id), (d) => next(d.exists() ? withId(d) : null), fail);
export async function myMissing(uid) {
  const snap = await getDocs(query(collection(db, "missing"), where("uid", "==", uid)));
  return snap.docs.map(withId).sort((a, b) => ms(b.createdAt) - ms(a.createdAt));
}
export async function getPhoto(id) {
  const d = await getDoc(doc(db, "missingPhotos", id));
  return d.exists() ? d.data().photo : null;
}
export async function getPrivate(id) {
  const d = await getDoc(doc(db, "missing", id, "private", "post"));
  return d.exists() ? d.data() : null;
}
export async function getTips(id) {
  const snap = await getDocs(collection(db, "missing", id, "tips"));
  return snap.docs.map(withId).sort((a, b) => ms(b.createdAt) - ms(a.createdAt));
}
export const watchWaiting = (next, fail) => onSnapshot(query(collection(db, "missing"), where("status", "==", "waiting")), (s) => next(s.docs.map(withId)), fail);

// One post per member per day: the day is part of the id (checked by the rules).
const idToday = (uid) => `${uid}_${Math.floor(Date.now() / 864e5)}`;
export async function postMissing(user, f) {
  const id = idToday(user.uid);
  const b = writeBatch(db);
  const has = Boolean(f.pictures);
  b.set(doc(db, "missing", id), {
    uid: user.uid,
    status: "waiting",
    public: false,
    name: f.name.trim().slice(0, LIMITS.name),
    age: f.age,
    sex: f.sex || "",
    lastSeenAt: Timestamp.fromMillis(f.lastSeenAt),
    timeKnown: Boolean(f.timeKnown),
    place: (f.location.locationName || f.location.location || "").slice(0, 200),
    coords: { lat: f.location.coords.lat, lng: f.location.coords.lng },
    text: f.text.trim().slice(0, LIMITS.text),
    police: f.police.trim().slice(0, LIMITS.police),
    phone: f.showPhone ? f.phone : "",
    hasPhoto: has,
    ...(has ? { thumb: Bytes.fromUint8Array(f.pictures.thumb) } : {}),
    tips: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  b.set(doc(db, "missing", id, "private", "post"), { uid: user.uid, relation: f.relation.trim().slice(0, LIMITS.relation), phone: f.phone });
  if (has) b.set(doc(db, "missingPhotos", id), { uid: user.uid, photo: Bytes.fromUint8Array(f.pictures.photo) });
  await b.commit();
  return id;
}

// The family says they've been found. The photo goes at once.
export async function markFound(m, user = null) {
  const b = writeBatch(db);
  b.update(doc(db, "missing", m.id), { status: "found", foundAt: serverTimestamp(), hasPhoto: false, thumb: null, phone: "", updatedAt: serverTimestamp() });
  if (m.hasPhoto) b.delete(doc(db, "missingPhotos", m.id));
  if (user) addLogEntry(b, user, { action: "missing", summary: `Missing person: ${m.name}`, details: "Marked as found" });
  await b.commit();
  forgetMissing();
}
export async function stillMissing(m) {
  const b = writeBatch(db);
  b.update(doc(db, "missing", m.id), { renewedAt: serverTimestamp(), updatedAt: serverTimestamp() });
  await b.commit();
}
// Taken down for good, with the photo. (Tips and private details go with the runner's next clean-up.)
export async function removeMissing(m) {
  if (m.hasPhoto) await deleteDoc(doc(db, "missingPhotos", m.id));
  await deleteDoc(doc(db, "missing", m.id, "private", "post")).catch(() => {});
  await deleteDoc(doc(db, "missing", m.id));
  forgetMissing();
}
export async function sendTip(m, user, { text, phone }) {
  const b = writeBatch(db);
  b.set(doc(db, "missing", m.id, "tips", user.uid), { uid: user.uid, text: text.trim().slice(0, LIMITS.tip), phone: phone || "", createdAt: serverTimestamp() });
  b.update(doc(db, "missing", m.id), { tips: increment(1), tipAt: serverTimestamp() });
  await b.commit();
}

// ---- Admin ----
export async function approveMissing(user, m) {
  const b = writeBatch(db);
  b.update(doc(db, "missing", m.id), { status: "open", public: true, approvedAt: serverTimestamp(), approvedBy: user.uid, updatedAt: serverTimestamp() });
  addLogEntry(b, user, { action: "missing", summary: `Missing person: ${m.name}`, details: "Approved" });
  await b.commit();
  forgetMissing();
}
export async function refuseMissing(user, m, why) {
  const b = writeBatch(db);
  b.update(doc(db, "missing", m.id), { status: "refused", public: false, why: why.trim().slice(0, 200), hasPhoto: false, thumb: null, updatedAt: serverTimestamp() });
  if (m.hasPhoto) b.delete(doc(db, "missingPhotos", m.id));
  addLogEntry(b, user, { action: "missing", summary: `Missing person: ${m.name}`, details: `Not approved${why ? ` · ${why}` : ""}` });
  await b.commit();
  forgetMissing();
}

// ---- A picture to share (1080 × 1350) ----
export async function missingImage(m, photo, words) {
  await Promise.all([800, 700, 500].map((w) => document.fonts?.load(`${w} 60px Inter`))).catch(() => {});
  const [W, H] = [1080, 1350];
  const c = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const x = c.getContext("2d");
  const font = (w, s) => (x.font = `${w} ${s}px Inter, system-ui, sans-serif`);
  const lines = (text, width, max) => {
    const out = [""];
    for (const w of String(text).split(/\s+/)) {
      const next = `${out.at(-1)} ${w}`.trim();
      if (x.measureText(next).width <= width || !out.at(-1)) out[out.length - 1] = next;
      else if (out.length === max) {
        out[max - 1] += "…";
        break;
      } else out.push(w);
    }
    return out;
  };
  x.fillStyle = "#fff";
  x.fillRect(0, 0, W, H);
  x.fillStyle = "#b91c1c";
  x.fillRect(0, 0, W, 170);
  x.fillStyle = "#fff";
  font(800, 96);
  x.textAlign = "center";
  x.fillText(words.missing, W / 2, 120);
  let y = 200;
  if (photo) {
    const img = new Image();
    img.src = photo;
    await img.decode();
    const box = { w: W, h: 640 };
    x.fillStyle = "#e2e8f0";
    x.fillRect(0, 170, box.w, box.h);
    const k = Math.min(box.w / img.naturalWidth, box.h / img.naturalHeight);
    x.drawImage(img, (W - img.naturalWidth * k) / 2, 170 + (box.h - img.naturalHeight * k) / 2, img.naturalWidth * k, img.naturalHeight * k);
    y = 170 + box.h + 20;
  }
  x.fillStyle = "#0f172a";
  font(800, 72);
  for (const l of lines(words.who, W - 120, 1)) x.fillText(l, W / 2, (y += 72));
  font(700, 38);
  x.fillStyle = "#1e293b";
  y += 14;
  for (const l of lines(words.seen, W - 120, 2)) x.fillText(l, W / 2, (y += 48));
  font(500, 34);
  x.fillStyle = "#334155";
  y += 10;
  for (const l of lines(m.text, W - 140, photo ? 2 : 9)) x.fillText(l, W / 2, (y += 44));
  x.fillStyle = "#fef2f2";
  x.fillRect(0, H - 190, W, 190);
  x.fillStyle = "#991b1b";
  font(700, 38);
  x.fillText(words.call, W / 2, H - 118);
  x.fillStyle = "#475569";
  font(500, 28);
  x.fillText(words.link, W / 2, H - 56);
  return new Promise((resolve) => c.toBlob(resolve, "image/png"));
}
