// What is wrong with the news runner right now (meta/health, written by scripts/news/health.js).
import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "../firebase";

export function useHealth(on = true) {
  const [health, setHealth] = useState(null);
  useEffect(() => (on ? onSnapshot(doc(db, "meta", "health"), (s) => setHealth(s.exists() ? s.data() : null), () => setHealth(null)) : undefined), [on]);
  return health;
}
