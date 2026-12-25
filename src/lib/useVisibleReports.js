// Live list of public (not hidden) reports from the last `days` days, newest first (reportFeed.js).
// held: also older ones where people are still held or missing (heldRule.js).
import { useEffect, useMemo, useState } from "react";
import { followReports } from "./reportFeed";
import { sortNewestFirst } from "./reports";
import { stillHeld } from "./heldRule";

export function useVisibleReports(days, { held = false } = {}) {
  const [{ reports, held: older, status }, setFeed] = useState({ reports: [], held: [], status: "loading" }); // loading | ready | error
  useEffect(() => followReports(days, setFeed), [days]);
  const all = useMemo(() => {
    if (!held) return reports;
    const have = new Set(reports.map((r) => r.id));
    const extra = older.filter((r) => !have.has(r.id) && stillHeld(r));
    return extra.length ? sortNewestFirst([...reports, ...extra]) : reports;
  }, [reports, older, held]);
  return { reports: all, status };
}
