import { useCallback, useEffect, useMemo, useState } from "react";
import {
  EmailAuthProvider,
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  linkWithCredential,
  linkWithPopup,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInAnonymously,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "../firebase";
import { AuthContext } from "./authContext";
import { recordVisit } from "../lib/visits";
import { syncMember } from "../lib/members";

// When a guest account is linked to Google, Firebase keeps the Google name/photo on
// the linked provider entry (providerData) rather than on the user itself.
function providerProfile(u) {
  const p = (u?.providerData || []).find((x) => x?.displayName || x?.photoURL);
  return { displayName: p?.displayName || null, photoURL: p?.photoURL || null, email: p?.email || null };
}

// A plain snapshot of the Firebase user, so React re-renders when we change it.
function snapshot(u) {
  if (!u) return null;
  const fromProvider = providerProfile(u);
  return {
    uid: u.uid,
    isAnonymous: u.isAnonymous,
    email: u.email || fromProvider.email,
    displayName: u.displayName || fromProvider.displayName,
    photoURL: u.photoURL || fromProvider.photoURL,
    createdAt: u.metadata?.creationTime || null,
  };
}

// Every visitor gets a silent guest account (Firebase anonymous auth), so they can
// report without signing up and still edit their own reports on this device.
// Signing in with Google or creating an email account *upgrades* the guest account,
// keeping the same user ID — so their earlier reports stay theirs.
export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [authError, setAuthError] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isModerator, setIsModerator] = useState(false);

  const refresh = useCallback(async () => {
    if (auth.currentUser) {
      await auth.currentUser.reload();
      setUser(snapshot(auth.currentUser));
    }
  }, []);

  useEffect(() => {
    return onAuthStateChanged(auth, async (u) => {
      if (!u) {
        try {
          await signInAnonymously(auth); // triggers this listener again with the guest user
          setAuthError(null);
        } catch (err) {
          console.error("Guest sign-in failed:", err);
          setAuthError(err);
          setUser(null);
          setReady(true);
        }
        return;
      }
      setUser(snapshot(u));
      setReady(true);
    });
  }, []);

  // Admin = a document exists at admins/{uid}. Only created by hand in the Firebase
  // console, and the security rules make sure nobody can create one from the app.
  // Moderator = a document at moderators/{uid}, added by an admin from the People tab.
  useEffect(() => {
    let cancelled = false;
    if (!user || user.isAnonymous) {
      setIsAdmin(false);
      setIsModerator(false);
      return;
    }
    getDoc(doc(db, "admins", user.uid))
      .then((snap) => !cancelled && setIsAdmin(snap.exists()))
      .catch(() => !cancelled && setIsAdmin(false));
    getDoc(doc(db, "moderators", user.uid))
      .then((snap) => !cancelled && setIsModerator(snap.exists()))
      .catch(() => !cancelled && setIsModerator(false));
    return () => {
      cancelled = true;
    };
  }, [user]);

  // Keep the member's name and email up to date for the admin People list.
  useEffect(() => {
    if (user && !user.isAnonymous) syncMember(user);
  }, [user]);

  // Note the visit (first time, and once a day after that) for the admin stats.
  const uid = user?.uid;
  const anon = user?.isAnonymous;
  useEffect(() => {
    if (uid) recordVisit({ uid, isAnonymous: anon });
  }, [uid, anon]);

  const signInWithGoogle = useCallback(async () => {
    const provider = new GoogleAuthProvider();
    const current = auth.currentUser;
    if (current?.isAnonymous) {
      try {
        const result = await linkWithPopup(current, provider);
        // Copy the Google name/photo onto the account itself so it's stored permanently.
        const google = providerProfile(result.user);
        if (!result.user.displayName && (google.displayName || google.photoURL)) {
          await updateProfile(result.user, { displayName: google.displayName, photoURL: google.photoURL });
        }
        // New ID token, so the security rules see a member (Google), not the guest.
        await result.user.getIdToken?.(true);
        await refresh();
        return { linked: true };
      } catch (err) {
        // This Google account already has a profile here: switch to it.
        // (Reports made as a guest on this device stay with the guest ID.)
        if (err.code === "auth/credential-already-in-use") {
          const cred = GoogleAuthProvider.credentialFromError(err);
          if (cred) {
            await signInWithCredential(auth, cred);
            return { linked: false };
          }
        }
        throw err;
      }
    }
    await signInWithPopup(auth, provider);
    return { linked: false };
  }, [refresh]);

  const signUpWithEmail = useCallback(
    async (name, email, password) => {
      const current = auth.currentUser;
      if (current?.isAnonymous) {
        await linkWithCredential(current, EmailAuthProvider.credential(email, password));
        // New ID token, so the security rules see a member (email), not the guest.
        await auth.currentUser.getIdToken?.(true);
      } else {
        await createUserWithEmailAndPassword(auth, email, password);
      }
      if (name?.trim()) await updateProfile(auth.currentUser, { displayName: name.trim() });
      await refresh();
    },
    [refresh]
  );

  const signInWithEmail = useCallback(async (email, password) => {
    await signInWithEmailAndPassword(auth, email, password);
  }, []);

  const resetPassword = useCallback(async (email) => {
    await sendPasswordResetEmail(auth, email);
  }, []);

  const updateDisplayName = useCallback(
    async (name) => {
      if (!auth.currentUser) return;
      await updateProfile(auth.currentUser, { displayName: name.trim() || null });
      await refresh();
    },
    [refresh]
  );

  const logOut = useCallback(async () => {
    await signOut(auth); // the listener then starts a fresh guest session
  }, []);

  const value = useMemo(
    () => ({
      user,
      ready,
      authError,
      isAdmin,
      isModerator,
      // Admins and moderators: can review reports.
      isStaff: isAdmin || isModerator,
      isGuest: Boolean(user?.isAnonymous),
      signInWithGoogle,
      signUpWithEmail,
      signInWithEmail,
      resetPassword,
      updateDisplayName,
      logOut,
    }),
    [user, ready, authError, isAdmin, isModerator, signInWithGoogle, signUpWithEmail, signInWithEmail, resetPassword, updateDisplayName, logOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
