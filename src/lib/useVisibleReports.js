// Live list of public (not hidden) reports from the last `days` days, newest first.
// Falls back to all visible reports, filtered here, if the Firestore index is missing.
import { useEffect, useState } from "react";
import { collection, onSnapshot, query, Timestamp, where } from "firebase/firestore";
import { db } from "../firebase";
import { sortNewestFirst } from "./reports";

export function useVisibleReports(days) {
  const [reports, setReports] = useState([]);
  const [status, setStatus] = useState("loading"); // loading | ready | error

  useEffect(() => {
    const cutoffMs = Date.now() - days * 24 * 60 * 60 * 1000;
    const base = collection(db, "incidents");
    const toList = (snap) =>
      sortNewestFirst(
        snap.docs
          .map((d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) }))
          .filter((r) => (r.createdAt?.toMillis ? r.createdAt.toMillis() : Date.now()) >= cutoffMs)
      );
    let unsub = () => {};
    const listen = (q, isFallback) => {
      unsub = onSnapshot(
        q,
        (snap) => {
          setReports(toList(snap));
          setStatus("ready");
        },
        (err) => {
          if (!isFallback && err.code === "failed-precondition") {
            listen(query(base, where("hidden", "==", false)), true);
            return;
          }
          console.error("Reports listener error:", err);
          setStatus("error");
        }
      );
    };
    listen(
      query(base, where("hidden", "==", false), where("createdAt", ">=", Timestamp.fromMillis(cutoffMs))),
      false
    );
    return () => unsub();
  }, [days]);

  return { reports, status };
}
