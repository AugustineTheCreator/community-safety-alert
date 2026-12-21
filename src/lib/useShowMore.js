import { useState } from "react";

// For a tab that is one long list: the first `step` items, then "Show more".
export function useShowMore(items, step = 30, resetKey = "") {
  const [n, setN] = useState(step);
  const [key, setKey] = useState(resetKey);
  if (key !== resetKey) {
    setKey(resetKey);
    setN(step);
  }
  return {
    visible: items.slice(0, n),
    more: items.length > n ? items.length - n : 0,
    showMore: () => setN((x) => x + step),
  };
}
