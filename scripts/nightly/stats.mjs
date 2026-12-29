// Nightly stats job for Community Safety Alert. GitHub Actions runs it once a night
// (.github/workflows/nightly-stats.yml). It:
//   1. copies every account from Firebase Authentication into accounts/{uid}
//      (sign-in method, created, last sign-in, last active, email verified, disabled),
//      writing only accounts that changed;
//   2. writes daily/{day} totals for each finished day not yet written (up to 35 days back):
//      active people, devices, where they are, new accounts, reports and shares;
//   3. deletes activity records older than 90 days (their totals live on in daily/{day});
//   4. tells the admins if the news runner has stopped;
//   5. records how the run went in meta/nightly;
//   6. makes a safety copy of the database (backup.js) and the list behind "Check a place" (history.js);
//   7. shares the place names enough people agree on (names.js).
// It never changes reports or anyone's data. It needs the FIREBASE_SERVICE_ACCOUNT secret; without it, it stops.
import { cert, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore, Timestamp } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";
import { checkStopped } from "../news/health.js";
import { backupOnce } from "./backup.js";
import { historyOnce } from "./history.js";
import { namesOnce } from "./names.js";
import { addDays, dayOf, dayStartMs, daysBetween, summarizeDay } from "../../src/lib/dailyStats.js";

const KEEP_ACTIVITY_DAYS = 90;
const BACKFILL_DAYS = 35;
const started = Date.now();

if (!process.env.FIREBASE_SERVICE_ACCOUNT) {
  console.log("No FIREBASE_SERVICE_ACCOUNT secret yet: nothing to do. See the setup steps in the approach doc.");
  process.exit(0);
}

const key = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
initializeApp({ credential: cert(key) });
const db = getFirestore();
const auth = getAuth();
const ms = (t) => (t?.toMillis ? t.toMillis() : t ? Date.parse(t) || 0 : 0);
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

async function commitAll(ops) {
  for (let i = 0; i < ops.length; i += 400) {
    const batch = db.batch();
    for (const op of ops.slice(i, i + 400)) op(batch);
    await batch.commit();
  }
}

// 1. Accounts.
async function syncAccounts() {
  const existing = new Map((await db.collection("accounts").get()).docs.map((d) => [d.id, d.data()]));
  const seen = new Set();
  const ops = [];
  let pageToken;
  let total = 0;
  do {
    const page = await auth.listUsers(1000, pageToken);
    for (const u of page.users) {
      total += 1;
      seen.add(u.uid);
      const providers = u.providerData.map((p) => p.providerId);
      const method = providers.includes("google.com") ? "google" : providers.includes("password") ? "email" : providers.length ? providers[0] : "guest";
      const next = {
        method,
        created: Timestamp.fromMillis(Date.parse(u.metadata.creationTime)),
        lastSignIn: u.metadata.lastSignInTime ? Timestamp.fromMillis(Date.parse(u.metadata.lastSignInTime)) : null,
        lastActive: u.metadata.lastRefreshTime ? Timestamp.fromMillis(Date.parse(u.metadata.lastRefreshTime)) : null,
        emailVerified: Boolean(u.emailVerified),
        hasEmail: Boolean(u.email),
        disabled: Boolean(u.disabled),
        gone: false,
      };
      const old = existing.get(u.uid);
      const same =
        old &&
        old.method === next.method &&
        ms(old.created) === ms(next.created) &&
        ms(old.lastSignIn) === ms(next.lastSignIn) &&
        ms(old.lastActive) === ms(next.lastActive) &&
        old.emailVerified === next.emailVerified &&
        old.hasEmail === next.hasEmail &&
        old.disabled === next.disabled &&
        !old.gone;
      if (!same) ops.push((b) => b.set(db.doc(`accounts/${u.uid}`), { ...next, updatedAt: FieldValue.serverTimestamp() }));
    }
    pageToken = page.pageToken;
  } while (pageToken);
  // Accounts deleted from Firebase Authentication stay counted, marked gone.
  for (const [uid, old] of existing) {
    if (!seen.has(uid) && !old.gone) ops.push((b) => b.update(db.doc(`accounts/${uid}`), { gone: true, updatedAt: FieldValue.serverTimestamp() }));
  }
  await commitAll(ops);
  log(`accounts: ${total} in Firebase, ${ops.length} written`);
  return { total, written: ops.length };
}

