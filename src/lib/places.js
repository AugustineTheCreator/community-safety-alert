// The app's own list of Nigerian places: streets, landmarks, towns and the real boundaries of the 774 local
// governments. Small files, made twice a month by scripts/places/make.py on GitHub (branch "places"), read from
// a free file network with GitHub itself as the spare. Only the file for the area around the point is fetched.
import { around, cellOf, inFull, lookups, nameFor, partOf, pick, withPeople } from "./placeNames";
import { peopleNames } from "./placeShared";

const REPO = "AugustineTheCreator/community-safety-alert";
const BASES = import.meta.env.VITE_PLACES_URL ? [import.meta.env.VITE_PLACES_URL] : [`https://cdn.jsdelivr.net/gh/${REPO}@places`, `https://raw.githubusercontent.com/${REPO}/places`];
const WAIT_MS = 6000;
const got = new Map(); // path → promise, for this visit

async function read(path) {
  let failed = null;
  for (const base of BASES) {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), WAIT_MS);
    try {
      const res = await fetch(`${base}/${path}`, { signal: stop.signal });
      if (res.ok) return await res.json();
      if (res.status !== 404) failed = new Error(`Place list: HTTP ${res.status}`);
    } catch (err) {
      failed = err;
    } finally {
      clearTimeout(timer);
    }
  }
  if (failed) throw failed;
  return null; // not in the list
}
function file(path) {
  if (!got.has(path)) {
    const p = read(path);
    got.set(path, p);
    p.catch(() => got.delete(path)); // ask again next time
    if (got.size > 60) got.delete(got.keys().next().value);
  }
  return got.get(path);
}

async function whatIsAround(lat, lng) {
  const id = cellOf(lat, lng);
  const cell = await file(`c/${id}.json`);
  const [w, people] = await Promise.all([Promise.resolve(cell?.split ? file(`c/${id}/${partOf(lat, lng, cell.split)}.json`) : cell).then((c) => around(c, lat, lng)), peopleNames()]);
  return withPeople(w, people, lat, lng);
}

// { locationName, address, area, broad, sure } or null (not in Nigeria). Throws when the list can't be reached.
export const nameOfPoint = async (lat, lng, off = 0) => nameFor(await whatIsAround(lat, lng), off);

// { state, lga, hood } by the real boundaries, for the stats; null if it can't be told in time.
export async function areaOfPoint(lat, lng, waitMs = 2500) {
  try {
    return await Promise.race([nameOfPoint(lat, lng).then((n) => n?.area || null), new Promise((r) => setTimeout(() => r(null), waitMs))]);
  } catch {
    return null;
  }
}

async function entriesFor(word) {
  const short = await file(`q/${word.slice(0, 3)}.json`);
  if (!short) return [];
  if (!short.more || word.length < 5) return short.r;
  return (await file(`q/${word.slice(0, 5)}.json`))?.r || short.r;
}
// options: { what, where, near }, as in placeWords.splitPlace().
export async function searchList(q, options) {
  const people = (await peopleNames()).map(([name, lat, lng, where]) => [name, where, lat * 1e5, lng * 1e5, "n"]);
  const ask = async (words, o) => pick([...people, ...(await Promise.all(lookups(words).map(entriesFor))).flat()], words, o);
  const full = inFull(q); // "UNIBEN" → "university of benin"
  const found = [...(full ? await ask(full, { ...options, what: inFull(options.what) || options.what }) : []), ...(await ask(q, options))];
  return found.filter((r, i) => found.findIndex((x) => x.name === r.name && x.lat === r.lat) === i).slice(0, options.max || 8);
}

// { release, at, counts }: how fresh the list is, for the Admin page.
export const placesMeta = () => file("meta.json");
