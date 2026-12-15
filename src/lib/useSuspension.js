import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "../firebase";

// This account's suspension ({ reason, at }) or null.
export function useSuspension(uid) {
  const [state, setState] = useState({ uid: null, value: null });
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(
      doc(db, "suspended", uid),
      (snap) => setState({ uid, value: snap.exists() ? snap.data() : null }),
      () => setState({ uid, value: null })
    );
  }, [uid]);
  return state.uid === uid ? state.value : null;
}