// 2. Daily totals.
async function writeDailies() {
  const today = dayOf(Date.now());
  const yesterday = addDays(today, -1);
  const done = new Set((await db.collection("daily").select().get()).docs.map((d) => d.id));
  const todo = daysBetween(addDays(today, -BACKFILL_DAYS), yesterday).filter((d) => !done.has(d));
  if (!todo.length) return { written: [] };

  const accounts = (await db.collection("accounts").get()).docs.map((d) => d.data());
  for (const day of todo) {
    const from = dayStartMs(day);
    const to = from + 24 * 3600 * 1000;
    const acts = (await db.collection("activity").where("day", "==", day).get()).docs.map((d) => {
      const r = d.data();
      return { ...r, atMs: ms(r.at) };
    });
    const s = summarizeDay(day, acts);
    const reports = (await db.collection("incidents").where("createdAt", ">=", Timestamp.fromMillis(from)).where("createdAt", "<", Timestamp.fromMillis(to)).get()).docs.map((d) => d.data());
    const shares = (await db.collection("shares").where("at", ">=", Timestamp.fromMillis(from)).where("at", "<", Timestamp.fromMillis(to)).get()).docs.map((d) => d.data());
    const count = (list, fn) => list.filter(fn).length;
    const byKey = (list, key) => list.reduce((o, x) => ((o[x[key] || "unknown"] = (o[x[key] || "unknown"] || 0) + 1), o), {});
    const createdBy = (a) => ms(a.created) < to;
    const doc = {
      ...s,
      accounts: {
        total: count(accounts, (a) => createdBy(a) && a.method !== "guest"),
        guests: count(accounts, (a) => createdBy(a) && a.method === "guest"),
        new: count(accounts, (a) => ms(a.created) >= from && ms(a.created) < to && a.method !== "guest"),
        newGuests: count(accounts, (a) => ms(a.created) >= from && ms(a.created) < to && a.method === "guest"),
      },
      reports: {
        total: reports.length,
        members: count(reports, (r) => r.reporterKind === "member"),
        guests: count(reports, (r) => r.reporterKind === "guest"),
        urgent: count(reports, (r) => r.severity === "high" || r.severity === "critical"),
        byType: byKey(reports, "typeValue"),
        binned: count(reports, (r) => r.binnedAt),
      },
      shares: { total: shares.length, byChannel: byKey(shares, "channel") },
      builtAt: FieldValue.serverTimestamp(),
    };
    await db.doc(`daily/${day}`).set(doc);
    log(`daily/${day}: ${s.active} active, ${reports.length} reports, ${shares.length} shares`);
  }
  return { written: todo };
}

// 3. Old activity.
async function pruneActivity() {
  const cutoff = addDays(dayOf(Date.now()), -KEEP_ACTIVITY_DAYS);
  let deleted = 0;
  for (;;) {
    const snap = await db.collection("activity").where("day", "<", cutoff).limit(400).get();
    if (snap.empty) break;
    const batch = db.batch();
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    deleted += snap.size;
  }
  log(`activity older than ${cutoff}: ${deleted} removed`);
  return deleted;
}

// Has the news runner stopped? It can't tell anyone itself (scripts/news/health.js).
try {
  if (await checkStopped({ db, sendEach: (m) => getMessaging().sendEach(m) })) log("the news runner has stopped");
} catch (err) {
  console.error("Runner check failed:", err);
}

try {
  const accounts = await syncAccounts();
  const dailies = await writeDailies();
  const pruned = await pruneActivity();
  await db.doc("meta/nightly").set({
    ok: true,
    lastRun: FieldValue.serverTimestamp(),
    seconds: Math.round((Date.now() - started) / 1000),
    accounts: accounts.total,
    accountsWritten: accounts.written,
    daysWritten: dailies.written,
    activityRemoved: pruned,
    error: null,
  });
  log("done");
  await namesOnce({ db, Timestamp, log }).catch((err) => console.error("Place names failed:", err));
  // After the totals, so a problem here never stops them. How it went is shown in Admin → Settings → Backups.
  try {
    const copy = await backupOnce({ db, auth, Timestamp, log });
    if (!copy.skipped) await historyOnce({ db, Timestamp, incidents: copy.incidents, log });
    await db.doc("meta/backup").set({ ok: true, at: FieldValue.serverTimestamp(), skipped: Boolean(copy.skipped), error: null });
  } catch (err) {
    console.error("Backup failed:", err);
    await db.doc("meta/backup").set({ ok: false, at: FieldValue.serverTimestamp(), error: String(err?.message || err).slice(0, 300) }, { merge: true });
  }
} catch (err) {
  console.error(err);
  await db
    .doc("meta/nightly")
    .set({ ok: false, lastRun: FieldValue.serverTimestamp(), error: String(err?.message || err).slice(0, 300) }, { merge: true })
    .catch(() => {});
  process.exit(1);
}
