// Builds the in-app alerts feed (stage 1, free):
//  - High and Critical reports in the areas you watch (not your own, not over)
//  - weather warnings for those areas
//  - news about your own reports: verified / resolved, confirmations, people saying it's over
// The unread count on the Alerts tab = items newer than your last visit to Alerts.
import { useCallback, useEffect, useMemo, useState } from "react";
import { collection, doc, onSnapshot, query, updateDoc, where } from "firebase/firestore";
import { db } from "../firebase";
import { useAuth } from "../auth/authContext";
import { useAppState } from "./appState";
import { AlertsContext } from "../lib/alertsContext";
import { useVisibleReports } from "../lib/useVisibleReports";
import { getAlertsSeen, getWatched, markAlertsSeen, saveWatched } from "../lib/watch";
import { tr, trn } from "../i18n";
import { PREFS_EVENT, startPrefsSync, stopPrefsSync } from "../lib/cloudPrefs";
import { inArea } from "../lib/area";
import { distanceKm, formatDistance } from "../lib/geo";
import { getCategory, getSeverity, getStatus } from "../constants/categories";
import { confirmCount, isOver, overCount } from "../lib/community";
import { placeLabel } from "../lib/format";
import { getWeather } from "../lib/weather";
import { sortNewestFirst } from "../lib/reports";
import { pushLocal, syncPush } from "../lib/push";

const ms = (ts) => (ts?.toMillis ? ts.toMillis() : Date.now());
const HOUR = 3600 * 1000;

function useMyReports(user) {
  const [mine, setMine] = useState({ uid: null, list: [], status: "loading" });
  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, "incidents"), where("userId", "==", user.uid));
    return onSnapshot(
      q,
      (snap) =>
        setMine({
          uid: user.uid,
          // Reports the user deleted are in the Bin: gone for them, kept for admins.
          list: sortNewestFirst(snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) })).filter((r) => !r.binnedAt)),
          status: "ready",
        }),
      (err) => {
        console.error("My reports listener error:", err);
        setMine({ uid: user.uid, list: [], status: "error" });
      }
    );
  }, [user]);
  // A guest who signed up keeps the same account, so their guest reports are still theirs:
  // mark them as a member's now (allowed by firestore.rules only for the owner, guest → member).
  const guestIds = mine.uid === user?.uid && user && !user.isAnonymous
    ? mine.list.filter((r) => r.reporterKind === "guest").map((r) => r.id).join(",")
    : "";
  useEffect(() => {
    if (!guestIds) return;
    guestIds.split(",").forEach((id) =>
      updateDoc(doc(db, "incidents", id), { reporterKind: "member" }).catch((err) =>
        console.warn("[reports] couldn't move a guest report to your account:", err?.code || err)
      )
    );
  }, [guestIds]);

  // Ignore a previous account's reports while the new listener starts.
  return mine.uid === user?.uid ? mine : { list: [], status: "loading" };
}

