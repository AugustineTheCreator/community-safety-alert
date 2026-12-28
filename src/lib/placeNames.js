// Naming a point, and searching, with the app's own list of Nigerian places (made by scripts/places/make.py).
// Only the rules are here, so they can be tested without a browser; places.js fetches the files.
import { areaTag } from "./areaTag.js";
import { tidy, withoutLead } from "./placeWords.js";

export const CELL = 0.1;
export const cellOf = (lat, lng) => `${Math.floor(lng / CELL + 1e-9)}_${Math.floor(lat / CELL + 1e-9)}`;
export function partOf(lat, lng, split) {
  const at = (v) => Math.min(split - 1, Math.floor((v / CELL + 1e-9 - Math.floor(v / CELL + 1e-9)) * split));
  return at(lng) + at(lat) * split;
}

const M = 1.112; // metres in 0.00001 degree
// How far (m) a point is from a line [lat, lng, lat, lng...] in whole numbers (degrees x 100000).
function toLine(y, x, line, k) {
  let best = Infinity;
  for (let i = 0; i + 3 < line.length; i += 2) {
    const ay = line[i] - y;
    const ax = (line[i + 1] - x) * k;
    const dy = line[i + 2] - line[i];
    const dx = (line[i + 3] - line[i + 1]) * k;
    const len = dx * dx + dy * dy;
    const t = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0;
    best = Math.min(best, Math.hypot(ay + t * dy, ax + t * dx));
  }
  return best * M;
}
function inside(y, x, ring) {
  let is = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const [yi, xi, yj, xj] = [ring[i], ring[i + 1], ring[j], ring[j + 1]];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) is = !is;
  }
  return is;
}

const nearest = (list, far) => {
  let best = null;
  for (const [name, m] of list) if (m <= far && (!best || m < best.m)) best = { name, m };
  return best;
};

// What is around a point: { state, lga, town, street, mark, about } (each may be missing; street, mark, about
// and town are { name, m } with m metres away). null when the point isn't in the list (outside Nigeria).
export function around(cell, lat, lng) {
  if (!cell?.a?.length) return null;
  const y = lat * 1e5;
  const x = lng * 1e5;
  const k = Math.cos((lat * Math.PI) / 180);
  const away = ([name, a, b]) => [name, Math.hypot(a - y, (b - x) * k) * M];
  const hit =
    cell.a.find(([, , ...rings]) => !rings.length || rings.some((r) => inside(y, x, r))) ||
    // Just off the edge (a beach, a bridge): the closest one within 3 km.
    cell.a.map((a) => [a, Math.min(...a.slice(2).map((r) => toLine(y, x, r, k)))]).filter(([, m]) => m < 3000).sort((a, b) => a[1] - b[1])[0]?.[0];
  if (!hit) return null;
  return {
    lga: hit[0],
    state: hit[1],
    town: nearest((cell.t || []).map(away), 2500),
    street: nearest((cell.s || []).map(([name, ...lines]) => [name, Math.min(...lines.map((l) => toLine(y, x, l, k)))]), 200),
    mark: nearest((cell.p || []).map(away), 300),
    about: nearest((cell.l || []).map(away), 300),
  };
}

const list = (...parts) => parts.filter((p, i, a) => p && a.findIndex((q) => q && tidy(q) === tidy(p)) === i);

// The words for it. Never says more than is known: "On X" only when the point is at the street, else "Near X".
// off: how unsure the point is, in metres.
export function nameFor(w, off = 0) {
  if (!w) return null;
  const { street, about, town } = w;
  const mark = w.mark && !(street && tidy(w.mark.name).includes(tidy(street.name))) ? w.mark : null; // not the street itself again
  const place = town?.name || w.lga;
  const area = areaTag({ state: w.state, lga: w.lga, hood: town?.name });
  const end = list(town?.name, w.lga, w.state);
  // state is always said, also when a town has its state's name ("Enugu, Enugu North, Enugu")
  if (w.state && end[end.length - 1] !== w.state) end.push(w.state);
  const broad = { name: list(town?.name, w.lga).join(", "), address: end.join(", ") };
  const on = street && street.m <= Math.max(30, Math.min(off, 60));
  let first = "";
  let sure = "area"; // how good the name is: street, near, area
  if (on) [first, sure] = [street.name, "street"];
  else if (mark && mark.m <= 120) [first, sure] = [`Near ${mark.name}`, "near"];
  else if (street) [first, sure] = [`Near ${street.name}`, "near"];
  else if (about) [first, sure] = [`Around ${about.name}`, "near"];
  else if (mark) [first, sure] = [`Near ${mark.name}`, "near"];
  const beside = on && mark && mark.m <= 100 ? `near ${mark.name}` : "";
  return { locationName: list(first, place).join(", "), address: [first, beside, ...end].filter(Boolean).join(", "), area, broad, away: 0, sure };
}

