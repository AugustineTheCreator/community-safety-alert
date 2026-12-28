// News runner: reads Nigerian news, finds reports of incidents, and publishes them to the app
// as "From the news" reports. Runs on GitHub Actions every 30 minutes.
//
//   node scripts/news/run.mjs              real run (needs FIREBASE_SERVICE_ACCOUNT)
//   node scripts/news/run.mjs --dry        reads the feeds, prints what it would do, writes nothing
//
// This file only starts things; the logic is in runner.js.
import { fileURLToPath } from "node:url";
import { firestoreStoreFrom, memoryStore, runOnce } from "./runner.js";
import { autoCloseOnce } from "./autoclose.js";
import { healthOnce } from "./health.js";
import { cardsOnce, firestoreCardStore } from "./card.js";
import { createReportCache, trackWrites } from "./reportCache.js";
import { feedOnce } from "./feed.js";
import { firestoreModStore, moderateOnce } from "./moderate.js";
import { leaveOnce } from "./leave.js";
import { restoreOnce } from "../nightly/backup.js";

export * from "./runner.js";

let modStore = null;
let cardStore = null;
let cache = null;
let feed = async () => {};
let health = async () => {};
let people = async () => {};
let urgentReport = async () => false;
async function firestoreStore() {
  const { initializeApp, cert } = await import("firebase-admin/app");
  const { getFirestore, FieldValue, GeoPoint, Timestamp } = await import("firebase-admin/firestore");
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT is not set. Add it under Settings → Secrets and variables → Actions.");
  initializeApp({ credential: cert(JSON.parse(raw)) });
  const db = getFirestore();
  const touched = trackWrites(db); // before anything else uses it
  cache = createReportCache({ db, Timestamp, touched });
  const { getAuth } = await import("firebase-admin/auth");
  // Accounts people asked to delete, and records an admin asked to have back.
  people = async () => {
    await leaveOnce({ db, auth: getAuth(), FieldValue, Timestamp });
    await restoreOnce({ db, auth: getAuth(), Timestamp, GeoPoint });
  };
  // Has somebody reported something urgent since phones were last told?
  urgentReport = async () => {
    const last = Number((await db.doc("meta/push").get()).data()?.lastAt) || Date.now();
    const snap = await db.collection("incidents").where("createdAt", ">=", Timestamp.fromMillis(Math.max(last, Date.now() - 60 * 60e3))).get();
    return snap.docs.some((d) => d.data().reporterKind !== "news" && ["high", "critical"].includes(d.data().severity));
  };
  feed = () => feedOnce({ db, FieldValue, Timestamp, cache });
  modStore = firestoreModStore({ db, Timestamp });
  cardStore = firestoreCardStore({ db, FieldValue, Timestamp });
  const { getMessaging } = await import("firebase-admin/messaging");
  health = (error) => healthOnce({ db, sendEach: (m) => getMessaging().sendEach(m), error }).catch((err) => console.error("Health check failed:", err));
  return firestoreStoreFrom({ db, FieldValue, Timestamp, cache });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dry = process.argv.includes("--dry");
  const store = dry ? memoryStore() : await firestoreStore();
  // Started by the Scout (scripts/scout) or by hand, not by the clock.
  const woken = process.env.GITHUB_EVENT_NAME === "workflow_dispatch";
  // Someone's urgent report goes out first: checked, verified and sent before the news is read.
  if (woken && !dry) {
    try {
      if (await urgentReport()) {
        console.log("An urgent report came in: phones first, then the news.");
        await moderateOnce({ store: modStore });
        await autoCloseOnce({ store });
      }
    } catch (err) {
      console.error("The quick pass failed (the full run does it again):", err);
    }
  }
  try {
    await runOnce({ store, fetchImpl: fetch, dry, woken });
    if (!dry) {
      // Auto-moderation of people's reports (moderate.js), every run. First, so a report it hides
      // or doubts is never verified or sent as a notification.
      try {
        await moderateOnce({ store: modStore });
      } catch (err) {
        console.error("Auto-moderation failed:", err);
      }
      try {
        await autoCloseOnce({ store });
      } catch (err) {
        console.error("After-run steps failed:", err);
      }
      // Before the ready-made lists, so what was removed leaves them too.
      try {
        await people();
      } catch (err) {
        console.error("Deleting accounts or restoring failed:", err);
      }
      // Last, so the pictures for shared links show how each report ended up.
      try {
        await cardsOnce({ store: cardStore });
      } catch (err) {
        console.error("Link pictures failed:", err);
      }
      // The ready-made lists the app reads.
      try {
        await feed();
      } catch (err) {
        console.error("Ready-made lists failed:", err);
      }
      try {
        await cache.save();
      } catch (err) {
        console.error("Saving the copy of recent reports failed:", err);
      }
      await health(null);
    }
    process.exit(0);
  } catch (err) {
    console.error(err);
    if (!dry) {
      await cache?.forget().catch(() => {});
      await health(err?.message || err);
    }
    process.exit(1);
  }
}
