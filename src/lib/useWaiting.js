import { useEffect, useState } from "react";
import { watchWaitingGroups } from "./groups";
import { watchWaiting } from "./missing";

// Posts waiting for an admin's approval, kept up to date while the admin page is open.
export function useWaiting(on) {
  const [missing, setMissing] = useState([]);
  const [groups, setGroups] = useState([]);
  useEffect(() => {
    if (!on) return;
    const offs = [watchWaiting(setMissing, () => setMissing([])), watchWaitingGroups(setGroups, () => setGroups([]))];
    return () => offs.forEach((off) => off());
  }, [on]);
  return { missing, groups };
}
