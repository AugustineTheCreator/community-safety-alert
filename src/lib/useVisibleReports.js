// Live list of public (not hidden) reports from the last `days` days, newest first (reportFeed.js).
// held: also older ones where people are still held or missing (heldRule.js).
import { useEffect, useMemo, useState } from "react";
import { followHeld, followReports } from "./reportFeed";
import { sortNewestFirst } from "./reports";
import { stillHeld } from "./heldRule";

export function useVisibleReports(days, { held = false } = {}) {
  const [{ reports, status }, setFeed] = useState({ reports: [], status: "loading" }); // loading | ready | error
  useEffect(() => followReports(days, setFeed), [days]);

  const [older, setOlder] = useState([]);
  useEffect(() => (held ? followHeld((list) => setOlder(list.filter((r) => stillHeld(r)))) : undefined), [held]);
  const all = useMemo(() => {
    const have = new Set(reports.map((r) => r.id));
    const extra = older.filter((r) => !have.has(r.id));
    return extra.length ? sortNewestFirst([...reports, ...extra]) : reports;
  }, [reports, older]);

  return { reports: all, status };
}