// ---- Search ----
// The same words as COMMON in make.py: not looked up unless there's nothing else.
const COMMON = new Set("street road avenue close crescent way lane drive expressway boulevard church school hotel hospital market bank plaza estate junction bus stop the of and in at for nigeria nigerian lagos abuja state international limited ltd plc company ventures enterprises global ministry ministries centre center house god christ jesus assembly parish chapel mosque college university primary secondary nursery group new old north south east west".split(" "));

// The words to look up, the most telling first (two at most).
export function lookups(q) {
  const words = [...new Set(withoutLead(tidy(q)).split(" "))].filter((w) => w.length > 1);
  const telling = words.filter((w) => !COMMON.has(w)).sort((a, b) => b.length - a.length);
  return telling.length ? telling.slice(0, 2) : words.slice(0, 1);
}

const KIND = { t: 3, s: 2.5, p: 2, l: 2 };
const kmTo = (a, b) => Math.hypot(a.lat - b.lat, (a.lng - b.lng) * Math.cos((a.lat * Math.PI) / 180)) * 111.2;

// Short names people use for places the map has in full.
const FULL = { uniben: "university of benin", unilag: "university of lagos", unn: "university of nigeria", oau: "obafemi awolowo university", abu: "ahmadu bello university", lasu: "lagos state university", uniport: "university of port harcourt", unilorin: "university of ilorin", unical: "university of calabar", unijos: "university of jos", unimaid: "university of maiduguri", unizik: "nnamdi azikiwe university", futa: "federal university of technology akure", funaab: "federal university of agriculture abeokuta", buk: "bayero university", gtb: "gtbank", luth: "lagos university teaching hospital", lasuth: "lagos state university teaching hospital", uch: "university college hospital", ubth: "university of benin teaching hospital", mmia: "murtala muhammed international airport", tbs: "tafawa balewa square" };
export function inFull(q) {
  const words = tidy(q).split(" ");
  return words.some((w) => Object.hasOwn(FULL, w)) ? words.map((w) => (Object.hasOwn(FULL, w) ? FULL[w] : w)).join(" ") : null;
}

// entries: [[name, where, lat, lng, kind]...] from the files. what/where: from splitPlace().
export function pick(entries, q, { what, where = null, near = null, max = 8 } = {}) {
  const all = withoutLead(tidy(q)).split(" ").filter(Boolean);
  const core = withoutLead(what || "").split(" ").filter(Boolean);
  // The last word may still be half typed.
  const has = (text, words, open) => words.every((w, i) => text.includes(` ${w}${open && i === words.length - 1 ? "" : " "}`));
  const seen = new Set();
  const found = [];
  for (const [name, place, a, b, kind] of entries) {
    const at = { lat: a / 1e5, lng: b / 1e5 };
    const title = ` ${tidy(name)} `;
    const text = `${title}${tidy(place)} ${/FCT$/.test(place) ? "abuja " : ""}`;
    const asTyped = has(text, all, true);
    const inPlace = where && core.length && kmTo(at, where) <= where.km && has(title, core, false);
    if (!asTyped && !inPlace) continue;
    // At least one word must be in the name itself, not only in where it is.
    if (!(core.length ? core : all).some((w) => title.includes(` ${w}`))) continue;
    const id = `${tidy(name)}|${place}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const whole = title.trim() === all.join(" ") ? 6 : title.trim() === core.join(" ") ? 4 : 0;
    const starts = title.startsWith(` ${(core.length ? core : all)[0]}`);
    const far = near ? Math.min(4, 1.5 * Math.log10(1 + kmTo(at, near))) : 0;
    // "University of Benin" in Benin City before the one pinned in Lagos.
    const fitsPlace = title.trim().split(" ").some((w) => !COMMON.has(w) && ` ${tidy(place)} `.includes(` ${w} `));
    found.push({ name, place, ...at, kind, score: (fitsPlace ? 1 : 0) + whole + (starts ? 1.5 : 0) + KIND[kind] - far - title.length / 60 });
  }
  return found.sort((x, y) => y.score - x.score).slice(0, max);
}
