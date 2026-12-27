// Groups: an estate, school, church, mosque or market with its own invite link and QR code. A member
// makes one, an admin approves it, and whoever opens the link joins: the group's area is added to
// their alerts.
//   groups/{id}                 name, kind, place, how far around, how many joined
//   groups/{id}/private/post    who made it: their role there and phone number (admins only)
//   groups/{id}/members/{uid}   one per person, so nobody is counted twice
//   groupDays/{uid}_{day}       one new group a day per member
import { collection, deleteDoc, doc, getDoc, getDocs, increment, onSnapshot, query, serverTimestamp, where, writeBatch } from "firebase/firestore";
import { db } from "../firebase";
import { addLogEntry } from "./adminLog";
import { MAX_WATCHED } from "./watch";
import { readJson, writeJson } from "./storage";
import { qrRows } from "./qr";

export const GROUP_LIMITS = { name: 60, role: 60 };
export const RADII = [1, 2, 5, 10];
export const KINDS = [
  { id: "estate", label: "Estate or street" },
  { id: "school", label: "School" },
  { id: "church", label: "Church" },
  { id: "mosque", label: "Mosque" },
  { id: "market", label: "Market" },
  { id: "other", label: "Something else" },
];
export const kindLabel = (id) => (KINDS.find((k) => k.id === id) || KINDS[5]).label;
const ms = (t) => (t?.toMillis ? t.toMillis() : 0);
const withId = (d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) });
const JOINED = "csa.groups.v1"; // ids joined on this phone
export const joinedIds = () => (Array.isArray(readJson(JOINED, [])) ? readJson(JOINED, []) : []);
const saveJoined = (ids) => writeJson(JOINED, [...new Set(ids)].slice(-20));
export const groupUrl = (id) => `${window.location.origin}${import.meta.env.BASE_URL}?g=${encodeURIComponent(id)}`;

const LETTERS = "abcdefghjkmnpqrstuvwxyz23456789"; // none that look alike
const newId = () => [...crypto.getRandomValues(new Uint8Array(8))].map((n) => LETTERS[n % LETTERS.length]).join("");

