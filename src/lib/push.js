// Phone notifications (free): Firebase Cloud Messaging web push.
//
// Turning it on asks the phone for permission, gets this phone's push address (a "token"),
// and saves it with the areas the person watches in pushSubs/{uid}_{hash}. Every 30 minutes the
// news runner (GitHub Actions) looks for new High and Critical reports in those areas and
// sends a notification, so they can arrive up to about 30 minutes after a report.
//
// The public "web push key" (VAPID) is pasted by an admin in Admin → Settings and read from
// settings/push, so no code change is needed to switch it on.
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { getApp } from "firebase/app";
import { db } from "../firebase";
import { readJson, writeJson } from "./storage";
import { savePref } from "./cloudPrefs";
import { roughArea } from "./roughly";
import { cleanQuiet } from "./quietRule";
import { currentLanguage, tr } from "../i18n";

const KEY = "csa.push.v1"; // { on, id, uid } on this phone
const SW_WAIT_MS = 10000;

export const pushLocal = () => readJson(KEY, null) || { on: false };
// The 7 pm summary choice follows the account (cloudPrefs.js); each phone still needs its own
// notification permission. Older phones kept it in csa.push.v1.
const DAILY_KEY = "csa.daily.v1";
export function dailyOn() {
  const v = readJson(DAILY_KEY, null);
  return v === null ? pushLocal().daily === true : v === true;
}
// The Sunday summary and quiet hours follow the account in the same way.
export const weeklyOn = () => readJson("csa.weekly.v1", null) === true;
export const quietHours = () => cleanQuiet(readJson("csa.quiet.v1", null));
const saveLocal = (v) => writeJson(KEY, v);

export function isIos() {
  return /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}
export function isInstalled() {
  return window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone === true;
}

// "unsupported" | "install-first" (iPhone: only works from the Home Screen app) | "denied" | "off" | "on"
export function pushStatus() {
  const supported = "Notification" in window && "serviceWorker" in navigator && "PushManager" in window;
  if (!supported) return isIos() && !isInstalled() ? "install-first" : "unsupported";
  if (Notification.permission === "denied") return "denied";
  return pushLocal().on && Notification.permission === "granted" ? "on" : "off";
}

export async function getVapidKey() {
  try {
    const snap = await getDoc(doc(db, "settings", "push"));
    return snap.exists() ? String(snap.data().vapidKey || "") : "";
  } catch {
    return "";
  }
}

async function hash32(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 32);
}

function swReady() {
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise((_, reject) => setTimeout(() => reject(new Error(tr("The app's background helper isn't running yet. Close and reopen the app, then try again."))), SW_WAIT_MS)),
  ]);
}

async function currentToken(vapidKey) {
  const { getMessaging, getToken, isSupported } = await import("firebase/messaging");
  if (!(await isSupported())) throw new Error(tr("This browser can't receive notifications."));
  const registration = await swReady();
  return getToken(getMessaging(getApp()), { vapidKey, serviceWorkerRegistration: registration });
}

// The areas saved with the token: only what the sender needs.
export function areasForPush(watched) {
  return (watched || []).slice(0, 4).map(roughArea).map((a) => ({
    name: String(a.name || "My area").slice(0, 40),
    label: String(a.label || "").slice(0, 80),
    ...(a.kind === "road" && a.road ? { kind: "road", road: String(a.road).slice(0, 40) } : {}),
    lat: Number(a.lat),
    lng: Number(a.lng),
    radiusKm: Math.min(200, Math.max(1, Number(a.radiusKm) || 5)),
    keys: (a.keys || [])
      .filter((k) => typeof k === "string" && k.trim())
      .slice(0, 5)
      .map((k) => k.slice(0, 60)),
  }));
}

async function save(user, token, watched, { daily = dailyOn(), weekly = weeklyOn(), quiet = quietHours() } = {}) {
  const id = `${user.uid}_${await hash32(token)}`;
  const lang = currentLanguage(); // notifications come in the app's language
  const entry = {
    uid: user.uid,
    token,
    areas: areasForPush(watched),
    daily,
    ...(weekly ? { weekly } : {}),
    ...(quiet.on ? { quiet } : {}),
    updatedAt: serverTimestamp(),
  };
  const ref = doc(db, "pushSubs", id);
  if (lang === "en") await setDoc(ref, entry);
  else {
    // Database rules from before languages refuse the extra field: then without it, in English.
    await setDoc(ref, { ...entry, lang }).catch((err) => {
      if (err?.code !== "permission-denied") throw err;
      return setDoc(ref, entry);
    });
  }
  return id;
}

// What this person gets besides urgent alerts (only with notifications on):
// daily: the 7 pm summary · weekly: the Sunday summary · quiet: { on, from, to }.
const OPTION_PREFS = { daily: "dailySummary", weekly: "weeklySummary", quiet: "quietHours" };
export async function setPushOptions(user, watched, options) {
  const local = pushLocal();
  if (!local.on) throw new Error(tr("Turn on phone notifications first."));
  const vapidKey = await getVapidKey();
  const token = await currentToken(vapidKey);
  const id = await save(user, token, watched, options);
  saveLocal({ ...local, id, uid: user.uid, daily: options.daily ?? dailyOn() });
  for (const [k, v] of Object.entries(options)) savePref(OPTION_PREFS[k], v);
}

export async function enablePush(user, watched) {
  if (!user) throw new Error(tr("Please wait a moment and try again."));
  const vapidKey = await getVapidKey();
  if (!vapidKey) throw new Error(tr("Phone notifications aren't switched on for the app yet. Please try again later."));
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error(permission === "denied" ? tr("Notifications are blocked for this site in your phone's settings.") : tr("Notifications weren't allowed."));
  const token = await currentToken(vapidKey);
  if (!token) throw new Error(tr("Couldn't set up notifications on this phone. Please try again."));
  const id = await save(user, token, watched);
  saveLocal({ on: true, id, uid: user.uid, daily: dailyOn() });
  return id;
}

export async function disablePush() {
  const local = pushLocal();
  saveLocal({ on: false, daily: local.daily === true });
  try {
    if (local.id) await deleteDoc(doc(db, "pushSubs", local.id));
  } catch (err) {
    console.warn("[push] couldn't remove this phone:", err?.code || err);
  }
  try {
    const { getMessaging, deleteToken } = await import("firebase/messaging");
    await deleteToken(getMessaging(getApp()));
  } catch {
    /* already gone */
  }
}

// On start and when watched areas change: refresh the token (it can change) and the areas.
// A different account on this phone gets its own entry; the old one is removed.
export async function syncPush(user, watched) {
  const local = pushLocal();
  if (!local.on || !user || Notification.permission !== "granted") return;
  const vapidKey = await getVapidKey();
  if (!vapidKey) return;
  const token = await currentToken(vapidKey);
  if (!token) return;
  const id = await save(user, token, watched);
  if (local.id && local.id !== id && local.uid === user.uid) await deleteDoc(doc(db, "pushSubs", local.id)).catch(() => {});
  saveLocal({ ...local, on: true, id, uid: user.uid });
}

// A notification shown by the phone itself, to check they appear.
export async function showTestNotification() {
  const registration = await swReady();
  await registration.showNotification(tr("Community Safety Alert"), {
    body: tr("Notifications are working. You'll get alerts like this for urgent reports in the areas you watch."),
    icon: `${import.meta.env.BASE_URL}icons/pwa-192.png`,
    badge: `${import.meta.env.BASE_URL}icons/pwa-192.png`,
    tag: "test",
    data: { url: "./alerts" },
  });
}
