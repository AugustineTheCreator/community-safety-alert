// One small record per person per day at activity/{day}_{uid}, for the admin stats
// (daily/weekly/monthly active users, retention, devices, where users are):
//   day        the date in Nigeria (YYYY-MM-DD)
//   member     signed in, or still a guest
//   device     phone, tablet or computer;  os: android, ios, windows, mac, linux, other
//   installed  opened from the installed app rather than the browser
//   source     how the visit started (shared link, invite, app icon, direct)
//   version    which version of the app
//   state      the state of the area they chose in the app (never their GPS position)
//   place      the area they picked from the list, if they picked one
//   lang       the app language they used (en, pcm, yo, ha, ig); updated if they switch that day
// Nothing about what the person does in the app is recorded. Written once a day per device
// (a guest who signs in the same day updates "member"); firestore.rules check the shape.
import { doc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import { db } from "../firebase";
import { STATES } from "../constants/places";
import { distanceKm } from "./geo";
import { launchSource } from "./source";
import { currentLanguage } from "../i18n";

const KEY = "csa.activity.v1";
export const APP_VERSION = typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "dev"; // eslint-disable-line no-undef

// Today's date in Nigeria (UTC+1, no daylight saving).
export const nigeriaDay = (ms = Date.now()) => new Date(ms + 3600 * 1000).toISOString().slice(0, 10);

export function deviceInfo() {
  const ua = navigator.userAgent || "";
  const touch = navigator.maxTouchPoints > 1;
  let os = "other";
  if (/android/i.test(ua)) os = "android";
  else if (/iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && touch)) os = "ios";
  else if (/windows/i.test(ua)) os = "windows";
  else if (/macintosh|mac os x/i.test(ua)) os = "mac";
  else if (/linux|cros/i.test(ua)) os = "linux";
  const small = Math.min(window.screen?.width || 0, window.screen?.height || 0);
  let device = "computer";
  if (/ipad|tablet/i.test(ua) || (/android/i.test(ua) && !/mobile/i.test(ua)) || (os === "ios" && /macintosh/i.test(ua))) device = "tablet";
  else if (/mobi|iphone|android/i.test(ua) || (touch && small && small < 600)) device = "phone";
  const installed =
    window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true;
  return { device, os, installed: Boolean(installed) };
}

// The state of the chosen area: from its name, or the nearest state centre for "around me".
export function areaState(area) {
  if (!area) return { state: null, place: null };
  const label = area.label || "";
  if (area.kind === "gps") {
    let best = null;
    for (const s of STATES) {
      const d = distanceKm({ lat: area.lat, lng: area.lng }, { lat: s.lat, lng: s.lng });
      if (!best || d < best.d) best = { name: s.name, d };
    }
    return { state: best && best.d < 250 ? best.name : null, place: null };
  }
  const lagos = label.match(/^(.+), Lagos$/);
  if (lagos) return { state: "Lagos", place: lagos[1].slice(0, 80) };
  const st = STATES.find((s) => label === `${s.name} State` || label === s.name);
  return { state: st ? st.name : null, place: null };
}

function readMark() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "null");
  } catch {
    return null;
  }
}
function writeMark(mark) {
  try {
    localStorage.setItem(KEY, JSON.stringify(mark));
  } catch {
    /* best-effort */
  }
}

let inFlight = null;

export function recordActivity(user, area) {
  if (!user?.uid) return Promise.resolve();
  const member = !user.isAnonymous;
  const day = nigeriaDay();
  const mark = readMark();
  if (mark && mark.uid === user.uid && mark.day === day && (mark.member || !member)) return Promise.resolve();
  if (inFlight) return inFlight;

  inFlight = (async () => {
    const ref = doc(db, "activity", `${day}_${user.uid}`);
    try {
      if (mark && mark.uid === user.uid && mark.day === day && !mark.member && member) {
        // A guest who signed in today.
        await updateDoc(ref, { member: true });
      } else {
        const { state, place } = areaState(area);
        await setDoc(ref, {
          uid: user.uid,
          day,
          at: serverTimestamp(),
          member,
          ...deviceInfo(),
          source: launchSource(),
          version: APP_VERSION.slice(0, 20),
          state,
          place,
          lang: currentLanguage(),
        });
      }
      writeMark({ uid: user.uid, day, member, lang: mark?.day === day && mark?.uid === user.uid && mark.lang ? mark.lang : currentLanguage() });
    } catch (err) {
      // Already recorded today on another device, or the rules aren't published yet.
      if (err?.code === "permission-denied") writeMark({ uid: user.uid, day, member });
      else console.warn("[activity] couldn't record today's visit:", err?.code || err);
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

// They switched language after today's visit was recorded: note the new one.
export function noteLanguage(uid) {
  const mark = readMark();
  const lang = currentLanguage();
  if (!uid || !mark || mark.uid !== uid || mark.day !== nigeriaDay() || (mark.lang || "en") === lang) return;
  writeMark({ ...mark, lang });
  updateDoc(doc(db, "activity", `${mark.day}_${uid}`), { lang }).catch(() => {});
}
