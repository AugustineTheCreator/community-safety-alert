// Reports this phone has already been asked about, so nobody is asked twice.
const KEY = "csa.asked.v1";
export function askedIds() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]");
  } catch {
    return [];
  }
}
export function rememberAsked(id) {
  try {
    localStorage.setItem(KEY, JSON.stringify([...new Set([...askedIds(), id])].slice(-100)));
  } catch {
    /* no storage */
  }
}
