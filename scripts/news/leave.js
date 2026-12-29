// People who asked to delete their account (Your account → Delete my account; src/lib/leaving.js). The app
// can't delete an account by itself, so it leaves a request in deletions/{uid} and this does the work with
// the next news run:
//   1. the sign-in is removed first, so nobody can use the account while it's being cleared
//   2. everything that says who they are, or belongs only to them, is deleted
//   3. their reports are deleted too, or stay with nobody's name on them: whichever they chose
//   4. two hours later it looks once more, because another phone can stay signed in for up to an hour
// The request itself (an ID and a date, nothing else) goes after 40 days: until then it stops a restore from
// an older backup bringing the person back (scripts/nightly/backup.js).
export const GONE = "deleted";
const HOUR = 3600e3;
const AGAIN_AFTER = 2 * HOUR;
export const KEEP_REQUEST_DAYS = 40;
const VOTES = ["confirmations", "flags", "overs", "safe", "unseen"];
const ms = (t) => (t?.toMillis ? t.toMillis() : 0);

export async function clearPerson({ db, FieldValue, uid, reports = "keep" }) {
  const n = { reports: 0, other: 0 };
  const drop = async (docs) => {
    for (let i = 0; i < docs.length; i += 300) {
      const b = db.batch();
      for (const d of docs.slice(i, i + 300)) b.delete(d.ref || d);
      await b.commit();
    }
    n.other += docs.length;
  };
  const mine = async (name, field = "uid") => (await db.collection(name).where(field, "==", uid).get()).docs;

  // Reports. A report they had already deleted (in the Bin) goes for good either way.
  for (const d of await mine("incidents", "userId")) {
    const path = `incidents/${d.id}`;
    const updates = (await db.collection(`${path}/updates`).get()).docs;
    if (reports === "delete" || d.data().binnedByRole === "reporter") {
      await drop(updates);
      for (const kind of VOTES) await drop((await db.collection(`${path}/${kind}`).get()).docs);
      await db.doc(`cards/${d.id}`).delete();
      await db.doc(path).delete();
    } else {
      for (const u of updates) if (u.data().uid === uid) await u.ref.update({ uid: GONE });
      await db.doc(path).update({ userId: GONE, reporterName: FieldValue.delete(), hideName: true, updatedAt: FieldValue.serverTimestamp() });
    }
    n.reports += 1;
  }

  // Missing persons they posted, and what they told other families.
  for (const d of await mine("missing")) {
    await db.doc(`missingPhotos/${d.id}`).delete();
    await db.recursiveDelete(d.ref);
    n.other += 1;
  }
  await drop((await db.collectionGroup("tips").get()).docs.filter((d) => d.id === uid));

  // Groups: one that people joined stays for them, with nobody's name on it.
  const groups = (await db.collection("groups").get()).docs;
  for (const d of groups) {
    const g = d.data();
    const seat = await db.doc(`groups/${d.id}/members/${uid}`).get();
    const others = (g.members || 0) - (seat.exists ? 1 : 0);
    if (g.uid === uid && !(g.status === "open" && others > 0)) {
      await db.recursiveDelete(d.ref);
      n.other += 1;
      continue;
    }
    if (seat.exists) await seat.ref.delete();
    if (g.uid === uid) await db.doc(`groups/${d.id}/private/post`).delete();
    if (seat.exists || g.uid === uid) await d.ref.update({ ...(seat.exists ? { members: FieldValue.increment(-1) } : {}), ...(g.uid === uid ? { uid: GONE } : {}) });
  }

  for (const name of ["groupDays", "pushSubs", "follows", "activity", "shares", "placeNames"]) await drop(await mine(name));
  for (const name of ["prefs", "users", "visits", "profiles", "moderators", "members", "accounts", "suspended"]) await db.doc(`${name}/${uid}`).delete();
  // What admins did stays on record, without saying to whom.
  for (const d of await mine("adminLog", "targetUid")) await d.ref.update({ targetUid: GONE, summary: "A deleted account", details: "" });
  return n;
}

export async function leaveOnce({ db, auth, FieldValue, Timestamp, now = Date.now(), log = console.log }) {
  const all = (await db.collection("deletions").get()).docs;
  let done = 0;
  for (const d of all) {
    const x = d.data();
    const uid = d.id;
    try {
      if (x.status === "waiting") {
        // The app's admins are added by hand, and are removed by hand first.
        if ((await db.doc(`admins/${uid}`).get()).exists) {
          await d.ref.update({ status: "admin" });
          continue;
        }
        await auth.deleteUser(uid).catch((err) => {
          if (err?.code !== "auth/user-not-found") throw err;
        });
        const n = await clearPerson({ db, FieldValue, uid, reports: x.reports });
        await d.ref.set({ status: "cleared", reports: x.reports === "delete" ? "delete" : "keep", at: Timestamp.fromMillis(now) });
        log(`Account deleted: ${n.reports} report${n.reports === 1 ? "" : "s"} ${x.reports === "delete" ? "deleted" : "kept without a name"}, ${n.other} other records deleted.`);
        done += 1;
      } else if (x.status === "cleared" && now - ms(x.at) > AGAIN_AFTER) {
        await clearPerson({ db, FieldValue, uid, reports: x.reports });
        await d.ref.set({ status: "done", at: x.at });
      } else if (x.status === "done" && now - ms(x.at) > KEEP_REQUEST_DAYS * 24 * HOUR) await d.ref.delete();
    } catch (err) {
      // Tried again with the next run: every step can be repeated.
      console.error("Couldn't finish deleting an account:", err?.code || err?.message || err);
    }
  }
  return done;
}