export default function AlertsProvider({ children }) {
  const { user } = useAuth();
  const { area } = useAppState();
  const { reports } = useVisibleReports(3);
  const myReports = useMyReports(user);
  const [savedWatched, setSavedWatched] = useState(getWatched);
  const [seen, setSeen] = useState(getAlertsSeen);
  const [dailyTick, setDailyTick] = useState(0); // the 7 pm summary was switched on another phone
  const [weather, setWeather] = useState({}); // areaId → summary

  // Until the person edits the list, they watch their chosen area.
  const watched = useMemo(() => {
    if (savedWatched) return savedWatched;
    return area ? [{ ...area, id: "my-area", name: "My area" }] : [];
  }, [savedWatched, area]);

  // Phone notifications follow the watched areas (and refresh this phone's push address).
  const watchedKey = JSON.stringify(watched.map((w) => [w.lat, w.lng, w.radiusKm, w.name]));
  useEffect(() => {
    if (!user || !pushLocal().on) return;
    syncPush(user, watched).catch((err) => console.warn("[push] sync failed:", err?.code || err?.message || err));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, watchedKey, dailyTick]);

  // Members' "My people", area and alert areas follow them to every phone.
  const memberUid = user && !user.isAnonymous ? user.uid : null;
  useEffect(() => {
    if (!memberUid) {
      stopPrefsSync();
      return;
    }
    startPrefsSync(memberUid);
    return stopPrefsSync;
  }, [memberUid]);

  // Changed on another phone signed in to the same account.
  useEffect(() => {
    const on = (e) => {
      if (e.detail?.field === "watched") setSavedWatched(getWatched());
      if (e.detail?.field === "alertsSeen") setSeen(getAlertsSeen());
      if (e.detail?.field === "dailySummary") setDailyTick((n) => n + 1);
    };
    window.addEventListener(PREFS_EVENT, on);
    return () => window.removeEventListener(PREFS_EVENT, on);
  }, []);

  const setWatched = useCallback((list) => {
    saveWatched(list);
    setSavedWatched(list);
  }, []);

  const watchKey = watched.map((w) => `${w.id}:${w.lat.toFixed(2)},${w.lng.toFixed(2)}`).join("|");
  useEffect(() => {
    let cancelled = false;
    watched.slice(0, 2).forEach((w) => {
      getWeather(w.lat, w.lng)
        .then((s) => !cancelled && setWeather((prev) => ({ ...prev, [w.id]: s })))
        .catch(() => {});
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watchKey]);

  const items = useMemo(() => {
    const out = [];
    const now = Date.now();
    // 1. Urgent reports in watched areas.
    for (const r of reports) {
      if (r.userId === user?.uid || getSeverity(r.severity).rank < 3 || isOver(r)) continue;
      const w = watched.find((a) => inArea(r, a));
      if (!w) continue;
      const cat = getCategory(r.typeValue);
      const near =
        w.kind === "gps" && r.coords ? tr("{0} from {1}", formatDistance(distanceKm(w, r.coords), { bare: true }), tr(w.name)) : tr("in {0}", tr(w.name));
      out.push({
        id: `r-${r.id}`,
        kind: "report",
        severity: getSeverity(r.severity).value,
        title: tr("{0} reported {1}", tr(cat.short), near),
        detail: `${tr(getSeverity(r.severity).label)} · ${placeLabel(r)}`,
        at: ms(r.createdAt),
        to: `/report/${r.id}`,
        typeValue: cat.value,
      });
    }
    // 2. Weather warnings.
    for (const w of watched.slice(0, 2)) {
      const s = weather[w.id];
      if (s && s.level === "warning") {
        out.push({
          id: `w-${w.id}-${new Date().toDateString()}-${s.headline}`,
          kind: "weather",
          title: tr("{0} at {1}", s.headline.replace(/^\d+° · /, ""), tr(w.name)),
          detail: tr("Weather · {0}", tr(w.label)),
          // Weather counts as new once per day.
          at: new Date(new Date().toDateString()).getTime() + 1,
          to: "/",
        });
      }
    }
    // 3. My reports.
    for (const r of myReports.list) {
      const cat = getCategory(r.typeValue);
      const what = `${tr(cat.short)}, ${placeLabel(r)}`;
      const status = getStatus(r.status).value;
      if (status !== "unverified" && r.updatedAt && now - ms(r.updatedAt) < 7 * 24 * HOUR) {
        out.push({
          id: `s-${r.id}-${status}`,
          kind: "mine",
          title: status === "verified" ? tr("Your report was verified") : status === "resolved" ? tr("Your report was marked resolved") : tr("Your report was marked false"),
          detail: what,
          at: ms(r.updatedAt),
          to: `/report/${r.id}`,
        });
      }
      const n = confirmCount(r);
      if (n > 0 && now - ms(r.createdAt) < 7 * 24 * HOUR) {
        out.push({
          id: `c-${r.id}-${n}`,
          kind: "mine",
          title: trn(n, "{0} person confirmed your report", "{0} people confirmed your report"),
          detail: what,
          at: ms(r.updatedAt || r.createdAt),
          to: `/report/${r.id}`,
        });
      }
      const o = overCount(r);
      if (o > 0 && !r.endedAt && now - ms(r.createdAt) < 7 * 24 * HOUR) {
        out.push({
          id: `o-${r.id}-${o}`,
          kind: "mine",
          title: trn(o, "{0} person says your report is over", "{0} people say your report is over"),
          detail: tr("{0} · tap to confirm it's ended", what),
          at: ms(r.updatedAt || r.createdAt),
          to: `/report/${r.id}`,
        });
      }
    }
    return out.sort((a, b) => b.at - a.at).slice(0, 40);
  }, [reports, watched, weather, myReports.list, user?.uid]);

  // New = not on screen the last time Alerts was opened. On a first visit, only the last day counts.
  const isNew = useCallback(
    (item) => !seen.ids.includes(item.id) && (seen.at > 0 || Date.now() - item.at < 24 * HOUR),
    [seen]
  );
  const unread = items.filter(isNew).length;

  const markSeen = useCallback(() => setSeen(markAlertsSeen(items.map((i) => i.id))), [items]);

  const value = useMemo(
    () => ({ items, unread, isNew, markSeen, watched, setWatched, myReports, weather }),
    [items, unread, isNew, markSeen, watched, setWatched, myReports, weather]
  );

  return <AlertsContext.Provider value={value}>{children}</AlertsContext.Provider>;
}
