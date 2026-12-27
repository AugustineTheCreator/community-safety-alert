// The last 12 months of public reports: the nightly list (one read) and, on top, the latest week, live.
import { useEffect, useMemo, useState } from "react";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../firebase";
import { useVisibleReports } from "./useVisibleReports";
import { fromRow } from "./placeRule";
import { whenMs } from "./happenedAt";

let saved = null; // kept while the app is open
async function load() {
  if (saved) return saved;
  const d = (await getDoc(doc(db, "feed", "history"))).data();
  if (!d) throw new Error("feed/history isn't made yet");
  const raw = d.data.toUint8Array ? d.data.toUint8Array() : d.data;
  const rows = JSON.parse(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("gzip"))).text());
  saved = { rows: rows.map(fromRow), since: d.since.toMillis() };
  return saved;
}

export function usePlaceHistory() {
  const [old, setOld] = useState(saved);
  const [failed, setFailed] = useState(false);
  // Without the nightly list, the past 90 days still show.
  const { reports, status } = useVisibleReports(failed ? 90 : 7);
  useEffect(() => {
    let off = false;
    load()
      .then((x) => !off && setOld(x))
      .catch((err) => {
        console.warn("Place history not used:", err?.message || err);
        if (!off) setFailed(true);
      });
    return () => {
      off = true;
    };
  }, []);
  return useMemo(() => {
    const live = reports.filter((r) => r.status !== "false").map((r) => ({ ...r, at: whenMs(r) }));
    const have = new Set(live.map((r) => r.id));
    const all = [...live, ...(old?.rows || []).filter((r) => !have.has(r.id))];
    const oldest = live.reduce((t, r) => Math.min(t, r.createdAt?.toMillis?.() || t), Infinity);
    return { reports: all, since: old?.since || oldest, status: old || failed ? status : "loading" };
  }, [reports, status, old, failed]);
}