export async function createGroup(user, f) {
  const id = newId();
  const b = writeBatch(db);
  b.set(doc(db, "groups", id), {
    uid: user.uid,
    status: "waiting",
    name: f.name.trim().slice(0, GROUP_LIMITS.name),
    kind: f.kind,
    place: (f.location.locationName || f.location.location || "").slice(0, 200),
    coords: { lat: f.location.coords.lat, lng: f.location.coords.lng },
    radiusKm: f.radiusKm,
    members: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  b.set(doc(db, "groups", id, "private", "post"), { uid: user.uid, role: f.role.trim().slice(0, GROUP_LIMITS.role), phone: f.phone });
  b.set(doc(db, "groupDays", `${user.uid}_${Math.floor(Date.now() / 864e5)}`), { uid: user.uid, group: id });
  await b.commit();
  return id;
}
export const watchGroup = (id, next, fail) => onSnapshot(doc(db, "groups", id), (d) => next(d.exists() ? withId(d) : null), fail);
// The ones you made, and the ones you joined: on this phone, or on another one signed in to the same
// account (their areas follow the account).
export async function myGroups(uid, watched = []) {
  const made = uid ? (await getDocs(query(collection(db, "groups"), where("uid", "==", uid)))).docs.map(withId) : [];
  const ids = [...new Set([...joinedIds(), ...watched.filter((w) => w.kind === "group").map((w) => w.id.replace(/^group-/, ""))])];
  const others = ids.filter((id) => !made.some((g) => g.id === id));
  const joined = await Promise.all(others.map((id) => getDoc(doc(db, "groups", id)).then((d) => (d.exists() ? withId(d) : null)).catch(() => null)));
  return { made: made.sort((a, b) => ms(b.createdAt) - ms(a.createdAt)), joined: joined.filter(Boolean) };
}

// ---- Joining ----
export const areaId = (g) => `group-${g.id}`;
export const groupArea = (g) => ({ id: areaId(g), kind: "group", name: g.name.slice(0, 40), label: g.place.slice(0, 80), lat: g.coords.lat, lng: g.coords.lng, radiusKm: g.radiusKm, keys: [] });
// The watched areas with this group added, or null when there's no room.
export function withGroup(watched, g) {
  if (watched.some((w) => w.id === areaId(g))) return watched;
  return watched.length >= MAX_WATCHED ? null : [...watched, groupArea(g)];
}
export async function isMemberOf(id, uid) {
  return (await getDoc(doc(db, "groups", id, "members", uid))).exists();
}
export async function joinGroup(g, user) {
  if (!(await isMemberOf(g.id, user.uid).catch(() => false))) {
    const b = writeBatch(db);
    b.set(doc(db, "groups", g.id, "members", user.uid), { uid: user.uid, at: serverTimestamp() });
    b.update(doc(db, "groups", g.id), { members: increment(1) });
    await b.commit();
  }
  saveJoined([...joinedIds(), g.id]);
}
export async function leaveGroup(g, user) {
  if (await isMemberOf(g.id, user.uid).catch(() => false)) {
    const b = writeBatch(db);
    b.delete(doc(db, "groups", g.id, "members", user.uid));
    b.update(doc(db, "groups", g.id), { members: increment(-1) });
    await b.commit();
  }
  saveJoined(joinedIds().filter((x) => x !== g.id));
}
export async function removeGroup(g) {
  await deleteDoc(doc(db, "groups", g.id, "private", "post")).catch(() => {});
  await deleteDoc(doc(db, "groups", g.id));
  saveJoined(joinedIds().filter((x) => x !== g.id));
}

// ---- Admin ----
export const watchWaitingGroups = (next, fail) => onSnapshot(query(collection(db, "groups"), where("status", "==", "waiting")), (s) => next(s.docs.map(withId)), fail);
export async function getGroupPrivate(id) {
  const d = await getDoc(doc(db, "groups", id, "private", "post"));
  return d.exists() ? d.data() : null;
}
export async function decideGroup(user, g, ok, why = "") {
  const b = writeBatch(db);
  b.update(doc(db, "groups", g.id), { status: ok ? "open" : "refused", ...(ok ? { approvedAt: serverTimestamp(), approvedBy: user.uid } : { why: why.trim().slice(0, 200) }), updatedAt: serverTimestamp() });
  addLogEntry(b, user, { action: "group", summary: `Group: ${g.name}`, details: ok ? "Approved" : `Not approved${why ? ` · ${why}` : ""}` });
  await b.commit();
}

// ---- The page to print or share: 1240 × 1754 (A4) ----
export async function groupPoster(g, words) {
  await Promise.all([800, 700, 500].map((w) => document.fonts?.load(`${w} 60px Inter`))).catch(() => {});
  const [W, H] = [1240, 1754];
  const c = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const x = c.getContext("2d");
  const font = (w, s) => (x.font = `${w} ${s}px Inter, system-ui, sans-serif`);
  const wrap = (text, max) => {
    const out = [""];
    for (const w of String(text).split(/\s+/)) {
      const next = `${out.at(-1)} ${w}`.trim();
      if (x.measureText(next).width <= W - 200 || !out.at(-1)) out[out.length - 1] = next;
      else if (out.length < max) out.push(w);
      else {
        out[max - 1] += "…";
        break;
      }
    }
    return out;
  };
  x.fillStyle = "#fff";
  x.fillRect(0, 0, W, H);
  x.fillStyle = "#1d4ed8";
  x.fillRect(0, 0, W, 430);
  x.textAlign = "center";
  x.fillStyle = "#fff";
  font(800, 88);
  const title = wrap(g.name, 2);
  let y = title.length > 1 ? 110 : 165;
  for (const l of title) x.fillText(l, W / 2, (y += title.length > 1 ? 96 : 60));
  font(500, 44);
  for (const l of wrap(words.what, 2)) x.fillText(l, W / 2, (y += 62));
  const rows = qrRows(words.url);
  const cell = Math.floor(760 / (rows.length + 8));
  const side = cell * rows.length;
  const [left, top] = [Math.round((W - side) / 2), 520];
  x.fillStyle = "#000";
  rows.forEach((row, r) => row.forEach((on, k) => on && x.fillRect(left + k * cell, top + r * cell, cell, cell)));
  y = top + side + 60;
  x.fillStyle = "#0f172a";
  font(800, 60);
  for (const l of wrap(words.scan, 2)) x.fillText(l, W / 2, (y += 70));
  font(500, 40);
  x.fillStyle = "#334155";
  y += 14;
  for (const l of wrap(words.how, 3)) x.fillText(l, W / 2, (y += 54));
  font(700, 36);
  x.fillStyle = "#1d4ed8";
  x.fillText(words.url.replace(/^https?:\/\//, ""), W / 2, H - 120);
  font(500, 34);
  x.fillStyle = "#64748b";
  x.fillText("Community Safety Alert", W / 2, H - 64);
  return new Promise((resolve) => c.toBlob(resolve, "image/png"));
}
